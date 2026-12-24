// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { aiQueueStopSignal, abortError } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { readGenerationResult } from "@/lib/generation/engine";
import { engineFor } from "@/lib/generation/flags";
import {
  WORD_ADD_RECIPE,
  WORD_SERIES_RECIPE,
  WORD_UPDATE_RECIPE,
  wordJobRecipes,
  type WordAddResult,
  type WordOutcome,
  type WordSeriesInput,
  type WordSeriesResult,
  type WordUpdateInput,
} from "@/lib/generation/recipes/word-batch";
import { WORD_CARD_RECIPE, type WordCardResult } from "@/lib/generation/recipes/word-card";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { bootGenerationWorker, registerGenerationRecipe } from "@/lib/generation/runner/worker";
import { stepsOfParts, type JobStep } from "@/lib/job-steps";
import { normalizeWord } from "@/lib/vocabulary";
import { savedAIProvider } from "./ai-provider-setting";
import type { GeneratedCard, SearchBody } from "./vocabulary-search";

/**
 * The word routes' way onto the engine (V.2), behind `word-card`'s flag. Their replies keep the
 * shape the screens already read, so no screen changes. A manual exchange has no engine path: it
 * stays on the old code until the cut-over. Old rows stay readable and can still finish.
 */
const OWNER_SEARCH = "word-search";
const OWNER_SERIES = "word-series";
const OWNER_UPDATE = "word-update";
const OWNER_ADD = "word-add";

export const wordEngineOn = (provider?: string, response?: string) =>
  engineFor("word-card") === "v2" && provider !== "manual" && !response;
export const isEngineJob = (id?: string | null) => !!id?.startsWith("job-");

const CARD_DEADLINE_MS = 5 * 60_000;
const WAIT_STEP_MS = 100;
const POLL_WAIT_MS = 1_500;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Registers the word recipes with the app's worker, and starts it. Safe to call again. */
export function ensureWordEngine() {
  for (const [name, run] of wordJobRecipes()) registerGenerationRecipe(name, run);
  bootGenerationWorker();
}

async function jobProvider(given?: string) {
  return (await savedAIProvider()) || given || "codex-cli";
}

// ---------- one card, for the search route ----------

/** Runs the recipe in a job and waits. The queue's Stop reaches the job. */
export async function generateCardInJob(body: SearchBody): Promise<GeneratedCard> {
  ensureWordEngine();
  const id = await enqueueGenerationJob({
    owner: OWNER_SEARCH,
    recipe: WORD_CARD_RECIPE,
    provider: body.provider,
    input: {
      query: body.query,
      ...(body.partOfSpeech ? { partOfSpeech: body.partOfSpeech } : {}),
      ...(body.contextSentence ? { contextSentence: body.contextSentence } : {}),
      ...(body.contextSentenceEnglish ? { contextSentenceEnglish: body.contextSentenceEnglish } : {}),
      tags: body.tags,
    },
    deadlineMs: CARD_DEADLINE_MS,
  });
  const stop = aiQueueStopSignal();
  for (;;) {
    if (stop?.aborted) {
      await changeGenerationJob("stop", id);
      throw abortError();
    }
    const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
    if (row.status === "completed") {
      const made = (await readGenerationResult(id))?.value as WordCardResult | undefined;
      if (!made) throw new Error("La fiche n’a pas pu être préparée. Réessayez.");
      return { word: made.word, familyEntries: made.familyEntries, didYouMean: made.didYouMean };
    }
    if (row.status === "failed") throw new Error(readTelemetry(row.telemetryJson).error?.message || "La fiche n’a pas pu être préparée. Réessayez.");
    if (row.status === "stopped") throw abortError();
    await sleep(WAIT_STEP_MS);
  }
}

// ---------- what series and updates show ----------

type JobRow = { id: string; recipe: string; status: string; telemetryJson: string; createdAt: Date; updatedAt: Date; queueRank?: number | null };
const isTerminal = (status: string) => ["completed", "failed", "stopped"].includes(status);
const OUTCOME = /^w\d+\.outcome$/u;

/** The same fields as `jobView` in `vocabulary-jobs.ts`, read from the job's rows. */
export async function engineJobView(row: JobRow) {
  const parts = await db.generationPart.findMany({
    where: { jobId: row.id },
    select: { key: true, status: true, outputJson: true },
  });
  const telemetry = readTelemetry(row.telemetryJson);
  const input = (telemetry.input ?? {}) as WordSeriesInput & WordUpdateInput;
  const savedOf = <T,>(json: string | null) => (JSON.parse(json ?? "null") as T) ?? null;
  const outcomes = parts.filter((part) => OUTCOME.test(part.key) && part.status === "completed").map((part) => savedOf<WordOutcome>(part.outputJson)!);
  const running = parts.filter((part) => part.status === "running").map((part) => /^w(\d+)\./u.exec(part.key)?.[1]).filter((at): at is string => !!at);
  const seed = running.length ? parts.find((part) => part.key === `w${running[0]}.seed`) : undefined;
  const series = row.recipe === WORD_SERIES_RECIPE;
  const carried = input.carried?.length ?? 0;
  const total = series ? (input.count as number) : (input.items?.length ?? 0);
  const done = outcomes.filter((entry) => entry.state === "done");
  const result = row.status === "completed" ? ((await readGenerationResult(row.id))?.value as Partial<WordSeriesResult> | undefined) : undefined;
  return {
    jobId: row.id,
    status: row.status === "completed" ? "complete" : row.status === "paused" || row.status === "failed" || row.status === "stopped" ? "paused" : "processing",
    ready: row.status === "completed",
    total,
    preparedWords: done.length + carried,
    preparedFamilies: done.reduce((sum, entry) => sum + entry.families, 0),
    phase: series && !parts.some((part) => part.key.startsWith("w")) ? ("words" as const) : ("families" as const),
    completed: done.length + carried,
    skipped: outcomes.filter((entry) => entry.state === "skipped").length,
    failed: outcomes.filter((entry) => entry.state === "failed").length,
    failures: outcomes.filter((entry) => entry.state === "failed").map((entry) => ({ id: entry.id, word: entry.word, error: entry.error })),
    currentWord: seed ? savedOf<{ word: string }>(seed.outputJson)?.word : undefined,
    elapsedMs: (isTerminal(row.status) ? row.updatedAt.getTime() : Date.now()) - row.createdAt.getTime(),
    currentStage: "Fiche, famille et relecture",
    currentFamilies: 0,
    totalCurrentFamilies: 0,
    words: series ? (result?.words ?? []) : undefined,
    prompt: undefined as string | undefined,
    // A series being made shows its words as they are chosen, and which of them are written.
    making: series && row.status !== "completed" ? parts.filter((part) => /^w\d+\.seed$/u.test(part.key) && part.outputJson).map((part) => ({ word: savedOf<{ word: string }>(part.outputJson)?.word ?? "", done: parts.some((other) => other.key === part.key.replace("seed", "outcome") && other.status === "completed") })).filter((entry) => entry.word) : undefined,
  };
}
export type EngineJobView = Awaited<ReturnType<typeof engineJobView>>;

export const readEngineJob = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });

/** A screen's "advance": the job runs on its own, so this waits briefly for news and reports it. */
export async function advanceEngineJob(id: string) {
  ensureWordEngine();
  let row = await readEngineJob(id);
  if (row.status === "paused" || row.status === "pausing") {
    await changeGenerationJob("resume", id);
    row = await readEngineJob(id);
  }
  if (row.status === "failed" || row.status === "stopped") {
    const telemetry = readTelemetry(row.telemetryJson);
    // The screen's loop ends on an error, so a next call here is the learner trying again.
    if ((telemetry as { reported?: boolean }).reported) {
      await db.generationJob.update({ where: { id }, data: { telemetryJson: JSON.stringify({ ...telemetry, reported: false }) } });
      await changeGenerationJob("retry", id);
      return engineJobView(await readEngineJob(id));
    }
    await db.generationJob.update({ where: { id }, data: { telemetryJson: JSON.stringify({ ...telemetry, reported: true }) } });
    throw new Error(row.status === "stopped" ? "La préparation a été arrêtée. Relancez-la pour continuer." : `${telemetry.error?.message || "La préparation n’a pas abouti."} Les fiches déjà préparées sont conservées.`);
  }
  const before = row.updatedAt.getTime();
  const end = Date.now() + POLL_WAIT_MS;
  while (Date.now() < end && !isTerminal(row.status) && row.updatedAt.getTime() === before) {
    await sleep(WAIT_STEP_MS);
    row = await readEngineJob(id);
  }
  return engineJobView(row);
}

export async function pauseEngineJob(id: string) {
  // A worker claiming the job at this moment makes the change miss, so it's asked again.
  for (let tries = 0; tries < 5; tries++) {
    await changeGenerationJob("pause", id);
    const row = await readEngineJob(id);
    if (!["queued", "processing"].includes(row.status)) return engineJobView(row);
    await sleep(WAIT_STEP_MS);
  }
  return engineJobView(await readEngineJob(id));
}

// ---------- series ----------

export async function startSeriesJob(input: WordSeriesInput, provider?: string) {
  ensureWordEngine();
  const id = await enqueueGenerationJob({
    owner: OWNER_SERIES,
    recipe: WORD_SERIES_RECIPE,
    provider: await jobProvider(provider),
    input,
    background: true,
    deadlineMs: Math.max(10 * 60_000, input.count * CARD_DEADLINE_MS),
  });
  return readEngineJob(id);
}

/** An unfinished series with the same request carries on instead of starting over. */
export async function resumableSeriesJob(input: Pick<WordSeriesInput, "count" | "theme" | "focus" | "requiredWords">) {
  const rows = await db.generationJob.findMany({
    where: { owner: OWNER_SERIES, recipe: WORD_SERIES_RECIPE, status: { in: ["queued", "processing", "pausing", "paused"] } },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return rows.find((row) => {
    const seed = (readTelemetry(row.telemetryJson).input ?? {}) as WordSeriesInput;
    return (
      seed.count === input.count &&
      seed.theme === input.theme &&
      (seed.focus || null) === (input.focus || null) &&
      JSON.stringify(seed.requiredWords || []) === JSON.stringify(input.requiredWords || [])
    );
  });
}

/** A finished series that came up short: a new job for what's missing, keeping what it made. */
export async function continueShortSeries(id: string, provider?: string) {
  const row = await readEngineJob(id);
  const input = readTelemetry(row.telemetryJson).input as WordSeriesInput;
  const made = (await readGenerationResult(id))?.value as WordSeriesResult | undefined;
  return startSeriesJob({ ...input, words: [], carried: (made?.words ?? []) as unknown as Record<string, unknown>[] }, provider);
}

// ---------- updates ----------

export async function startUpdateJob(items: { id: string; label: string }[], force: boolean, scopeKey: string | undefined, provider?: string) {
  ensureWordEngine();
  const id = await enqueueGenerationJob({
    owner: OWNER_UPDATE,
    recipe: WORD_UPDATE_RECIPE,
    provider: await jobProvider(provider),
    input: { items, force, scopeKey } satisfies WordUpdateInput,
    background: true,
    deadlineMs: Math.max(10 * 60_000, items.length * CARD_DEADLINE_MS),
  });
  return readEngineJob(id);
}

const scopeKeyOf = (row: JobRow) => ((readTelemetry(row.telemetryJson).input ?? {}) as WordUpdateInput).scopeKey;

export async function latestUpdateJob(scopeKey?: string, activeOnly = false) {
  const rows = await db.generationJob.findMany({
    where: { owner: OWNER_UPDATE, recipe: WORD_UPDATE_RECIPE, ...(activeOnly ? { status: { not: "completed" } } : {}) },
    orderBy: { createdAt: "desc" },
  });
  return rows.find((row) => scopeKeyOf(row) === scopeKey);
}

/** A stopped job goes on. A finished one that left failures gets a new job for those words. */
export async function retryUpdateJob(id: string, provider?: string) {
  ensureWordEngine();
  const row = await readEngineJob(id);
  if (row.status !== "completed") {
    await changeGenerationJob("retry", id);
    return readEngineJob(id);
  }
  const input = readTelemetry(row.telemetryJson).input as WordUpdateInput;
  const parts = await db.generationPart.findMany({ where: { jobId: id, key: { endsWith: ".outcome" } }, select: { key: true, outputJson: true } });
  const failedAt = new Set(parts.filter((part) => (JSON.parse(part.outputJson ?? "{}") as WordOutcome).state === "failed").map((part) => Number(/^w(\d+)\./u.exec(part.key)?.[1])));
  const items = input.items.filter((_, at) => failedAt.has(at));
  return startUpdateJob(items, input.force ?? false, input.scopeKey, provider);
}

// ---------- the word queue ----------

export type EngineWordJob = {
  id: string;
  word: string;
  status: string;
  createdAt: string;
  startedAt?: number;
  runStartedAt?: number;
  endedAt?: string;
  steps?: JobStep[];
  queueRank?: number | null;
  error?: string;
  saved?: { id: string; french: string };
};
type AddInput = { query: string; contextSentence?: string; reference?: string; dismissed?: boolean };

const addInputOf = (row: JobRow) => (readTelemetry(row.telemetryJson).input ?? {}) as AddInput;
/** "dismiss" and "delete" only hide a job: its rows are kept. */
const isDismissed = (row: JobRow) => !!(readTelemetry(row.telemetryJson) as { dismissed?: boolean }).dismissed;

async function wordJobView(row: JobRow): Promise<EngineWordJob> {
  const telemetry = readTelemetry(row.telemetryJson);
  const saved = row.status === "completed" ? ((await readGenerationResult(row.id))?.value as WordAddResult | undefined)?.saved ?? undefined : undefined;
  const parts = await db.generationPart.findMany({ where: { jobId: row.id }, select: { key: true, status: true, createdAt: true } });
  const steps = stepsOfParts(parts, row.status);
  return {
    id: row.id,
    word: addInputOf(row).query ?? "",
    status: row.status === "pausing" ? "processing" : row.status,
    createdAt: row.createdAt.toISOString(),
    ...(parts.length ? { runStartedAt: Math.min(...parts.map((part) => part.createdAt.getTime())) } : {}),
    ...(isTerminal(row.status) ? { endedAt: row.updatedAt.toISOString() } : {}),
    ...(steps.length ? { steps } : {}),
    queueRank: row.queueRank ?? null,
    ...(telemetry.error ? { error: telemetry.error.message } : {}),
    ...(saved ? { saved } : {}),
  };
}

const referenceOf = (query: string, context: string) =>
  createHash("sha256")
    .update(JSON.stringify([normalizeWord(query), context.normalize("NFC").replace(/\s+/g, " ").trim()]))
    .digest("hex");

/** The same word and sentence twice is one job, as it was on the old queue. */
export async function enqueueEngineWord(input: { query: string; contextSentence: string; provider: string }) {
  ensureWordEngine();
  const reference = referenceOf(input.query, input.contextSentence);
  const rows = await db.generationJob.findMany({ where: { owner: OWNER_ADD, recipe: WORD_ADD_RECIPE, telemetryJson: { contains: reference } }, orderBy: { createdAt: "desc" }, take: 1 });
  const known = rows[0];
  if (known) {
    if (!isDismissed(known)) return wordJobView(known);
    const telemetry = readTelemetry(known.telemetryJson) as Record<string, unknown>;
    await db.generationJob.update({ where: { id: known.id }, data: { telemetryJson: JSON.stringify({ ...telemetry, dismissed: false }) } });
    if (["failed", "stopped"].includes(known.status)) await changeGenerationJob("retry", known.id);
    return wordJobView(await readEngineJob(known.id));
  }
  const id = await enqueueGenerationJob({
    owner: OWNER_ADD,
    recipe: WORD_ADD_RECIPE,
    provider: await jobProvider(input.provider),
    input: { ...input, reference },
    background: true,
    deadlineMs: CARD_DEADLINE_MS,
  });
  return wordJobView(await readEngineJob(id));
}

export async function listEngineWords() {
  const rows = await db.generationJob.findMany({ where: { owner: OWNER_ADD, recipe: WORD_ADD_RECIPE }, orderBy: { createdAt: "asc" } });
  return Promise.all(rows.filter((row) => !isDismissed(row)).map(wordJobView));
}

export type EngineWordAction = "retry" | "cancel" | "dismiss" | "respond" | "stop" | "pause" | "resume" | "delete";

export async function changeEngineWord(id: string, action: EngineWordAction) {
  const row = await db.generationJob.findFirstOrThrow({ where: { id, owner: OWNER_ADD } });
  const hide = async () => {
    const fresh = await readEngineJob(id);
    await db.generationJob.update({ where: { id }, data: { telemetryJson: JSON.stringify({ ...(readTelemetry(fresh.telemetryJson) as object), dismissed: true }) } });
  };
  if (action === "respond") throw new Error("Cette fiche n’attend pas de réponse.");
  if (action === "dismiss" && row.status === "queued") throw new Error("Annulez cette fiche en attente avant de la retirer.");
  if (action === "cancel" && row.status !== "queued") throw new Error("Seule une fiche en attente peut être annulée.");
  if (action === "retry") {
    ensureWordEngine();
    if (!["failed", "stopped"].includes(row.status)) throw new Error("Cette fiche n’a pas besoin d’être relancée.");
    await changeGenerationJob("retry", id);
    return;
  }
  if (action === "stop" || action === "pause" || action === "resume") {
    if (action === "resume") ensureWordEngine();
    await changeGenerationJob(action, id);
    return;
  }
  await changeGenerationJob("stop", id);
  await hide();
}

export async function dismissFinishedEngineWords() {
  const rows = await db.generationJob.findMany({ where: { owner: OWNER_ADD, recipe: WORD_ADD_RECIPE, status: { in: ["completed", "failed", "stopped"] } } });
  for (const row of rows)
    await db.generationJob.update({ where: { id: row.id }, data: { telemetryJson: JSON.stringify({ ...(readTelemetry(row.telemetryJson) as object), dismissed: true }) } });
}
