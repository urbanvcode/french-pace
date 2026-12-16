// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import {
  changeGenerationJob,
  claimNextJob,
  enqueueGenerationJob,
  jobControllers,
  MAX_JOB_RESTARTS,
  readTelemetry,
  renewLease,
  RunnerInterrupt,
  UNKNOWN_RECIPE_MS,
} from "../src/lib/generation/runner/jobs";
import {
  bootGenerationWorker,
  createGenerationWorker,
  registerGenerationRecipe,
  type GenerationRecipeRun,
} from "../src/lib/generation/runner/worker";
import { register } from "../src/instrumentation";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor<T>(label: string, check: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const job = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
const jobStatus = (id: string, status: string) =>
  waitFor(`job ${status}`, async () => {
    const row = await job(id);
    return row.status === status && row;
  });
const parts = async (jobId: string) =>
  Object.fromEntries((await db.generationPart.findMany({ where: { jobId } })).map((part) => [part.key, part]));
const enqueue = (recipe: string, input?: unknown, deadlineMs?: number) =>
  enqueueGenerationJob({ owner: "test", recipe, provider: "test", input, deadlineMs });

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

/** Starts a worker on one recipe and closes it when the test ends. The default lease is
 * long because a DB write slower than the lease is a real reason to rerun a part, which
 * would break tests about something else. Lease tests pass a short one. */
function worker(t: { after(fn: () => Promise<void>): void }, recipe: string, run: GenerationRecipeRun, leaseMs = 5_000) {
  const started = createGenerationWorker({ recipes: new Map([[recipe, run]]), leaseMs, heartbeatMs: 80, pollMs: 20 });
  t.after(() => started.close());
  return started;
}

async function setShared(meta: object) {
  await db.practiceSession.upsert({
    where: { id: "ai-queue-settings" },
    create: { id: "ai-queue-settings", kind: "ai_queue_settings", questionsJson: "{}", metaJson: JSON.stringify(meta) },
    update: { metaJson: JSON.stringify(meta) },
  });
}

function child(mode: string, argument: string, env: Record<string, string> = {}) {
  const { FRENCHPREP_BLOCK_AI: _block, NODE_TEST_CONTEXT: _context, ...parent } = process.env;
  const started = spawn(process.execPath, ["--import", "tsx", "tests/generation/runner-child.ts", mode, argument], {
    env: { ...parent, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const output = { stdout: "", stderr: "" };
  started.stdout!.on("data", (chunk) => (output.stdout += chunk));
  started.stderr!.on("data", (chunk) => (output.stderr += chunk));
  return { process: started, output };
}
const exited = (process: ChildProcess) =>
  process.exitCode !== null || process.signalCode !== null
    ? Promise.resolve()
    : new Promise<void>((resolve) => process.once("exit", () => resolve()));

test("a killed worker's job resumes on the next boot without repeating finished parts", async (t) => {
  const log = path.join(process.env.TEMP!, "kill-test.log");
  const id = await enqueue("kill", { keys: ["a", "b", "c", "d"], log });
  const runs = () =>
    existsSync(log)
      ? readFileSync(log, "utf8").trim().split("\n").map((line) => {
          const [key, at] = line.split(" ");
          return { key, at: Number(at) };
        })
      : [];

  const first = child("first-run", "c");
  t.after(() => void first.process.kill("SIGKILL"));
  await waitFor(`part c to start (${first.output.stderr})`, async () => runs().some((run) => run.key === "c"), 60_000);
  first.process.kill("SIGKILL");
  await exited(first.process);
  assert.equal(first.process.signalCode, "SIGKILL", "the worker was really killed");

  const killed = await job(id);
  assert.equal(killed.status, "processing");
  assert.ok(killed.leaseToken && killed.leaseUntil);
  const before = await parts(id);
  assert.equal(before.a.status, "completed");
  assert.equal(before.b.status, "completed");
  assert.equal(before.c.status, "running");
  assert.equal(before.d, undefined);

  const second = child("boot", "");
  t.after(() => void second.process.kill("SIGKILL"));
  await waitFor(
    `the job to finish (${second.output.stderr})`,
    async () => (await job(id)).status === "completed",
    60_000,
  );
  second.process.kill("SIGKILL");
  await exited(second.process);

  assert.deepEqual(runs().map((run) => run.key), ["a", "b", "c", "c", "d"], "only the interrupted part ran again");
  const rerun = runs().filter((run) => run.key === "c")[1];
  assert.ok(rerun.at >= killed.leaseUntil.getTime(), "the second worker waited for the dead worker's lease to end");
  const after = await parts(id);
  assert.deepEqual([after.a.attempts, after.b.attempts, after.c.attempts, after.d.attempts], [1, 1, 2, 1]);
  assert.deepEqual(JSON.parse(after.a.outputJson!), "done a");
  assert.equal((await job(id)).leaseToken, null);
});

test("two worker processes racing never take the same job", async () => {
  const ids = await Promise.all(Array.from({ length: 12 }, () => enqueue("race")));
  const at = String(Date.now() + 5_000);
  const racers = [child("race", at), child("race", at)];
  await Promise.all(racers.map((racer) => exited(racer.process)));
  for (const racer of racers) assert.equal(racer.process.exitCode, 0, racer.output.stderr);
  const [one, two] = racers.map((racer) => JSON.parse(racer.output.stdout) as string[]);
  assert.equal(new Set([...one, ...two]).size, one.length + two.length, "no job was claimed twice");
  assert.deepEqual([...one, ...two].sort(), [...ids].sort(), "every job was claimed");
});

test("a live lease isn't taken and an expired one is", async () => {
  const id = await enqueue("lease");
  await db.generationJob.update({
    where: { id },
    data: { status: "processing", leaseToken: "dead", leaseUntil: new Date(Date.now() + 60_000) },
  });
  assert.equal(await claimNextJob(["lease"], "mine"), null);
  await db.generationJob.update({ where: { id }, data: { leaseUntil: new Date(Date.now() - 1) } });
  await db.generationPart.create({ data: { jobId: id, key: "x", inputHash: "h", status: "running" } });
  const taken = await claimNextJob(["lease"], "mine");
  assert.equal(taken?.id, id);
  assert.equal(taken?.leaseToken, "mine");
  assert.ok(taken!.leaseUntil! > new Date());
  assert.equal((await parts(id)).x.status, "pending");
  assert.equal(await claimNextJob(["lease"], "other"), null, "the new lease holds");
});

test("the heartbeat keeps a part longer than its lease from being taken", async (t) => {
  const release = deferred();
  let runs = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("slow", {}, async () => {
      runs += 1;
      await release.promise;
    });
  };
  const id = await enqueue("heartbeat");
  worker(t, "heartbeat", run, 6_000);
  await waitFor("the part to start", async () => runs === 1);
  const first = await job(id);
  await sleep(6_500); // longer than the lease, which is longer than a busy machine's write can wait here
  const later = await job(id);
  assert.ok(later.leaseUntil! > first.leaseUntil!, "the lease was renewed");
  assert.equal(later.leaseToken, first.leaseToken);
  assert.equal(await claimNextJob(["heartbeat"], "thief"), null);
  release.resolve();
  await jobStatus(id, "completed");
  assert.equal(runs, 1);
});

test("a worker never claims a job it is already running, even if the lease expired", async (t) => {
  const release = deferred();
  let runs = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("slow", {}, async () => {
      runs += 1;
      await release.promise;
    });
  };
  const id = await enqueue("self-claim");
  // A heartbeat that never fires in time, so only the poll can touch the job.
  const started = createGenerationWorker({
    recipes: new Map([["self-claim", run]]),
    leaseMs: 5_000,
    heartbeatMs: 60_000,
    pollMs: 20,
  });
  t.after(() => started.close());
  await waitFor("the part to start", async () => runs === 1);
  const token = (await job(id)).leaseToken;
  await db.generationJob.update({ where: { id }, data: { leaseUntil: new Date(Date.now() - 1_000) } });
  await sleep(400);
  assert.equal(runs, 1, "the part didn't start a second time");
  assert.equal((await job(id)).leaseToken, token, "the job wasn't claimed again");
  assert.equal(started.running.size, 1);
  release.resolve();
  await jobStatus(id, "completed");
  assert.equal(runs, 1);
});

test("an abort landing while a part's start is being saved never starts that part", async (t) => {
  const runs: string[] = [];
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("bad", {}, async () => void runs.push("bad"));
    await part("last", {}, async () => void runs.push("last"));
  };
  const id = await enqueue("abort-on-start");
  // Forces the interleaving: the first part write is the "running" row, and the abort
  // arrives while that write is still being awaited.
  const real = db.$transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
  let forced = false;
  const client = db as unknown as { $transaction: (...args: unknown[]) => Promise<unknown> };
  client.$transaction = async (...args) => {
    const result = await real(...args);
    if (!forced) {
      forced = true;
      jobControllers.get(id)?.abort(new RunnerInterrupt("lease-lost"));
    }
    return result;
  };
  t.after(() => void (client.$transaction = real));
  worker(t, "abort-on-start", run, 400);
  await jobStatus(id, "completed");
  assert.equal(forced, true);
  assert.deepEqual(runs, ["bad", "last"], "the aborted run didn't call the part");
});

test("a stalled event loop doesn't abort a run whose lease can still be renewed", async (t) => {
  const release = deferred();
  let runs = 0;
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("slow", {}, async () => {
      runs += 1;
      await release.promise;
    });
  };
  const id = await enqueue("stall");
  // A 2s lease, because a single database write slower than the lease is a real reason to
  // stop the run, and under load one can take over a second.
  worker(t, "stall", run, 2_000);
  await waitFor("the part to start", async () => runs === 1);
  const token = (await job(id)).leaseToken;
  const end = Date.now() + 2_300; // longer than the lease, with no timer able to fire
  while (Date.now() < end);
  await sleep(250);
  assert.equal(aborted, false, "nobody else took the job, so the run carries on");
  assert.equal((await job(id)).leaseToken, token);
  release.resolve();
  await jobStatus(id, "completed");
  assert.equal(runs, 1);
  assert.equal((await parts(id)).slow.attempts, 1);
});

test("a stall that leaves a renewal in flight doesn't abort before its answer is read", async (t) => {
  // Forces the interleaving: a renewal is outstanding when the loop stalls past the lease,
  // and its answer is only read a moment after the first beat that sees the stall.
  let aborted = false;
  let renewals = 0;
  let answer: (owned: boolean) => void = () => {};
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("slow", {}, () => new Promise(() => {}));
  };
  const id = await enqueue("stall-inflight");
  const started = createGenerationWorker({
    recipes: new Map([["stall-inflight", run]]),
    leaseMs: 2_000, // as in the test above: a slow write mustn't be what ends this run
    heartbeatMs: 200,
    pollMs: 20,
    renew: (jobId, token, ms) => {
      renewals += 1;
      if (renewals < 3) return renewLease(jobId, token, ms);
      return new Promise<boolean>((resolve) => (answer = resolve));
    },
  });
  t.after(async () => {
    await started.close();
    await changeGenerationJob("stop", id);
  });
  await waitFor("a renewal to be left unanswered", async () => renewals === 3);
  const end = Date.now() + 2_300;
  while (Date.now() < end);
  setTimeout(() => answer(true), 30); // well inside the next 200ms beat
  await sleep(250);
  assert.equal(aborted, false, "the answer arrived, so the run carries on");
});

/** A run that stalls past its lease and then gets the given renewal behaviour. */
async function stallPastLease(
  t: { after(fn: () => Promise<void>): void },
  recipe: string,
  afterStall: (renew: () => Promise<boolean>) => Promise<boolean>,
) {
  const release = deferred();
  const seen = { aborted: false, runs: 0 };
  let stalled = false;
  let spent = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (seen.aborted = true));
    await part("slow", {}, async () => {
      seen.runs += 1;
      await release.promise;
    });
  };
  const id = await enqueue(recipe);
  const started = createGenerationWorker({
    recipes: new Map([[recipe, run]]),
    leaseMs: 800,
    heartbeatMs: 80,
    pollMs: 20,
    renew: (jobId, token, ms) => {
      if (!stalled || spent) return renewLease(jobId, token, ms);
      spent = true;
      return afterStall(() => renewLease(jobId, token, ms));
    },
  });
  t.after(() => started.close());
  await waitFor("the part to start", async () => seen.runs === 1);
  stalled = true;
  const end = Date.now() + 1_000; // longer than the lease, with no timer able to fire
  while (Date.now() < end);
  await sleep(500); // several beats, and longer than the slow answer
  assert.equal(seen.aborted, false, "nobody else took the job, so the run carries on");
  release.resolve();
  await jobStatus(id, "completed");
  assert.equal(seen.runs, 1);
}

test("a renewal made after a stall isn't aborted for answering slowly", async (t) => {
  // The first beat after the stall makes this renewal, and it answers about four beats
  // later: slow, but far inside the lease.
  await stallPastLease(t, "stall-slow-answer", async (renew) => {
    await sleep(300);
    return renew();
  });
});

test("a renewal that fails once after a stall doesn't abort the run", async (t) => {
  const silence = console.error;
  console.error = () => {};
  t.after(() => void (console.error = silence));
  await stallPastLease(t, "stall-one-failure", async () => {
    throw new Error("database busy");
  });
});

test("a run that stops on its own lease-lost isn't counted as dying (F-E)", async (t) => {
  const stalls = MAX_JOB_RESTARTS + 2; // more than the limit allows deaths
  let runs = 0;
  let aborts = 0;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    runs += 1;
    signal.addEventListener("abort", () => (aborts += 1));
    await part("a", {}, async () => {
      if (runs <= stalls) await new Promise(() => {});
    });
  };
  const id = await enqueue("self-lost");
  const started = createGenerationWorker({
    recipes: new Map([["self-lost", run]]),
    leaseMs: 200,
    heartbeatMs: 40,
    pollMs: 20,
    // Every run but the last has a renewal that never answers, with no crash anywhere.
    renew: (jobId, token, ms) => (runs <= stalls ? new Promise(() => {}) : renewLease(jobId, token, ms)),
  });
  t.after(() => started.close());
  const done = await jobStatus(id, "completed");
  // At least: a renewal in flight as the job completes answers false, which aborts a run
  // that has already finished.
  assert.ok(aborts >= stalls, `${aborts} aborts`);
  assert.ok(runs > stalls, `${runs} runs`);
  assert.equal(readTelemetry(done.telemetryJson).restarts, undefined);
});

test("a run that lost its lease doesn't touch the job another worker now owns (F-E)", async (t) => {
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("a", {}, () => new Promise(() => {}));
  };
  const id = await enqueue("taken-over");
  const started = worker(t, "taken-over", run);
  t.after(() => changeGenerationJob("stop", id));
  await waitFor("the part to start", async () => (await parts(id)).a?.status === "running");
  const leaseUntil = new Date(Date.now() + 60_000);
  await db.generationJob.update({ where: { id }, data: { leaseToken: "new-owner", leaseUntil } });
  await waitFor("the run to abort", async () => aborted);
  await waitFor("the run to end", async () => started.running.size === 0);
  const after = await job(id);
  assert.equal(after.status, "processing");
  assert.equal(after.leaseToken, "new-owner");
  assert.deepEqual(after.leaseUntil, leaseUntil);
});

test("a renewal that never answers for longer than the lease still aborts the run", async (t) => {
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("a", {}, () => new Promise(() => {}));
  };
  const id = await enqueue("renew-hang");
  const started = createGenerationWorker({
    recipes: new Map([["renew-hang", run]]),
    leaseMs: 500,
    heartbeatMs: 80,
    pollMs: 20,
    renew: () => new Promise(() => {}),
  });
  t.after(async () => {
    await started.close();
    await changeGenerationJob("stop", id);
  });
  await waitFor("the run to abort", async () => aborted, 10_000);
});

test("renewals failing for longer than the lease abort the run, and the job resumes with finished parts kept", async (t) => {
  let failRenewals = true;
  const releaseFirst = deferred();
  const runs: string[] = [];
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("a", {}, async () => {
      runs.push("a");
      return "a output";
    });
    await part("b", {}, async () => {
      runs.push("b");
      // The first run ignores its signal and finishes late; the second finishes at once.
      if (runs.filter((key) => key === "b").length === 1) await releaseFirst.promise;
      return `b output ${runs.length}`;
    });
  };
  const id = await enqueue("renew-fail");
  const started = createGenerationWorker({
    recipes: new Map([["renew-fail", run]]),
    leaseMs: 1_000,
    heartbeatMs: 80,
    pollMs: 20,
    renew: async (...args) => {
      if (failRenewals) throw new Error("database busy");
      return renewLease(...args);
    },
  });
  t.after(() => started.close());
  const silence = console.error;
  console.error = () => {};
  t.after(() => void (console.error = silence));

  await waitFor("the run to abort", async () => aborted, 10_000);
  failRenewals = false;
  // The job was left claimable rather than failed, and the same worker takes it again.
  await jobStatus(id, "completed");
  assert.equal(readTelemetry((await job(id)).telemetryJson).error, undefined);
  assert.deepEqual(runs, ["a", "b", "b"], "finished part a wasn't repeated");
  assert.equal((await parts(id)).b.outputJson, JSON.stringify("b output 3"));

  releaseFirst.resolve();
  await sleep(150);
  const after = await parts(id);
  assert.equal(after.b.outputJson, JSON.stringify("b output 3"), "the late first result was fenced out");
  assert.equal(after.a.attempts, 1);
});

test("the deadline aborts a running part, fails the job, and a retry gets a new deadline", async (t) => {
  let aborted = false;
  let runs = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async (signal) => {
      runs += 1;
      if (runs > 1) return;
      signal.addEventListener("abort", () => (aborted = true));
      await new Promise(() => {});
    });
  };
  const id = await enqueue("deadline", undefined, 1_500);
  worker(t, "deadline", run);
  const failed = await jobStatus(id, "failed");
  assert.ok(aborted);
  assert.equal(failed.leaseToken, null);
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "deadline");
  assert.equal((await parts(id)).a.status, "failed");

  await changeGenerationJob("retry", id);
  const retried = await job(id);
  assert.equal(readTelemetry(retried.telemetryJson).error, undefined);
  assert.ok(retried.deadlineAt > failed.deadlineAt);
  await jobStatus(id, "completed");
  assert.equal(runs, 2);
});

test("a run left behind past its deadline fails without running again", async (t) => {
  let runs = 0;
  const id = await enqueue("late");
  await db.generationJob.update({
    where: { id },
    data: { status: "processing", leaseToken: "dead", leaseUntil: new Date(Date.now() - 1_000), deadlineAt: new Date(Date.now() - 1) },
  });
  worker(t, "late", async () => {
    runs += 1;
  });
  const failed = await jobStatus(id, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "deadline");
  assert.equal(runs, 0);
});

test("waiting in the queue doesn't use the deadline: the budget starts at the claim (F3)", async (t) => {
  let runs = 0;
  const id = await enqueue("queued-late", undefined, 60_000);
  await db.generationJob.update({ where: { id }, data: { deadlineAt: new Date(Date.now() - 60_000) } });
  worker(t, "queued-late", async () => {
    runs += 1;
  });
  const done = await jobStatus(id, "completed");
  assert.equal(runs, 1);
  assert.ok(done.deadlineAt.getTime() > Date.now() + 50_000, "a full budget from the claim");
});

test("a part returns the same JSON on the first run and on replay (F4)", async (t) => {
  const seen: unknown[] = [];
  const live = { when: new Date("2026-01-02T03:04:05.000Z"), gone: undefined, nan: NaN, map: new Map([["a", 1]]) };
  const run: GenerationRecipeRun = async ({ part }) => {
    seen.push(await part("a", {}, async () => live));
    if (seen.length === 1) throw new Error("Recette interrompue.");
  };
  const id = await enqueue("replay");
  worker(t, "replay", run);
  await jobStatus(id, "failed");
  await changeGenerationJob("retry", id);
  await jobStatus(id, "completed");
  assert.deepEqual(seen[0], { when: "2026-01-02T03:04:05.000Z", nan: null, map: {} });
  assert.deepEqual(seen[1], seen[0]);
});

test("input key order doesn't rerun a finished part (F4)", async (t) => {
  let first = true;
  let runs = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", first ? { x: 1, y: { p: 1, q: 2 } } : { y: { q: 2, p: 1 }, x: 1 }, async () => void (runs += 1));
    if (first) {
      first = false;
      throw new Error("Recette interrompue.");
    }
  };
  const id = await enqueue("hash");
  worker(t, "hash", run);
  await jobStatus(id, "failed");
  await changeGenerationJob("retry", id);
  await jobStatus(id, "completed");
  assert.equal(runs, 1);
});

test("a part the recipe left behind still counts: its failure fails the job (F5)", async (t) => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => void unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  t.after(() => void process.off("unhandledRejection", onUnhandled));
  const run: GenerationRecipeRun = async ({ part }) => {
    void part("forgotten", {}, async () => {
      await sleep(50);
      throw new Error("Réponse refusée.");
    });
  };
  const id = await enqueue("forgotten");
  worker(t, "forgotten", run);
  const failed = await jobStatus(id, "failed");
  assert.deepEqual(readTelemetry(failed.telemetryJson).error, { code: "part_failed", message: "Réponse refusée." });
  assert.deepEqual(unhandled, []);
});

test("a failure the recipe caught and handled doesn't fail the job", async (t) => {
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("optional", {}, async () => {
      throw new Error("Pas grave.");
    }).catch(() => {});
  };
  const id = await enqueue("handled");
  worker(t, "handled", run);
  await jobStatus(id, "completed");
});

test("a budget longer than a timer can hold doesn't abort at once (F6)", async (t) => {
  const release = deferred();
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part, signal }) => {
    signal.addEventListener("abort", () => (aborted = true));
    await part("a", {}, () => release.promise);
  };
  const id = await enqueue("long-budget", undefined, 30 * 24 * 60 * 60_000);
  worker(t, "long-budget", run);
  await waitFor("the part to start", async () => (await parts(id)).a?.status === "running");
  await sleep(100);
  assert.equal(aborted, false);
  release.resolve();
  await jobStatus(id, "completed");
});

test("a job whose recipe stays unregistered fails after a day; a recent one waits (F6)", async (t) => {
  const old = await enqueue("gone-recipe");
  const recent = await enqueue("gone-recipe");
  await db.generationJob.update({
    where: { id: old },
    data: { updatedAt: new Date(Date.now() - UNKNOWN_RECIPE_MS - 1_000) },
  });
  worker(t, "some-other-recipe", async () => {});
  const failed = await jobStatus(old, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "unknown_recipe");
  assert.equal((await job(recent)).status, "queued");
  await db.generationJob.delete({ where: { id: recent } });
});

test("a job whose runs keep dying fails instead of restarting for ever, and Retry starts afresh (F8)", async () => {
  const id = await enqueue("crashing");
  const die = () =>
    db.generationJob.update({ where: { id }, data: { leaseUntil: new Date(Date.now() - 1) } });
  assert.equal((await claimNextJob(["crashing"], "run-0"))?.id, id);
  for (let restart = 1; restart <= MAX_JOB_RESTARTS; restart += 1) {
    await die();
    assert.equal((await claimNextJob(["crashing"], `run-${restart}`))?.id, id);
  }
  await die();
  assert.equal(await claimNextJob(["crashing"], "too-many"), null);
  const failed = await job(id);
  assert.equal(failed.status, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "too_many_restarts");

  await changeGenerationJob("retry", id);
  assert.equal(readTelemetry((await job(id)).telemetryJson).restarts, undefined);
  assert.equal((await claimNextJob(["crashing"], "after-retry"))?.id, id);
  await changeGenerationJob("stop", id);
});

test("letting go on shutdown isn't counted as a run dying (F8)", async () => {
  const id = await enqueue("shutdowns");
  for (let run = 0; run <= MAX_JOB_RESTARTS + 2; run += 1) {
    assert.equal((await claimNextJob(["shutdowns"], `run-${run}`))?.id, id);
    await db.generationJob.update({ where: { id }, data: { leaseToken: null, leaseUntil: null } });
  }
  assert.equal(readTelemetry((await job(id)).telemetryJson).restarts, undefined);
  await changeGenerationJob("stop", id);
});

test("pause lets the running part save, runs nothing more, and resume carries on", async (t) => {
  const release = deferred();
  const runs: string[] = [];
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async () => {
      runs.push("a");
      await release.promise;
    });
    await part("b", {}, async () => void runs.push("b"));
  };
  const id = await enqueue("pause");
  worker(t, "pause", run);
  await waitFor("part a to start", async () => runs.length === 1);
  await changeGenerationJob("pause", id);
  assert.equal((await job(id)).status, "pausing");
  release.resolve();
  const paused = await jobStatus(id, "paused");
  assert.equal(paused.leaseToken, null);
  assert.equal((await parts(id)).a.status, "completed");
  await sleep(100);
  assert.deepEqual(runs, ["a"]);

  await changeGenerationJob("resume", id);
  await jobStatus(id, "completed");
  assert.deepEqual(runs, ["a", "b"]);
});

test("pausing a queued job holds it, and resuming during a pause just carries on", async (t) => {
  const release = deferred();
  let started = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async () => {
      started += 1;
      await release.promise;
    });
  };
  const id = await enqueue("resume");
  await changeGenerationJob("pause", id);
  assert.equal((await job(id)).status, "paused");
  worker(t, "resume", run);
  await sleep(100);
  assert.equal(started, 0);

  await changeGenerationJob("resume", id);
  await waitFor("the part to start", async () => started === 1);
  await changeGenerationJob("pause", id);
  await changeGenerationJob("resume", id);
  assert.equal((await job(id)).status, "processing");
  release.resolve();
  await jobStatus(id, "completed");
  assert.equal(started, 1);
});

test("stop aborts at once, drops a late result, and retry reruns the interrupted part", async (t) => {
  const release = deferred();
  const runs: string[] = [];
  let aborted = false;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async () => void runs.push("a"));
    await part("b", {}, async (signal) => {
      runs.push("b");
      signal.addEventListener("abort", () => (aborted = true));
      // Ignores the signal, like a step that can't be cancelled.
      if (runs.length === 2) await release.promise;
      return "b output";
    });
  };
  const id = await enqueue("stop");
  worker(t, "stop", run);
  await waitFor("part b to start", async () => runs.length === 2);
  await changeGenerationJob("stop", id);
  assert.ok(aborted);
  const stopped = await job(id);
  assert.equal(stopped.status, "stopped");
  assert.equal(stopped.leaseToken, null);
  release.resolve();
  await sleep(100);
  const after = await parts(id);
  assert.equal(after.b.status, "pending");
  assert.equal(after.b.outputJson, null, "the late result wasn't saved");
  assert.equal((await job(id)).status, "stopped");

  await changeGenerationJob("retry", id);
  await jobStatus(id, "completed");
  assert.deepEqual(runs, ["a", "b", "b"]);
  assert.equal((await parts(id)).b.outputJson, JSON.stringify("b output"));
});

test("retry reruns only failed parts and those never reached", async (t) => {
  const runs: string[] = [];
  let failing = true;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async () => void runs.push("a"));
    const slow = deferred();
    await Promise.all([
      part("bad", {}, async () => {
        runs.push("bad");
        if (failing) {
          slow.resolve();
          throw new Error("Réponse refusée.");
        }
      }),
      // Already under way when its neighbour fails, so it's kept.
      part("slow", {}, async () => {
        runs.push("slow");
        await slow.promise;
        await sleep(50);
      }),
    ]);
    await part("last", {}, async () => void runs.push("last"));
  };
  const id = await enqueue("retry");
  worker(t, "retry", run);
  const failed = await jobStatus(id, "failed");
  assert.deepEqual(readTelemetry(failed.telemetryJson).error, { code: "part_failed", message: "Réponse refusée." });
  await waitFor("the neighbouring part to save", async () => (await parts(id)).slow.status === "completed");
  const before = await parts(id);
  assert.equal(before.bad.status, "failed");
  assert.equal(JSON.parse(before.bad.defectsJson)[0].partKey, "bad");
  assert.equal(before.last, undefined);

  failing = false;
  runs.length = 0;
  await changeGenerationJob("retry", id);
  assert.equal((await parts(id)).bad.defectsJson, "[]");
  await jobStatus(id, "completed");
  assert.deepEqual(runs.sort(), ["bad", "last"]);
  const after = await parts(id);
  assert.deepEqual([after.a.attempts, after.bad.attempts, after.slow.attempts, after.last.attempts], [1, 2, 1, 1]);

  await changeGenerationJob("retry", id);
  assert.equal((await job(id)).status, "completed", "a finished job can't be retried");
});

test("a finished part runs again when its input changes", async (t) => {
  let upstream = "first";
  const runs: string[] = [];
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("down", { upstream }, async () => void runs.push(upstream));
    if (upstream === "first") throw new Error("Recette interrompue.");
  };
  const id = await enqueue("input");
  worker(t, "input", run);
  const failed = await jobStatus(id, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "recipe_failed");
  upstream = "second";
  await changeGenerationJob("retry", id);
  await jobStatus(id, "completed");
  assert.deepEqual(runs, ["first", "second"]);
});

test("the queue's shared pause and limit apply to the runner", async (t) => {
  t.after(() => setShared({}));
  const release = deferred();
  const runs: string[] = [];
  const run: GenerationRecipeRun = async ({ input, part }) => {
    await part("a", {}, async () => {
      runs.push(`${input} a`);
      await release.promise;
    });
    await part("b", {}, async () => void runs.push(`${input} b`));
  };
  await setShared({ maxConcurrent: 1 });
  const one = await enqueue("shared", "one");
  await sleep(5);
  const two = await enqueue("shared", "two");
  worker(t, "shared", run);
  await waitFor("the first job to start", async () => runs.length === 1);
  await sleep(100);
  assert.deepEqual(runs, ["one a"], "the limit of 1 holds the second job back");
  assert.equal((await job(two)).status, "queued");

  await setShared({ paused: true, maxConcurrent: 1 });
  release.resolve();
  await jobStatus(one, "queued");
  assert.equal((await parts(one)).a.status, "completed");
  assert.equal((await job(one)).leaseToken, null);
  await sleep(100);
  assert.deepEqual(runs, ["one a"], "nothing starts during the shared pause");

  // A pause longer than the deadline doesn't use it up.
  await db.generationJob.update({ where: { id: two }, data: { deadlineAt: new Date(Date.now() + 200) } });
  await sleep(300);
  await setShared({ maxConcurrent: 1 });
  await jobStatus(one, "completed");
  await jobStatus(two, "completed");
  assert.equal(runs.filter((entry) => entry === "one a").length, 1);
});

test("the worker leaves alone jobs it has no recipe for, and does nothing with no jobs", async (t) => {
  let runs = 0;
  const id = await enqueue("someone-elses");
  const idle = worker(t, "unused", async () => {
    runs += 1;
  });
  const empty = createGenerationWorker({ recipes: new Map(), pollMs: 20 });
  t.after(() => empty.close());
  await sleep(100);
  assert.equal(runs, 0);
  assert.equal(idle.running.size, 0);
  assert.equal(empty.running.size, 0);
  const untouched = await job(id);
  assert.equal(untouched.status, "queued");
  assert.equal(untouched.leaseToken, null);
  await db.generationJob.delete({ where: { id } });
});

test("close lets go of running jobs so another worker can take them at once", async (t) => {
  let runs = 0;
  const run: GenerationRecipeRun = async ({ part }) => {
    await part("a", {}, async () => {
      runs += 1;
      if (runs === 1) await new Promise(() => {});
    });
  };
  const id = await enqueue("close");
  const first = createGenerationWorker({ recipes: new Map([["close", run]]), pollMs: 20 });
  await waitFor("the part to start", async () => runs === 1);
  await first.close();
  const released = await job(id);
  assert.equal(released.status, "processing");
  assert.equal(released.leaseToken, null);
  worker(t, "close", run);
  await jobStatus(id, "completed");
  assert.equal(runs, 2);
});

test("boot starts one worker, only in the Node.js runtime, never while AI is blocked", async (t) => {
  const saved = { block: process.env.FRENCHPREP_BLOCK_AI, runtime: process.env.NEXT_RUNTIME };
  const globalRunner = globalThis as unknown as {
    frenchprepGenerationRunner: { worker: { close(): Promise<void> } | null };
  };
  const restore = (key: string, value?: string) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  t.after(async () => {
    restore("FRENCHPREP_BLOCK_AI", saved.block);
    restore("NEXT_RUNTIME", saved.runtime);
    await globalRunner.frenchprepGenerationRunner.worker?.close();
    globalRunner.frenchprepGenerationRunner.worker = null;
  });

  let runs = 0;
  registerGenerationRecipe("boot", async () => {
    runs += 1;
  });
  const id = await enqueue("boot");

  process.env.FRENCHPREP_BLOCK_AI = "1";
  process.env.NEXT_RUNTIME = "nodejs";
  await register();
  assert.equal(bootGenerationWorker(), null);
  await sleep(100);
  assert.equal(runs, 0, "nothing runs while AI is blocked");
  assert.equal((await job(id)).status, "queued");

  delete process.env.FRENCHPREP_BLOCK_AI;
  process.env.NEXT_RUNTIME = "edge";
  await register();
  assert.equal(globalRunner.frenchprepGenerationRunner.worker, null, "edge doesn't start it");

  process.env.NEXT_RUNTIME = "nodejs";
  await register();
  const started = globalRunner.frenchprepGenerationRunner.worker;
  assert.ok(started);
  await register();
  assert.equal(bootGenerationWorker(), started, "a second start reuses the same worker");
  await jobStatus(id, "completed");
  assert.equal(runs, 1);
});
