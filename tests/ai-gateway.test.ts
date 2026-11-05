import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { generate } from "../src/lib/ai/client";
import { callAI, AIFeatureRequiredError, type TurnControls } from "../src/lib/ai/gateway";
import { AI_FEATURES } from "../src/lib/ai/features";
import { changeAIQueue, listAIQueueJobs, runAIQueue } from "../src/lib/ai/request-queue";
import { onGenerationCall, type GenerationCallRecord } from "../src/lib/ai/telemetry";
import { compileGenerationRecipe } from "../src/lib/generation/engine";
import { GENERATION_PROVIDERS, ProviderRateLimitedError } from "../src/lib/generation/providers";
import { callLimit, resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest } from "../src/lib/generation/providers/types";
import { changeGenerationJob, enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker, type GenerationWorker } from "../src/lib/generation/runner/worker";

/** Every model call lands here: no account, CLI or network is reached. */
const adapter = GENERATION_PROVIDERS["codex-cli"];
const originalComplete = adapter.complete;
const savedBlock = process.env.FRENCHPREP_BLOCK_AI;
const COOLDOWN_MS = 600;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(label: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

type Started = { prompt: string; at: number; request: CompletionRequest };
let started: Started[] = [];
let reply: (request: CompletionRequest) => Promise<string> | string = (request) => request.prompt;
let records: GenerationCallRecord[] = [];
let stopListening = () => {};
let workers: GenerationWorker[] = [];

/** Calls with these prompts wait until released, holding their turn. */
function holds() {
  const waiting = new Map<string, () => void>();
  reply = (request) =>
    request.prompt.startsWith("hold")
      ? new Promise<string>((resolve) => waiting.set(request.prompt, () => resolve(request.prompt)))
      : request.prompt;
  return {
    release(prompt: string) {
      waiting.get(prompt)!();
      waiting.delete(prompt);
    },
    releaseAll() {
      for (const pass of waiting.values()) pass();
      waiting.clear();
    },
  };
}

const prompts = () => started.map((call) => call.prompt);
const limitError = () => new ProviderRateLimitedError({ provider: "codex-cli", model: null });
/** Throws a limit error on the first call and remembers when, so a slow test machine
 * can't make the pause look longer or shorter than it was. */
function failOnceWithLimit() {
  const moment = { at: 0 };
  reply = (request) => {
    if (moment.at) return request.prompt;
    moment.at = Date.now();
    throw limitError();
  };
  return moment;
}
/** Calls in line for a turn right now, on either path, past their first pause check. */
const waiting = () =>
  [...(globalThis as unknown as { frenchprepAIGateway: { waiters: Set<{ ready: boolean }> } }).frenchprepAIGateway.waiters]
    .filter((waiter) => waiter.ready).length;

beforeEach(async () => {
  started = [];
  records = [];
  reply = (request) => request.prompt;
  process.env.FRENCHPREP_BLOCK_AI = "0";
  process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS = String(COOLDOWN_MS);
  // These tests are about sharing a limit of 2; the default is now 4 (chunk 5.6).
  process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "2";
  resetCallLimits();
  stopListening = onGenerationCall((record) => records.push(record));
  adapter.complete = async (request) => {
    started.push({ prompt: request.prompt, at: Date.now(), request });
    return {
      text: await reply(request),
      finish: "stop",
      model: "stub-model",
      usage: null,
      timing: { totalMs: 1, attempts: 1, slow: false },
    };
  };
});

afterEach(async () => {
  stopListening();
  await Promise.all(workers.map((worker) => worker.close()));
  workers = [];
  adapter.complete = originalComplete;
  delete process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS;
  delete process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS;
  if (savedBlock === undefined) delete process.env.FRENCHPREP_BLOCK_AI;
  else process.env.FRENCHPREP_BLOCK_AI = savedBlock;
  await changeAIQueue("delete");
  await db.generationJob.deleteMany();
  resetCallLimits();
});

/** A one-part engine job through the real provider table, as a recipe will run. */
async function engineJob(name: string, prompt: string, options: { background?: boolean } = {}) {
  const recipe = compileGenerationRecipe({
    name,
    parts: [
      {
        key: "a",
        stage: "questions",
        run: async ({ complete }) => (await complete({ prompt })).text,
      },
    ],
    assemble: { run: async ({ outputs }) => outputs },
  });
  const id = await enqueueGenerationJob({
    owner: "test",
    recipe: name,
    provider: "codex-cli",
    background: options.background,
  });
  const worker = createGenerationWorker({
    recipes: new Map([[name, recipe]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  workers.push(worker);
  return id;
}
const jobStatus = async (id: string) =>
  (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
const settled = (id: string, status: string) =>
  until(`job ${status}`, async () => (await jobStatus(id)) === status);
const receipt = async (id: string) => {
  const part = await db.generationPart.findUnique({ where: { jobId_key: { jobId: id, key: "a" } } });
  return part ? JSON.parse(part.timingsJson).calls?.["0"] : undefined;
};

test("a call with no feature is a compile error and never runs", async () => {
  // @ts-expect-error The feature is required.
  await assert.rejects(generate("codex-cli", "p"), AIFeatureRequiredError);
  // @ts-expect-error The feature is required.
  await assert.rejects(generate("codex-cli", "p", { json: true }), AIFeatureRequiredError);
  await assert.rejects(
    // @ts-expect-error The feature is required.
    callAI({ provider: "codex-cli", promptChars: 1 }, async () => "x"),
    AIFeatureRequiredError,
  );
  assert.equal(started.length, 0);
  assert.equal(records.length, 0);
  assert.equal((await listAIQueueJobs()).length, 0);
});

test("an old-path call is named in telemetry, and its queue row carries the feature's name", async () => {
  assert.equal(await generate("codex-cli", "secret prompt", { feature: "tutor", task: "tutor" }), "secret prompt");
  assert.equal(records.length, 1);
  const [record] = records;
  assert.equal(record.feature, "tutor");
  assert.equal(record.stage, "enrich");
  assert.equal(record.profile, "default");
  assert.equal(record.outcome, "ok");
  const [row] = await listAIQueueJobs();
  assert.equal(record.job, row.id);
  assert.equal(row.label, AI_FEATURES.tutor);
  assert.notEqual(row.label, "Génération IA");
  assert.doesNotMatch(JSON.stringify(record), /secret prompt/u);
});

test("an engine job's calls are named in telemetry, with job, stage, part and profile", async () => {
  const id = await engineJob("named-job", "engine secret");
  await settled(id, "completed");
  assert.equal(started.length, 1, "one provider call");
  assert.equal(records.length, 1, "every provider call is recorded");
  const [record] = records;
  assert.equal(record.feature, "recipe:named-job");
  assert.equal(record.job, id);
  assert.equal(record.stage, "questions");
  assert.equal(record.part, "a");
  assert.equal(record.profile, "default");
  assert.equal(record.provider, "codex-cli");
  assert.equal(record.model, "stub-model", "the model that replied");
  assert.equal(record.outcome, "ok");
  assert.equal(record.outputChars, "engine secret".length);
  assert.doesNotMatch(JSON.stringify(record), /engine secret/u);
});

test("a mocked limit error on the engine slows the old path", async () => {
  const limit = failOnceWithLimit();
  const id = await engineJob("limit-engine", "first");
  await settled(id, "failed");
  assert.equal(records[0].errorKind, "rate_limit");
  assert.equal(callLimit("codex-cli"), 1, "halved");
  await generate("codex-cli", "old path after the limit", { feature: "explain" });
  const call = started.find((item) => item.prompt === "old path after the limit")!;
  assert.ok(call.at - limit.at >= COOLDOWN_MS, `waited out the pause, started after ${call.at - limit.at}ms`);
});

test("a mocked limit error on the old path slows the engine", async () => {
  const limit = failOnceWithLimit();
  await assert.rejects(generate("codex-cli", "first", { feature: "explain" }), ProviderRateLimitedError);
  assert.equal(records[0].errorKind, "rate_limit");
  assert.equal(callLimit("codex-cli"), 1, "halved");
  const id = await engineJob("limit-old", "engine after the limit");
  await settled(id, "completed");
  const call = started.find((item) => item.prompt === "engine after the limit")!;
  assert.ok(call.at - limit.at >= COOLDOWN_MS, `waited out the pause, started after ${call.at - limit.at}ms`);
});

test("a success on the engine brings the limit back up, as on the old path", async () => {
  reply = () => {
    throw limitError();
  };
  await assert.rejects(generate("codex-cli", "first", { feature: "explain" }), ProviderRateLimitedError);
  reply = (request) => request.prompt;
  const id = await engineJob("limit-restore", "engine success");
  await settled(id, "completed");
  assert.equal(callLimit("codex-cli"), 2);
});

test("old-path calls and engine calls share one limit", async () => {
  const held = holds();
  const old = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  const id = await engineJob("shared-limit", "engine waits");
  await until("job running", async () => (await receipt(id)) !== undefined || (await jobStatus(id)) === "processing");
  await sleep(300);
  assert.deepEqual(prompts().sort(), ["hold-1", "hold-2"], "Codex stays at 2 calls across both paths");
  held.release("hold-1");
  await settled(id, "completed");
  held.releaseAll();
  await Promise.all(old);
  assert.equal(started.length, 3);
});

test("the overall call limit also covers the engine", async () => {
  await db.practiceSession.upsert({
    where: { id: "ai-queue-settings" },
    create: { id: "ai-queue-settings", kind: "ai_queue_settings", questionsJson: "{}", metaJson: JSON.stringify({ maxConcurrent: 1 }) },
    update: { metaJson: JSON.stringify({ maxConcurrent: 1 }) },
  });
  try {
    const held = holds();
    const old = generate("codex-cli", "hold-only", { feature: "explain" });
    await until("the turn is taken", () => started.length === 1);
    const id = await engineJob("overall-limit", "engine waits");
    await sleep(300);
    assert.deepEqual(prompts(), ["hold-only"]);
    held.releaseAll();
    await settled(id, "completed");
    await old;
  } finally {
    await db.practiceSession.delete({ where: { id: "ai-queue-settings" } });
  }
});

test("a learner engine job goes ahead of earlier background work from either path", async () => {
  const held = holds();
  const holding = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  // A direct call has no learner request behind it, so it counts as background.
  const backgroundOld = generate("codex-cli", "background-old", { feature: "explain" });
  const backgroundEngine = await engineJob("background-engine", "background-engine", { background: true });
  await until("both background calls waiting", () => waiting() === 2);
  const learner = await engineJob("learner-engine", "learner");
  await until("the learner call waiting too", () => waiting() === 3);
  held.release("hold-1");
  await settled(learner, "completed");
  held.release("hold-2");
  await settled(backgroundEngine, "completed");
  await backgroundOld;
  await Promise.all(holding);
  assert.equal(prompts()[2], "learner", `order was ${prompts().join(", ")}`);
});

test("a learner call keeps its place in line while its pause check runs", async () => {
  const held = holds();
  const holding = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  const order: string[] = [];
  const call = { feature: "explain", provider: "codex-cli", promptChars: 1 } as const;
  const inLine = (name: string, controls: TurnControls) =>
    callAI(call, (pass) =>
      pass.turn(controls, async (markStarted) => {
        markStarted();
        order.push(name);
        return name;
      }),
    );
  const background = inLine("background", { background: true });
  // A check that is always mid-read when the background call looks at the line.
  const learner = inLine("learner", { beforeTry: async () => void (await sleep(150)) });
  await until("both in line", () => waiting() === 2);
  held.releaseAll();
  await Promise.all([background, learner, ...holding]);
  assert.deepEqual(order, ["learner", "background"]);
});

test("a call on hold gives up its place in line", async () => {
  const held = holds();
  const holding = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  const order: string[] = [];
  let holdOn = true;
  const call = { feature: "explain", provider: "codex-cli", promptChars: 1 } as const;
  const paused = callAI(call, (pass) =>
    pass.turn(
      {
        beforeTry: async (onHold) => {
          onHold();
          while (holdOn) await sleep(10);
        },
      },
      async (markStarted) => {
        markStarted();
        order.push("paused");
        return "paused";
      },
    ),
  );
  const background = callAI(call, (pass) =>
    pass.turn({ background: true }, async (markStarted) => {
      markStarted();
      order.push("background");
      return "background";
    }),
  );
  await until("the other call in line", () => waiting() === 1);
  held.releaseAll();
  await background;
  assert.deepEqual(order, ["background"], "a paused learner call doesn't hold up others");
  holdOn = false;
  await Promise.all([paused, ...holding]);
  assert.deepEqual(order, ["background", "paused"]);
});

test("waiting for a turn uses none of the call cap, through Stop and Retry", async () => {
  const held = holds();
  const holding = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  const id = await engineJob("cap-wait", "engine call");
  for (let round = 0; round < 3; round++) {
    await until("job waiting", async () => (await jobStatus(id)) === "processing");
    await until("part started", async () => db.generationPart.findUnique({ where: { jobId_key: { jobId: id, key: "a" } } }));
    await sleep(150);
    assert.equal(await receipt(id), undefined, "no reservation while waiting");
    await changeGenerationJob("stop", id);
    await changeGenerationJob("retry", id);
  }
  held.releaseAll();
  await settled(id, "completed");
  await Promise.all(holding);
  assert.equal(prompts().filter((prompt) => prompt === "engine call").length, 1);
  assert.equal((await receipt(id)).attempts, 1, "a retry after waiting isn't counted as a repeat call");
});

test("a job paused while waiting for a turn starts no call until it is resumed", async () => {
  const held = holds();
  const holding = [
    generate("codex-cli", "hold-1", { feature: "explain" }),
    generate("codex-cli", "hold-2", { feature: "explain" }),
  ];
  await until("both turns taken", () => started.length === 2);
  const id = await engineJob("pause-wait", "engine call");
  await until("job waiting", async () => (await jobStatus(id)) === "processing");
  await sleep(100);
  await changeGenerationJob("pause", id);
  await settled(id, "paused");
  held.releaseAll();
  await Promise.all(holding);
  await sleep(150);
  assert.ok(!prompts().includes("engine call"));
  await changeGenerationJob("resume", id);
  await settled(id, "completed");
  assert.ok(prompts().includes("engine call"));
});

test("a stopped engine call gives back its turn even if the provider ignores the abort", async () => {
  reply = () => new Promise<string>(() => {});
  const first = await engineJob("hung-1", "hung one");
  const second = await engineJob("hung-2", "hung two");
  await until("both calls running", () => started.length === 2);
  await changeGenerationJob("stop", first);
  await changeGenerationJob("stop", second);
  reply = (request) => request.prompt;
  const after = generate("codex-cli", "after the stop", { feature: "explain" });
  await until("a call after the stop", () => prompts().includes("after the stop"), 5_000);
  assert.equal(await after, "after the stop");
});

test("naming a call doesn't change the hash its saved reply is found by", async () => {
  const { scopes } = (globalThis as unknown as {
    frenchprepAIQueue: { scopes: { run: <T>(scope: unknown, run: () => T) => T } };
  }).frenchprepAIQueue;
  const row = await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "processing",
      questionsJson: JSON.stringify({ path: "", method: "DIRECT", body: "{}", contentType: "application/json" }),
      metaJson: "{}",
    },
  });
  // The two option shapes saved before this chunk: no options at all, and a task.
  const saved = [
    { prompt: "no options", options: { json: true } },
    { prompt: "with task", options: { task: "tutor" } },
  ];
  for (const { prompt, options } of saved) {
    const hash = createHash("sha256").update(JSON.stringify(["codex-cli", prompt, options])).digest("hex");
    await db.practiceSession.create({
      data: {
        id: `${row.id}-call-0-${hash}`,
        kind: "ai_queue_checkpoint",
        reference: row.id,
        questionsJson: "{}",
        metaJson: JSON.stringify({ output: `saved ${prompt}`, group: null }),
        status: "completed",
      },
    });
  }
  const replay = await scopes.run({ id: row.id, cursor: 0, controller: new AbortController() }, () =>
    Promise.all([
      generate("codex-cli", "no options", { feature: "explain" }),
      generate("codex-cli", "with task", { feature: "tutor", task: "tutor" }),
    ]),
  );
  assert.deepEqual(replay, ["saved no options", "saved with task"]);
  assert.equal(started.length, 0, "nothing is paid for twice");
  // Parallel replays may finish in either order.
  assert.deepEqual(records.map((record) => `${record.feature} ${record.outcome}`).sort(), [
    "explain replayed",
    "tutor replayed",
  ]);
});

test("a row saved before calls were named still runs, shows a plain name and is counted", async () => {
  const row = await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "queued",
      reference: "old-direct-row",
      questionsJson: JSON.stringify({
        path: "",
        method: "DIRECT",
        body: JSON.stringify({ provider: "codex-cli", prompt: "old row", options: { json: true } }),
        contentType: "application/json",
      }),
      metaJson: JSON.stringify({ label: "Génération IA", provider: "codex-cli" }),
    },
  });
  assert.equal((await listAIQueueJobs()).find((job) => job.id === row.id)?.label, AI_FEATURES["unnamed-saved-call"]);
  await runAIQueue("http://127.0.0.1:1");
  assert.deepEqual(prompts(), ["old row"]);
  assert.equal(records[0].feature, "unnamed-saved-call");
  assert.equal(records[0].job, row.id);
  assert.equal((await listAIQueueJobs()).find((job) => job.id === row.id)?.status, "completed");
});

test("the app can only reach a provider through the gateway", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.tsx?$/u.test(name)) files.push(file.replaceAll("\\", "/"));
    }
  };
  walk("src");
  const users = (pattern: RegExp) => files.filter((file) => pattern.test(readFileSync(file, "utf8"))).sort();
  assert.deepEqual(
    users(/\.complete\(/u).filter((file) => !file.startsWith("src/lib/generation/providers/")),
    ["src/app/api/settings/ai-provider/test/route.ts", "src/lib/ai/client.ts", "src/lib/generation/engine/run.ts"],
    "each of these makes its provider call inside the gateway's turn",
  );
  assert.deepEqual(
    users(/\bqueuedGeneration\(/u),
    ["src/app/api/settings/ai-provider/test/route.ts", "src/lib/ai/client.ts", "src/lib/ai/request-queue.ts"],
    "only entered with a pass from callAI",
  );
  assert.deepEqual(users(/\bmeasureGenerationCall\(/u), ["src/lib/ai/gateway.ts"]);
  assert.deepEqual(users(/\bacquireCall\(/u), ["src/lib/ai/gateway.ts", "src/lib/generation/providers/call-limits.ts"]);
  // Other screens may say this as ordinary wording; only the queue's own label is banned.
  assert.doesNotMatch(readFileSync("src/lib/ai/request-queue.ts", "utf8"), /Génération IA/u);
});
