// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { retryDbWrite } from "./db-retry";

/** How long a lease lasts without a heartbeat. A crashed worker's job waits this long. */
export const LEASE_MS = 30_000;
/** Three chances to renew before a lease runs out, so one slow write doesn't lose it. */
export const HEARTBEAT_MS = 10_000;
export const POLL_MS = 2_000;
export const DEFAULT_JOB_DEADLINE_MS = 20 * 60_000;
/** Waiting for a turn doesn't use the deadline. This caps it, in total over a job's runs. */
export const MAX_TURN_WAIT_MS = 30 * 60_000;
/** Runs may die this many times before the job fails instead of being taken over again. */
export const MAX_JOB_RESTARTS = 3;
/** A queued job whose recipe is still unregistered after this long is failed. */
export const UNKNOWN_RECIPE_MS = 24 * 60 * 60_000;
/** setTimeout fires at once above this. */
export const MAX_TIMER_MS = 2 ** 31 - 1;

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
  | "wait-limit"
  | "shutdown";

/** Control flow, not a failure. Recipe code that catches errors must rethrow these. */
export class RunnerInterrupt extends Error {
  constructor(readonly kind: RunnerInterruptKind) {
    super(`Generation job interrupted: ${kind}`);
    this.name = "RunnerInterrupt";
  }
}

export type JobError = { code: string; message: string };
export type JobTelemetry = {
  input?: unknown;
  budgetMs?: number;
  restarts?: number;
  /** Time spent only waiting for a turn, counted against `MAX_TURN_WAIT_MS`. */
  waitedMs?: number;
  error?: JobError;
  /** Nobody is waiting for this job, so learner calls go first. */
  background?: boolean;
};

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
  background?: boolean;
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
      // A queued job's deadline is a placeholder: the budget starts when it's claimed.
      // Retries and resumes replay from this, since the table has no input column.
      telemetryJson: JSON.stringify({
        input: job.input,
        budgetMs,
        ...(job.background ? { background: true } : {}),
      }),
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
    let data: { status: string; deadlineAt?: Date; leaseToken?: null; leaseUntil?: null; telemetryJson?: string; queueRank?: null } | null = null;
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
      const { error: _error, restarts: _restarts, waitedMs: _waitedMs, ...telemetry } = readTelemetry(row.telemetryJson);
      data = { status: "queued", deadlineAt: fresh, ...clearedLease, telemetryJson: JSON.stringify(telemetry), queueRank: null };
    }
    if (!data) continue;
    const change = data;
    let stoppedController: AbortController | undefined;
    await db.$transaction(async (tx) => {
      const changed = await tx.generationJob.updateMany({
        // Stop applies to whichever active state exists at the write, including
        // a queued job claimed since the read. Terminal states stay untouched.
        where: {
          id: row.id,
          status: action === "stop" ? { in: ["queued", "processing", "pausing", "paused"] } : row.status,
        },
        data: change,
      });
      if (!changed.count) return;
      if (action === "stop") {
        // Capture this run before commit: a concurrent Retry after commit can
        // register a new controller, which this Stop must never abort.
        stoppedController = runtime.controllers.get(row.id);
        await tx.generationPart.updateMany({
          where: { jobId: row.id, status: "running" },
          data: { status: "pending" },
        });
      }
      // Finished parts keep their output; everything else runs again.
      if (action === "retry")
        await tx.generationPart.updateMany({
          where: { jobId: row.id, status: { in: ["failed", "running"] } },
          data: { status: "pending", defectsJson: "[]" },
        });
    });
    stoppedController?.abort(new RunnerInterrupt("stopped"));
  }
}

/** Left processing by a worker that let go or whose lease ran out. */
const orphaned = (now: Date) => ({
  status: "processing",
  OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
});
/** Waiting in the queue doesn't use the budget, so only a run already under way can be late. */
const claimable = (now: Date) => ({
  OR: [{ status: "queued" }, { ...orphaned(now), deadlineAt: { gt: now } }],
});

/** The limit came down while a claim was on its way: the claim is undone. A pause needs no such
 * check, as a job claimed during one gives itself back when its run starts. */
class NoRoomForClaim extends Error {}

/** The order queued jobs are claimed in: moved ones first, then by age. */
const QUEUE_ORDER = [{ queueRank: { sort: "asc" as const, nulls: "last" as const } }, { createdAt: "asc" as const }];

/** Only a queued job can move: a running one is never interrupted. */
export class JobNotQueued extends Error {}

/**
 * « Lancer ensuite » or « Monter d’une place ». Among queued jobs of the same recipe and owner, so
 * next means next in its own pool, and it holds no job back in another. Nothing else about a job
 * changes: not its lease, its deadline or its age. Every job ahead of it gets a rank too, or an
 * unranked one would fall behind it for good.
 */
export async function moveQueuedJob(id: string, how: "next" | "up") {
  await retryDbWrite(() =>
    db.$transaction(
      async (tx) => {
        // A write first: it takes the lock, so what's read next can't change before this commits.
        const locked = await tx.generationJob.updateMany({ where: { id, status: "queued" }, data: { updatedAt: new Date() } });
        if (!locked.count) throw new JobNotQueued();
        const { recipe, owner } = await tx.generationJob.findUniqueOrThrow({ where: { id } });
        const pool = await tx.generationJob.findMany({ where: { recipe, owner, status: "queued" }, orderBy: QUEUE_ORDER, select: { id: true } });
        const order = movedOrder(pool.map((row) => row.id), id, how);
        const lastMoved = pool.findIndex((row) => row.id === id);
        for (const [rank, jobId] of order.slice(0, lastMoved + 1).entries())
          await tx.generationJob.updateMany({ where: { id: jobId, status: "queued" }, data: { queueRank: rank + 1 } });
      },
      { maxWait: 15_000, timeout: 30_000 },
    ),
  );
}

/** The new order of a list when one of it moves first, or up one place. */
export function movedOrder(ids: string[], id: string, how: "next" | "up") {
  const at = ids.indexOf(id);
  if (at <= 0) return ids;
  const to = how === "next" ? 0 : at - 1;
  const rest = ids.filter((other) => other !== id);
  return [...rest.slice(0, to), id, ...rest.slice(to)];
}

/** One conditional UPDATE, so of two workers racing for a job only one sees a count of 1. */
export async function claimNextJob(
  recipes: string[],
  token: string,
  leaseMs = LEASE_MS,
  /** Jobs the caller is already running, which it must never claim again. */
  excludeIds: string[] = [],
  /** Off for work that must not rerun by itself: only a queued job can be claimed. */
  {
    takeOver = true,
    running,
  }: {
    takeOver?: boolean;
    /** How many jobs the caller is running. With it, the claim only holds if the shared limit, read
     * after this write has the database's lock, still has room for one more. */
    running?: number;
  } = {},
) {
  const now = new Date();
  const pick = { select: { id: true, status: true, leaseUntil: true, telemetryJson: true }, take: 10 };
  const mine = { recipe: { in: recipes }, id: { notIn: excludeIds } };
  // A job left by a dead worker goes ahead of any order, so moving others can't starve it.
  const orphans = takeOver
    ? await db.generationJob.findMany({ where: { ...mine, ...orphaned(now), deadlineAt: { gt: now } }, orderBy: { createdAt: "asc" }, ...pick })
    : [];
  const queued = await db.generationJob.findMany({ where: { ...mine, status: "queued" }, orderBy: QUEUE_ORDER, ...pick });
  const candidates = [...orphans, ...queued];
  for (const { id, status, leaseUntil, telemetryJson } of candidates) {
    const telemetry = readTelemetry(telemetryJson);
    // An expired lease means the last run died. Letting go on shutdown doesn't count.
    const died = status === "processing" && leaseUntil !== null;
    const restarts = (telemetry.restarts ?? 0) + (died ? 1 : 0);
    if (restarts > MAX_JOB_RESTARTS) {
      await failJobWhere(id, { status, ...claimable(now) }, tooManyRestartsError);
      continue;
    }
    const claimData = {
      where: { id, status, ...claimable(now) },
      data: {
        status: "processing",
        leaseToken: token,
        leaseUntil: new Date(now.getTime() + leaseMs),
        ...(status === "queued" ? { deadlineAt: new Date(now.getTime() + budgetOf(telemetryJson)) } : {}),
        ...(died ? { telemetryJson: JSON.stringify({ ...telemetry, restarts }) } : {}),
      },
    };
    let claim: { count: number };
    try {
      claim =
        running === undefined
          ? await db.generationJob.updateMany(claimData)
          : await db.$transaction(
              async (tx) => {
                const taken = await tx.generationJob.updateMany(claimData);
                if (!taken.count) return taken;
                // The caller read the limit before this write waited for the lock, and it may have
                // come down since. Read here, nothing can change it before this commits.
                const limit = readSharedSettings(await tx.practiceSession.findUnique({ where: { id: QUEUE_SETTINGS_ID } }));
                if (running >= limit.maxConcurrent) throw new NoRoomForClaim();
                return taken;
              },
              { maxWait: 15_000, timeout: 30_000 },
            );
    } catch (error) {
      if (error instanceof NoRoomForClaim) return null;
      throw error;
    }
    if (!claim.count) continue;
    // It's claimed now, so an error here would leave it held with nothing running it.
    return retryDbWrite(async () => {
      // Parts a crashed worker left running have no owner now.
      await db.generationPart.updateMany({
        where: { jobId: id, status: "running" },
        data: { status: "pending" },
      });
      return db.generationJob.findUniqueOrThrow({ where: { id } });
    });
  }
  return null;
}

/** Tidy up after dead workers: an unfinished pause, and jobs past their deadline. A worker
 * with `unknownRecipes` off leaves other workers' jobs alone. */
export async function sweepJobs(
  recipes: string[],
  {
    unknownRecipes = true,
    failOrphans,
  }: {
    unknownRecipes?: boolean;
    /** For a worker that doesn't take jobs over. Lists the jobs it is running: any other
     * job left processing has lost its run, and nothing else would ever end it. */
    failOrphans?: string[];
  } = {},
) {
  const now = new Date();
  await db.generationJob.updateMany({
    where: {
      recipe: { in: recipes },
      status: "pausing",
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: { status: "paused", ...clearedLease },
  });
  const late = { deadlineAt: { lte: now }, ...orphaned(now) };
  const expired = await db.generationJob.findMany({
    where: { recipe: { in: recipes }, ...late },
    select: { id: true },
  });
  for (const { id } of expired) await failJobWhere(id, late, deadlineError);
  if (failOrphans) {
    const lost = { recipe: { in: recipes }, id: { notIn: failOrphans }, ...orphaned(now) };
    const orphans = await db.generationJob.findMany({ where: lost, select: { id: true } });
    for (const { id } of orphans) await failJobWhere(id, lost, leaseLostError);
  }
  if (!unknownRecipes) return;
  const abandoned = {
    recipe: { notIn: recipes },
    updatedAt: { lt: new Date(now.getTime() - UNKNOWN_RECIPE_MS) },
    ...claimable(now),
  };
  const unknown = await db.generationJob.findMany({ where: abandoned, select: { id: true } });
  for (const { id } of unknown) await failJobWhere(id, abandoned, unknownRecipeError);
}

export const leaseLostError: JobError = {
  code: "lease_lost",
  message: "La génération s’est interrompue. Réessayez : les réponses déjà reçues sont conservées.",
};
export const deadlineError: JobError = { code: "deadline", message: "Délai de génération dépassé." };
export const waitLimitError: JobError = {
  code: "turn_wait_limit",
  message: "Le service d’IA est resté occupé trop longtemps. Vous pouvez réessayer : le travail déjà fait est conservé.",
};
const tooManyRestartsError: JobError = {
  code: "too_many_restarts",
  message: "La génération s'est interrompue trop de fois.",
};
const unknownRecipeError: JobError = { code: "unknown_recipe", message: "Recette de génération introuvable." };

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

/** "paused" with a token is a request job waiting inside its own code, which still holds the
 * job. A paused engine job has let go of its token, so this changes nothing for those. */
const held = (id: string, token: string) => ({ id, leaseToken: token, status: { in: [...ACTIVE, "paused"] } });

/** False once the worker no longer owns the job: stopped, or taken over. `waited` saves a
 * deadline moved by time spent waiting for a turn, and that total, so a takeover keeps both. */
export async function renewLease(
  id: string,
  token: string,
  leaseMs: number,
  waited?: { deadlineAt: Date; telemetryJson: string },
) {
  const renewed = await db.generationJob.updateMany({
    where: held(id, token),
    data: { leaseUntil: new Date(Date.now() + leaseMs), ...waited },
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

export async function sharedQueueSettings() {
  return readSharedSettings(await db.practiceSession.findUnique({ where: { id: QUEUE_SETTINGS_ID } }));
}
function readSharedSettings(row: { metaJson: string | null } | null) {
  const saved = JSON.parse(row?.metaJson || "{}") as { paused?: boolean; maxConcurrent?: number };
  return {
    paused: !!saved.paused,
    maxConcurrent: Number.isSafeInteger(saved.maxConcurrent) && saved.maxConcurrent! >= 1 ? saved.maxConcurrent! : 3,
  };
}
