// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { aiQueueSignal } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { compileGenerationRecipe, readGenerationResult } from "@/lib/generation/engine";
import {
  LINK_QUESTIONS_RECIPE,
  linkQuestionsRecipe,
  type LinkQuestionsResult,
} from "@/lib/generation/recipes/link-questions";
import type { GenerationRecipe } from "@/lib/generation/engine";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";
import { isTooShortForQuestions } from "@/lib/lesson-parts";
import { ensureLessonSentences, failLessonPart, markQuestionsTooShort, saveLessonPart } from "@/lib/lessons";

/**
 * A link lesson's first part: its questions, made from the lesson's own sentences and saved on
 * their own, so nothing later can cost them. It needs no other part and no other part needs it.
 */
const QUESTIONS_DEADLINE_MS = 10 * 60_000;
const POLL_MS = 200;

type QuestionsWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepLessonQuestionsWorker?: QuestionsWorker };

/** Kept on globalThis so a dev reload or a second route bundle can't start two. */
function ensureWorker() {
  const state = (globalWorker.frenchprepLessonQuestionsWorker ??= { recipes: new Map(), worker: null });
  if (!state.recipes.size) state.recipes.set(LINK_QUESTIONS_RECIPE, compileGenerationRecipe(linkQuestionsRecipe));
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: POLL_MS });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useLessonQuestionsRecipe(recipe: GenerationRecipe) {
  const state = (globalWorker.frenchprepLessonQuestionsWorker ??= { recipes: new Map(), worker: null });
  state.recipes.set(LINK_QUESTIONS_RECIPE, compileGenerationRecipe(recipe));
}

/** For tests: stops the worker so the process can exit. */
export async function closeLessonQuestionsWorker() {
  const state = globalWorker.frenchprepLessonQuestionsWorker;
  if (!state?.worker) return;
  const { worker } = state;
  state.worker = null;
  await worker.close();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits for the job. A learner's Stop ends it and comes back as an error, so nothing counts it as failed. */
async function finishedJob(id: string, signal?: AbortSignal, onAsking?: () => void) {
  let asking = !onAsking;
  for (;;) {
    if ((signal ?? aiQueueSignal())?.aborted) await changeGenerationJob("stop", id);
    if (!asking && (await db.generationPart.findUnique({ where: { jobId_key: { jobId: id, key: "questions" } }, select: { id: true } }))) {
      asking = true;
      onAsking!();
    }
    const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
    if (["completed", "failed", "stopped"].includes(row.status)) return row;
    await sleep(POLL_MS);
  }
}

export type LessonQuestionsOutcome = { status: "done" | "too_short" | "failed"; jobId?: string };

export async function makeLessonQuestions({
  lessonId,
  provider,
  targetQuestionCount,
  exam = "general",
  signal,
  onAsking,
}: {
  lessonId: string;
  provider: string;
  targetQuestionCount?: number;
  exam?: "tcf" | "tef" | "general";
  /** The learner's Stop. Without one, the stop signal of the request this runs in. */
  signal?: AbortSignal;
  /** Told once the questions' calls are going out, so that other parts can start behind them. */
  onAsking?: () => void;
}): Promise<LessonQuestionsOutcome> {
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { parts: true } });
  const saved = lesson.parts.find((part) => part.part === "questions")?.status;
  if (saved === "done" || saved === "too_short") return { status: saved };
  if (isTooShortForQuestions(lesson.rawText)) {
    await markQuestionsTooShort(lessonId);
    return { status: "too_short" };
  }
  // The sentence rows exist before anything points at them, and they stay.
  const sentences = await ensureLessonSentences(lessonId);
  ensureWorker();
  const id = await enqueueGenerationJob({
    owner: "app",
    recipe: LINK_QUESTIONS_RECIPE,
    provider,
    input: {
      kind: lesson.primarySkill === "listening" ? "listening" : "reading",
      title: lesson.title,
      level: lesson.cefrLevel,
      exam,
      rawText: lesson.rawText,
      sentences: sentences.map((sentence) => ({ id: sentence.id, text: sentence.frenchText })),
      targetQuestionCount,
    },
    deadlineMs: QUESTIONS_DEADLINE_MS,
  });
  const row = await finishedJob(id, signal, onAsking);
  if (row.status === "stopped") throw new Error("Génération arrêtée.");
  if (row.status === "failed") {
    await failLessonPart(lessonId, "questions", readTelemetry(row.telemetryJson).error?.message ?? "The questions job failed.");
    return { status: "failed", jobId: id };
  }
  const value = (await readGenerationResult(id))?.value as LinkQuestionsResult | undefined;
  try {
    if (!value?.reviewed) throw new Error("The questions were not reviewed.");
    await saveLessonPart(lessonId, "questions", value.rows);
    return { status: "done", jobId: id };
  } catch (error) {
    await failLessonPart(lessonId, "questions", error);
    return { status: "failed", jobId: id };
  }
}
