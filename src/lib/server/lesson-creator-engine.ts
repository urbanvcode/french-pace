// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { abortError, aiQueueRowHeld, aiQueueSignal, reportAIQueueStep } from "@/lib/ai/request-queue";
import { engineStepOf } from "@/lib/job-steps";
import { db } from "@/lib/db";
import { publicError } from "@/lib/generation/api/jobs";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "@/lib/generation/engine";
import { engineFor, type GenerationRecipe as FlagRecipe } from "@/lib/generation/flags";
import { LESSON_READING_RECIPE, lessonReadingRecipe } from "@/lib/generation/recipes/lesson-reading";
import { speakingRecipe } from "@/lib/generation/recipes/speaking";
import { writingRecipe } from "@/lib/generation/recipes/writing";
import { isLimitMessage } from "@/lib/generation/providers/errors";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";

/**
 * The creator's reading, writing and speaking on the recipes (6.7), each behind its own flag.
 * A request makes one job, waits for it and saves what it made through the adapters, so a
 * stop, a failure or a restart leaves nothing half saved, as the old path did. The recipes are the
 * activities' own, registered under their own names: a job is claimed by name, and the activity
 * worker (6.6) would read a creator's job as an attempt's.
 */
export type CreatorSkill = "reading" | "writing" | "speaking";

export const WRITING_LESSON_RECIPE = "lesson-writing";
export const SPEAKING_LESSON_RECIPE = "lesson-speaking";

const RECIPES: GenerationRecipe[] = [
  lessonReadingRecipe,
  { ...writingRecipe, name: WRITING_LESSON_RECIPE },
  { ...speakingRecipe, name: SPEAKING_LESSON_RECIPE },
];
export const lessonRecipeName = { reading: LESSON_READING_RECIPE, writing: WRITING_LESSON_RECIPE, speaking: SPEAKING_LESSON_RECIPE } as const;

const JOB_DEADLINE_MS = 10 * 60_000;
const WAIT_STEP_MS = 250;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The new path, when the skill's own flag says so. A pasted reply has no parts to run, so it keeps the old path. */
export const lessonCreatorEngineOn = (skill: CreatorSkill, provider: string, response?: string) =>
  engineFor(`lesson-${skill}` as FlagRecipe) === "v2" && provider !== "manual" && !response;

type Worker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepLessonCreatorWorker?: Worker };
const workerState = () => (globalWorker.frenchprepLessonCreatorWorker ??= { recipes: new Map(), worker: null });

/** Its own worker, so a job starts within a moment. Kept on globalThis so a dev reload or a second route bundle can't start two. */
export function ensureLessonCreatorEngine() {
  const state = workerState();
  for (const recipe of RECIPES) if (!state.recipes.has(recipe.name)) state.recipes.set(recipe.name, compileGenerationRecipe(recipe));
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: 250 });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useLessonCreatorRecipe(recipe: GenerationRecipe) {
  workerState().recipes.set(recipe.name, compileGenerationRecipe(recipe));
}

/** The recipes as the engine registers them, for a test or a script that needs a fake provider. */
export const lessonCreatorRecipes = () => RECIPES;

/** For tests: stops the worker so the process can exit. */
export async function closeLessonCreatorEngine() {
  const state = workerState();
  const { worker } = state;
  state.worker = null;
  state.recipes.clear();
  await worker?.close();
}

/** Follows the job until it ends. The queue row's Stop (« Stop all » stops every row) and pause reach the job from here. */
async function followJob(jobId: string) {
  const stop = aiQueueSignal();
  let pausedByRow = false;
  for (;;) {
    if (stop?.aborted) await changeGenerationJob("stop", jobId);
    const held = await aiQueueRowHeld();
    if (held && !pausedByRow) {
      await changeGenerationJob("pause", jobId);
      pausedByRow = true;
    } else if (!held && pausedByRow) {
      await changeGenerationJob("resume", jobId);
      pausedByRow = false;
    }
    const row = await db.generationJob.findUniqueOrThrow({ where: { id: jobId } });
    if (["completed", "failed", "stopped"].includes(row.status)) return row;
    const parts = await db.generationPart.findMany({ where: { jobId, status: "running" }, select: { key: true } });
    await reportAIQueueStep(engineStepOf(parts.map((part) => part.key)));
    await sleep(WAIT_STEP_MS);
  }
}

const GENERIC_MESSAGE = "La génération n’a pas abouti. Réessayez : le travail déjà validé est conservé.";
const LIMIT_MESSAGE = "Le service d’IA a atteint sa limite d’utilisation. Réessayez plus tard : le travail déjà validé est conservé.";

/** What a failed job tells the learner: a usage limit by name, a few fixed sentences otherwise, never the raw error. */
const failureMessage = (telemetryJson: string) => {
  const telemetry = readTelemetry(telemetryJson);
  return isLimitMessage(telemetry.error?.message ?? "") ? LIMIT_MESSAGE : (publicError(telemetry)?.message ?? GENERIC_MESSAGE);
};

/** Makes one job of the skill's recipe, waits for it and returns what it shipped. */
export async function runLessonJob<T>({
  skill,
  provider,
  input,
}: {
  skill: CreatorSkill;
  provider: string;
  input: unknown;
}): Promise<{ result: T; jobId: string }> {
  ensureLessonCreatorEngine();
  const jobId = await enqueueGenerationJob({ owner: "app", recipe: lessonRecipeName[skill], provider, input, deadlineMs: JOB_DEADLINE_MS });
  const row = await followJob(jobId);
  if (row.status === "stopped") throw abortError();
  if (row.status !== "completed") throw new Error(failureMessage(row.telemetryJson));
  const shipped = await readGenerationResult(jobId);
  if (!shipped) throw new Error(GENERIC_MESSAGE);
  return { result: shipped.value as T, jobId };
}
