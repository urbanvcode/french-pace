import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { generate, turnDeadline } from "../src/lib/ai/client";
import { callAI } from "../src/lib/ai/gateway";
import {
  changeAIQueue,
  listAIQueueJobs,
  runAIQueue,
} from "../src/lib/ai/request-queue";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";
import { callLimit, resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest } from "../src/lib/generation/providers/types";
import { reviewActivityEditorial } from "../src/lib/schedule/activity-editorial";
import { QualityReviewError } from "../src/lib/ai/validated-json";
import { codexReasoningFor } from "../src/lib/ai/generation-policy";
import type { Activity } from "../src/lib/schedule/planner";

/** The audit's bugs 3 to 9 (chunk 5.6). Every model call lands in a stub: no account, CLI or network. */
const codex = GENERATION_PROVIDERS["codex-cli"];
const gemini = GENERATION_PROVIDERS["gemini"];
const originalCodex = codex.complete;
const originalGemini = gemini.complete;
const savedBlock = process.env.FRENCHPREP_BLOCK_AI;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(label: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

let codexCalls: CompletionRequest[] = [];
let geminiCalls: CompletionRequest[] = [];
let codexReply: (request: CompletionRequest) => Promise<string> | string = () => "{}";

const output = (text: string) => ({
  text,
  finish: "stop" as const,
  model: "stub-model",
  usage: null,
  timing: { totalMs: 1, attempts: 1, slow: false },
});

beforeEach(() => {
  codexCalls = [];
  geminiCalls = [];
  codexReply = () => "{}";
  process.env.FRENCHPREP_BLOCK_AI = "0";
  resetCallLimits();
  codex.complete = async (request) => {
    codexCalls.push(request);
    return output(await codexReply(request));
  };
  gemini.complete = async (request) => {
    geminiCalls.push(request);
    return output("{}");
  };
});

afterEach(async () => {
  codex.complete = originalCodex;
  gemini.complete = originalGemini;
  for (const name of [
    "FRENCHPREP_CODEX_MAX_PARALLEL_CALLS",
    "FRENCHPREP_STALL_MIN_MS",
    "FRENCHPREP_STALL_RECOVERY_MS",
  ])
    delete process.env[name];
  if (savedBlock === undefined) delete process.env.FRENCHPREP_BLOCK_AI;
  else process.env.FRENCHPREP_BLOCK_AI = savedBlock;
  await changeAIQueue("delete");
  await db.practiceSession.deleteMany({ where: { kind: "ai_queue_checkpoint" } });
  await db.speakingSubmission.deleteMany();
  resetCallLimits();
});

const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

// ---- Bug 3: free conversation ------------------------------------------------------

const turn = {
  reply: "Bonjour ! Racontez-moi votre journée.",
  fluencyScore: 61,
  suggestedReplies: [],
};
const conversationBody = (provider: string) => ({
  messages: [],
  userMessage: "Bonjour, je m’appelle Sam.",
  provider,
  saveToProgress: true,
});

test("free conversation uses the connection the learner chose", async () => {
  const { POST } = await import("../src/app/api/speaking/conversation/route");
  codexReply = () => JSON.stringify(turn);
  const response = await POST(post("/api/speaking/conversation", conversationBody("codex-cli")));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.turn.reply, turn.reply);
  assert.equal(codexCalls.length, 1);
  assert.equal(geminiCalls.length, 0, "the Gemini API must not stand in for Codex");
});

test("free conversation shows a clear error when the call fails, with no invented reply or score", async () => {
  const { POST } = await import("../src/app/api/speaking/conversation/route");
  codexReply = () => {
    throw new Error("Codex ne répond pas.");
  };
  const response = await POST(post("/api/speaking/conversation", conversationBody("codex-cli")));
  assert.notEqual(response.status, 200);
  const data = await response.json();
  assert.match(data.error, /Codex ne répond pas/);
  assert.equal(data.turn, undefined);
  assert.equal(geminiCalls.length, 0, "no second provider is tried");
  assert.equal(await db.speakingSubmission.count(), 0, "no score is saved");
});

test("free conversation says so when no connection is chosen", async () => {
  const { POST } = await import("../src/app/api/speaking/conversation/route");
  const response = await POST(post("/api/speaking/conversation", conversationBody("manual")));
  assert.notEqual(response.status, 200);
  assert.match((await response.json()).error, /connexion IA/);
  assert.equal(codexCalls.length + geminiCalls.length, 0);
  assert.equal(await db.speakingSubmission.count(), 0);
});

test("the conversation code has no invented reply left", () => {
  const route = readFileSync("src/app/api/speaking/conversation/route.ts", "utf8");
  assert.doesNotMatch(route, /buildSmartContextualReply/);
  assert.doesNotMatch(route, /generate\("gemini"/);
  const screen = readFileSync("src/components/speaking/FreeFlowConversation.tsx", "utf8");
  assert.doesNotMatch(screen, /provider !== "manual" \? provider : "gemini"/);
});

// ---- Bug 4: time limits start with the turn ----------------------------------------

test("a call's time limit does not run while it waits for a turn", async () => {
  process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "1";
  resetCallLimits();
  let release = () => {};
  // Read as the call arrives: the 150 ms run on after it, and the writes that follow take time.
  let abortedAtTheModel: boolean | undefined;
  codexReply = (request) => {
    if (request.prompt === "hold") return new Promise<string>((resolve) => (release = () => resolve("held")));
    abortedAtTheModel = request.signal?.aborted;
    return "done";
  };
  const holder = generate("codex-cli", "hold", { feature: "tutor", json: false });
  await until("the first call to hold the only slot", () => codexCalls.length === 1);
  const shared = turnDeadline(150);
  const own = turnDeadline(150);
  const waiter = generate("codex-cli", "waits", {
    feature: "grammar-activity",
    json: false,
    deadlines: [shared, own],
  });
  // Three times the limit, spent waiting.
  await sleep(450);
  assert.equal(codexCalls.length, 1, "still waiting for its turn");
  assert.equal(shared.signal, null, "a limit that hasn't started");
  release();
  assert.equal(await waiter, "done");
  assert.equal((await holder).length > 0, true);
  const request = codexCalls[1];
  assert.ok(request.signal);
  assert.equal(abortedAtTheModel, false, "it reached the model with its time intact");
});

test("a call's time limit still stops it once the call has its turn", async () => {
  codexReply = async (request) => {
    await new Promise<void>((resolve, reject) => {
      request.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      setTimeout(resolve, 2_000);
    });
    return "late";
  };
  const started = Date.now();
  await assert.rejects(
    generate("codex-cli", "slow", { feature: "grammar-activity", json: false, timeoutMs: 120 }),
  );
  assert.ok(Date.now() - started < 1_500);
});

test("grammar parts do not build their timers before the call has a turn", () => {
  const source = readFileSync("src/lib/server/scheduled-activities.ts", "utf8");
  assert.doesNotMatch(source, /AbortSignal\.timeout\(90000\)/);
  assert.doesNotMatch(source, /const grammarDeadline = AbortSignal\.timeout/);
});

// ---- Bug 5: retrying a background row ----------------------------------------------

async function failedBackgroundRow(options: object, prompt = "Une phrase d’essai.") {
  // A row saved before Q.1: these still have their old retry until Q.2.
  const { id } = await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "failed",
      questionsJson: JSON.stringify({
        path: "",
        method: "DIRECT",
        body: JSON.stringify({ provider: "codex-cli", prompt, options, feature: "tutor" }),
        contentType: "application/json",
      }),
      metaJson: JSON.stringify({ label: "Tuteur IA", error: "Le service IA a échoué.", responseStatus: 500 }),
    },
  });
  return { id, prompt };
}
const rowOf = (id: string) => db.practiceSession.findUniqueOrThrow({ where: { id } });
const metaOf = async (id: string) => JSON.parse((await rowOf(id)).metaJson || "{}");

test("retrying a background row makes no AI call when nothing was saved", async () => {
  const { id } = await failedBackgroundRow({ json: true });
  await changeAIQueue("retry", id);
  await runAIQueue("http://localhost");
  await until("the row to settle", async () => (await rowOf(id)).status === "failed");
  assert.equal(codexCalls.length + geminiCalls.length, 0, "no paid call whose answer nobody reads");
  const meta = await metaOf(id);
  assert.match(meta.error, /ne peut pas être relancée seule/);
  assert.equal(meta.attempts.length, 1);
  assert.equal(meta.attempts[0].error, "Le service IA a échoué.");
});

test("retrying a background row finishes it from the reply it already saved", async () => {
  const options = { json: true };
  const { id, prompt } = await failedBackgroundRow(options);
  const hash = createHash("sha256")
    .update(JSON.stringify(["codex-cli", prompt, options]))
    .digest("hex");
  await db.practiceSession.create({
    data: {
      id: `${id}-call-0-${hash}`,
      kind: "ai_queue_checkpoint",
      reference: id,
      questionsJson: "{}",
      metaJson: JSON.stringify({ output: "réponse enregistrée" }),
      status: "completed",
    },
  });
  await changeAIQueue("retry", id);
  await runAIQueue("http://localhost");
  await until("the row to complete", async () => (await rowOf(id)).status === "completed");
  assert.equal(codexCalls.length, 0);
  assert.equal(JSON.parse((await metaOf(id)).response).result, "réponse enregistrée");
});

// ---- Bug 9: retry and clear keep the history ---------------------------------------

test("retry keeps the earlier errors and clearing keeps what the row was", async () => {
  const { id } = await failedBackgroundRow({ json: true });
  await changeAIQueue("retry", id);
  await runAIQueue("http://localhost");
  await until("the row to fail again", async () => (await metaOf(id)).error);
  await changeAIQueue("retry", id);
  await runAIQueue("http://localhost");
  await until("the second retry", async () => (await metaOf(id)).attempts?.length === 2);
  const meta = await metaOf(id);
  assert.equal(meta.attempts[0].error, "Le service IA a échoué.");
  assert.equal(meta.attempts[0].responseStatus, 500);
  assert.match(meta.attempts[1].error, /ne peut pas être relancée seule/);

  await changeAIQueue("delete", id);
  const cleared = await rowOf(id);
  assert.equal(cleared.status, "deleted");
  const after = JSON.parse(cleared.metaJson || "{}");
  assert.equal(after.clearedFrom, "failed");
  assert.ok(after.clearedAt);
  assert.equal(after.attempts.length, 2, "clearing keeps the attempts");
  assert.equal((await listAIQueueJobs()).some((job) => job.id === id), false, "but the row is hidden");
});

// ---- Bug 7: the mini tutor's task --------------------------------------------------

test("the mini tutor passes its task, so a translation runs at low reasoning", async () => {
  const { POST } = await import("../src/app/api/tutor/route");
  codexReply = () => "Traduction : bonjour.";
  const response = await POST(
    post("/api/tutor", {
      provider: "codex-cli",
      compact: true,
      task: "translation",
      messages: [{ role: "user", text: "Traduis « hello »." }],
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(codexCalls.length, 1);
  assert.equal(codexCalls[0].task, "translation");
  assert.equal(codexReasoningFor(codexCalls[0].task, undefined), "low");
});

// ---- Bug 8: a rejection with no severity -------------------------------------------

const mission = {
  id: "a1",
  skill: "reading",
  title: "Lecture",
  minutes: 10,
} as unknown as Activity;

async function reviewWith(verdict: object) {
  try {
    await reviewActivityEditorial(
      { format: "choice", questions: [] } as never,
      mission,
      async () => JSON.stringify(verdict),
      [],
    );
  } catch (error) {
    return error;
  }
  return null;
}

test("a reviewer rejection with no severity is not critical", async () => {
  const error = await reviewWith({ approved: false, issues: ["La consigne est floue : précisez-la."] });
  assert.ok(error instanceof QualityReviewError);
  assert.equal(error.critical, false);
});

test("a stated critical rejection still blocks", async () => {
  const error = await reviewWith({
    approved: false,
    issues: ["La bonne réponse de la question 2 est fausse."],
    critical: true,
  });
  assert.ok(error instanceof QualityReviewError);
  assert.equal(error.critical, true);
});

// ---- Part 3: Codex cap (4 in 5.6, 6 since the Luna gateway test) and stall backoff -----------------------------------------

test("Codex runs 6 calls at once by default, Gemini CLI still 2", () => {
  assert.equal(callLimit("codex-cli"), 6);
  assert.equal(callLimit("gemini-cli"), 2);
});

/** A call through the gateway that the fake provider takes `ms` to answer. */
const timedCall = (ms: number) =>
  callAI({ feature: "tutor", provider: "codex-cli", promptChars: 1 }, (pass) =>
    pass.turn({}, async (markStarted) => {
      markStarted();
      await sleep(ms);
      return "ok";
    }),
  );

test("a stalled call lowers the limit by one, and it comes back gradually after a quiet period", async () => {
  process.env.FRENCHPREP_STALL_MIN_MS = "250";
  process.env.FRENCHPREP_STALL_RECOVERY_MS = "700";
  for (let index = 0; index < 6; index++) await timedCall(5);
  assert.equal(callLimit("codex-cli"), 6, "ordinary calls change nothing");

  await timedCall(450);
  assert.equal(callLimit("codex-cli"), 5, "first stall");
  await timedCall(450);
  assert.equal(callLimit("codex-cli"), 4, "second stall");

  // Successes inside the quiet period don't add calls back.
  await timedCall(5);
  await timedCall(5);
  assert.equal(callLimit("codex-cli"), 4);

  await sleep(700);
  await timedCall(5);
  assert.equal(callLimit("codex-cli"), 5, "one call back per success");
  await timedCall(5);
  assert.equal(callLimit("codex-cli"), 6, "fully back");
});

test("a slow call is not a stall before there is a recent median to compare with", async () => {
  process.env.FRENCHPREP_STALL_MIN_MS = "100";
  await timedCall(300);
  assert.equal(callLimit("codex-cli"), 6);
});

test("the limit never drops below one", async () => {
  process.env.FRENCHPREP_STALL_MIN_MS = "250";
  process.env.FRENCHPREP_STALL_RECOVERY_MS = "60000";
  for (let index = 0; index < 6; index++) await timedCall(5);
  for (let index = 0; index < 5; index++) await timedCall(400);
  assert.equal(callLimit("codex-cli"), 1);
});
