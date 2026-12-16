// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "@/lib/generation/engine";
import {
  LINK_CONNECTORS_RECIPE,
  LINK_TRANSLATIONS_RECIPE,
  LINK_VOCABULARY_RECIPE,
  linkConnectorsRecipe,
  linkTranslationsRecipe,
  linkVocabularyRecipe,
  type ConnectorsResult,
  type TranslationsResult,
  type VocabularyResult,
} from "@/lib/generation/recipes/link-enrichment";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";
import { type RowNote } from "@/lib/lesson-enrichment-rows";
import { ensureLessonSentences, failLessonPart, saveLessonPart } from "@/lib/lessons";

/**
 * A link lesson's enrichment (7.4): translations, vocabulary and connectors, each its own job and
 * each saved on its own through `saveLessonPart`, so a part that fails costs the others nothing.
 * Running it again asks only for what is missing, down to the sentences without a translation.
 * The sentence rows exist first and keep their IDs, and the model only ever sees them by number.
 */
export const ENRICHMENT_PARTS = ["translations", "vocabulary", "connectors"] as const;
export type EnrichmentPart = (typeof ENRICHMENT_PARTS)[number];

const ENRICHMENT_DEADLINE_MS = 10 * 60_000;
const POLL_MS = 200;

const recipeFor: Record<EnrichmentPart, GenerationRecipe> = {
  translations: linkTranslationsRecipe,
  vocabulary: linkVocabularyRecipe,
  connectors: linkConnectorsRecipe,
};
const nameFor: Record<EnrichmentPart, string> = {
  translations: LINK_TRANSLATIONS_RECIPE,
  vocabulary: LINK_VOCABULARY_RECIPE,
  connectors: LINK_CONNECTORS_RECIPE,
};

type EnrichmentWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepLessonEnrichmentWorker?: EnrichmentWorker };

/** Kept on globalThis so a dev reload or a second route bundle can't start two. */
function ensureWorker() {
  const state = (globalWorker.frenchprepLessonEnrichmentWorker ??= { recipes: new Map(), worker: null });
  for (const part of ENRICHMENT_PARTS)
    if (!state.recipes.has(nameFor[part])) state.recipes.set(nameFor[part], compileGenerationRecipe(recipeFor[part]));
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: POLL_MS });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useLessonEnrichmentRecipe(part: EnrichmentPart, recipe: GenerationRecipe) {
  const state = (globalWorker.frenchprepLessonEnrichmentWorker ??= { recipes: new Map(), worker: null });
  state.recipes.set(nameFor[part], compileGenerationRecipe(recipe));
}

/** For tests: stops the worker so the process can exit. */
export async function closeLessonEnrichmentWorker() {
  const state = globalWorker.frenchprepLessonEnrichmentWorker;
  if (!state?.worker) return;
  const { worker } = state;
  state.worker = null;
  await worker.close();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits for the job. A learner's Stop ends it and comes back as an error, so nothing counts it as failed. */
async function finishedJob(id: string, signal?: AbortSignal) {
  for (;;) {
    if (signal?.aborted) await changeGenerationJob("stop", id);
    const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
    if (["completed", "failed", "stopped"].includes(row.status)) return row;
    await sleep(POLL_MS);
  }
}

export type EnrichmentOutcome = {
  part: EnrichmentPart;
  status: "done" | "failed" | "skipped";
  jobId?: string;
  /** What was saved, for a report. */
  saved?: number;
  /** Sentences still without a translation. */
  missing?: number;
  notes: RowNote[];
  error?: string;
};

/** One part: its job, then its own save. Never throws for the part's own failure. */
async function enrichPart(
  lessonId: string,
  part: EnrichmentPart,
  provider: string,
  lesson: { signal?: AbortSignal; behindQuestions?: boolean; title: string; cefrLevel: string; sentences: { id: string; frenchText: string; englishText: string }[]; done: Set<string> },
): Promise<EnrichmentOutcome> {
  if (lesson.done.has(part)) return { part, status: "skipped", notes: [] };
  const only = part === "translations" ? lesson.sentences.filter((sentence) => !sentence.englishText.trim()).map((sentence) => sentence.id) : undefined;
  if (only && !only.length) {
    // Every sentence already has one (a lesson made another way): nothing to ask, nothing to lose.
    await saveLessonPart(lessonId, "translations", lesson.sentences.map((sentence) => ({ sentenceId: sentence.id, englishText: sentence.englishText })));
    return { part, status: "done", saved: 0, missing: 0, notes: [] };
  }
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: nameFor[part],
    provider,
    input: {
      title: lesson.title,
      level: lesson.cefrLevel,
      sentences: lesson.sentences.map((sentence) => ({ id: sentence.id, text: sentence.frenchText })),
      ...(only ? { only } : {}),
    },
    deadlineMs: ENRICHMENT_DEADLINE_MS,
    ...(lesson.behindQuestions ? { background: true } : {}),
  });
  const row = await finishedJob(id, lesson.signal);
  if (row.status === "stopped") throw new Error("Génération arrêtée.");
  if (row.status === "failed") {
    const error = readTelemetry(row.telemetryJson).error?.message ?? `The ${part} job failed.`;
    await failLessonPart(lessonId, part, error);
    return { part, status: "failed", jobId: id, notes: [], error };
  }
  const value = (await readGenerationResult(id))?.value as TranslationsResult | VocabularyResult | ConnectorsResult | undefined;
  try {
    if (!value || value.part !== part) throw new Error(`The ${part} job left no result.`);
    const saved = await saveLessonPart(lessonId, part, value.rows);
    if (saved.status !== "done") {
      // Some sentences have none. What is saved stays, and the next run asks only for the rest.
      const missing = value.part === "translations" ? value.missing.length : 0;
      const error = `${missing} sentence(s) have no translation yet.`;
      await failLessonPart(lessonId, part, error);
      return { part, status: "failed", jobId: id, saved: value.rows.length, missing, notes: value.notes, error };
    }
    return { part, status: "done", jobId: id, saved: value.rows.length, missing: 0, notes: value.notes };
  } catch (error) {
    await failLessonPart(lessonId, part, error);
    return { part, status: "failed", jobId: id, notes: [], error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Fills the parts of this lesson that aren't done. The parts run at the same time and none waits
 * for another. `parts` narrows which ones, such as one the learner asked to retry.
 */
export async function enrichLesson({
  lessonId,
  provider,
  parts = ENRICHMENT_PARTS,
  signal,
  behindQuestions,
}: {
  lessonId: string;
  provider: string;
  parts?: readonly EnrichmentPart[];
  /** The learner's Stop: ends the jobs, and comes back as an error rather than a failed part. */
  signal?: AbortSignal;
  /** The lesson's questions are being made beside these: their calls go first, since a lesson's time is theirs. */
  behindQuestions?: boolean;
}): Promise<EnrichmentOutcome[]> {
  // The sentence rows exist before anything points at them, and they stay.
  await ensureLessonSentences(lessonId);
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    include: { parts: true, sentences: { orderBy: { orderIndex: "asc" } } },
  });
  // Like saving by parts: a finished lesson, which every old lesson is, is never touched.
  if (lesson.analysisStatus === "ready") return parts.map((part): EnrichmentOutcome => ({ part, status: "skipped", notes: [] }));
  ensureWorker();
  const done = new Set(lesson.parts.filter((part) => part.status === "done").map((part) => part.part));
  const context = { signal, behindQuestions, title: lesson.title, cefrLevel: lesson.cefrLevel, sentences: lesson.sentences, done };
  return Promise.all(parts.map((part) => enrichPart(lessonId, part, provider, context)));
}
