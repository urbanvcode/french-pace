import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

/** How long a lease lasts without a heartbeat. A crashed worker's job waits this long. */
export const LEASE_MS = 30_000;
/** Three chances to renew before a lease runs out, so one slow write doesn't lose it. */
export const HEARTBEAT_MS = 10_000;
export const POLL_MS = 2_000;
export const DEFAULT_JOB_DEADLINE_MS = 20 * 60_000;

const ACTIVE = ["processing", "pausing"];
/** Same row and default as the queue's settings, so both obey one pause and one limit.
 * Read here because importing the queue would load the whole AI client at boot. */
const QUEUE_SETTINGS_ID = "ai-queue-settings";

export type RunnerInterruptKind =
  | "paused"
  | "held"
  | "stopped"
  | "lease-lost"
  | "deadline"
  | "shutdown";

/** Control flow, not a failure. Recipe code that catches errors must rethrow these. */
export class RunnerInterrupt extends Error {
  constructor(readonly kind: RunnerInterruptKind) {
    super(`Generation job interrupted: ${kind}`);
    this.name = "RunnerInterrupt";
  }
}

export type JobError = { code: string; message: string };
export type JobTelemetry = { input?: unknown; budgetMs?: number; error?: JobError };

export const readTelemetry = (json: string): JobTelemetry => JSON.parse(json || "{}");
const budgetOf = (json: string) => readTelemetry(json).budgetMs ?? DEFAULT_JOB_DEADLINE_MS;
const clearedLease = { leaseToken: null, leaseUntil: null };

type Runtime = {
  /** Lets stop reach a running part at once; other processes rely on the heartbeat. */
  controllers: Map<string, AbortController>;
};
const globalRunner = globalThis as typeof globalThis & { frenchprepJobControllers?: Runtime };
const runtime = (globalRunner.frenchprepJobControllers ??= { controllers: new Map() });
export const jobControllers = runtime.controllers;

export async function enqueueGenerationJob(job: {
  owner: string;
  recipe: string;
  provider: string;
  version?: number;
  input?: unknown;
  deadlineMs?: number;
}) {
  const budgetMs = job.deadlineMs ?? DEFAULT_JOB_DEADLINE_MS;
  const row = await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: job.owner,
      recipe: job.recipe,
      version: job.version ?? 1,
      provider: job.provider,
      deadlineAt: new Date(Date.now() + budgetMs),
      // Retries and resumes replay from this, since the table has no input column.
      telemetryJson: JSON.stringify({ input: job.input, budgetMs }),
    },
  });
  return row.id;
}

/** Without an id it applies to every job, like the queue. Pausing everything also
 * needs the queue's shared setting, which `changeAIQueue` writes. */
export async function changeGenerationJob(
  action: "stop" | "pause" | "resume" | "retry",
  id?: string,
) {
  const now = new Date();
  const rows = await db.generationJob.findMany({ where: id ? { id } : {} });
  for (const row of rows) {
    const fresh = new Date(now.getTime() + budgetOf(row.telemetryJson));
    let data: { status: string; deadlineAt?: Date; leaseToken?: null; leaseUntil?: null; telemetryJson?: string } | null = null;
    if (action === "stop" && ["queued", "processing", "pausing", "paused"].includes(row.status))
      data = { status: "stopped", ...clearedLease };
    else if (action === "pause" && row.status === "queued") data = { status: "paused" };
    else if (action === "pause" && row.status === "processing") data = { status: "pausing" };
    else if (action === "resume" && row.status === "pausing" && row.leaseUntil && row.leaseUntil > now)
      // Its worker hasn't let go yet, so it simply carries on.
      data = { status: "processing" };
    else if (action === "resume" && ["paused", "pausing"].includes(row.status))
      // Time spent paused doesn't count against the deadline.
      data = { status: "queued", deadlineAt: fresh, ...clearedLease };
    else if (action === "retry" && ["failed", "stopped"].includes(row.status)) {
      const { error: _error, ...telemetry } = readTelemetry(row.telemetryJson);
      data = { status: "queued", deadlineAt: fresh, ...clearedLease, telemetryJson: JSON.stringify(telemetry) };
    }
    if (!data) continue;
    const change = data;
    await db.$transaction(async (tx) => {
      const changed = await tx.generationJob.updateMany({
        where: { id: row.id, status: row.status },
        data: change,
      });
      if (!changed.count) return;
      if (action === "stop")
        await tx.generationPart.updateMany({
          where: { jobId: row.id, status: "running" },
          data: { status: "pending" },
        });
      // Finished parts keep their output; everything else runs again.
      if (action === "retry")
        await tx.generationPart.updateMany({
          where: { jobId: row.id, status: { in: ["failed", "running"] } },
          data: { status: "pending", defectsJson: "[]" },
        });
    });
    if (action === "stop") runtime.controllers.get(row.id)?.abort(new RunnerInterrupt("stopped"));
  }
}

/** Queued, or left processing by a worker whose lease ran out. */
const claimable = (now: Date) => ({
  OR: [
    { status: "queued" },
    { status: "processing", OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
  ],
});

/** One conditional UPDATE, so of two workers racing for a job only one sees a count of 1. */
export async function claimNextJob(
  recipes: string[],
  token: string,
  leaseMs = LEASE_MS,
  /** Jobs the caller is already running, which it must never claim again. */
  excludeIds: string[] = [],
) {
  const now = new Date();
  const candidates = await db.generationJob.findMany({
    where: { recipe: { in: recipes }, id: { notIn: excludeIds }, deadlineAt: { gt: now }, ...claimable(now) },
    orderBy: { createdAt: "asc" },
    select: { id: true },
    take: 10,
  });
  for (const { id } of candidates) {
    const claim = await db.generationJob.updateMany({
      where: { id, deadlineAt: { gt: now }, ...claimable(now) },
      data: { status: "processing", leaseToken: token, leaseUntil: new Date(now.getTime() + leaseMs) },
    });
    if (!claim.count) continue;
    // Parts a crashed worker left running have no owner now.
    await db.generationPart.updateMany({
      where: { jobId: id, status: "running" },
      data: { status: "pending" },
    });
    return db.generationJob.findUniqueOrThrow({ where: { id } });
  }
  return null;
}

/** Tidy up after dead workers: an unfinished pause, and jobs past their deadline. */
export async function sweepJobs(recipes: string[]) {
  const now = new Date();
  await db.generationJob.updateMany({
    where: {
      recipe: { in: recipes },
      status: "pausing",
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: { status: "paused", ...clearedLease },
  });
  const expired = await db.generationJob.findMany({
    where: { recipe: { in: recipes }, deadlineAt: { lte: now }, ...claimable(now) },
    select: { id: true },
  });
  for (const { id } of expired) await failJobWhere(id, claimable(now), deadlineError);
}

export const deadlineError: JobError = { code: "deadline", message: "Délai de génération dépassé." };

async function failJobWhere(id: string, guard: object, error: JobError) {
  await db.$transaction(async (tx) => {
    const row = await tx.generationJob.findFirst({ where: { id, ...guard } });
    if (!row) return;
    const failed = await tx.generationJob.updateMany({
      where: { id, ...guard },
      data: {
        status: "failed",
        ...clearedLease,
        telemetryJson: JSON.stringify({ ...readTelemetry(row.telemetryJson), error }),
      },
    });
    if (!failed.count) return;
    const unfinished = await tx.generationPart.findMany({ where: { jobId: id, status: "running" } });
    for (const part of unfinished)
      await tx.generationPart.update({
        where: { id: part.id },
        data: { status: "failed", defectsJson: partDefects(part.key, error) },
      });
  });
}

export const partDefects = (partKey: string, error: JobError) =>
  JSON.stringify([{ ...error, partKey, severity: "critical", path: "" }]);

const held = (id: string, token: string) => ({ id, leaseToken: token, status: { in: ACTIVE } });

/** False once the worker no longer owns the job: stopped, or taken over. */
export async function renewLease(id: string, token: string, leaseMs: number) {
  const renewed = await db.generationJob.updateMany({
    where: held(id, token),
    data: { leaseUntil: new Date(Date.now() + leaseMs) },
  });
  return renewed.count > 0;
}

export const failJob = (id: string, token: string, error: JobError) =>
  failJobWhere(id, held(id, token), error);

export const completeJob = (id: string, token: string) =>
  db.generationJob.updateMany({ where: held(id, token), data: { status: "completed", ...clearedLease } });

export async function releaseLease(id: string, token: string) {
  await db.generationJob.updateMany({ where: { id, leaseToken: token }, data: clearedLease });
}

/** The pause has taken effect. If a resume got in first, the job is picked up again. */
export async function settlePause(id: string, token: string) {
  const paused = await db.generationJob.updateMany({
    where: { id, leaseToken: token, status: "pausing" },
    data: { status: "paused", ...clearedLease },
  });
  if (!paused.count) await releaseLease(id, token);
}

/** The shared pause is on: put the job back so it starts again when the pause ends. */
export async function holdJob(id: string, token: string) {
  const row = await db.generationJob.findFirst({ where: { id, leaseToken: token, status: "processing" } });
  if (!row) return settlePause(id, token);
  await db.generationJob.updateMany({
    where: { id, leaseToken: token, status: "processing" },
    data: { status: "queued", ...clearedLease, deadlineAt: new Date(Date.now() + budgetOf(row.telemetryJson)) },
  });
}

/** While the shared pause is on, queued jobs aren't using up their deadline. */
export async function holdQueuedDeadlines(recipes: string[]) {
  const rows = await db.generationJob.findMany({ where: { recipe: { in: recipes }, status: "queued" } });
  for (const row of rows)
    await db.generationJob.updateMany({
      where: { id: row.id, status: "queued" },
      data: { deadlineAt: new Date(Date.now() + budgetOf(row.telemetryJson)) },
    });
}

export async function sharedQueueSettings() {
  const row = await db.practiceSession.findUnique({ where: { id: QUEUE_SETTINGS_ID } });
  const saved = JSON.parse(row?.metaJson || "{}") as { paused?: boolean; maxConcurrent?: number };
  return {
    paused: !!saved.paused,
    maxConcurrent: Number.isSafeInteger(saved.maxConcurrent) && saved.maxConcurrent! >= 1 ? saved.maxConcurrent! : 3,
  };
}
