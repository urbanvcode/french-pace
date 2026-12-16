// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { abortError, aiQueueRowHeld, aiQueueSignal, aiQueueStopAllCount, reportAIQueueStep } from "@/lib/ai/request-queue";
import { engineStepOf } from "@/lib/job-steps";
import { db } from "@/lib/db";
import { publicError } from "@/lib/generation/api/jobs";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "@/lib/generation/engine";
import { engineFor } from "@/lib/generation/flags";
import { LESSON_QUIZ_RECIPE, lessonQuizInput, lessonQuizRecipe, type LessonQuizRequest } from "@/lib/generation/recipes/lesson-quiz";
import { PRACTICE_RECIPE, practiceInputSchema, practiceRecipe, type PracticeInput, type PracticeResult } from "@/lib/generation/recipes/practice-questions";
import type { QuestionsResult } from "@/lib/generation/recipes/questions";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationRecipeRun, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";
import { isPracticeChoiceFormat } from "@/lib/quiz/practice-format";

/**
 * The remaining quiz generators on the engine (6.8), behind the `quiz` flag, which stays on
 * `legacy`: a lesson's new quiz, Révision, Essentials, one word's quiz and one vocabulary
 * exercise. A route calls here with its request and gets questions back in the shape it has
 * always saved. A pasted manual reply has no parts to run, so it keeps the old code, and so does
 * anything the questions can't be written as: only click-only choice questions are on the engine.
 */
const OWNER = "quiz-generators";
const JOB_DEADLINE_MS = 10 * 60_000;
const WAIT_STEP_MS = 250;
const GENERIC_MESSAGE = "La génération n’a pas abouti. Réessayez.";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const quizEngineOn = (provider: string, response?: string) =>
  engineFor("quiz") === "v2" && provider !== "manual" && !response;

/** Révision's formats: only plain choice questions are written by the engine. */
export const quizEngineHandlesFormat = isPracticeChoiceFormat;

const RECIPES: Record<string, GenerationRecipe> = {
  [LESSON_QUIZ_RECIPE]: lessonQuizRecipe,
  [PRACTICE_RECIPE]: practiceRecipe,
};

type QuizWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepQuizJobWorker?: QuizWorker };
const workerState = () => (globalWorker.frenchprepQuizJobWorker ??= { recipes: new Map(), worker: null });

/** Its own worker, so a job starts within a moment of being asked for, and kept on globalThis so a
 * dev reload or a second route bundle can't start two. */
export function ensureQuizEngine() {
  const state = workerState();
  for (const [name, recipe] of Object.entries(RECIPES))
    if (!state.recipes.has(name)) state.recipes.set(name, compileGenerationRecipe(recipe) as GenerationRecipeRun);
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: 250 });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useQuizRecipe(recipe: GenerationRecipe) {
  workerState().recipes.set(recipe.name, compileGenerationRecipe(recipe) as GenerationRecipeRun);
}

/** For tests: stops the worker so the process can exit. */
export async function closeQuizEngine() {
  const state = workerState();
  const { worker } = state;
  state.worker = null;
  state.recipes.clear();
  await worker?.close();
}

/** Runs one job and waits for it. Stop, pause and « Stop all » on the queue row this request runs
 * under reach the job from here. */
async function runJob<T>(recipe: string, provider: string, input: unknown): Promise<T> {
  ensureQuizEngine();
  const jobId = await enqueueGenerationJob({ owner: OWNER, recipe, provider, input, deadlineMs: JOB_DEADLINE_MS });
  const stop = aiQueueSignal();
  const stopAllAtStart = aiQueueStopAllCount();
  // Stop reaches the job the moment the queue aborts this request, not at the next poll below.
  const stopNow = () => void changeGenerationJob("stop", jobId).catch(() => undefined);
  stop?.addEventListener("abort", stopNow, { once: true });
  try {
    return await followJob<T>(jobId, stop, stopAllAtStart);
  } finally {
    stop?.removeEventListener("abort", stopNow);
  }
}

async function followJob<T>(jobId: string, stop: AbortSignal | undefined, stopAllAtStart: number): Promise<T> {
  let pausedByRow = false;
  for (;;) {
    if (stop?.aborted || aiQueueStopAllCount() !== stopAllAtStart) await changeGenerationJob("stop", jobId);
    const held = await aiQueueRowHeld();
    if (held && !pausedByRow) {
      await changeGenerationJob("pause", jobId);
      pausedByRow = true;
    } else if (!held && pausedByRow) {
      await changeGenerationJob("resume", jobId);
      pausedByRow = false;
    }
    const row = await db.generationJob.findUniqueOrThrow({ where: { id: jobId } });
    if (row.status === "completed") {
      const made = (await readGenerationResult(jobId))?.value as T | undefined;
      if (!made) throw new Error(GENERIC_MESSAGE);
      return made;
    }
    if (row.status === "stopped") throw abortError();
    if (row.status === "failed") throw new Error(publicError(readTelemetry(row.telemetryJson))?.message ?? GENERIC_MESSAGE);
    const parts = await db.generationPart.findMany({ where: { jobId, status: "running" }, select: { key: true } });
    await reportAIQueueStep(engineStepOf(parts.map((part) => part.key)));
    await sleep(WAIT_STEP_MS);
  }
}

/** The questions of a new lesson quiz, read by the AI review. */
export async function lessonQuizOnEngine(request: LessonQuizRequest, provider: string) {
  return (await runJob<QuestionsResult>(LESSON_QUIZ_RECIPE, provider, lessonQuizInput(request))).items;
}

/** Practice questions on reference material: Révision, Essentials, a word's quiz, one exercise. */
export async function practiceOnEngine(input: PracticeInput, provider: string) {
  return runJob<PracticeResult>(PRACTICE_RECIPE, provider, practiceInputSchema.parse(input));
}

// ---------- the reference text of a word ----------

type SavedWord = { french: string; english?: string | null; definitionFrench?: string | null; contextSentence?: string | null; notes?: string | null };

/** What a question about a word may rely on: its meaning, definition and sentence. */
export const wordReferenceText = (word: SavedWord) =>
  [
    `${word.french}${word.english ? ` : ${word.english}.` : ""}`,
    word.definitionFrench ? `Définition : ${word.definitionFrench}` : "",
    word.contextSentence ? `Contexte : ${word.contextSentence}` : "",
    word.notes ? `Notes : ${word.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

/** The saved card of a word if there is one, else the word alone. */
export async function wordReferenceFor(word: string) {
  const saved = await db.vocabularyItem.findFirst({
    where: { french: word },
    select: { french: true, english: true, definitionFrench: true, contextSentence: true, notes: true },
  });
  return saved ? wordReferenceText(saved) : word;
}
