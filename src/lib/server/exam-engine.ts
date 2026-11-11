import { abortError, aiQueueRowHeld, aiQueueSignal, aiQueueStopAllCount, reportAIQueueStep } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { publicError } from "@/lib/generation/api/jobs";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "@/lib/generation/engine";
import { engineFor } from "@/lib/generation/flags";
import {
  EXAM_COMPREHENSION_RECIPE,
  examComprehensionInputSchema,
  examComprehensionRecipe,
  type ExamComprehensionResult,
} from "@/lib/generation/recipes/exam-comprehension";
import {
  EXAM_EXPRESSION_RECIPE,
  examExpressionInputSchema,
  examExpressionRecipe,
  type ExamExpressionResult,
} from "@/lib/generation/recipes/exam-expression";
import {
  EXAM_LISTENING_RECIPE,
  examListeningInputSchema,
  examListeningRecipe,
  type ExamListeningResult,
} from "@/lib/generation/recipes/exam-listening";
import { validateUnit as validateCompetencyUnit, type Config, type Plan, type Unit } from "@/lib/competency-exam";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationRecipeRun, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";
import { engineStepOf } from "@/lib/job-steps";
import { validateUnit, type ExamConfig, type ExamUnit, type UnitPlan } from "@/lib/reading-exam";

/**
 * Exam generation on the engine (13.5, 13.6), behind `exam-comprehension` and `exam-expression`,
 * which stay on `legacy`. A route keeps its drafts, resume and saving, and asks here for one batch.
 * A pasted manual reply has no parts to run, so it keeps the old code.
 */
const OWNER = "exam-generators";
const JOB_DEADLINE_MS = 10 * 60_000;
const WAIT_STEP_MS = 250;
const GENERIC_MESSAGE = "La génération n’a pas abouti. Réessayez ce lot ; les lots précédents sont conservés.";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const examComprehensionOn = (provider: string, response?: string) =>
  engineFor("exam-comprehension") === "v2" && provider !== "manual" && response === undefined;

export const examExpressionOn = (provider: string, response?: string) =>
  engineFor("exam-expression") === "v2" && provider !== "manual" && response === undefined;

/** Exam listening has its own switch, so either can go back to `legacy` alone (both on `v2` since 2026-11-11). */
export const examListeningOn = (provider: string, response?: string) =>
  engineFor("exam-listening") === "v2" && provider !== "manual" && response === undefined;

const RECIPES: Record<string, GenerationRecipe> = {
  [EXAM_COMPREHENSION_RECIPE]: examComprehensionRecipe,
  [EXAM_EXPRESSION_RECIPE]: examExpressionRecipe,
  [EXAM_LISTENING_RECIPE]: examListeningRecipe,
};

type ExamWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepExamJobWorker?: ExamWorker };
const workerState = () => (globalWorker.frenchprepExamJobWorker ??= { recipes: new Map(), worker: null });

/** Its own worker, kept on globalThis so a dev reload or a second route bundle can't start two. */
export function ensureExamEngine() {
  const state = workerState();
  for (const [name, recipe] of Object.entries(RECIPES))
    if (!state.recipes.has(name)) state.recipes.set(name, compileGenerationRecipe(recipe) as GenerationRecipeRun);
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: 250 });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useExamRecipe(recipe: GenerationRecipe) {
  workerState().recipes.set(recipe.name, compileGenerationRecipe(recipe) as GenerationRecipeRun);
}

/** For tests: stops the worker so the process can exit. */
export async function closeExamEngine() {
  const state = workerState();
  const { worker } = state;
  state.worker = null;
  state.recipes.clear();
  await worker?.close();
}

/** Runs one job and waits for it. Stop, pause and « Stop all » on the queue row reach the job. */
export async function runExamJob<T>(recipe: string, provider: string, input: unknown): Promise<T> {
  ensureExamEngine();
  const jobId = await enqueueGenerationJob({ owner: OWNER, recipe, provider, input, deadlineMs: JOB_DEADLINE_MS });
  const stop = aiQueueSignal();
  const stopAllAtStart = aiQueueStopAllCount();
  const stopNow = () => void changeGenerationJob("stop", jobId).catch(() => undefined);
  stop?.addEventListener("abort", stopNow, { once: true });
  try {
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
  } finally {
    stop?.removeEventListener("abort", stopNow);
  }
}

/** One batch of reading exam units, written, checked and reviewed on the engine. Each unit goes
 * through the exam's validator once more with its plan, which also sets its level. */
export async function readingBatchOnEngine(config: ExamConfig, plan: UnitPlan[], previous: ExamUnit[], provider: string): Promise<ExamUnit[]> {
  const input = examComprehensionInputSchema.parse({
    config,
    plan,
    avoid: previous.flatMap((unit) => unit.documents.map((document) => document.title)),
  });
  const made = await runExamJob<ExamComprehensionResult>(EXAM_COMPREHENSION_RECIPE, provider, input);
  if (!made.reviewed) throw new Error(GENERIC_MESSAGE);
  return plan.map((unitPlan) => {
    const unit = made.units.find((candidate) => candidate.id === unitPlan.id);
    if (!unit) throw new Error(GENERIC_MESSAGE);
    return validateUnit(unit, unitPlan);
  });
}

/** The writing or speaking tasks of an exam, written and checked on the engine, each validated once
 * more with its plan as the old path stores it. */
export async function expressionBatchOnEngine(config: Config, plan: Plan[], previous: Unit[], provider: string): Promise<Unit[]> {
  const input = examExpressionInputSchema.parse({ config, plan, avoid: previous.map((unit) => unit.title) });
  const made = await runExamJob<ExamExpressionResult>(EXAM_EXPRESSION_RECIPE, provider, input);
  return plan.map((unitPlan) => {
    const unit = made.units.find((candidate) => candidate.id === unitPlan.id);
    if (!unit) throw new Error(GENERIC_MESSAGE);
    return validateCompetencyUnit(unit, unitPlan, config);
  });
}

/** Listening units (scripts and questions), written and reviewed on the engine, without audio:
 * the route renders it afterwards, as it does today. */
export async function listeningBatchOnEngine(config: Config, plan: Plan[], previous: Unit[], provider: string): Promise<Unit[]> {
  const input = examListeningInputSchema.parse({ config, plan, avoid: previous.map((unit) => unit.title) });
  const made = await runExamJob<ExamListeningResult>(EXAM_LISTENING_RECIPE, provider, input);
  if (!made.reviewed) throw new Error(GENERIC_MESSAGE);
  return plan.map((unitPlan) => {
    const unit = made.units.find((candidate) => candidate.id === unitPlan.id);
    if (!unit) throw new Error(GENERIC_MESSAGE);
    return validateCompetencyUnit(unit, unitPlan, config);
  });
}

/** The questions of an authentic extract: its transcript is the script. */
export async function sourceQuestionsOnEngine(config: Config, unit: Unit, provider: string): Promise<Unit["questions"]> {
  const { plan, audio: _audio, visualUrls: _urls, ...source } = unit;
  const input = examListeningInputSchema.parse({ config, plan: [plan], source });
  const made = await runExamJob<ExamListeningResult>(EXAM_LISTENING_RECIPE, provider, input);
  if (!made.reviewed || !made.units[0]) throw new Error(GENERIC_MESSAGE);
  return validateCompetencyUnit({ ...made.units[0], turns: unit.turns }, plan, config).questions;
}
