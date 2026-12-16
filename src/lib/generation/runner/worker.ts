// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "@/lib/db";
import type { TurnPhase } from "@/lib/ai/gateway";
import { jobBudget } from "./budget";
import { retryDbWrite } from "./db-retry";
import {
  HEARTBEAT_MS,
  LEASE_MS,
  MAX_TURN_WAIT_MS,
  POLL_MS,
  RunnerInterrupt,
  claimNextJob,
  completeJob,
  deadlineError,
  failJob,
  holdJob,
  jobControllers,
  partDefects,
  readTelemetry,
  releaseLease,
  renewLease,
  settlePause,
  sharedQueueSettings,
  sweepJobs,
  waitLimitError,
  type RunnerInterruptKind,
} from "./jobs";

import {
  invalidateProviderResponses,
  PROVIDER_CALL_WAIT_MS,
  savedHash,
  savedProviderCalls,
  savePartTimings,
  type SavedProviderCall,
} from "./provider-calls";

export class PartFailedError extends Error {
  constructor(readonly partKey: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "PartFailedError";
  }
}

export type GenerationJobContext = {
  jobId: string;
  owner: string;
  provider: string;
  input: unknown;
  /** This run's claim on the job, for writes the runner doesn't make itself. */
  leaseToken: string;
  signal: AbortSignal;
  /** Runs `fire` when this much of the budget is left. Time waiting for a turn doesn't
   * count, so this moves with the deadline. Returns a cancel. */
  beforeDeadline(reserveMs: number, fire: () => void): () => void;
  /** A fresh tracker for one call's turn, to pass to the gateway as `onPhase`. */
  trackTurn(): (phase: TurnPhase) => void;
  /** Nobody is waiting for this job, so learner calls go first. */
  background: boolean;
  /** Throws if the job was stopped or paused, so it doesn't start another paid call. */
  checkControls(): Promise<void>;
  /** Runs one saved step. A part that finished with the same input returns its saved
   * output without running again, so a resumed or retried recipe just replays. The result
   * is always in its saved JSON form, on the first run too, so replays can't differ.
   * `report` stores defects on the part's row when it finishes. `call` is the
   * durable provider-call wrapper used by compiled recipes' complete(). */
  part<T>(
    key: string,
    input: unknown,
    run: (signal: AbortSignal, report: (defects: unknown[]) => void, call: SavedProviderCall) => Promise<T>,
  ): Promise<T>;
  /** Marks a finished part failed, so Retry runs it again. */
  failPart(key: string, defects: unknown[]): Promise<void>;
};
export type GenerationRecipeRun = (context: GenerationJobContext) => Promise<void>;
export type GenerationRecipes = Map<string, GenerationRecipeRun>;

type RunnerState = { recipes: GenerationRecipes; worker: GenerationWorker | null };
const globalRunner = globalThis as typeof globalThis & { frenchprepGenerationRunner?: RunnerState };
const state = (globalRunner.frenchprepGenerationRunner ??= { recipes: new Map(), worker: null });

export function registerGenerationRecipe(name: string, run: GenerationRecipeRun) {
  state.recipes.set(name, run);
}

const toJson = (value: unknown) => JSON.stringify(value ?? null) ?? "null";
/** Lets the job move on when a step ignores its abort signal. Its late result is dropped. */
export function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  work.catch(() => {});
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** The last confirmed renewal asked for its lease at least this many beats ago, so the lease
 * is ending now. A run that waited a beat more would overlap whoever claims the job next. */
export const leaseRunsOut = (unconfirmedBeats: number, leaseMs: number, heartbeatMs: number) =>
  unconfirmedBeats >= Math.ceil(leaseMs / heartbeatMs);

export type GenerationWorker = ReturnType<typeof createGenerationWorker>;

export function createGenerationWorker({
  recipes = state.recipes,
  leaseMs = LEASE_MS,
  heartbeatMs = HEARTBEAT_MS,
  pollMs = POLL_MS,
  renew = renewLease,
  providerCallWaitMs = PROVIDER_CALL_WAIT_MS,
  turnWaitLimitMs = MAX_TURN_WAIT_MS,
  wakeWhenFree = false,
  sweepUnknownRecipes = true,
  takeOver = true,
}: {
  recipes?: GenerationRecipes;
  leaseMs?: number;
  heartbeatMs?: number;
  pollMs?: number;
  /** Test seam: replaces the lease renewal write. */
  renew?: typeof renewLease;
  /** Bounded takeover grace for a provider reservation. Test seam; production uses five seconds. */
  providerCallWaitMs?: number;
  /** Test seam; production uses `MAX_TURN_WAIT_MS`. */
  turnWaitLimitMs?: number;
  /** Checks for the next job as soon as one ends, for work someone is waiting on. */
  wakeWhenFree?: boolean;
  /** Off for a worker that runs only some of the app's recipes. */
  sweepUnknownRecipes?: boolean;
  /** Off for work that must never rerun by itself. A job that lost its run fails and waits
   * for an explicit Retry. Nothing can then claim a job this worker is running, so renewals
   * going unanswered no longer end the run, only a renewal refused by the database. */
  takeOver?: boolean;
} = {}) {
  const running = new Map<string, Promise<void>>();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastError = "";

  async function runJob(
    job: NonNullable<Awaited<ReturnType<typeof claimNextJob>>>,
    token: string,
    recipe: GenerationRecipeRun,
  ) {
    const controller = new AbortController();
    const { signal } = controller;
    const abort = (kind: RunnerInterruptKind) => {
      if (!signal.aborted) controller.abort(new RunnerInterrupt(kind));
      return signal.reason as RunnerInterrupt;
    };
    jobControllers.set(job.id, controller);
    const telemetry = readTelemetry(job.telemetryJson);
    const budget = jobBudget(job.deadlineAt, {
      waitedMs: telemetry.waitedMs ?? 0,
      limitMs: turnWaitLimitMs,
      onLimit: () => abort("wait-limit"),
    });
    budget.beforeDeadline(0, () => abort("deadline"));
    // Renewals that stay unanswered or keep failing until the lease has run out mean another
    // worker may now own the job, so this run stops. Finished parts are kept. This counts beats,
    // not time since the last renewal, and a very late beat doesn't count: the loop wasn't
    // running, so an answer may be sitting unread and nothing was really waited for. A
    // stall therefore can't use up the lease, and a slow answer after one is just slow.
    let unconfirmedBeats = 0;
    let lastBeatAt = Date.now();
    let renewing = false;
    let savedDeadline = job.deadlineAt.getTime();
    const heartbeat = setInterval(() => {
      const late = Date.now() - lastBeatAt > 2 * heartbeatMs;
      lastBeatAt = Date.now();
      if (!late) unconfirmedBeats += 1;
      if (takeOver && leaseRunsOut(unconfirmedBeats, leaseMs, heartbeatMs)) {
        abort("lease-lost");
        return;
      }
      if (renewing) return;
      renewing = true;
      const deadlineAt = budget.current();
      const moved = deadlineAt.getTime() !== savedDeadline;
      // Only this run writes the telemetry while it holds the lease, so this can't undo anything.
      const waited = moved
        ? { deadlineAt, telemetryJson: JSON.stringify({ ...telemetry, waitedMs: budget.waited() }) }
        : undefined;
      renew(job.id, token, leaseMs, waited)
        .then((owned) => {
          if (!owned) abort("lease-lost");
          else {
            unconfirmedBeats = 0;
            savedDeadline = deadlineAt.getTime();
          }
        })
        // A failed write isn't proof of losing the job; the next beat tries again.
        .catch(report)
        .finally(() => {
          renewing = false;
        });
    }, heartbeatMs);
    heartbeat.unref?.();

    /** Every part write checks the lease first in one transaction, so a worker that
     * lost the job can't overwrite the worker that took it over. */
    const fenced = async (write: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
      const owned = await retryDbWrite(() =>
        db.$transaction(async (tx) => {
          const check = await tx.generationJob.updateMany({
            where: { id: job.id, leaseToken: token },
            data: { updatedAt: new Date() },
          });
          if (!check.count) return false;
          await write(tx);
          return true;
        }),
      );
      if (!owned) throw abort("lease-lost");
    };

    const gate = async () => {
      if (signal.aborted) throw signal.reason;
      const row = await db.generationJob.findUnique({ where: { id: job.id } });
      if (!row || row.leaseToken !== token) throw abort("lease-lost");
      if (row.status === "pausing") throw new RunnerInterrupt("paused");
      if ((await sharedQueueSettings()).paused) throw new RunnerInterrupt("held");
    };

    /** Each settles with the part's error, or null. */
    const inFlight = new Set<Promise<unknown>>();
    const started = new Set<string>();
    const runPart = async <T>(
      key: string,
      input: unknown,
      run: (signal: AbortSignal, report: (defects: unknown[]) => void, call: SavedProviderCall) => Promise<T>,
    ) => {
      await gate();
      const inputHash = savedHash(input);
      const saved = await db.generationPart.findUnique({ where: { jobId_key: { jobId: job.id, key } } });
      if (saved?.status === "completed" && saved.inputHash === inputHash)
        return JSON.parse(saved.outputJson ?? "null") as T;
      await fenced((tx) =>
        tx.generationPart.upsert({
          where: { jobId_key: { jobId: job.id, key } },
          create: { jobId: job.id, key, inputHash, status: "running", attempts: 1 },
          update: { inputHash, status: "running", attempts: { increment: 1 }, defectsJson: "[]" },
        }),
      );
      // The abort may have landed during that write. Starting now would pay for a call
      // whose result is thrown away and then made again by the next run.
      if (signal.aborted) throw signal.reason;
      const startedAt = Date.now();
      let outputJson: string;
      let defects: unknown[] = [];
      const report = (found: unknown[]) => {
        defects = found;
      };
      const call = savedProviderCalls({
        jobId: job.id, key, token, inputHash, signal, waitMs: providerCallWaitMs,
      });
      try {
        outputJson = toJson(await abortable(run(signal, report, call), signal));
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        if (error instanceof RunnerInterrupt) throw error;
        const message = error instanceof Error ? error.message : "Génération impossible.";
        await fenced(async (tx) =>
          tx.generationPart.update({
            where: { jobId_key: { jobId: job.id, key } },
            data: {
              status: "failed",
              defectsJson: partDefects(key, { code: "part_failed", message }),
              timingsJson: await savePartTimings(tx, job.id, key, startedAt),
            },
          }),
        );
        throw new PartFailedError(key, message, { cause: error });
      }
      await fenced(async (tx) =>
        tx.generationPart.update({
          where: { jobId_key: { jobId: job.id, key } },
          data: {
            status: "completed",
            outputJson,
            defectsJson: JSON.stringify(defects),
            timingsJson: await savePartTimings(tx, job.id, key, startedAt),
          },
        }),
      );
      return JSON.parse(outputJson) as T;
    };

    const context: GenerationJobContext = {
      jobId: job.id,
      owner: job.owner,
      provider: job.provider,
      input: telemetry.input,
      leaseToken: token,
      signal,
      beforeDeadline: budget.beforeDeadline,
      trackTurn: budget.trackTurn,
      background: !!telemetry.background,
      checkControls: gate,
      failPart: (key, defects) =>
        fenced(async (tx) =>
          tx.generationPart.update({
            where: { jobId_key: { jobId: job.id, key } },
            data: {
              status: "failed",
              defectsJson: JSON.stringify(defects),
              timingsJson: await invalidateProviderResponses(tx, job.id, key),
            },
          }),
        ),
      part(key, input, run) {
        if (started.has(key)) return Promise.reject(new Error(`Part "${key}" was started twice in one run.`));
        started.add(key);
        const work = runPart(key, input, run);
        const tracked: Promise<unknown> = work
          .then(
            () => null,
            (error: unknown) => error,
          )
          .finally(() => inFlight.delete(tracked));
        inFlight.add(tracked);
        return work;
      },
    };

    let outcome: unknown = null;
    try {
      await gate();
      await abortable(recipe(context), signal);
    } catch (error) {
      outcome = error;
    }
    try {
      // Parts already under way are paid for, so let them save, as the queue does. One the
      // recipe left behind counts against the job: nothing else will ever look at its result.
      const late = (await Promise.all(inFlight)).find(Boolean);
      if (!outcome && late) outcome = late;
      const interrupt = signal.aborted ? signal.reason : outcome;
      // How this run ended is known now. Every one of these writes only matches this run's
      // token, so repeating it is safe, and the heartbeat keeps the job meanwhile.
      await retryDbWrite(async () => {
        if (interrupt instanceof RunnerInterrupt) {
          if (interrupt.kind === "deadline") await failJob(job.id, token, deadlineError);
          else if (interrupt.kind === "wait-limit") await failJob(job.id, token, waitLimitError);
          else if (interrupt.kind === "paused") await settlePause(job.id, token);
          else if (interrupt.kind === "held") await holdJob(job.id, token);
          // Letting go of a lost lease isn't a death, so a stall doesn't use up a restart. The
          // write only matches this run's token, so it can't touch a job another worker took.
          // If it fails too, the lease runs out and the next claim counts a death. A worker
          // that doesn't take jobs over fails the job at its next check instead.
          else if (interrupt.kind === "shutdown" || interrupt.kind === "lease-lost") await releaseLease(job.id, token);
          // "stopped": the job isn't this worker's to write to any more.
        } else if (outcome) {
          await failJob(job.id, token, {
            code: outcome instanceof PartFailedError ? "part_failed" : "recipe_failed",
            message: outcome instanceof Error ? outcome.message : "Génération impossible.",
          });
        } else {
          await completeJob(job.id, token);
        }
      });
    } catch (error) {
      // The database stayed unavailable through every retry. The lease runs out on its own:
      // the job is then picked up again, or failed by a worker that doesn't take jobs over.
      report(error);
    } finally {
      budget.close();
      clearInterval(heartbeat);
      if (jobControllers.get(job.id) === controller) jobControllers.delete(job.id);
    }
  }

  function report(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === lastError) return;
    lastError = message;
    console.error("Generation worker:", message);
  }

  /** A good tick forgets the last error, so the same one failing again is reported again. */
  const poll = () =>
    tick().then(
      () => {
        lastError = "";
      },
      (error) => report(error),
    );

  async function tick() {
    const names = [...recipes.keys()];
    // No recipes means nothing can be claimed, so the database isn't touched at all.
    if (closed || !names.length) return;
    const settings = await sharedQueueSettings();
    if (settings.paused) return;
    await sweepJobs(names, {
      unknownRecipes: sweepUnknownRecipes,
      ...(takeOver ? {} : { failOrphans: [...running.keys()] }),
    });
    for (;;) {
      // Read again before each job: the limit or the pause may have changed while the sweep or the
      // last claim waited for the database, and a job started on the old reading breaks the new
      // limit (a limit of 1 once ran 3 at a time).
      const now = await sharedQueueSettings();
      if (closed || now.paused || running.size >= now.maxConcurrent) return;
      const token = randomUUID();
      const job = await claimNextJob(names, token, leaseMs, [...running.keys()], { takeOver, running: running.size });
      if (!job) return;
      const task = runJob(job, token, recipes.get(job.recipe)!)
        .catch(report)
        .finally(() => {
          if (running.get(job.id) === task) running.delete(job.id);
          if (wakeWhenFree) void wake();
        });
      running.set(job.id, task);
    }
  }

  /** One check at a time. A request during one runs another right after it, and the
   * promise covers that second check too. */
  let checking: Promise<void> | null = null;
  let again = false;
  function wake() {
    if (checking) {
      again = true;
      return checking;
    }
    checking = (async () => {
      do {
        again = false;
        await poll();
      } while (again && !closed);
    })().finally(() => {
      checking = null;
    });
    return checking;
  }

  const schedule = () => {
    timer = setTimeout(() => {
      void wake().finally(() => {
        if (!closed) schedule();
      });
    }, pollMs);
    // Never keeps a process alive by itself.
    timer.unref?.();
  };
  // The first check runs straight away, which is what resumes jobs on boot.
  void wake().finally(() => {
    if (!closed) schedule();
  });

  return {
    running,
    /** Checks for work now, without waiting for the next poll. */
    wake,
    /** Lets go of running jobs so another worker can take them at once. */
    async close() {
      closed = true;
      clearTimeout(timer);
      for (const id of running.keys()) jobControllers.get(id)?.abort(new RunnerInterrupt("shutdown"));
      await Promise.allSettled(running.values());
    },
  };
}

/** The app's one worker, kept on globalThis so a dev reload can't start a second one. */
export function bootGenerationWorker() {
  if (process.env.FRENCHPREP_BLOCK_AI === "1") return null;
  return (state.worker ??= createGenerationWorker());
}
