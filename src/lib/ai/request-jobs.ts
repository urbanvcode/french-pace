// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { savedWordContextResult, type WordContextResult } from "@/lib/word-context-result";
import { displayedQueueLabel } from "./features";
import { retryDbWrite } from "../generation/runner/db-retry";
import { changeGenerationJob, readTelemetry, type JobTelemetry } from "../generation/runner/jobs";
import { stepsOfTrail, type JobStep, type StepTrail } from "../job-steps";
import { subjectOfJob, type ActivityWork, type JobSubject } from "../job-subject";
import type { SkillId } from "../skill-appearance";

/**
 * Chunk Q.1: one AI request is one `GenerationJob` with one part. The job's telemetry holds
 * the request, its name in the bar and its reply. The part's `timingsJson` holds the saved
 * provider replies, which is why a retry or a resume pays for nothing twice.
 *
 * `ai-request` jobs run on the request worker. `ai-direct` jobs run in their caller's own
 * stack (`runAIJob`, a call outside any route), so no worker may claim them. A retry or a
 * resume with no caller left turns one into `ai-request`.
 */
export const REQUEST_RECIPE = "ai-request";
export const DIRECT_RECIPE = "ai-direct";
export const REQUEST_RECIPES = [REQUEST_RECIPE, DIRECT_RECIPE];
export const REQUEST_PART = "request";
const OWNERLESS = "ai-request";
/** The old queue had no deadline. A day is far past any real request, and frees a slot a hung one holds. */
export const REQUEST_BUDGET_MS = 24 * 60 * 60_000;
/** Long enough for a stopped call to end and save its reply. */
export const EARLIER_RUN_WAIT_MS = 5_000;

export type RequestSeed = {
  path: string;
  method: string;
  body: string;
  contentType: string;
  owner?: string;
};
export type RequestAttempt = { at: string; status: string; error?: string; responseStatus?: number };
export type RequestMeta = {
  label: string;
  provider?: string;
  startedAt?: number;
  response?: string;
  responseStatus?: number;
  finishedAt?: string;
  /** When this try first reached a worker. `startedAt` moves with each call, so can't time a job. */
  runStartedAt?: number;
  /** The name it was started with. `label` carries the latest stage once one is reported. */
  title?: string;
  steps?: StepTrail;
  model?: string;
  reasoning?: string;
  href?: string;
  /** The activity it serves, so the lists show one named line per activity, not its hidden steps. */
  activity?: { skill: SkillId; work: ActivityWork };
  /** Earlier failed or stopped attempts, kept when a job is retried. */
  attempts?: RequestAttempt[];
  /** What the job was before « Effacer » hid it. */
  clearedFrom?: string;
  clearedAt?: string;
  /** Finds an identical request that is still running. */
  reference?: string;
};
type RequestTelemetry = JobTelemetry & RequestMeta & { input?: RequestSeed };
type JobRow = { id: string; status: string; telemetryJson: string; createdAt: Date; recipe: string };

export type RequestAction = "stop" | "pause" | "resume" | "delete" | "retry";
const ACTIVE = ["queued", "processing", "paused", "pausing"];
const ENDED = ["completed", "failed", "stopped", "deleted"];

/** Job ids carry this prefix; old queue rows never do. */
export const isRequestJob = (id: string) => id.startsWith("job-");
export const requestTelemetry = (row: { telemetryJson: string }) =>
  readTelemetry(row.telemetryJson) as RequestTelemetry;
export const requestSeed = (row: { telemetryJson: string }) =>
  requestTelemetry(row).input ?? { path: "", method: "DIRECT", body: "{}", contentType: "application/json" };

/** One line of the list: a job, or a row from before Q.1. */
export type AIQueueJob = {
  id: string;
  label: string;
  status: string;
  createdAt: string;
  owner?: string;
  provider?: string;
  startedAt?: number;
  /** For the time so far: when this try reached a worker, and when it ended. */
  runStartedAt?: number;
  endedAt?: string;
  steps?: JobStep[];
  queueRank?: number | null;
  responseStatus?: number;
  error?: string;
  model?: string;
  reasoning?: string;
  href?: string;
  attempts?: RequestAttempt[];
  contextResult?: WordContextResult;
  /** What it is about, for its icon. */
  subject?: JobSubject;
  activity?: RequestMeta["activity"];
  /** A row from before Q.1. It can be read and cleared, but nothing can run it again. */
  archived?: boolean;
};
/** Only what the app reads, not the request's text or its reply. */
export function requestJobView(row: { id: string; status: string; createdAt: Date; updatedAt?: Date; telemetryJson: string; queueRank?: number | null }): AIQueueJob {
  const telemetry = requestTelemetry(row);
  const seed = requestSeed(row);
  const contextResult = row.status === "completed" ? savedWordContextResult(seed.path, seed.body, telemetry.response) : undefined;
  const steps = stepsOfTrail(telemetry.steps, row.status);
  return {
    label: displayedQueueLabel(telemetry.title ?? telemetry.label),
    provider: telemetry.provider,
    model: telemetry.model,
    reasoning: telemetry.reasoning,
    startedAt: telemetry.startedAt,
    runStartedAt: telemetry.runStartedAt,
    queueRank: row.queueRank ?? null,
    ...(ENDED.includes(row.status) && row.updatedAt ? { endedAt: telemetry.finishedAt ?? row.updatedAt.toISOString() } : {}),
    ...(steps.length ? { steps } : {}),
    responseStatus: telemetry.responseStatus,
    attempts: telemetry.attempts,
    error: telemetry.error?.message,
    // Context explanations open in place, not on the vocabulary page.
    href: seed.path === "/api/vocabulary/context" ? undefined : telemetry.href,
    contextResult,
    subject: telemetry.activity?.skill ?? subjectOfJob({ path: seed.path, feature: featureOf(seed) }),
    ...(telemetry.activity ? { activity: telemetry.activity } : {}),
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    owner: seed.owner,
  };
}

/** A call with no route behind it names its feature in its own seed. */
const featureOf = (seed: RequestSeed) => {
  if (seed.path) return undefined;
  try {
    const feature = JSON.parse(seed.body).feature;
    return typeof feature === "string" ? feature : undefined;
  } catch {
    return undefined;
  }
};

const providerOf = (seed: RequestSeed) => {
  try {
    const provider = JSON.parse(seed.body).provider;
    return typeof provider === "string" ? provider : undefined;
  } catch {
    return undefined;
  }
};

export const newRequestJobId = () => `job-${randomUUID()}`;

export async function createRequestJob(
  seed: RequestSeed,
  label: string,
  options: {
    reference?: string;
    direct?: boolean;
    background?: boolean;
    /** Chosen ahead, so whatever the job needs can be in place before a worker can see it. */
    id?: string;
    /** A worker may claim a queued job the moment it exists, so one that must not run starts as this. */
    status?: "paused" | "stopped";
  },
) {
  const id = options.id ?? newRequestJobId();
  const provider = providerOf(seed);
  const telemetry: RequestTelemetry = {
    input: seed,
    budgetMs: REQUEST_BUDGET_MS,
    label,
    provider,
    // A direct job has no worker to say when it started: it starts here.
    ...(options.direct ? { runStartedAt: Date.now() } : {}),
    ...(options.reference ? { reference: options.reference } : {}),
    ...(options.background ? { background: true } : {}),
  };
  await db.generationJob.create({
    data: {
      id,
      owner: seed.owner ?? OWNERLESS,
      recipe: options.direct ? DIRECT_RECIPE : REQUEST_RECIPE,
      provider: provider ?? "none",
      status: options.direct ? "processing" : (options.status ?? "queued"),
      deadlineAt: new Date(Date.now() + REQUEST_BUDGET_MS),
      telemetryJson: JSON.stringify(telemetry),
      parts: { create: { key: REQUEST_PART, inputHash: "", status: options.direct ? "running" : "pending" } },
    },
  });
  return id;
}

/** An identical request still in hand, so a second caller joins it. */
export async function activeRequestJob(reference: string) {
  const rows = await db.generationJob.findMany({
    where: { recipe: REQUEST_RECIPE, status: { in: ACTIVE } },
    select: { id: true, telemetryJson: true },
  });
  return rows.find((row) => requestTelemetry(row).reference === reference)?.id;
}

/** Heartbeats write the telemetry only for time spent waiting for a turn, which these jobs
 * don't report, so nothing overwrites this. */
export function patchRequestJob(id: string, patch: Partial<RequestMeta>, leaseToken?: string) {
  return retryDbWrite(() =>
    db.$transaction(
      async (tx) => {
        // Takes SQLite's write lock before reading and merging the JSON. With a token, this
        // is also the fence: a run that lost the job writes nothing.
        const locked = await tx.generationJob.updateMany({
          where: { id, ...(leaseToken ? { leaseToken } : {}) },
          data: { updatedAt: new Date() },
        });
        if (!locked.count) return false;
        const row = await tx.generationJob.findUniqueOrThrow({ where: { id } });
        await tx.generationJob.update({
          where: { id },
          data: { telemetryJson: JSON.stringify({ ...readTelemetry(row.telemetryJson), ...patch }) },
        });
        return true;
      },
      { maxWait: 15_000, timeout: 30_000 },
    ),
  );
}

/** The last check before a paid call: this run still holds the job, and in one write, so
 * nothing can take it between the check and the answer. A job with no worker has no token. */
export async function mayStartRequestCall(id: string, leaseToken?: string) {
  const { count } = await retryDbWrite(() =>
    db.generationJob.updateMany({
      // "paused": a parallel call of this run set it, and this one is already past its check.
      where: { id, status: { in: ["processing", "pausing", "paused"] }, ...(leaseToken ? { leaseToken } : {}) },
      data: { updatedAt: new Date() },
    }),
  );
  return count > 0;
}

/** Ends a job that ran in its caller's stack. A Stop that got there first stays. */
export async function settleDirectJob(
  id: string,
  outcome: { status: "completed"; patch: Partial<RequestMeta> } | { status: "failed"; message: string; patch?: Partial<RequestMeta> },
) {
  // No worker or lease stands behind this job, so nothing else would ever end it.
  await retryDbWrite(() => db.$transaction(
    async (tx) => {
      const row = await tx.generationJob.findUnique({ where: { id } });
      if (!row) return;
      const error = outcome.status === "failed" ? { code: "request_failed", message: outcome.message } : undefined;
      const changed = await tx.generationJob.updateMany({
        where: { id, status: { notIn: ["stopped", "deleted"] } },
        data: {
          status: outcome.status,
          telemetryJson: JSON.stringify({ ...readTelemetry(row.telemetryJson), ...outcome.patch, ...(error ? { error } : {}) }),
        },
      });
      if (changed.count)
        await tx.generationPart.updateMany({ where: { jobId: id, key: REQUEST_PART }, data: { status: outcome.status } });
    },
    { maxWait: 15_000, timeout: 30_000 },
  ));
}

/** A provider can't survive a server restart. Replies stay saved for an explicit retry. */
/** What a request the server died under says in the queue and the bell (14.2c, a real crash). */
export const INTERRUPTED_REQUEST_ERROR = {
  code: "interrupted",
  message: "Le serveur a interrompu la demande. Reprenez pour continuer depuis la dernière étape enregistrée.",
};

export async function failInterruptedRequestJobs(running: string[]) {
  const where = { recipe: { in: REQUEST_RECIPES }, id: { notIn: running }, status: { in: ["processing", "pausing"] } };
  const dead = await db.generationJob.findMany({ where, select: { id: true, telemetryJson: true } });
  for (const job of dead) {
    const telemetry = readTelemetry(job.telemetryJson) as RequestTelemetry;
    // Before 14.2c only the status changed: the queue row had no reason, its part stayed
    // "running", and the activity it was preparing kept spinning until that attempt's own
    // 15-minute lease ran out.
    const failed = await db.generationJob.updateMany({
      where: { ...where, id: job.id },
      data: {
        status: "failed",
        leaseToken: null,
        leaseUntil: null,
        telemetryJson: JSON.stringify({ ...telemetry, error: INTERRUPTED_REQUEST_ERROR, finishedAt: new Date().toISOString() }),
      },
    });
    if (!failed.count) continue;
    await db.generationPart.updateMany({ where: { jobId: job.id, status: "running" }, data: { status: "failed" } });
    await releaseInterruptedAttempt(telemetry.input);
  }
}

/** The activity attempt a dead `/api/scheduled-activities` request held is let go at once, so its
 * page offers « Réessayer » now. Nothing it saved is touched: the attempt only reads as abandoned. */
async function releaseInterruptedAttempt(seed: RequestSeed | undefined) {
  if (seed?.path !== "/api/scheduled-activities") return;
  let requestId: unknown;
  try {
    requestId = (JSON.parse(seed.body) as { requestId?: unknown }).requestId;
  } catch {
    return;
  }
  if (typeof requestId !== "string" || !requestId) return;
  await db.scheduledActivityAttempt.updateMany({
    where: { requestId, status: { in: ["generating", "evaluating"] } },
    data: { leaseToken: null, leaseUntil: null },
  });
}

// ---- Saved provider replies ------------------------------------------------------------

export type RequestCheckpoint = { id: string; hash: string; slot: number; output: string; group: number | null; at: number };
const checkpointsOf = (timingsJson: string | undefined) =>
  (JSON.parse(timingsJson || "{}") as { checkpoints?: RequestCheckpoint[] }).checkpoints ?? [];

export async function requestCheckpoints(id: string) {
  const part = await db.generationPart.findUnique({ where: { jobId_key: { jobId: id, key: REQUEST_PART } } });
  return checkpointsOf(part?.timingsJson);
}

/** No check on the job's state: the reply was paid for, so it is kept even if the job was stopped. */
export async function saveRequestCheckpoint(jobId: string, checkpoint: Omit<RequestCheckpoint, "at">) {
  const where = { jobId_key: { jobId, key: REQUEST_PART } };
  await retryDbWrite(() => db.$transaction(
    async (tx) => {
      const locked = await tx.generationPart.updateMany({ where: { jobId, key: REQUEST_PART }, data: { updatedAt: new Date() } });
      if (!locked.count) return;
      const part = await tx.generationPart.findUniqueOrThrow({ where });
      const timings = JSON.parse(part.timingsJson || "{}") as { checkpoints?: RequestCheckpoint[] };
      if (timings.checkpoints?.some((saved) => saved.id === checkpoint.id)) return;
      (timings.checkpoints ??= []).push({ ...checkpoint, at: Date.now() });
      await tx.generationPart.update({ where, data: { timingsJson: JSON.stringify(timings) } });
    },
    { maxWait: 15_000, timeout: 30_000 },
  ));
}

/** Whether retrying would only replay the block the checks already rejected. */
export function retryNeedsFreshBlock(seed: { path?: string; body?: string }, status: string, error: string | undefined) {
  if (status !== "failed") return false;
  const path = seed.path ?? "";
  // "tentatives" is the wording of activity failures saved before 1.7.11+3.
  if (path === "/api/scheduled-activities" && /après (?:trois|\d+) (?:essais|tentatives)/u.test(error || "")) {
    try {
      return JSON.parse(seed.body ?? "{}").action === "generate";
    } catch {
      return false;
    }
  }
  if (path === "/api/practice" && /après (?:trois|\d+) essais/u.test(error || "")) {
    try {
      return JSON.parse(seed.body ?? "{}").action === "startRevision";
    } catch {
      return false;
    }
  }
  return path.startsWith("/api/grammar-lab/studio/") && /après (?:trois|\d+) essais|Relecture Studio/u.test(error || "");
}

/** The rejected block would replay identically; accepted stages before it resume. */
async function discardRejectedCheckpoints(jobId: string) {
  const where = { jobId_key: { jobId, key: REQUEST_PART } };
  const part = await db.generationPart.findUnique({ where });
  if (!part) return;
  const timings = JSON.parse(part.timingsJson || "{}") as { checkpoints?: RequestCheckpoint[] };
  const groups = (timings.checkpoints ?? []).map((saved) => saved.group).filter((group): group is number => group !== null);
  const start = groups.length ? Math.max(...groups) : -Infinity;
  timings.checkpoints = (timings.checkpoints ?? []).filter((saved) => saved.slot < start);
  await db.generationPart.update({ where, data: { timingsJson: JSON.stringify(timings) } });
}

// ---- Stop, pause, resume, retry and clear ---------------------------------------------

/** The one place these actions change a request job. `live` is what only this process knows:
 * whether the job's code is running here, and how to stop it. */
export async function changeRequestJobs(
  action: RequestAction,
  id: string | undefined,
  live: { isRunning(id: string): boolean; abort(id: string): void; forgetHandler(id: string): void },
) {
  const rows: JobRow[] = await db.generationJob.findMany({
    where: { recipe: { in: REQUEST_RECIPES }, ...(id ? { id } : { status: { not: "deleted" } }) },
  });
  for (const row of rows) {
    if (action === "delete") await clearJob(row, live);
    else if (action === "stop" && !ENDED.includes(row.status)) {
      await changeGenerationJob("stop", row.id);
      live.abort(row.id);
    } else if (action === "pause" && ["queued", "processing"].includes(row.status))
      await changeGenerationJob("pause", row.id);
    else if (action === "resume" && ["paused", "pausing"].includes(row.status)) await resumeJob(row, live);
    else if (action === "retry" && ["failed", "stopped"].includes(row.status)) await retryJob(row, live);
  }
}

async function clearJob(row: JobRow, live: { abort(id: string): void }) {
  if (row.status === "deleted") return;
  if (!ENDED.includes(row.status)) await changeGenerationJob("stop", row.id);
  await patchRequestJob(row.id, { clearedFrom: row.status, clearedAt: new Date().toISOString() });
  await db.generationJob.updateMany({ where: { id: row.id }, data: { status: "deleted", leaseToken: null, leaseUntil: null } });
  live.abort(row.id);
}

async function resumeJob(row: JobRow, live: { isRunning(id: string): boolean }) {
  // Held inside its own code, which just carries on, and keeps its lease meanwhile.
  if (live.isRunning(row.id)) {
    await db.generationJob.updateMany({
      where: { id: row.id, status: { in: ["paused", "pausing"] } },
      data: { status: "processing" },
    });
    return;
  }
  // Nothing is running it, so a worker has to pick it up.
  await db.generationJob.updateMany({ where: { id: row.id, recipe: DIRECT_RECIPE }, data: { recipe: REQUEST_RECIPE } });
  await changeGenerationJob("resume", row.id);
}

async function retryJob(row: JobRow, live: { forgetHandler(id: string): void }) {
  const telemetry = requestTelemetry(row);
  const error = telemetry.error?.message;
  if (retryNeedsFreshBlock(requestSeed(row), row.status, error)) await discardRejectedCheckpoints(row.id);
  // Reload the route on retry instead of retaining an obsolete development handler.
  live.forgetHandler(row.id);
  // The usage and errors report reads this history, so a retry adds to it.
  await patchRequestJob(row.id, {
    attempts: [
      ...(telemetry.attempts ?? []),
      {
        at: telemetry.finishedAt ?? new Date().toISOString(),
        status: row.status,
        ...(error ? { error } : {}),
        ...(telemetry.responseStatus ? { responseStatus: telemetry.responseStatus } : {}),
      },
    ],
    response: undefined,
    responseStatus: undefined,
    finishedAt: undefined,
    href: undefined,
    // A new try: its time and its steps start again.
    runStartedAt: undefined,
    steps: undefined,
  });
  await db.generationJob.updateMany({ where: { id: row.id, recipe: DIRECT_RECIPE }, data: { recipe: REQUEST_RECIPE } });
  await changeGenerationJob("retry", row.id);
}
