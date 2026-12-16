// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  GENERATION_PROVIDERS,
  ProviderAuthError,
  ProviderEmptyError,
  ProviderIncompleteError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  acquireCall,
  callLimit,
  hasCallRoom,
  releaseCall,
  reportCallLimit,
  reportCallSuccess,
  resetCallLimits,
} from "../src/lib/generation/providers";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";

/** The adapters spawn a real process, a small script that replays recorded CLI output. */
const FAKE_CLI = `
const fs = require("fs");
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const seen = fs.existsSync(process.env.FAKE_LOG)
    ? fs.readFileSync(process.env.FAKE_LOG, "utf8").split("\\n").filter(Boolean).length
    : 0;
  const argv = process.argv.slice(2);
  const schemaFlag = argv.indexOf("--output-schema");
  const settings = process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH;
  fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({
    argv,
    input,
    schema: schemaFlag >= 0 ? JSON.parse(fs.readFileSync(argv[schemaFlag + 1], "utf8")) : null,
    noKey: !process.env.OPENAI_API_KEY && !process.env.GEMINI_API_KEY,
    noTools: settings ? JSON.parse(fs.readFileSync(settings, "utf8")).tools.core.length === 0 : null,
  }) + "\\n");
  const reply = JSON.parse(fs.readFileSync(process.env.FAKE_REPLIES, "utf8"))[seen];
  if (!reply || reply.hang) return void setTimeout(() => {}, 60000);
  process.stderr.write(reply.stderr || "");
  process.stdout.write(reply.stdout || "", () => process.exit(reply.code || 0));
});
`;

const COMPLETE = '{"title":"ok"}';
const CUT = '{"title":"cou';

// Event shapes as recorded in private/docs/overhaul/BASELINE.md section 4 and data/eval-reports/codex-spike-*.json.
const jsonl = (...events: unknown[]) => events.map((event) => JSON.stringify(event)).join("\n") + "\n";
const thread = { type: "thread.started", thread_id: "recorded" };
const turn = { type: "turn.started" };
const answer = (text: string) => ({
  type: "item.completed",
  item: { id: "item_0", type: "agent_message", text },
});
const done = {
  type: "turn.completed",
  usage: {
    input_tokens: 10,
    cached_input_tokens: 4,
    output_tokens: 5,
    reasoning_output_tokens: 2,
  },
};
const failed = (message: string) => ({ type: "turn.failed", error: { message } });

type Reply = { stdout?: string; stderr?: string; code?: number; hang?: true };

let folder: string;
const savedEnv = { ...process.env };
const replay = (...replies: Reply[]) =>
  writeFileSync(process.env.FAKE_REPLIES!, JSON.stringify(replies));
const log = () => {
  try {
    return readFileSync(process.env.FAKE_LOG!, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
};

before(() => {
  folder = mkdtempSync(path.join(tmpdir(), "frenchprep-test-cli-"));
  writeFileSync(path.join(folder, "fake-cli.cjs"), FAKE_CLI);
});
after(() => rmSync(folder, { recursive: true, force: true }));

beforeEach(() => {
  const file = path.join(folder, "fake-cli.cjs");
  process.env.FRENCHPREP_BLOCK_AI = "";
  process.env.CODEX_CLI_PATH = file;
  process.env.GEMINI_CLI_PATH = file;
  process.env.OPENAI_API_KEY = "must-not-reach-the-cli";
  process.env.GEMINI_API_KEY = "must-not-reach-the-cli";
  process.env.FAKE_LOG = path.join(folder, `log-${Math.random()}.txt`);
  process.env.FAKE_REPLIES = path.join(folder, `replies-${Math.random()}.json`);
});

afterEach(() => {
  for (const key of Object.keys(process.env))
    if (!(key in savedEnv)) delete process.env[key];
  Object.assign(process.env, savedEnv);
  resetCallLimits();
});

const codex = GENERATION_PROVIDERS["codex-cli"];
const gemini = GENERATION_PROVIDERS["gemini-cli"];

test("codex: a finished turn returns text, usage and timing, with finish unknown", async () => {
  replay({ stdout: jsonl(thread, turn, answer(COMPLETE), done) });
  const activity: string[] = [];
  const result = await codex.complete({
    prompt: "my prompt",
    onActivity: (type) => activity.push(type),
  });
  assert.equal(result.text, COMPLETE);
  assert.equal(result.finish, "unknown");
  assert.equal(result.model, "gpt-6-luna");
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5, reasoningTokens: 2 });
  assert.ok(result.timing.firstEventMs !== undefined);
  assert.ok(result.timing.turnStartedMs !== undefined);
  assert.equal(result.timing.slow, false);
  assert.deepEqual(activity, ["thread.started", "turn.started", "item.completed", "turn.completed"]);
  const [call] = log();
  assert.equal(call.input, "my prompt");
  assert.equal(call.noKey, true);
  assert.ok(call.argv.includes('model_reasoning_effort="medium"'));
});

test("codex: the stage's reasoning and a configured model reach the command", async () => {
  process.env.FRENCHPREP_CODEX_MODEL = "other-model";
  replay({ stdout: jsonl(answer(COMPLETE), done) });
  const result = await codex.complete({ prompt: "p", stage: "audit" });
  assert.equal(result.model, "other-model");
  const [call] = log();
  assert.ok(call.argv.includes("other-model"));
  assert.ok(call.argv.includes('model_reasoning_effort="low"'));
});

test("codex: a reconnect notice followed by a finished turn still succeeds", async () => {
  replay({
    stdout: jsonl(thread, { type: "error", message: "Reconnecting… 1/5" }, answer(COMPLETE), done),
  });
  assert.equal((await codex.complete({ prompt: "p" })).text, COMPLETE);
});

test("codex: a stream error with no answer is a failure, not an empty reply", async () => {
  replay({ stdout: jsonl(thread, { type: "error", message: "stream disconnected" }) });
  await assert.rejects(codex.complete({ prompt: "p" }), ProviderTransientError);
});

test("codex: a usage limit throws RateLimited", async () => {
  replay({ stdout: jsonl(thread, failed("You've hit your usage limit")), code: 1 });
  await assert.rejects(codex.complete({ prompt: "p" }), ProviderRateLimitedError);
});

test("codex: a sign-in failure throws Auth", async () => {
  replay({ stderr: "Error: not logged in", code: 1 });
  await assert.rejects(codex.complete({ prompt: "p" }), ProviderAuthError);
});

test("codex: another failure throws Transient, with stderr kept out of the message", async () => {
  replay({ stderr: "account secret@example.com crashed", code: 3 });
  await assert.rejects(codex.complete({ prompt: "p" }), (error: Error) => {
    assert.ok(error instanceof ProviderTransientError);
    assert.doesNotMatch(error.message, /secret/u);
    return true;
  });
});

test("codex: retries come from the config", async () => {
  process.env.FRENCHPREP_CODEX_RETRIES = "1";
  process.env.FRENCHPREP_CODEX_RETRY_DELAY_MS = "1";
  replay({ code: 3 }, { stdout: jsonl(answer(COMPLETE), done) });
  const result = await codex.complete({ prompt: "p" });
  assert.equal(result.timing.attempts, 2);
  assert.equal(log().length, 2);
});

test("codex: a turn with no answer throws Empty", async () => {
  replay({ stdout: jsonl(thread, turn, done) });
  await assert.rejects(codex.complete({ prompt: "p" }), (error) => {
    assert.ok(error instanceof ProviderEmptyError);
    assert.equal(error.reason, "no-text");
    return true;
  });
});

test("codex: unclosed JSON in a finished turn throws Incomplete with its text", async () => {
  replay({ stdout: jsonl(answer(CUT), done) });
  await assert.rejects(codex.complete({ prompt: "p" }), (error) => {
    assert.ok(error instanceof ProviderIncompleteError);
    assert.equal(error.partialText, CUT);
    return true;
  });
  assert.equal(log().length, 1);
});

test("codex: unclosed JSON comes back when the caller accepts partial text", async () => {
  replay({ stdout: jsonl(answer(CUT), done) });
  assert.equal((await codex.complete({ prompt: "p", acceptPartial: true })).text, CUT);
});

test("codex: plain text isn't judged as cut-off JSON", async () => {
  replay({ stdout: jsonl(answer("Voici [une note"), done) });
  const result = await codex.complete({ prompt: "p", responseFormat: { type: "text" } });
  assert.equal(result.text, "Voici [une note");
});

test("codex: a stream that ends without turn.completed throws Incomplete", async () => {
  replay({ stdout: jsonl(thread, answer(COMPLETE)) });
  await assert.rejects(codex.complete({ prompt: "p" }), ProviderIncompleteError);
});

test("codex: a half-written last event throws Incomplete", async () => {
  replay({ stdout: jsonl(thread, turn) + '{"type":"item.comple' });
  await assert.rejects(codex.complete({ prompt: "p" }), ProviderIncompleteError);
});

const STRICT = {
  type: "object",
  properties: { title: { type: "string" } },
  required: ["title"],
  additionalProperties: false,
};

test("codex: a strict schema goes to --output-schema", async () => {
  replay({ stdout: jsonl(answer(COMPLETE), done) });
  await codex.complete({
    prompt: "p",
    responseFormat: { type: "json-schema", name: "t", schema: STRICT },
  });
  assert.deepEqual(log()[0].schema, STRICT);
});

test("codex: a schema it would reject is left out, so validators decide", async () => {
  replay({ stdout: jsonl(answer(COMPLETE), done) });
  await codex.complete({
    prompt: "p",
    responseFormat: {
      type: "json-schema",
      name: "t",
      schema: { ...STRICT, required: [] },
    },
  });
  assert.equal(log()[0].schema, null);
});

test("isStrictSchema rejects what the Codex spike saw rejected", () => {
  assert.equal(isStrictSchema(STRICT), true);
  // A key missing from required, as with activityMission.
  assert.equal(
    isStrictSchema({
      ...STRICT,
      properties: { title: { type: "string" }, activityMission: { type: "string" } },
    }),
    false,
  );
  // A union at the root.
  assert.equal(isStrictSchema({ anyOf: [STRICT] }), false);
  // A problem further down.
  assert.equal(
    isStrictSchema({
      ...STRICT,
      properties: { title: { type: "object", properties: {} } },
    }),
    false,
  );
  assert.equal(
    isStrictSchema({
      ...STRICT,
      properties: { title: { type: "array", items: { anyOf: [STRICT, { type: "string" }] } } },
    }),
    true,
  );
  // A property that happens to be named "type".
  assert.equal(
    isStrictSchema({
      type: "object",
      properties: { type: { type: "string" } },
      required: ["type"],
      additionalProperties: false,
    }),
    true,
  );
});

test("codex: the deadline stops the process", async () => {
  process.env.FRENCHPREP_CODEX_TIMEOUT_MS = "300";
  replay({ hang: true });
  const started = Date.now();
  await assert.rejects(codex.complete({ prompt: "p" }), /did not reply within/u);
  assert.ok(Date.now() - started < 5_000);
});

test("codex: the caller can cancel, with the app's own message", async () => {
  replay({ hang: true });
  const controller = new AbortController();
  const pending = codex.complete({ prompt: "p", signal: controller.signal });
  setTimeout(() => controller.abort(), 300);
  await assert.rejects(pending, /Génération annulée/u);
});

test("codex: a call past the soft limit finishes and is marked slow", async () => {
  process.env.FRENCHPREP_CODEX_SOFT_TIMEOUT_MS = "1";
  replay({ stdout: jsonl(answer(COMPLETE), done) });
  assert.equal((await codex.complete({ prompt: "p" })).timing.slow, true);
});

test("gemini-cli: a reply returns its text and usage, in its sandbox", async () => {
  replay({
    stdout: JSON.stringify({
      response: COMPLETE,
      stats: { models: { recorded: { tokens: { prompt: 10, candidates: 5, thoughts: 2 } } } },
    }),
  });
  const result = await gemini.complete({ prompt: "my prompt" });
  assert.equal(result.text, COMPLETE);
  assert.equal(result.finish, "unknown");
  assert.equal(result.model, "Gemini CLI");
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5, reasoningTokens: 2 });
  const [call] = log();
  assert.equal(call.input, "my prompt");
  assert.equal(call.noKey, true);
  assert.equal(call.noTools, true);
  assert.match(call.argv.join(" "), /JSON only/u);
});

test("gemini-cli: a plain text request isn't told to reply in JSON", async () => {
  replay({ stdout: JSON.stringify({ response: "Bonjour" }) });
  await gemini.complete({ prompt: "p", responseFormat: { type: "text" } });
  assert.doesNotMatch(log()[0].argv.join(" "), /JSON only/u);
});

test("gemini-cli: an error in the output is sorted by type", async () => {
  replay({ stdout: JSON.stringify({ error: { message: "Quota exceeded" } }), code: 1 });
  await assert.rejects(gemini.complete({ prompt: "p" }), ProviderRateLimitedError);
});

test("gemini-cli: a limit reported only on stderr is still RateLimited", async () => {
  replay({ stderr: "RESOURCE_EXHAUSTED", code: 1 });
  await assert.rejects(gemini.complete({ prompt: "p" }), ProviderRateLimitedError);
});

test("gemini-cli: output cut off mid-document throws Incomplete", async () => {
  replay({ stdout: '{"response":"{\\"title' });
  await assert.rejects(gemini.complete({ prompt: "p" }), ProviderIncompleteError);
});

test("gemini-cli: no response throws Empty", async () => {
  replay({ stdout: JSON.stringify({ response: "" }) });
  await assert.rejects(gemini.complete({ prompt: "p" }), ProviderEmptyError);
});

for (const [id, provider] of [["codex-cli", codex], ["gemini-cli", gemini]] as const) {
  test(`${id}: images, audio and files are refused clearly, before starting`, async () => {
    replay();
    await assert.rejects(
      provider.complete({ prompt: "p", audio: [{ mimeType: "audio/mpeg", data: "AA==" }] }),
      (error: Error) => {
        assert.ok(error instanceof ProviderRejectedError);
        assert.match(error.message, /audio/u);
        return true;
      },
    );
    assert.equal(log().length, 0);
  });

  test(`${id}: a missing CLI throws Auth with what to do`, async () => {
    process.env.CODEX_CLI_PATH = path.join(folder, "missing");
    process.env.GEMINI_CLI_PATH = path.join(folder, "missing");
    await assert.rejects(provider.complete({ prompt: "p" }), (error: Error) => {
      assert.ok(error instanceof ProviderAuthError);
      assert.match(error.message, /Install and sign/u);
      return true;
    });
    assert.equal(provider.status().configured, false);
  });

  test(`${id}: isolated test runs are blocked before starting`, async () => {
    process.env.FRENCHPREP_BLOCK_AI = "1";
    replay();
    await assert.rejects(provider.complete({ prompt: "p" }), /disabled in isolated tests/u);
    assert.equal(log().length, 0);
  });
}

test("call limits: Codex starts at 6, Gemini CLI at 2, and API providers have no limit of their own", () => {
  assert.equal(callLimit("codex-cli"), 6);
  assert.equal(callLimit("gemini-cli"), 2);
  assert.equal(callLimit("gemini"), Infinity);
  assert.equal(callLimit("anything-else"), Infinity);
  for (let index = 0; index < 5; index++) acquireCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), true);
  acquireCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), false);
  assert.equal(hasCallRoom("gemini-cli"), true);
  releaseCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), true);
});

test("call limits: the limit comes from config", () => {
  process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "5";
  assert.equal(callLimit("codex-cli"), 5);
});

test("call limits: a limit error halves parallelism and pauses, then success restores it", async () => {
  process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "4";
  process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS = "40";
  for (let index = 0; index < 4; index++) acquireCall("codex-cli");
  reportCallLimit("codex-cli");
  assert.equal(callLimit("codex-cli"), 2);
  // Calls running at the same moment fail together; that's one signal.
  reportCallLimit("codex-cli");
  assert.equal(callLimit("codex-cli"), 2);
  for (let index = 0; index < 4; index++) releaseCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), false, "paused during the cooldown");
  reportCallSuccess("codex-cli");
  assert.equal(callLimit("codex-cli"), 2, "a call that was already running doesn't count");

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(hasCallRoom("codex-cli"), true);
  reportCallSuccess("codex-cli");
  assert.equal(callLimit("codex-cli"), 3);
  reportCallSuccess("codex-cli");
  assert.equal(callLimit("codex-cli"), 4);
});

test("call limits: repeated limit errors go down to one call, never zero", async () => {
  process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS = "0";
  acquireCall("codex-cli");
  acquireCall("codex-cli");
  reportCallLimit("codex-cli");
  assert.equal(callLimit("codex-cli"), 1);
  reportCallLimit("codex-cli");
  assert.equal(callLimit("codex-cli"), 1);
  releaseCall("codex-cli");
  releaseCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), true);
  reportCallSuccess("codex-cli");
  // Back to the full default of 6.
  assert.equal(callLimit("codex-cli"), 6);
});

test("call limits: a provider's retry-after can lengthen the pause", () => {
  process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS = "0";
  acquireCall("codex-cli");
  reportCallLimit("codex-cli", 60_000);
  releaseCall("codex-cli");
  assert.equal(hasCallRoom("codex-cli"), false);
});
