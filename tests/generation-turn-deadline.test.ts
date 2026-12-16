// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type DefectDraft, type GenerationRecipe, type RecipePart } from "../src/lib/generation/engine";
import { acquireCall, releaseCall, resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { publicError } from "../src/lib/generation/api/jobs";
import { MAX_TURN_WAIT_MS, changeGenerationJob, enqueueGenerationJob, readTelemetry, waitLimitError } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";

// Chunk 5.7, part 2: the job deadline stops counting while a job only waits for its turn.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const job = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
/** In line for a turn right now, past the first pause check. */
const inLine = () =>
  [...(globalThis as unknown as { frenchprepAIGateway: { waiters: Set<{ ready: boolean }> } }).frenchprepAIGateway.waiters]
    .filter((waiter) => waiter.ready).length;

const PROVIDER = "codex-cli";
/** Something else holds the provider's one slot until this is called. */
let freeSlot = () => {};
beforeEach(() => {
  process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "1";
  resetCallLimits();
  acquireCall(PROVIDER);
  let free = false;
  freeSlot = () => {
    if (free) return;
    free = true;
    releaseCall(PROVIDER);
  };
});
afterEach(() => {
  freeSlot();
  delete process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS;
  resetCallLimits();
});

function fakeProvider(reply: (request: CompletionRequest) => Promise<string> | string = (request) => request.prompt) {
  const calls: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: PROVIDER,
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: PROVIDER, configured: true, model: "fake" }),
    async complete(request) {
      calls.push(request);
      return { text: await reply(request), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls };
}
const part = (key: string, extra: Partial<RecipePart> = {}): RecipePart => ({
  key,
  stage: "document",
  run: async ({ complete, repair }) => (await complete({ prompt: `${key}${repair ? "!" : ""}` })).text,
  ...extra,
});
const recipeOf = (name: string, parts: RecipePart[], provider: GenerationProvider, extra: Partial<GenerationRecipe> = {}): GenerationRecipe => ({
  name,
  parts,
  provider,
  assemble: { run: async ({ outputs }) => outputs },
  ...extra,
});
function workerFor(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe) {
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  return worker;
}
const start = async (recipe: GenerationRecipe, deadlineMs: number) =>
  enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: PROVIDER, deadlineMs });

test("a job waiting for its turn outlasts its deadline, then makes its one call", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("turn-wait", [part("a")], provider);
  const id = await start(recipe, 1_000);
  workerFor(t, recipe);
  await until("in line", () => inLine() === 1);
  const claimed = (await job(id)).deadlineAt.getTime();
  await sleep(1_800);
  const waiting = await job(id);
  assert.equal(waiting.status, "processing", waiting.telemetryJson);
  assert.equal(calls.length, 0);
  assert.ok(waiting.deadlineAt.getTime() > claimed + 1_000, "the saved deadline moved with the wait");

  freeSlot();
  await until("job end", async () => (await job(id)).status === "completed");
  assert.equal(calls.length, 1);
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: id, key: "a" } } });
  const receipts = JSON.parse(row.timingsJson).calls;
  assert.equal(receipts["0"].attempts, 1, "the wait didn't use up the cap of two calls");
  assert.equal(((await readGenerationResult(id))!.value as { a: string }).a, "a");
});

test("time in a real call still counts: a hung call runs into the deadline", async (t) => {
  freeSlot();
  const { provider, calls } = fakeProvider(() => new Promise<string>(() => {}));
  const recipe = recipeOf("turn-hung", [part("a")], provider);
  const id = await start(recipe, 500);
  workerFor(t, recipe);
  await until("job end", async () => (await job(id)).status === "failed");
  assert.equal(calls.length, 1);
  assert.match((await job(id)).telemetryJson, /"code":"deadline"/u);
});

test("the deadline keeps counting while another of the job's calls holds a turn", async (t) => {
  freeSlot();
  const { provider, calls } = fakeProvider((request) => (request.prompt === "slow" ? new Promise<string>(() => {}) : request.prompt));
  const queued = part("queued", {
    // Joins the line only once the slow call holds the one slot.
    run: async ({ complete }) => {
      await until("the slow call", () => calls.length === 1);
      return (await complete({ prompt: "queued" })).text;
    },
  });
  const recipe = recipeOf("turn-sibling", [part("slow"), queued], provider);
  const id = await start(recipe, 800);
  workerFor(t, recipe);
  await until("job end", async () => (await job(id)).status === "failed", 10_000);
  assert.match((await job(id)).telemetryJson, /"code":"deadline"/u);
  assert.deepEqual(calls.map((call) => call.prompt), ["slow"], "the other part was still in line");
});

test("the wait uses none of the time left for soft repairs", async (t) => {
  const defects = (output: unknown): DefectDraft[] =>
    String(output).includes("!") ? [] : [{ code: "weak", severity: "soft", message: "faible" }];
  const { provider, calls } = fakeProvider();
  // Two seconds until soft repairs would stop, and a wait longer than that.
  const recipe = recipeOf("turn-soft", [part("a", { check: defects })], provider, { deadlineReserveMs: 28_000 });
  const id = await start(recipe, 30_000);
  workerFor(t, recipe);
  await until("in line", () => inLine() === 1);
  await sleep(2_500);
  freeSlot();
  await until("job end", async () => (await job(id)).status === "completed");
  assert.deepEqual(calls.map((call) => call.prompt), ["a", "a!"], "the soft repair still ran");
  assert.deepEqual((await readGenerationResult(id))!.defects, []);
});

test("a run taken over keeps the time it spent waiting", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("turn-takeover", [part("a")], provider);
  const id = await start(recipe, 3_000);
  const first = workerFor(t, recipe);
  await until("in line", () => inLine() === 1);
  // Past the budget, with seconds to spare for the writes that follow on a busy machine.
  await sleep(3_500);
  await first.close();
  const released = await job(id);
  assert.equal(released.status, "processing");
  assert.equal(released.leaseToken, null);
  assert.ok(released.deadlineAt.getTime() > Date.now(), "the original deadline has passed, the saved one hasn't");
  freeSlot();
  workerFor(t, recipe);
  await until("job end", async () => (await job(id)).status === "completed");
  assert.equal(calls.length, 1);
});

const FRENCH_BUSY = /resté occupé trop longtemps.*réessayer.*conservé/u;

test("the wait limit is one named 30 minutes, and the app's error says what to do", () => {
  assert.equal(MAX_TURN_WAIT_MS, 30 * 60_000);
  const shown = publicError({ error: waitLimitError })!;
  assert.equal(shown.code, "turn_wait_limit");
  assert.match(shown.message, /resté occupé trop longtemps.*Réessayez.*conservé/u);
});

test("a job that waits past the limit fails clearly, keeps its work, and Retry starts the count again", async (t) => {
  freeSlot();
  let extra = () => {};
  const { provider, calls } = fakeProvider((request) => {
    // Once the first part has its reply, something else takes the slot and keeps it.
    if (request.prompt === "first") {
      acquireCall(PROVIDER);
      extra = () => releaseCall(PROVIDER);
    }
    return request.prompt;
  });
  const recipe = recipeOf("turn-limit", [part("first"), part("second", { needs: ["first"] })], provider);
  const id = await start(recipe, 60_000);
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
    turnWaitLimitMs: 500,
  });
  t.after(() => worker.close());
  await until("job end", async () => (await job(id)).status === "failed");
  const failed = readTelemetry((await job(id)).telemetryJson);
  assert.equal(failed.error?.code, "turn_wait_limit");
  assert.match(failed.error!.message, FRENCH_BUSY);
  assert.deepEqual(calls.map((call) => call.prompt), ["first"], "the waiting call was never made");
  const first = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: id, key: "first" } } });
  assert.equal(first.status, "completed", "finished work stays saved");
  await until("left the line", () => inLine() === 0);

  extra();
  await changeGenerationJob("retry", id);
  // The retried run may already have saved a few milliseconds of its own.
  assert.ok((readTelemetry((await job(id)).telemetryJson).waitedMs ?? 0) < 500, "a Retry gets a fresh wait");
  await until("retry end", async () => (await job(id)).status === "completed");
  assert.deepEqual(calls.map((call) => call.prompt), ["first", "second"], "only the unfinished part was called");
});

test("the wait limit counts across runs, so restarting doesn't reset it", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("turn-limit-takeover", [part("a")], provider);
  const id = await start(recipe, 60_000);
  const options = {
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
    turnWaitLimitMs: 1_500,
  };
  const first = createGenerationWorker(options);
  t.after(() => first.close());
  await until("in line", () => inLine() === 1);
  await until("wait saved", async () => (readTelemetry((await job(id)).telemetryJson).waitedMs ?? 0) >= 1_000);
  await first.close();
  const waited = readTelemetry((await job(id)).telemetryJson).waitedMs!;
  const restartedAt = Date.now();
  const second = createGenerationWorker(options);
  t.after(() => second.close());
  await until("job end", async () => (await job(id)).status === "failed");
  assert.equal(readTelemetry((await job(id)).telemetryJson).error?.code, "turn_wait_limit");
  assert.ok(Date.now() - restartedAt < 1_500, `the second run didn't start the ${waited} ms over`);
  assert.equal(calls.length, 0);
});

test("Stop still reaches a job in line, with nothing called", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("turn-stop", [part("a")], provider);
  const id = await start(recipe, 500);
  const worker = workerFor(t, recipe);
  await until("in line", () => inLine() === 1);
  await sleep(700);
  await changeGenerationJob("stop", id);
  await until("left the line", () => inLine() === 0);
  await until("run ended", () => worker.running.size === 0);
  assert.equal((await job(id)).status, "stopped");
  assert.equal(calls.length, 0);
});
