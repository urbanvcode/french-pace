// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { db } from "../src/lib/db";
import {
  compileGenerationRecipe,
  readGenerationResult,
} from "../src/lib/generation/engine";
import type { GenerationProvider } from "../src/lib/generation/providers/types";
import {
  changeGenerationJob,
  claimNextJob,
  enqueueGenerationJob,
  MAX_JOB_RESTARTS,
  jobControllers,
  RunnerInterrupt,
  readTelemetry,
  renewLease,
} from "../src/lib/generation/runner/jobs";
import {
  createGenerationWorker,
  type GenerationWorker,
} from "../src/lib/generation/runner/worker";
import { MAX_PROVIDER_CALLS } from "../src/lib/generation/runner/provider-calls";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function deferred<T>() {
  let settled = false;
  let done!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (done = resolve));
  return {
    promise,
    resolve(value: T) {
      settled = true;
      done(value);
    },
    get settled() {
      return settled;
    },
  };
}
async function until(label: string, check: () => unknown | Promise<unknown>) {
  const end = Date.now() + 15_000;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const job = (id: string) =>
  db.generationJob.findUniqueOrThrow({ where: { id } });
const row = (id: string) =>
  db.generationPart.findUniqueOrThrow({
    where: { jobId_key: { jobId: id, key: "a" } },
  });
const receipt = async (id: string, index = "0") =>
  JSON.parse((await row(id)).timingsJson).calls?.[index];

async function fixture(
  t: { after(fn: () => Promise<void>): void },
  name: string,
  reply: (call: number) => Promise<string> | string,
  options: {
    waitMs?: number;
    deadlineMs?: number;
    afterResponse?: (body: number) => Promise<void>;
    callsPerBody?: number;
    prompt?: () => string;
    valid?: () => boolean;
  } = {},
) {
  const workers: GenerationWorker[] = [];
  const controllers = new Set<AbortController>();
  let calls = 0;
  let runs = 0;
  let bodies = 0;
  const signals: AbortSignal[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({
      schemaOutput: false,
      jsonMode: false,
      image: false,
      audio: false,
      files: false,
    }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      signals.push(request.signal!);
      const text = await reply(++calls);
      return {
        text,
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  const compiled = compileGenerationRecipe({
    name,
    provider,
    parts: [
      {
        key: "a",
        check: () =>
          options.valid && !options.valid()
            ? [{ code: "invalid", severity: "critical", message: "invalid" }]
            : [],
        async run({ complete }) {
          const body = ++bodies;
          const texts: string[] = [];
          for (let index = 0; index < (options.callsPerBody ?? 1); index++)
            texts.push(
              (
                await complete({
                  prompt: `${options.prompt?.() ?? "request"} ${index}`,
                })
              ).text,
            );
          await options.afterResponse?.(body);
          return texts.join("+");
        },
      },
    ],
    assemble: { run: async ({ outputs }) => outputs },
  });
  const run: typeof compiled = async (context) => {
    runs++;
    const controller = jobControllers.get(context.jobId);
    if (controller) controllers.add(controller);
    await compiled(context);
  };
  const id = await enqueueGenerationJob({
    owner: "test",
    recipe: name,
    provider: "codex-cli",
    deadlineMs: options.deadlineMs,
  });
  const start = (
    extra: {
      renew?: typeof renewLease;
      leaseMs?: number;
      heartbeatMs?: number;
      pollMs?: number;
    } = {},
  ) => {
    const worker = createGenerationWorker({
      recipes: new Map([[name, run]]),
      leaseMs: 5_000,
      heartbeatMs: 60_000,
      pollMs: 20,
      providerCallWaitMs: options.waitMs ?? 500,
      ...extra,
    });
    workers.push(worker);
    return worker;
  };
  t.after(async () => {
    for (const controller of controllers)
      controller.abort(new RunnerInterrupt("shutdown"));
    for (const worker of workers.reverse()) await worker.close();
    await changeGenerationJob("stop", id);
  });
  const takeover = async () => {
    await db.generationJob.update({
      where: { id },
      data: { leaseUntil: new Date(Date.now() - 1) },
    });
    const next = start();
    await until("replacement recipe", () => runs >= 2);
    return next;
  };
  const status = async (expected: string) => {
    await until(
      `job ${expected}`,
      async () => (await job(id)).status === expected,
    );
    return job(id);
  };
  return {
    id,
    start,
    takeover,
    status,
    calls: () => calls,
    runs: () => runs,
    bodies: () => bodies,
    signals,
  };
}

test("a replacement waits for an old pending provider call and reuses its late response", async (t) => {
  const answer = deferred<string>();
  const f = await fixture(t, "call-pending", () => answer.promise, {
    waitMs: 2_000,
  });
  f.start();
  await until("first provider call", () => f.calls() === 1);
  await f.takeover();
  await until("replacement body", () => f.bodies() === 2);
  await sleep(100);
  assert.equal(
    f.calls(),
    1,
    "the replacement must not invoke the pending call",
  );
  assert.equal(f.signals[0].aborted, false, "the original run is still active");
  assert.equal((await job(f.id)).status, "processing");
  answer.resolve("paid response");
  await f.status("completed");
  assert.equal(f.calls(), 1);
  assert.deepEqual((await readGenerationResult(f.id))?.value, {
    a: "paid response",
  });
  assert.equal((await row(f.id)).attempts, 2);
});

test("a response received before the enclosing part saves is durable and reused on takeover", async (t) => {
  const received = deferred<void>();
  const savePart = deferred<void>();
  const f = await fixture(t, "call-before-part-save", () => "paid response", {
    afterResponse: async (body) => {
      if (body === 1) {
        received.resolve();
        await savePart.promise;
      }
    },
  });
  f.start();
  await until("response received", () => received.settled);
  assert.equal(
    (await row(f.id)).outputJson,
    null,
    "the enclosing part has not saved",
  );
  await f.takeover();
  await f.status("completed");
  assert.equal(
    f.calls(),
    1,
    "the received response must not be requested again",
  );
  const before = await row(f.id);
  savePart.resolve();
  await sleep(100);
  assert.deepEqual(
    await row(f.id),
    before,
    "the old part's late save is fenced out",
  );
  assert.deepEqual((await readGenerationResult(f.id))?.value, {
    a: "paid response",
  });
});

test("a bounded takeover wait permits one repeat and fences the superseded receipt", async (t) => {
  const first = deferred<string>();
  const f = await fixture(
    t,
    "call-bounded",
    (call) => (call === 1 ? first.promise : "replacement"),
    { waitMs: 200 },
  );
  f.start();
  await until("first call", () => f.calls() === 1);
  await f.takeover();
  await f.status("completed");
  assert.equal(f.calls(), 2);
  const saved = await receipt(f.id);
  assert.equal(saved.attempts, MAX_PROVIDER_CALLS);
  first.resolve("late old response");
  await sleep(100);
  assert.deepEqual(await receipt(f.id), saved);
  assert.deepEqual((await readGenerationResult(f.id))?.value, {
    a: "replacement",
  });
});

test("the call cap survives repeated lease loss and explicit Retry", async (t) => {
  const f = await fixture(t, "call-cap", () => new Promise(() => {}), {
    waitMs: 120,
  });
  const first = f.start();
  await until("first call", () => f.calls() === 1);
  await first.close();
  const second = f.start();
  await until("second call after bounded wait", () => f.calls() === 2);
  await second.close();
  f.start();
  await f.status("failed");
  assert.equal(f.calls(), MAX_PROVIDER_CALLS, "a third invocation is refused");
  assert.match(
    readTelemetry((await job(f.id)).telemetryJson).error!.message,
    /Limite d’appels/u,
  );
  await changeGenerationJob("retry", f.id);
  await f.status("failed");
  assert.equal(f.calls(), MAX_PROVIDER_CALLS, "Retry cannot reset the cap");
});

test("a pending-call grace is not reset by another takeover", async (t) => {
  const f = await fixture(t, "call-grace", () => new Promise(() => {}), {
    waitMs: 800,
  });
  const first = f.start();
  await until("first call", () => f.calls() === 1);
  await first.close();
  const second = f.start();
  await until(
    "grace recorded",
    async () => (await receipt(f.id))?.waitUntil != null,
  );
  const saved = await receipt(f.id);
  await second.close();
  f.start();
  await until("third recipe body", () => f.bodies() === 3);
  assert.equal((await receipt(f.id)).waitUntil, saved.waitUntil);
  assert.equal(f.calls(), 1);
});

test("the job deadline ends repeated self lease-loss while a provider call stays pending", async (t) => {
  // Advance only this test's clock; let real database work settle between beats.
  // Host delays must not consume the scenario before its self-aborts are exercised.
  const nativeTimeout = globalThis.setTimeout;
  const breathe = () =>
    new Promise<void>((resolve) => nativeTimeout(resolve, 5));
  const nativeUntil = async (
    label: string,
    check: () => unknown | Promise<unknown>,
  ) => {
    const end = performance.now() + 15_000;
    while (performance.now() < end) {
      if (await check()) return;
      await breathe();
    }
    throw new Error(`Timed out waiting for ${label}`);
  };
  t.mock.timers.enable({
    apis: ["Date", "setTimeout", "setInterval"],
    now: Date.now(),
  });
  const f = await fixture(t, "call-deadline", () => new Promise(() => {}), {
    waitMs: 10_000,
    deadlineMs: 1_200,
  });
  t.after(async () => t.mock.timers.reset());

  for (let index = 0; index <= MAX_JOB_RESTARTS + 1; index++) {
    const worker = f.start({
      leaseMs: 120,
      heartbeatMs: 20,
      // Only the first check, which claims at once, may run: after the self-abort releases the job,
      // a poll on this worker would claim it again before close() (it does when the host stalls
      // for a few milliseconds between the last beat and the close), and the next turn of this
      // loop would then find no run to read.
      pollMs: 60_000,
      renew: () => new Promise(() => {}),
    });
    await nativeUntil("the recipe body", () => f.bodies() > index);
    if (index === 0)
      await nativeUntil("the first provider call", () => f.calls() === 1);
    const controller = jobControllers.get(f.id)!;
    for (let beat = 0; beat < 7; beat++) {
      t.mock.timers.tick(20);
      await breathe();
    }
    assert.equal(
      (controller.signal.reason as RunnerInterrupt)?.kind,
      "lease-lost",
    );
    // Already self-aborted. Close before another automatic poll; the next worker
    // starts immediately, without consuming virtual time waiting for database I/O.
    await worker.close();
  }

  f.start({ leaseMs: 120, heartbeatMs: 20, renew: async () => true });
  await nativeUntil(
    "the final recipe body",
    () => f.bodies() > MAX_JOB_RESTARTS + 2,
  );
  const deadlineAt = (await job(f.id)).deadlineAt.getTime();
  while (Date.now() < deadlineAt) {
    t.mock.timers.tick(Math.min(20, deadlineAt - Date.now()));
    await breathe();
  }
  await nativeUntil(
    "job failed at its deadline",
    async () => (await job(f.id)).status === "failed",
  );
  const failed = await job(f.id);
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "deadline");
  assert.equal(
    readTelemetry(failed.telemetryJson).restarts,
    undefined,
    "F-E still releases self-lost leases",
  );
  assert.ok(
    f.runs() > MAX_JOB_RESTARTS,
    "repeated self-aborts cannot reset the deadline",
  );
  assert.equal(f.calls(), 1);
});

test("the fourth death still fails a job with a pending provider receipt", async (t) => {
  const f = await fixture(t, "call-deaths", () => new Promise(() => {}), {
    waitMs: 10_000,
  });
  const first = f.start();
  await until("first call", () => f.calls() === 1);
  await first.close();
  for (let death = 1; death <= MAX_JOB_RESTARTS + 1; death++) {
    await db.generationJob.update({
      where: { id: f.id },
      data: {
        status: "processing",
        leaseToken: `dead-${death}`,
        leaseUntil: new Date(Date.now() - 1),
      },
    });
    const claimed = await claimNextJob(["call-deaths"], `next-${death}`);
    assert.equal(claimed?.id ?? null, death <= MAX_JOB_RESTARTS ? f.id : null);
  }
  assert.equal((await job(f.id)).status, "failed");
  assert.equal(
    readTelemetry((await job(f.id)).telemetryJson).error?.code,
    "too_many_restarts",
  );
  assert.equal(f.calls(), 1);
});

test("several complete calls in one part keep separate receipts and replay in order", async (t) => {
  const savePart = deferred<void>();
  const received = deferred<void>();
  const f = await fixture(t, "call-ordinals", (call) => String(call), {
    callsPerBody: 2,
    afterResponse: async (body) => {
      if (body === 1) {
        received.resolve();
        await savePart.promise;
      }
    },
  });
  f.start();
  await until("response received", () => received.settled);
  await f.takeover();
  await f.status("completed");
  assert.equal(f.calls(), 2, "each ordinal is reused separately");
  assert.deepEqual((await readGenerationResult(f.id))?.value, { a: "1+2" });
  savePart.resolve();
});

test("a changed request cannot replay a different response and cannot reset its call count", async (t) => {
  let prompt = "old";
  const firstBody = deferred<void>();
  const received = deferred<void>();
  const f = await fixture(t, "call-request-hash", (call) => String(call), {
    prompt: () => prompt,
    afterResponse: async (body) => {
      if (body === 1) {
        received.resolve();
        await firstBody.promise;
      }
    },
  });
  f.start();
  await until("response received", () => received.settled);
  prompt = "new";
  await f.takeover();
  await f.status("completed");
  assert.equal(f.calls(), 2);
  assert.equal((await receipt(f.id)).attempts, 2);
  assert.deepEqual((await readGenerationResult(f.id))?.value, { a: "2" });
  firstBody.resolve();
});

test("a killed provider process leaves a durable reservation that the replacement waits for", async (t) => {
  const f = await fixture(t, "call-process-death", () => "replacement", {
    waitMs: 500,
  });
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "tests/generation/provider-call-child.ts"],
    {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  let errors = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (errors += chunk));
  t.after(async () => {
    child.kill("SIGKILL");
  });
  await until("child provider invocation", () => {
    if (child.exitCode !== null) throw new Error(errors);
    return output.includes("called");
  });
  child.kill("SIGKILL");
  await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  assert.equal(child.signalCode, "SIGKILL");
  f.start();
  await until(
    "persisted takeover grace",
    async () => (await receipt(f.id))?.waitUntil != null,
  );
  assert.equal(
    f.calls(),
    0,
    "the new process waits for the killed process's reservation",
  );
  await f.status("completed");
  assert.equal(f.calls(), 1, "only one replacement invocation");
  assert.equal((await receipt(f.id)).attempts, 2);
  assert.equal(readTelemetry((await job(f.id)).telemetryJson).restarts, 1);
});

test("a takeover waits while a received provider response is blocked before its first durable save", async (t) => {
  const persist = deferred<void>();
  let responseReceived = false;
  let held = false;
  const real = db.$transaction.bind(db) as (
    ...args: unknown[]
  ) => Promise<unknown>;
  const client = db as unknown as {
    $transaction: (...args: unknown[]) => Promise<unknown>;
  };
  t.after(async () => {
    persist.resolve();
    client.$transaction = real;
  });
  const f = await fixture(
    t,
    "call-before-receipt-save",
    () => {
      responseReceived = true;
      return "received response";
    },
    { waitMs: 2_000 },
  );
  client.$transaction = async (...args) => {
    if (responseReceived && !held) {
      held = true;
      await persist.promise;
    }
    return real(...args);
  };
  f.start();
  await until("received response blocked before save", () => held);
  assert.equal((await row(f.id)).outputJson, null);
  await f.takeover();
  await until("replacement body", () => f.bodies() === 2);
  await sleep(100);
  assert.equal(
    f.calls(),
    1,
    "a received but unsaved response must not immediately be requested again",
  );
  persist.resolve();
  await f.status("completed");
  assert.equal(f.calls(), 1);
  assert.deepEqual((await readGenerationResult(f.id))?.value, {
    a: "received response",
  });
});

test("Retry can replace a rejected saved response once without clearing the receipt cap", async (t) => {
  let valid = false;
  const f = await fixture(t, "call-invalid-retry", (call) => String(call), {
    valid: () => valid,
  });
  f.start();
  await f.status("failed");
  assert.equal(f.calls(), 3, "initial try and the two agreed repairs");
  valid = true;
  await changeGenerationJob("retry", f.id);
  await f.status("completed");
  assert.equal(f.calls(), 4, "only the failed repair is regenerated");
  const failedTry = await db.generationPart.findUniqueOrThrow({
    where: { jobId_key: { jobId: f.id, key: "a~r2" } },
  });
  assert.equal(JSON.parse(failedTry.timingsJson).calls["0"].attempts, 2);
});
