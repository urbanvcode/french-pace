// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { speakingScriptOf } from "./speaking-scripts";
import { randomUUID } from "node:crypto";
import { abortError, aiQueueRowHeld, aiQueueSignal, aiQueueStopAllCount, reportAIQueueStep } from "@/lib/ai/request-queue";
import { ENGINE_STEPS, engineStepOf } from "@/lib/job-steps";
import type { Provider } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { publicError } from "@/lib/generation/api/jobs";
import { ASSEMBLE_KEY, compileGenerationRecipe, readAssembledResult, type GenerationRecipe } from "@/lib/generation/engine";
import { activityEngineSkills, engineFlagName, engineFor } from "@/lib/generation/flags";
import { isLimitError } from "@/lib/generation/providers/errors";
import { READING_RECIPE, readingRecipe, type ReadingInput, type ReadingResult } from "@/lib/generation/recipes/reading";
import { LISTENING_RECIPE, listeningRecipe, type ListeningInput, type ListeningResult } from "@/lib/generation/recipes/listening";
import { SPEAKING_RECIPE, speakingInputOf, speakingRecipe, type SpeakingInput, type SpeakingResult } from "@/lib/generation/recipes/speaking";
import { WRITING_RECIPE, writingInputOf, writingRecipe, type WritingInput, type WritingResult } from "@/lib/generation/recipes/writing";
import { RunnerInterrupt, changeGenerationJob, enqueueGenerationJob, readTelemetry } from "@/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationJobContext, type GenerationRecipeRun, type GenerationRecipes, type GenerationWorker } from "@/lib/generation/runner/worker";
import {
  activityExerciseSignature,
  compactRecentExercise,
  validateActivityExercise,
  validateNewReadingQuiz,
  type ActivityExercise,
} from "@/lib/schedule/activity-content";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import type { Activity } from "@/lib/schedule/planner";
import { readExercise } from "@/lib/schedule/read-exercise";
import { normalizeSpeakingTaskMetadata } from "@/lib/schedule/speaking-content";
import type { PracticedExercise } from "@/lib/schedule/vocabulary-ladder";
import { checkExerciseFitsActivity, saveGeneratedExercise } from "./activity-attempt-save";
import { ACTIVE_JOB, STOPPED_MESSAGE, attemptOfOwner, failGeneratingAttempt, ownerOfAttempt } from "./activity-jobs";
import { updateActivityPreparation } from "./activity-preparation";
import { savedLearnerAddress, type LearnerAddress } from "./learner-address-setting";

/**
 * Reading, writing, speaking and listening activities on the engine (6.6), each behind its own
 * flag. One attempt has one line of jobs. The job also saves the exercise, so a run that outlives
 * its request, or resumes after a restart, still ends on the attempt. Grammar and vocabulary keep
 * the old path, and a pasted manual reply has no parts to run, so it keeps it too.
 */
const RECIPES: Record<string, GenerationRecipe> = {
  [READING_RECIPE]: readingRecipe,
  [WRITING_RECIPE]: writingRecipe,
  [SPEAKING_RECIPE]: speakingRecipe,
  [LISTENING_RECIPE]: listeningRecipe,
};

const JOB_DEADLINE_MS = 10 * 60_000;
/** The same length as a lease on the old path. A job renews it, so a slow turn doesn't lose it. */
const ATTEMPT_LEASE_MS = 15 * 60_000;
const LEASE_RENEWAL_MS = 60_000;
const WAIT_STEP_MS = 300;
/** The saving step: a finished recipe's exercise goes on its attempt here. */
const SAVE_PART = "attempt";

const LIMIT_MESSAGE = "Le service d’IA a atteint sa limite d’utilisation. Réessayez plus tard : le travail déjà validé est conservé.";
const GENERIC_MESSAGE = "La génération n’a pas abouti. Réessayez : le travail déjà validé est conservé.";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Speaking with Codex keeps a written script word for word, which only its recipe does (24 Dec 2026). The flag can still put it back. */
const scriptedSpeaking = (skill: string, provider: string) => skill === "speaking" && provider === "codex-cli" && process.env[engineFlagName("speaking")] !== "legacy";

export const activityEngineOn = (
  activity: Pick<Activity, "skill">,
  provider: string,
  response?: string,
  /** An injected writer belongs to the old path: only that path can use one. */
  generator?: unknown,
) =>
  (activityEngineSkills as readonly string[]).includes(activity.skill) &&
  (engineFor(activity.skill as (typeof activityEngineSkills)[number]) === "v2" || scriptedSpeaking(activity.skill, provider)) &&
  provider !== "manual" &&
  !response &&
  !generator;

// ---------- what each recipe needs from the caller ----------

export type GatheredContext = {
  /** The day's rules and the earlier steps' real content. */
  threadContext: string;
  /** Earlier versions of this activity, newest first. */
  recent: ActivityExercise[];
  /** Versions the learner worked on. */
  worked: PracticedExercise[];
  storyVersions: ListeningExercise[];
  /** What other activities of the day already practised. */
  sameDay: ActivityExercise[];
  availableScenes: string[];
  preferredScenes: string[];
};

const SOURCES_MAX = 20_000;

const sameDayNote = (sameDay: ActivityExercise[]) =>
  sameDay.length
    ? `DÉJÀ PRATIQUÉ AUJOURD’HUI DANS D’AUTRES ACTIVITÉS (données) : ${JSON.stringify(sameDay.slice(0, 4).map(compactRecentExercise))}. Les mots et notions du jour peuvent revenir, mais jamais dans le même exercice.`
    : "";
const contextOf = ({ threadContext, sameDay }: GatheredContext) =>
  [threadContext.trim(), sameDayNote(sameDay)].filter(Boolean).join("\n");

/** The job's input: saved with the job, so Retry and a restart work from the same data. */
export function activityJobInput(activity: Activity, requestId: string, gathered: GatheredContext, address: LearnerAddress | null) {
  switch (activity.skill) {
    case "reading":
      return {
        activity,
        practiced: gathered.worked,
        recent: gathered.recent,
        context: contextOf(gathered),
        variant: requestId,
      } as unknown as ReadingInput;
    case "listening":
      return {
        activity,
        requestId,
        recent: gathered.recent.filter((exercise): exercise is ListeningExercise => exercise.format === "listening"),
        storyVersions: gathered.storyVersions,
        threadContext: gathered.threadContext,
        sameDay: gathered.sameDay.slice(0, 4).map(compactRecentExercise),
        availableScenes: gathered.availableScenes,
        preferredScenes: gathered.preferredScenes,
      } satisfies ListeningInput;
    case "writing":
      return writingInputOf(activity, {
        recent: gathered.recent.slice(0, 6).map((exercise) => ({ title: exercise.title.slice(0, 200), instructions: exercise.instructions.slice(0, 1000) })),
        variant: requestId,
        context: contextOf(gathered),
      }) satisfies WritingInput;
    case "speaking":
      return {
        ...speakingInputOf(activity, {
          recent: gathered.recent.slice(0, 6).map((exercise) => ({
            title: exercise.title.slice(0, 200),
            ...(exercise.format === "speaking" ? { situation: exercise.situation.slice(0, 1000) } : {}),
          })),
          variant: requestId,
          // What the day's earlier steps really said: the scene's facts may come from it.
          ...(contextOf(gathered) ? { sources: contextOf(gathered).slice(0, SOURCES_MAX) } : {}),
        }),
        ...(address ? { learnerAddress: address } : {}),
      } satisfies SpeakingInput;
    default:
      throw new Error(`Pas de recette pour ${activity.skill}.`);
  }
}

// ---------- the job ----------

type AnyResult = ReadingResult | WritingResult | SpeakingResult | ListeningResult;

const learnerMessage = (error: unknown) =>
  isLimitError(error) || (error instanceof Error && isLimitError(error.cause)) ? LIMIT_MESSAGE : GENERIC_MESSAGE;

/** The rules the old path applies to every draft, on what the recipe finished. */
async function checkedExercise(attemptId: string, activity: Activity, value: unknown) {
  const exercise = validateNewReadingQuiz(
    validateActivityExercise(normalizeSpeakingTaskMetadata(value, activity), activity.skill === "listening" ? "listening" : undefined),
    activity.readingPassageCount || 2,
  );
  checkExerciseFitsActivity(activity, exercise);
  const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attemptId } });
  const others = await db.scheduledActivityAttempt.findMany({
    where: { scheduleId: attempt.scheduleId, activityId: attempt.activityId, generatedJson: { not: "" }, id: { not: attemptId } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  const signature = activityExerciseSignature(exercise);
  for (const other of others) {
    const read = readExercise(other);
    if (read.status === "readable" && activityExerciseSignature(read.exercise) === signature)
      throw new Error("Cet exercice répète une pratique récente.");
  }
  return exercise;
}

export function activityJobRun(recipe: GenerationRecipe): GenerationRecipeRun {
  const compiled = compileGenerationRecipe(recipe);
  return async (job: GenerationJobContext) => {
    const attemptId = attemptOfOwner(job.owner);
    const renewal = setInterval(() => {
      void db.scheduledActivityAttempt
        .updateMany({ where: { id: attemptId, status: "generating" }, data: { leaseUntil: new Date(Date.now() + ATTEMPT_LEASE_MS) } })
        .catch(() => {});
    }, LEASE_RENEWAL_MS);
    renewal.unref?.();
    let lease: string | null | undefined;
    try {
      // An attempt that no longer waits for this job, say after a flag moved back, costs no call.
      const wanted = await db.scheduledActivityAttempt.findUnique({ where: { id: attemptId }, select: { status: true, leaseToken: true } });
      if (wanted?.status !== "generating") throw new Error("Cette préparation n’attend plus de génération.");
      lease = wanted.leaseToken;
      await compiled(job);
      await job.part(SAVE_PART, null, async () => {
        const assembled = await readAssembledResult(job.jobId);
        if (!assembled) throw new Error("Le résultat de la génération est introuvable.");
        const result = assembled.value as AnyResult;
        const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attemptId } });
        // A planned listening with no usable source became a dialogue.
        const activity = "activity" in result ? result.activity : (JSON.parse(attempt.activityJson) as Activity);
        const exercise = await checkedExercise(attemptId, activity, result.exercise);
        await saveGeneratedExercise({ attemptId, claim: { status: "generating" }, activity, exercise });
        return { saved: attemptId };
      });
    } catch (error) {
      const interrupt = job.signal.aborted ? job.signal.reason : error;
      if (interrupt instanceof RunnerInterrupt) {
        // These stop for now and carry on later: the attempt keeps waiting.
        if (["paused", "held", "shutdown", "lease-lost"].includes(interrupt.kind)) throw error;
        await failGeneratingAttempt(
          attemptId,
          interrupt.kind === "stopped" ? STOPPED_MESSAGE : (publicError({ error: { code: interrupt.kind === "wait-limit" ? "turn_wait_limit" : interrupt.kind } })?.message ?? GENERIC_MESSAGE),
          lease,
        );
      } else await failGeneratingAttempt(attemptId, learnerMessage(error), lease);
      throw error;
    } finally {
      clearInterval(renewal);
    }
  };
}

type ActivityWorker = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalWorker = globalThis as typeof globalThis & { frenchprepActivityJobWorker?: ActivityWorker };
const workerState = () => (globalWorker.frenchprepActivityJobWorker ??= { recipes: new Map(), worker: null });

/** Its own worker, as lesson questions have, so a job starts within a moment of being asked for.
 * Kept on globalThis so a dev reload or a second route bundle can't start two. */
export function ensureActivityEngine() {
  const state = workerState();
  for (const [name, recipe] of Object.entries(RECIPES))
    if (!state.recipes.has(name)) state.recipes.set(name, activityJobRun(recipe));
  state.worker ??= createGenerationWorker({ recipes: state.recipes, pollMs: 250 });
}

/** Test seam: the same job with another recipe, such as one with a fake provider. */
export function useActivityRecipe(recipe: GenerationRecipe) {
  workerState().recipes.set(recipe.name, activityJobRun(recipe));
}

/** For tests: stops the worker so the process can exit. */
export async function closeActivityEngine() {
  const state = workerState();
  const { worker } = state;
  state.worker = null;
  state.recipes.clear();
  await worker?.close();
}

// ---------- the request ----------

const stageOf = (parts: { key: string; status: string }[]) => {
  const running = parts.filter((part) => part.status === "running");
  if (running.some((part) => part.key === SAVE_PART)) return "saving" as const;
  if (running.some((part) => /~[ra]\d/u.test(part.key))) return "repairing" as const;
  if (running.some((part) => part.key.startsWith("review"))) return "checking" as const;
  return "content" as const;
};

/** Follows the job until it ends. Stop and pause on the queue row this request runs under, and
 * « Stop all », reach the job from here. */
async function followJob(jobId: string, requestId: string) {
  const stop = aiQueueSignal();
  const stopAllAtStart = aiQueueStopAllCount();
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
    if (["completed", "failed", "stopped"].includes(row.status)) return row;
    const parts = await db.generationPart.findMany({ where: { jobId, status: "running" }, select: { key: true, status: true } });
    updateActivityPreparation(requestId, { stage: stageOf(parts) });
    await reportAIQueueStep(engineStepOf(parts.map((part) => part.key)), ENGINE_STEPS);
    await sleep(WAIT_STEP_MS);
  }
}

/** A job that failed on what it finished would fail the same way on Retry, so it starts afresh. */
async function failedOnItsResult(jobId: string) {
  const row = await db.generationPart.findFirst({ where: { jobId, key: { in: [SAVE_PART, ASSEMBLE_KEY] }, status: "failed" } });
  return !!row;
}

export async function generateOnEngine({
  attempt,
  activity,
  provider,
  gathered,
}: {
  attempt: { id: string; requestId: string; leaseToken: string | null; leaseUntil: Date | null };
  activity: Activity;
  provider: Provider;
  gathered: GatheredContext;
}) {
  ensureActivityEngine();
  const { requestId } = attempt;
  const owner = ownerOfAttempt(attempt.id);
  /** Puts the attempt in the generating state under a new lease, unless its exercise is already
   * saved: a request that read the attempt before another one's job finished comes here after the
   * save, and must neither start a job nor put a saved attempt back to « generating ». The read is
   * in the same transaction as the write, so it sees what the job saved, and the write is undone.
   * Returns false when it was already saved. `free` narrows which attempts may be taken. */
  const hold = async (free: object, data: { leaseToken: string }) => {
    const alreadySaved = new Error("already saved");
    try {
      await db.$transaction(async (tx) => {
        const taken = await tx.scheduledActivityAttempt.updateMany({
          where: { id: attempt.id, ...free },
          data: { ...data, leaseUntil: new Date(Date.now() + ATTEMPT_LEASE_MS), status: "generating", error: null },
        });
        if (!taken.count) throw new Error("Cette pratique est déjà en préparation. Reprenez-la dans quelques instants.");
        const row = await tx.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
        if (readExercise(row).status === "readable") throw alreadySaved;
      });
    } catch (error) {
      if (error === alreadySaved) return false;
      throw error;
    }
    return true;
  };
  const claim = () => hold({ OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }] }, { leaseToken: randomUUID() });
  const latest = await db.generationJob.findFirst({ where: { owner }, orderBy: { createdAt: "desc" } });
  let jobId = latest?.id;
  if (latest && ACTIVE_JOB.includes(latest.status)) {
    // A second request, or a resume after a pause or a restart, follows the job already there.
    if (!(await hold({}, { leaseToken: attempt.leaseToken ?? randomUUID() }))) return;
    if (["paused", "pausing"].includes(latest.status)) await changeGenerationJob("resume", latest.id);
  } else if (latest && latest.status !== "completed" && !(await failedOnItsResult(latest.id))) {
    if (!(await claim())) return;
    await changeGenerationJob("retry", latest.id);
  } else {
    if (!(await claim())) return;
    const input = activityJobInput(activity, requestId, gathered, await savedLearnerAddress());
    // What people say comes first, in one request; without it the recipe writes everything, as before.
    const script = activity.skill === "speaking" && provider === "codex-cli" ? await speakingScriptOf(input as SpeakingInput) : null;
    jobId = await enqueueGenerationJob({
      owner,
      recipe: activity.skill,
      provider,
      input: script ? { ...input, script } : input,
      deadlineMs: JOB_DEADLINE_MS,
      background: requestId.startsWith("prep-"),
    });
  }
  updateActivityPreparation(requestId, { stage: "content", attemptId: attempt.id });
  const row = await followJob(jobId!, requestId);
  if (row.status === "completed") {
    updateActivityPreparation(requestId, { stage: "ready" });
    return;
  }
  const stopped = row.status === "stopped";
  const fallback = stopped ? STOPPED_MESSAGE : (publicError(readTelemetry(row.telemetryJson))?.message ?? GENERIC_MESSAGE);
  await failGeneratingAttempt(attempt.id, fallback);
  const saved = await db.scheduledActivityAttempt.findUnique({ where: { id: attempt.id }, select: { error: true } });
  const message = saved?.error || fallback;
  updateActivityPreparation(requestId, { stage: "failed", error: message });
  throw stopped ? abortError() : new Error(message);
}
