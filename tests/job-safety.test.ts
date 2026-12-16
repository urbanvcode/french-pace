// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { db } from "../src/lib/db";
import {
  changeAIQueue,
  listAIQueueJobs,
  queuedGeneration,
  runAIJob,
  runAIQueue,
  setQueueConcurrency,
  withAIQueue,
} from "../src/lib/ai/request-queue";
import { mayStartRequestCall, patchRequestJob, createRequestJob, requestCheckpoints, requestTelemetry, saveRequestCheckpoint } from "../src/lib/ai/request-jobs";
import { DB_WRITE_WAITS_MS, isTransientDbError, retryDbWrite } from "../src/lib/generation/runner/db-retry";
import { LEASE_MS, RunnerInterrupt, claimNextJob, readTelemetry, sweepJobs } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker, leaseRunsOut, type GenerationRecipeRun } from "../src/lib/generation/runner/worker";

/** Every wait here ends: a fault fails its test with a named reason, it doesn't hang the suite. */
const test = (name: string, run: () => Promise<void> | void) => base(name, { timeout: 45_000 }, run);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(what: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
function held() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { opened, open };
}
let names = 0;
const post = (name = `s${++names}`) =>
  new Request(`http://127.0.0.1:3000/api/test/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "test" }),
  });
const job = async (label: string) => (await listAIQueueJobs()).find((item) => item.label === label);
const row = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
const socketTimeout = () => Object.assign(new Error("Socket timeout (the database failed to respond to a query within the configured timeout)."), { code: "P1008" });

/** Fails a Prisma call the next `times` times it matches, as a lost wait for the lock does. */
function failWrites(
  model: "generationJob" | "generationPart",
  method: string,
  matches: (args: { data?: { status?: string } }) => boolean,
  times: number,
) {
  const client = db as unknown as Record<string, unknown>;
  const delegate = client[model] as Record<string, unknown>;
  let failed = 0;
  client[model] = new Proxy(delegate, {
    get(target, key, receiver) {
      if (key !== method) return Reflect.get(target, key, receiver);
      return async (args: { data?: { status?: string } }) => {
        if (failed < times && matches(args)) {
          failed++;
          throw socketTimeout();
        }
        return (target[method] as (a: unknown) => Promise<unknown>)(args);
      };
    },
  });
  return { failed: () => failed, restore: () => void (client[model] = delegate) };
}

const workers: { close(): Promise<void> }[] = [];
const restores: (() => void)[] = [];
/** Fails the next transactions, as a lost wait for the lock does, once armed. */
function failTransactions(times: number) {
  const client = db as unknown as { $transaction: (...args: unknown[]) => Promise<unknown> };
  const original = client.$transaction;
  let failures = 0;
  let armed = false;
  client.$transaction = async function (this: unknown, ...args: unknown[]) {
    if (armed && failures < times) {
      failures++;
      throw socketTimeout();
    }
    return original.apply(db, args);
  };
  restores.push(() => void (client.$transaction = original));
  return { arm: () => void (armed = true), failures: () => failures };
}
afterEach(async () => {
  restores.splice(0).forEach((restore) => restore());
  await Promise.all(workers.splice(0).map((worker) => worker.close()));
  await changeAIQueue("delete");
  await changeAIQueue("resume");
  await setQueueConcurrency(3);
  await db.generationJob.deleteMany();
});

const engineJob = (id: string, recipe: string) =>
  db.generationJob.create({ data: { id, owner: "t", recipe, provider: "none", deadlineAt: new Date(Date.now() + 60_000) } });

// ---- 1. A run that lost its lease ------------------------------------------------------

test("the lease counts as run out at the last beat of its time, not a beat after it", () => {
  assert.equal(leaseRunsOut(2, LEASE_MS, 10_000), false);
  assert.equal(leaseRunsOut(3, LEASE_MS, 10_000), true, "30 s of beats have passed on a 30 s lease");
  assert.equal(leaseRunsOut(24, 2_000, 80), false);
  assert.equal(leaseRunsOut(25, 2_000, 80), true);
});

test("a request worker never claims a job left processing, only a queued one", async () => {
  await db.generationJob.create({
    data: { id: "job-left", owner: "t", recipe: "safe", provider: "none", status: "processing", deadlineAt: new Date(Date.now() + 60_000) },
  });
  await engineJob("job-waiting", "safe");
  const claimed = await claimNextJob(["safe"], "token", 5_000, [], { takeOver: false });
  assert.equal(claimed?.id, "job-waiting");
  assert.equal(await claimNextJob(["safe"], "token2", 5_000, [], { takeOver: false }), null);
  assert.equal((await claimNextJob(["safe"], "token3", 5_000, []))?.id, "job-left", "an engine worker still takes over");
});

test("a job that lost its run fails, for an explicit retry, and one still running is left alone", async () => {
  const processing = { owner: "t", recipe: "safe", provider: "none", status: "processing", deadlineAt: new Date(Date.now() + 60_000) };
  await db.generationJob.create({ data: { id: "job-lost", ...processing } });
  await db.generationJob.create({ data: { id: "job-running-here", ...processing } });
  await db.generationJob.create({ data: { id: "job-leased", ...processing, leaseToken: "x", leaseUntil: new Date(Date.now() + 60_000) } });
  await sweepJobs(["safe"], { unknownRecipes: false, failOrphans: ["job-running-here"] });
  const lost = await row("job-lost");
  assert.equal(lost.status, "failed");
  assert.equal(readTelemetry(lost.telemetryJson).error?.code, "lease_lost");
  assert.equal((await row("job-running-here")).status, "processing");
  assert.equal((await row("job-leased")).status, "processing");
});

test("with takeover off, a refused renewal aborts the run at once and fails the job, and it runs once", async () => {
  let runs = 0;
  let aborted: unknown;
  const recipes = new Map<string, GenerationRecipeRun>([
    ["refused", async ({ signal }) => {
      runs++;
      await new Promise<void>((_, reject) => signal.addEventListener("abort", () => {
        aborted = signal.reason;
        reject(signal.reason);
      }));
    }],
  ]);
  await engineJob("job-refused", "refused");
  const worker = createGenerationWorker({ recipes, pollMs: 25, heartbeatMs: 30, leaseMs: 5_000, takeOver: false, renew: async () => false });
  workers.push(worker);
  await until("the job to fail", async () => (await row("job-refused")).status === "failed");
  assert.ok(aborted instanceof RunnerInterrupt && aborted.kind === "lease-lost", "its signal aborted");
  assert.equal(readTelemetry((await row("job-refused")).telemetryJson).error?.code, "lease_lost");
  await sleep(200);
  assert.equal(runs, 1, "it isn't run again by itself");
});

test("with takeover off, renewals going unanswered don't end a healthy run, since nothing can claim it", async () => {
  const gate = held();
  let began = false;
  const recipes = new Map<string, GenerationRecipeRun>([
    ["stalled", async () => {
      began = true;
      await gate.opened;
    }],
  ]);
  await engineJob("job-stalled", "stalled");
  const worker = createGenerationWorker({ recipes, pollMs: 25, heartbeatMs: 10, leaseMs: 40, takeOver: false, renew: () => new Promise(() => {}) });
  workers.push(worker);
  await until("the run", () => began);
  await sleep(250);
  gate.open();
  await until("the job to finish", async () => (await row("job-stalled")).status === "completed");
});

test("with takeover on, unanswered renewals still stop the run, and it is picked up again", async () => {
  let runs = 0;
  const recipes = new Map<string, GenerationRecipeRun>([
    ["taken", async ({ signal }) => {
      runs++;
      if (runs === 1) await new Promise<void>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    }],
  ]);
  await engineJob("job-taken", "taken");
  let renewals = 0;
  const worker = createGenerationWorker({
    recipes, pollMs: 25, heartbeatMs: 10, leaseMs: 40,
    renew: () => (renewals++ === 0 ? new Promise(() => {}) : Promise.resolve(true)),
  });
  workers.push(worker);
  await until("the second run to finish", async () => (await row("job-taken")).status === "completed");
  assert.equal(runs, 2);
});

test("a route that lost its job makes no further paid call and saves no reply", async () => {
  const gate = held();
  let began = false;
  let paid = 0;
  const route = withAIQueue("Perdu", async () => {
    began = true;
    await gate.opened;
    await queuedGeneration("test", "after losing it", {}, async () => `paid ${++paid}`);
    return Response.json({ late: true });
  });
  const pending = route(post());
  await until("the route", () => began);
  const { id } = (await job("Perdu"))!;
  await db.generationJob.update({ where: { id }, data: { leaseToken: "another-run" } });
  gate.open();
  // The job now belongs to another run, so nothing here ends it: this answers the caller.
  await sleep(300);
  await changeAIQueue("stop", id);
  await pending;
  assert.equal(paid, 0, "the paid call didn't start");
  assert.equal(requestTelemetry(await row(id)).response, undefined, "no reply saved");
});

test("the request worker doesn't rerun a job left processing: it fails it, and the route isn't reached", async () => {
  const id = await createRequestJob({ path: "/api/test/left", method: "POST", body: "{}", contentType: "application/json" }, "Laissé", {});
  await db.generationJob.update({ where: { id }, data: { status: "processing" } });
  await runAIQueue("http://127.0.0.1:1");
  const left = await row(id);
  assert.equal(left.status, "failed");
  assert.equal(readTelemetry(left.telemetryJson).error?.code, "lease_lost", "not a failed attempt to reach the route");
});

test("a route that lost its job doesn't get even a saved reply back", async () => {
  const gate = held();
  let began = false;
  let answer = "";
  const route = withAIQueue("Sans réponse gardée", async () => {
    began = true;
    await gate.opened;
    answer = await queuedGeneration("test", "saved", {}, async () => "paid").catch((error: Error) => `refused: ${error.name}`);
    return Response.json({});
  });
  const pending = route(post());
  await until("the route", () => began);
  const { id } = (await job("Sans réponse gardée"))!;
  await saveRequestCheckpoint(id, {
    id: "saved",
    hash: createHash("sha256").update(JSON.stringify(["test", "saved", {}])).digest("hex"),
    slot: 0,
    output: "the saved reply",
    group: null,
  });
  await db.generationJob.update({ where: { id }, data: { leaseToken: "another-run" } });
  gate.open();
  await until("the route's call to end", () => answer);
  assert.equal(answer, "refused: AbortError");
  await changeAIQueue("stop", id);
  await pending;
});

test("a reply written by a run that lost its job is dropped", async () => {
  const id = await createRequestJob({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }, "Clôture", {});
  await db.generationJob.update({ where: { id }, data: { leaseToken: "new-run" } });
  assert.equal(await patchRequestJob(id, { response: "stale" }, "old-run"), false);
  assert.equal(requestTelemetry(await row(id)).response, undefined);
  assert.equal(await patchRequestJob(id, { response: "fresh" }, "new-run"), true);
  assert.equal(requestTelemetry(await row(id)).response, "fresh");
});

test("the last check before a paid call answers for the run that asks", async () => {
  const id = await createRequestJob({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }, "Clé", {});
  assert.equal(await mayStartRequestCall(id, "mine"), false, "queued: nothing may start");
  await db.generationJob.update({ where: { id }, data: { status: "processing", leaseToken: "mine" } });
  assert.equal(await mayStartRequestCall(id, "mine"), true);
  assert.equal(await mayStartRequestCall(id, "theirs"), false);
  await db.generationJob.update({ where: { id }, data: { status: "paused" } });
  assert.equal(await mayStartRequestCall(id, "mine"), true, "a parallel call's pause doesn't fail a call past its gate");
  await db.generationJob.update({ where: { id }, data: { status: "stopped", leaseToken: null } });
  assert.equal(await mayStartRequestCall(id), false);
});

const runtimeOf = () =>
  (globalThis as unknown as {
    frenchprepAIQueue: {
      token: string;
      controllers: Map<string, AbortController>;
      scopes: { run: <T>(scope: unknown, run: () => T) => T };
    };
  }).frenchprepAIQueue;
const directJob = (label: string) =>
  createRequestJob({ path: "", method: "DIRECT", body: "{}", contentType: "application/json" }, label, { direct: true });

test("a call past its gate still stops at the last check, and pays nothing", async () => {
  const id = await directJob("Hors cours");
  // The gate lets this through, as it only refuses an ended job. The last check needs one running.
  await db.generationJob.update({ where: { id }, data: { status: "queued" } });
  let paid = 0;
  await assert.rejects(
    runtimeOf().scopes.run({ id, cursor: 0, controller: new AbortController() }, () =>
      queuedGeneration("test", "not running", {}, async () => `paid ${++paid}`),
    ),
    { name: "AbortError" },
  );
  assert.equal(paid, 0);
});

test("a run that loses its job as its call starts doesn't write the call's details", async () => {
  const id = await directJob("Détails");
  await db.generationJob.update({ where: { id }, data: { leaseToken: "mine" } });
  // Lost in the moment after the last check, which is when nothing else can stop the write.
  const client = db as unknown as Record<string, unknown>;
  const delegate = client.generationJob as Record<string, (args: unknown) => Promise<unknown>>;
  client.generationJob = new Proxy(delegate, {
    get(target, key, receiver) {
      if (key !== "updateMany") return Reflect.get(target, key, receiver);
      return async (args: { where: { status?: unknown } }) => {
        const result = await target.updateMany(args);
        if (args.where.status) await target.update({ where: { id }, data: { leaseToken: "another-run" } });
        return result;
      };
    },
  });
  restores.push(() => void (client.generationJob = delegate));
  await assert.rejects(
    runtimeOf().scopes.run({ id, cursor: 0, controller: new AbortController(), lease: "mine" }, () =>
      queuedGeneration("test", "lost now", {}, async () => "paid for"),
    ),
    { name: "AbortError" },
    "the run stops at its next gate",
  );
  assert.equal(requestTelemetry(await row(id)).startedAt, undefined, "no details from a run that lost the job");
  assert.equal((await requestCheckpoints(id)).length, 1, "but the reply was paid for, so it is kept");
});

test("a route that lost its job while finishing saves no reply", async () => {
  let finished = false;
  const pending = withAIQueue("Fin perdue", async () => {
    const { id } = (await job("Fin perdue"))!;
    await db.generationJob.update({ where: { id }, data: { leaseToken: "another-run" } });
    finished = true;
    return Response.json({ late: true });
  })(post());
  await until("the route", () => finished);
  const { id } = (await job("Fin perdue"))!;
  await sleep(300);
  assert.equal(requestTelemetry(await row(id)).response, undefined);
  assert.notEqual((await db.generationPart.findFirstOrThrow({ where: { jobId: id } })).status, "completed");
  await changeAIQueue("stop", id);
  await pending;
});

test("a route reached with its job's token runs only if its job may go on", async () => {
  const id = await directJob("Rejoué");
  await db.generationJob.update({ where: { id }, data: { status: "stopped" } });
  const { controllers, token } = runtimeOf();
  controllers.set(id, new AbortController());
  let ran = 0;
  const route = withAIQueue("Rejoué", async () => {
    ran++;
    return Response.json({});
  });
  const reached = (name: string, jobToken: string) =>
    route(
      new Request(`http://127.0.0.1:3000/api/test/${name}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-frenchprep-ai-job": id, "x-frenchprep-ai-token": jobToken },
        body: JSON.stringify({ provider: "test", name }),
      }),
    );
  try {
    assert.equal((await reached("stopped", token)).status, 409);
    assert.equal(ran, 0, "the gate holds a route on a stopped job");
    // Someone else's token gets no way into the job: it is a request like any other.
    assert.equal((await reached("wrong-token", "not-the-token")).status, 200);
    assert.equal(ran, 1);
    assert.equal((await row(id)).status, "stopped");
  } finally {
    controllers.delete(id);
  }
  assert.equal((await reached("no-run", token)).status, 409, "no run to join");
  assert.equal(ran, 1);
});

// ---- A call already sent ---------------------------------------------------------------

/** A provider that ignores its abort, so its call stays out after Stop. */
function stubbornRoute(label: string) {
  const answer = held();
  let paid = 0;
  let began = false;
  const route = withAIQueue(label, async () =>
    Response.json({
      result: await queuedGeneration("test", "the call", {}, async () => {
        paid++;
        began = true;
        await answer.opened;
        return `reply ${paid}`;
      }),
    }),
  );
  return { route, answer, paid: () => paid, began: () => began };
}

test("after Stop and Retry, a call still out answers for both runs and is paid once", async () => {
  const call = stubbornRoute("Encore dehors");
  assert.equal(call.paid(), 0);
  const first = call.route(post("out"));
  await until("the call", call.began);
  const { id } = (await job("Encore dehors"))!;
  await changeAIQueue("stop", id);
  assert.equal((await first).status, 409);
  await changeAIQueue("retry", id);
  const second = call.route(post("out"));
  await sleep(300);
  assert.equal(call.paid(), 1, "the new run waits for the call already sent");
  call.answer.open();
  assert.deepEqual(await (await second).json(), { result: "reply 1" });
  assert.equal(call.paid(), 1);
  assert.equal((await requestCheckpoints(id)).length, 1);
});

test("a call still out after the wait fails the new run instead of paying twice, and a later retry uses its reply", async () => {
  const call = stubbornRoute("Sans réponse");
  const first = call.route(post("silent"));
  await until("the call", call.began);
  const { id } = (await job("Sans réponse"))!;
  await changeAIQueue("stop", id);
  await first;
  await changeAIQueue("retry", id);
  const second = await call.route(post("silent"));
  assert.equal(second.status, 400);
  assert.match((await second.json()).error, /encore attendue/u);
  assert.equal(call.paid(), 1, "no second paid call");
  assert.equal((await row(id)).status, "failed");

  call.answer.open();
  await until("the late reply to be saved", async () => (await requestCheckpoints(id)).length === 1);
  await changeAIQueue("retry", id);
  assert.deepEqual(await (await call.route(post("silent"))).json(), { result: "reply 1" });
  assert.equal(call.paid(), 1);
});

test("a new run gets its own 5 s for a call still out, past the wait for the route", async () => {
  const call = stubbornRoute("Deux attentes");
  const first = call.route(post("two-waits"));
  await until("the call", call.began);
  const { id } = (await job("Deux attentes"))!;
  await changeAIQueue("stop", id);
  await first;
  await changeAIQueue("retry", id);
  const second = call.route(post("two-waits"));
  // The route's wait takes 5 s. This answer comes during the call's own wait after that.
  await sleep(6_500);
  call.answer.open();
  assert.deepEqual(await (await second).json(), { result: "reply 1" });
  assert.equal(call.paid(), 1);
});

test("two identical calls of one run aren't held back by each other", async () => {
  const gate = held();
  let paid = 0;
  const route = withAIQueue("Parallèle", async () => {
    const reply = () => queuedGeneration("test", "same", {}, async () => {
      const mine = ++paid;
      await gate.opened;
      return `reply ${mine}`;
    });
    // The second starts once the first is out, so it would see it if it looked.
    const first = reply();
    await until("the first call", () => paid === 1);
    return Response.json({ both: await Promise.all([first, reply()]) });
  });
  const pending = route(post());
  await until("both calls, with no wait between them", () => paid === 2, 3_000);
  gate.open();
  assert.equal((await pending).status, 200);
});

test("a retry waits for the stopped run's route code to end before starting it again", async () => {
  const finishing = held();
  let running = 0;
  let peak = 0;
  let runs = 0;
  const route = withAIQueue("Fin de route", async () => {
    running++;
    runs++;
    peak = Math.max(peak, running);
    if (runs === 1) await finishing.opened;
    running--;
    return Response.json({ ok: true });
  });
  const first = route(post("overlap"));
  await until("the first run", () => runs === 1);
  const { id } = (await job("Fin de route"))!;
  await changeAIQueue("stop", id);
  await first;
  await changeAIQueue("retry", id);
  const second = route(post("overlap"));
  await sleep(300);
  assert.equal(runs, 1, "the retry is waiting");
  finishing.open();
  assert.equal((await second).status, 200);
  assert.equal(peak, 1, "never two at once");
});

// ---- 2. Final writes -------------------------------------------------------------------

test("retryDbWrite repeats a lost wait for the lock, not any other error, and gives up in the end", async () => {
  let tries = 0;
  assert.equal(await retryDbWrite(async () => (++tries < 3 ? Promise.reject(socketTimeout()) : "done"), [1, 1, 1]), "done");
  assert.equal(tries, 3);
  tries = 0;
  await assert.rejects(retryDbWrite(async () => { tries++; throw new Error("no such column"); }, [1, 1, 1]), /no such column/u);
  assert.equal(tries, 1, "a real fault isn't repeated");
  tries = 0;
  await assert.rejects(retryDbWrite(async () => { tries++; throw socketTimeout(); }, [1, 1]), /Socket timeout/u);
  assert.equal(tries, 3);
  for (const message of ["Socket timeout", "database is locked", "Transaction API error: Unable to start a transaction in the given time."])
    assert.equal(isTransientDbError(new Error(message)), true, message);
  assert.equal(isTransientDbError(new Error("Unique constraint failed")), false);
  assert.ok(DB_WRITE_WAITS_MS.reduce((sum, wait) => sum + wait, 0) >= 60_000, "about a minute, well past any busy spell");
});

test("a job's completing write that loses its wait for the lock is retried, and the job ends at once", async () => {
  const recipes = new Map<string, GenerationRecipeRun>([["final-done", async () => {}]]);
  await engineJob("job-final-done", "final-done");
  const fails = failWrites("generationJob", "updateMany", (args) => args.data?.status === "completed", 2);
  restores.push(fails.restore);
  const worker = createGenerationWorker({ recipes, pollMs: 25, leaseMs: 60_000 });
  workers.push(worker);
  await until("the job to end", async () => (await row("job-final-done")).status === "completed", 10_000);
  assert.equal(fails.failed(), 2);
});

test("a job's failing write that loses its wait for the lock is retried, and the job ends at once", async () => {
  const failing = failTransactions(2);
  const recipes = new Map<string, GenerationRecipeRun>([
    ["final-failed", async () => {
      failing.arm();
      throw new Error("Panne.");
    }],
  ]);
  await engineJob("job-final-failed", "final-failed");
  const worker = createGenerationWorker({ recipes, pollMs: 25, leaseMs: 60_000 });
  workers.push(worker);
  await until("the job to end", async () => (await row("job-final-failed")).status === "failed", 10_000);
  assert.equal(failing.failures(), 2);
  assert.equal(readTelemetry((await row("job-final-failed")).telemetryJson).error?.message, "Panne.");
});

test("a read that loses the lock's wait just after a claim doesn't strand the job", async () => {
  await engineJob("job-claimed", "safe");
  const fails = failWrites("generationJob", "findUniqueOrThrow", () => true, 2);
  restores.push(fails.restore);
  const claimed = await claimNextJob(["safe"], "token", 5_000);
  assert.equal(claimed?.id, "job-claimed");
  assert.equal(fails.failed(), 2);
});

test("a check that failed is asked for again while a caller waits", async () => {
  await changeAIQueue("pause");
  let ran = false;
  const pending = withAIQueue("Réveil", async () => {
    ran = true;
    return Response.json({ ok: true });
  })(post());
  await until("the job to wait", async () => !!(await job("Réveil")));
  // Lifted with no wake: only the waiting caller can start it now.
  const settings = await db.practiceSession.findUniqueOrThrow({ where: { id: "ai-queue-settings" } });
  await db.practiceSession.update({ where: { id: settings.id }, data: { metaJson: JSON.stringify({ ...JSON.parse(settings.metaJson!), paused: false }) } });
  assert.equal((await pending).status, 200);
  assert.equal(ran, true);
});

test("a job ending starts the next at once, with no timer and nothing else asking", async () => {
  await setQueueConcurrency(1);
  const ran: string[] = [];
  const recipes = new Map<string, GenerationRecipeRun>([
    ["one-at-a-time", async ({ jobId }) => {
      ran.push(jobId);
    }],
  ]);
  await engineJob("job-next-1", "one-at-a-time");
  await engineJob("job-next-2", "one-at-a-time");
  const worker = createGenerationWorker({ recipes, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  workers.push(worker);
  await until("both jobs to run", () => ran.length === 2, 5_000);
});

test("a pause's final write is retried too", async () => {
  const gate = held();
  const began = held();
  const recipes = new Map<string, GenerationRecipeRun>([
    ["pausing", async ({ part }) => {
      await part("a", {}, async () => {
        began.open();
        await gate.opened;
        return 1;
      });
      await part("b", {}, async () => 2);
    }],
  ]);
  await engineJob("job-pausing", "pausing");
  const worker = createGenerationWorker({ recipes, pollMs: 25, leaseMs: 60_000 });
  workers.push(worker);
  await began.opened;
  await db.generationJob.update({ where: { id: "job-pausing" }, data: { status: "pausing" } });
  const fails = failWrites("generationJob", "updateMany", (args) => args.data?.status === "paused", 2);
  restores.push(fails.restore);
  gate.open();
  await until("the pause", async () => (await row("job-pausing")).status === "paused", 10_000);
  assert.equal(fails.failed(), 2);
});

test("a real write lock held past Prisma's wait doesn't strand a job", async () => {
  const file = process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", "");
  const gate = held();
  const began = held();
  const recipes = new Map<string, GenerationRecipeRun>([
    ["locked", async () => {
      began.open();
      await gate.opened;
    }],
  ]);
  await engineJob("job-locked", "locked");
  const worker = createGenerationWorker({ recipes, pollMs: 50, leaseMs: 120_000 });
  workers.push(worker);
  await began.opened;
  const holder = new DatabaseSync(file, { timeout: 10_000 }); // It waits its turn too: a worker may be writing.
  holder.exec("BEGIN IMMEDIATE");
  const release = setTimeout(() => holder.exec("COMMIT"), 6_500);
  try {
    gate.open();
    await until("the job to complete", async () => (await row("job-locked")).status === "completed", 25_000);
  } finally {
    clearTimeout(release);
    try {
      holder.exec("COMMIT");
    } catch {}
    holder.close();
  }
});

test("a reply that loses the lock's wait while saving isn't lost, so nothing is paid again", async () => {
  const failing = failTransactions(2);
  let paid = 0;
  const route = withAIQueue("Réponse gardée", async () =>
    Response.json({
      result: await queuedGeneration("test", "kept", {}, async () => {
        paid++;
        // The call's details are written by now, so the next write is the reply's.
        await sleep(300);
        failing.arm();
        return "the reply";
      }),
    }),
  );
  const reply = await route(post());
  assert.deepEqual(await reply.json(), { result: "the reply" });
  assert.equal(failing.failures(), 2);
  assert.equal(paid, 1);
  assert.equal((await requestCheckpoints((await job("Réponse gardée"))!.id)).length, 1);
});

test("a job with no route ends even if its last write loses the lock's wait", async () => {
  const failing = failTransactions(2);
  const result = await runAIJob("Dernière écriture", async () => {
    failing.arm();
    return "done";
  });
  assert.equal(result, "done");
  assert.equal(failing.failures(), 2);
  assert.equal((await job("Dernière écriture"))?.status, "completed");
});

test("a caller waiting on a job survives a read that loses the lock's wait", async () => {
  const fails = failWrites("generationJob", "findUniqueOrThrow", () => true, 2);
  restores.push(fails.restore);
  const route = withAIQueue("Lecture", async () => Response.json({ ok: true }));
  assert.equal((await route(post())).status, 200);
  assert.ok(fails.failed() >= 1);
});

// ---- The app's own wait ----------------------------------------------------------------

test("the app waits 15 s for the write lock, which still fits inside a lease several times over", () => {
  const url = /url\s*=\s*"([^"]+)"/u.exec(readFileSync("prisma/schema.prisma", "utf8"))![1];
  assert.match(url, /^file:\.\/dev\.db\?/u, "the same file as ever");
  const seconds = Number(new URLSearchParams(url.split("?")[1]).get("socket_timeout"));
  assert.equal(seconds, 15);
  assert.ok(seconds * 1000 * 2 <= LEASE_MS, "a stuck renewal can fail and try again before the lease ends");
});

test("that setting is what decides how long a write waits for the lock", async () => {
  const url = process.env.FRENCHPREP_TEST_DATABASE_URL!;
  const file = url.replace("file:", "");
  const clientWith = (seconds: number) => new PrismaClient({ datasources: { db: { url: `${url}?socket_timeout=${seconds}` } } });
  const short = clientWith(1);
  const long = clientWith(15);
  const holder = new DatabaseSync(file, { timeout: 10_000 }); // It waits its turn too: a worker may be writing.
  await short.$connect();
  await long.$connect();
  holder.exec("BEGIN IMMEDIATE");
  const release = setTimeout(() => holder.exec("COMMIT"), 6_000);
  try {
    const write = (client: PrismaClient) => client.generationJob.updateMany({ where: { id: "no-such-job" }, data: { status: "failed" } });
    await assert.rejects(write(short), (error) => isTransientDbError(error), "1 s isn't long enough, and it reads as a lost wait");
    const started = Date.now();
    await write(long);
    assert.ok(Date.now() - started >= 3_000, "15 s waited for the lock and landed");
  } finally {
    clearTimeout(release);
    try {
      holder.exec("COMMIT");
    } catch {}
    holder.close();
    await short.$disconnect();
    await long.$disconnect();
  }
});
