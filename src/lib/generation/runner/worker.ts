import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "@/lib/db";
import {
  HEARTBEAT_MS,
  LEASE_MS,
  MAX_TIMER_MS,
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
  type RunnerInterruptKind,
} from "./jobs";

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
  signal: AbortSignal;
  deadlineAt: Date;
  /** Runs one saved step. A part that finished with the same input returns its saved
   * output without running again, so a resumed or retried recipe just replays. The result
   * is always in its saved JSON form, on the first run too, so replays can't differ.
   * `report` stores defects on the part's row when it finishes. */
  part<T>(
    key: string,
    input: unknown,
    run: (signal: AbortSignal, report: (defects: unknown[]) => void) => Promise<T>,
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
const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(source).sort().map((key) => [key, sortKeys(source[key])]));
};
/** Same saved JSON, same hash, whatever the key order. */
const sha256 = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(sortKeys(JSON.parse(toJson(value))))).digest("hex");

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

export type GenerationWorker = ReturnType<typeof createGenerationWorker>;

export function createGenerationWorker({
  recipes = state.recipes,
  leaseMs = LEASE_MS,
  heartbeatMs = HEARTBEAT_MS,
  pollMs = POLL_MS,
  renew = renewLease,
}: {
  recipes?: GenerationRecipes;
  leaseMs?: number;
  heartbeatMs?: number;
  pollMs?: number;
  /** Test seam: replaces the lease renewal write. */
  renew?: typeof renewLease;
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
    const deadline = setTimeout(
      () => abort("deadline"),
      Math.min(MAX_TIMER_MS, Math.max(0, job.deadlineAt.getTime() - Date.now())),
    );
    deadline.unref?.();
    let lastRenewedAt = Date.now();
    // Renewals that keep failing for a whole lease mean another worker may now own the
    // job, so this run stops. The job stays claimable; finished parts are kept.
    const checkRenewal = () => {
      if (Date.now() - lastRenewedAt > leaseMs) abort("lease-lost");
    };
    let renewing = false;
    let overdueSince = 0;
    const heartbeat = setInterval(() => {
      // A late beat proves nothing: the renewal is conditional on the token, so it tells
      // us whether the job is still ours. Only an unanswered or failing renewal counts.
      // A stall can leave a renewal in flight whose answer hasn't been read yet, so the
      // first overdue beat only notes it; the run stops only if the answer is still
      // missing a later beat on, with the loop turning in between.
      if (renewing) {
        if (Date.now() - lastRenewedAt <= leaseMs) overdueSince = 0;
        else if (!overdueSince) overdueSince = Date.now();
        else if (Date.now() - overdueSince >= heartbeatMs / 2) abort("lease-lost");
        return;
      }
      renewing = true;
      renew(job.id, token, leaseMs)
        .then((owned) => {
          if (!owned) abort("lease-lost");
          else {
            lastRenewedAt = Date.now();
            overdueSince = 0;
          }
        })
        // A failed write isn't proof of losing the job; the next beat tries again.
        .catch((error) => {
          report(error);
          checkRenewal();
        })
        .finally(() => {
          renewing = false;
        });
    }, heartbeatMs);
    heartbeat.unref?.();

    /** Every part write checks the lease first in one transaction, so a worker that
     * lost the job can't overwrite the worker that took it over. */
    const fenced = async (write: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
      const owned = await db.$transaction(async (tx) => {
        const check = await tx.generationJob.updateMany({
          where: { id: job.id, leaseToken: token },
          data: { updatedAt: new Date() },
        });
        if (!check.count) return false;
        await write(tx);
        return true;
      });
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
      run: (signal: AbortSignal, report: (defects: unknown[]) => void) => Promise<T>,
    ) => {
      await gate();
      const inputHash = sha256(input);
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
      try {
        outputJson = toJson(await abortable(run(signal, report), signal));
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        if (error instanceof RunnerInterrupt) throw error;
        const message = error instanceof Error ? error.message : "Génération impossible.";
        await fenced((tx) =>
          tx.generationPart.update({
            where: { jobId_key: { jobId: job.id, key } },
            data: {
              status: "failed",
              defectsJson: partDefects(key, { code: "part_failed", message }),
              timingsJson: JSON.stringify({ startedAt, ms: Date.now() - startedAt }),
            },
          }),
        );
        throw new PartFailedError(key, message, { cause: error });
      }
      await fenced((tx) =>
        tx.generationPart.update({
          where: { jobId_key: { jobId: job.id, key } },
          data: {
            status: "completed",
            outputJson,
            defectsJson: JSON.stringify(defects),
            timingsJson: JSON.stringify({ startedAt, ms: Date.now() - startedAt }),
          },
        }),
      );
      return JSON.parse(outputJson) as T;
    };

    const telemetry = readTelemetry(job.telemetryJson);
    const context: GenerationJobContext = {
      jobId: job.id,
      owner: job.owner,
      provider: job.provider,
      input: telemetry.input,
      signal,
      deadlineAt: job.deadlineAt,
      failPart: (key, defects) =>
        fenced((tx) =>
          tx.generationPart.update({
            where: { jobId_key: { jobId: job.id, key } },
            data: { status: "failed", defectsJson: JSON.stringify(defects) },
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
      if (interrupt instanceof RunnerInterrupt) {
        if (interrupt.kind === "deadline") await failJob(job.id, token, deadlineError);
        else if (interrupt.kind === "paused") await settlePause(job.id, token);
        else if (interrupt.kind === "held") await holdJob(job.id, token);
        else if (interrupt.kind === "shutdown") await releaseLease(job.id, token);
        // "stopped" and "lease-lost": the job isn't this worker's to write to any more.
      } else if (outcome) {
        await failJob(job.id, token, {
          code: outcome instanceof PartFailedError ? "part_failed" : "recipe_failed",
          message: outcome instanceof Error ? outcome.message : "Génération impossible.",
        });
      } else {
        await completeJob(job.id, token);
      }
    } catch (error) {
      // The lease runs out on its own and the job is picked up again.
      report(error);
    } finally {
      clearTimeout(deadline);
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
    await sweepJobs(names);
    while (!closed && running.size < settings.maxConcurrent) {
      const token = randomUUID();
      const job = await claimNextJob(names, token, leaseMs, [...running.keys()]);
      if (!job) return;
      const task = runJob(job, token, recipes.get(job.recipe)!)
        .catch(report)
        .finally(() => {
          if (running.get(job.id) === task) running.delete(job.id);
        });
      running.set(job.id, task);
    }
  }

  const schedule = () => {
    timer = setTimeout(() => {
      void poll().finally(() => {
        if (!closed) schedule();
      });
    }, pollMs);
    // Never keeps a process alive by itself.
    timer.unref?.();
  };
  // The first check runs straight away, which is what resumes jobs on boot.
  void poll().finally(() => {
    if (!closed) schedule();
  });

  return {
    running,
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
