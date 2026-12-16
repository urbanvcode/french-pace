// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { cancelLocalGeneration, localGenerationStatus } from "../src/lib/ai/local-cli";
import {
  GENERATION_PROVIDERS,
  ProviderAuthError,
  ProviderEmptyError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  ProviderTruncatedError,
} from "../src/lib/generation/providers";
import {
  COMPLETE,
  OPENROUTER_BODY_ERRORS,
  PARTIAL,
  RECORDED,
} from "./generation/provider-responses";

/** The real SDKs run; only `fetch` is replaced, so these spend no quota. */
type Reply = { status?: number; body: unknown; headers?: Record<string, string> } | "hang";
type Call = { url: string; body: Record<string, unknown> };

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };

function record(...replies: Reply[]) {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    const next = replies.shift();
    assert.ok(next, "more calls than recorded replies");
    if (next === "hang")
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      });
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: { "content-type": "application/json", ...next.headers },
    });
  }) as typeof fetch;
  return calls;
}

const ok = (body: unknown): Reply => ({ body });
const ENV_NAMES = {
  gemini: "GEMINI",
  anthropic: "ANTHROPIC",
  openai: "OPENAI",
  openrouter: "OPENROUTER",
} as const;
const IDS = Object.keys(ENV_NAMES) as (keyof typeof ENV_NAMES)[];

beforeEach(() => {
  process.env.FRENCHPREP_BLOCK_AI = "";
  for (const name of Object.values(ENV_NAMES)) {
    process.env[`${name}_API_KEY`] = "test-key";
    process.env[`${name}_MODEL`] = "model-a";
    process.env[`FRENCHPREP_${name}_RETRY_DELAY_MS`] = "1";
    process.env[`FRENCHPREP_${name}_FALLBACK_MODELS`] = "";
  }
});

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const key of Object.keys(process.env))
    if (!(key in savedEnv)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});

for (const id of IDS) {
  const provider = GENERATION_PROVIDERS[id];
  const recorded = RECORDED[id];

  test(`${id}: a complete reply reports stop, the model, usage and timing`, async () => {
    record(ok(recorded.complete));
    const result = await provider.complete({ prompt: "p" });
    assert.equal(result.text, COMPLETE);
    assert.equal(result.finish, "stop");
    assert.equal(result.model, "model-a");
    assert.equal(result.usage?.inputTokens, 10);
    assert.equal(result.usage?.outputTokens, 5);
    assert.equal(result.timing.attempts, 1);
    assert.ok(result.timing.totalMs >= 0);
  });

  test(`${id}: a stop reason it doesn't recognise is reported as unknown`, async () => {
    record(ok(recorded.otherFinish));
    assert.equal((await provider.complete({ prompt: "p" })).finish, "unknown");
  });

  test(`${id}: a cut-off reply throws Truncated with its text, without retrying`, async () => {
    const calls = record(ok(recorded.truncated));
    await assert.rejects(provider.complete({ prompt: "p" }), (error) => {
      assert.ok(error instanceof ProviderTruncatedError);
      assert.equal(error.partialText, PARTIAL);
      assert.equal(error.usage?.outputTokens, 5);
      return true;
    });
    assert.equal(calls.length, 1);
  });

  test(`${id}: a cut-off reply can be returned when the caller accepts partial text`, async () => {
    record(ok(recorded.truncated));
    const result = await provider.complete({ prompt: "p", acceptPartial: true });
    assert.equal(result.finish, "length");
    assert.equal(result.text, PARTIAL);
  });

  test(`${id}: a limit used up with no text is Truncated, not Empty`, async () => {
    record(ok(recorded.truncatedNoText));
    await assert.rejects(
      provider.complete({ prompt: "p", acceptPartial: true }),
      ProviderTruncatedError,
    );
  });

  test(`${id}: an empty reply is retried, then throws Empty`, async () => {
    const calls = record(ok(recorded.empty), ok(recorded.empty));
    await assert.rejects(provider.complete({ prompt: "p" }), (error) => {
      assert.ok(error instanceof ProviderEmptyError);
      assert.equal(error.reason, "no-text");
      return true;
    });
    assert.equal(calls.length, 2);
  });

  test(`${id}: an empty reply can be replaced by the retry`, async () => {
    record(ok(recorded.empty), ok(recorded.complete));
    const result = await provider.complete({ prompt: "p" });
    assert.equal(result.text, COMPLETE);
    assert.equal(result.timing.attempts, 2);
  });

  test(`${id}: a declined request throws Empty as blocked, without retrying`, async () => {
    const calls = record(ok(recorded.blocked));
    await assert.rejects(provider.complete({ prompt: "p" }), (error) => {
      assert.ok(error instanceof ProviderEmptyError);
      assert.equal(error.reason, "blocked");
      return true;
    });
    assert.equal(calls.length, 1);
  });

  test(`${id}: 429 throws RateLimited without retrying the same model`, async () => {
    const calls = record({ status: 429, body: recorded.error(429) });
    await assert.rejects(provider.complete({ prompt: "p" }), ProviderRateLimitedError);
    assert.equal(calls.length, 1);
  });

  test(`${id}: a bad key throws Auth without retrying`, async () => {
    const calls = record({ status: 401, body: recorded.error(401) });
    await assert.rejects(provider.complete({ prompt: "p" }), ProviderAuthError);
    assert.equal(calls.length, 1);
  });

  test(`${id}: a server error is retried, then throws Transient`, async () => {
    const calls = record(
      { status: 503, body: recorded.error(503) },
      { status: 503, body: recorded.error(503) },
    );
    await assert.rejects(provider.complete({ prompt: "p" }), ProviderTransientError);
    assert.equal(calls.length, 2);
  });

  test(`${id}: a bad request throws Rejected without retrying`, async () => {
    const calls = record({ status: 400, body: recorded.error(400) });
    await assert.rejects(provider.complete({ prompt: "p" }), ProviderRejectedError);
    assert.equal(calls.length, 1);
  });

  test(`${id}: fallback models take over after a rate limit`, async () => {
    process.env[`FRENCHPREP_${ENV_NAMES[id]}_FALLBACK_MODELS`] = "model-b";
    const calls = record({ status: 429, body: recorded.error(429) }, ok(recorded.complete));
    const result = await provider.complete({ prompt: "p" });
    assert.equal(result.model, "model-b");
    const sent = calls[1];
    assert.ok(sent.url.includes("model-b") || sent.body.model === "model-b");
  });

  test(`${id}: a missing model takes the fallback`, async () => {
    process.env[`FRENCHPREP_${ENV_NAMES[id]}_FALLBACK_MODELS`] = "model-b";
    record({ status: 404, body: recorded.error(404) }, ok(recorded.complete));
    assert.equal((await provider.complete({ prompt: "p" })).model, "model-b");
  });

  test(`${id}: the deadline covers retries and fallback models`, async () => {
    process.env[`FRENCHPREP_${ENV_NAMES[id]}_TIMEOUT_MS`] = "30";
    process.env[`FRENCHPREP_${ENV_NAMES[id]}_FALLBACK_MODELS`] = "model-b,model-c";
    const calls = record("hang");
    const started = Date.now();
    await assert.rejects(provider.complete({ prompt: "p" }), ProviderTransientError);
    assert.equal(calls.length, 1);
    assert.ok(Date.now() - started < 2_000);
  });

  test(`${id}: the caller can cancel, with the app's own message`, async () => {
    const controller = new AbortController();
    record("hang");
    const pending = provider.complete({ prompt: "p", signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await assert.rejects(pending, /Génération annulée/u);
  });

  test(`${id}: the Stop button cancels a call, which shows as running until then`, async () => {
    record("hang");
    const pending = provider.complete({ prompt: "p" });
    assert.equal(localGenerationStatus().provider, id);
    setTimeout(() => cancelLocalGeneration(), 5);
    await assert.rejects(pending, /Génération annulée/u);
    assert.equal(localGenerationStatus().running, false);
  });

  test(`${id}: a missing key throws Auth before any call`, async () => {
    process.env[`${ENV_NAMES[id]}_API_KEY`] = "";
    const calls = record();
    // Keys also come from .env.local in the working folder, so leave it.
    const folder = process.cwd();
    process.chdir(tmpdir());
    try {
      await assert.rejects(provider.complete({ prompt: "p" }), ProviderAuthError);
    } finally {
      process.chdir(folder);
    }
    assert.equal(calls.length, 0);
  });

  test(`${id}: FRENCHPREP_<NAME>_MODEL overrides <NAME>_MODEL`, async () => {
    process.env[`FRENCHPREP_${ENV_NAMES[id]}_MODEL`] = "model-z";
    const calls = record(ok(recorded.complete));
    const result = await provider.complete({ prompt: "p" });
    assert.equal(result.model, "model-z");
    assert.ok(calls[0].url.includes("model-z") || calls[0].body.model === "model-z");
    assert.equal(provider.status().model, "model-z");
  });

  test(`${id}: status reports whether it is configured`, () => {
    assert.deepEqual(provider.status(), { id, configured: true, model: "model-a" });
  });

  test(`${id}: isolated test runs are blocked before any call`, async () => {
    process.env.FRENCHPREP_BLOCK_AI = "1";
    const calls = record();
    await assert.rejects(provider.complete({ prompt: "p" }), /disabled in isolated tests/u);
    assert.equal(calls.length, 0);
  });
}

const SCHEMA = { type: "object", properties: {}, additionalProperties: false };
const schemaFormat = { type: "json-schema", name: "title", schema: SCHEMA } as const;

test("gemini sends the schema and token limit the SDK documents", async () => {
  process.env.FRENCHPREP_GEMINI_MAX_OUTPUT_TOKENS = "99";
  const calls = record(ok(RECORDED.gemini.complete));
  await GENERATION_PROVIDERS.gemini.complete({ prompt: "p", responseFormat: schemaFormat });
  const config = calls[0].body.generationConfig as Record<string, unknown>;
  assert.equal(config.responseMimeType, "application/json");
  assert.deepEqual(config.responseJsonSchema, SCHEMA);
  assert.equal(config.maxOutputTokens, 99);
});

test("anthropic sends the schema as output_config.format, with its token cap", async () => {
  const calls = record(ok(RECORDED.anthropic.complete));
  await GENERATION_PROVIDERS.anthropic.complete({ prompt: "p", responseFormat: schemaFormat });
  assert.deepEqual(calls[0].body.output_config, {
    format: { type: "json_schema", schema: SCHEMA },
  });
  assert.equal(calls[0].body.max_tokens, 14_000);
});

test("anthropic stays plain for json without a schema, since it has no JSON mode", async () => {
  const calls = record(ok(RECORDED.anthropic.complete));
  await GENERATION_PROVIDERS.anthropic.complete({ prompt: "p" });
  assert.equal(calls[0].body.output_config, undefined);
  assert.equal(GENERATION_PROVIDERS.anthropic.capabilities().jsonMode, false);
});

test("openai sends a strict schema and max_completion_tokens", async () => {
  process.env.FRENCHPREP_OPENAI_MAX_OUTPUT_TOKENS = "99";
  const calls = record(ok(RECORDED.openai.complete));
  await GENERATION_PROVIDERS.openai.complete({ prompt: "p", responseFormat: schemaFormat });
  assert.deepEqual(calls[0].body.response_format, {
    type: "json_schema",
    json_schema: { name: "title", schema: SCHEMA, strict: true },
  });
  assert.equal(calls[0].body.max_completion_tokens, 99);
  assert.equal(calls[0].body.max_tokens, undefined);
});

test("openai sends json_object by default and nothing for plain text", async () => {
  const calls = record(ok(RECORDED.openai.complete), ok(RECORDED.openai.complete));
  await GENERATION_PROVIDERS.openai.complete({ prompt: "p" });
  await GENERATION_PROVIDERS.openai.complete({ prompt: "p", responseFormat: { type: "text" } });
  assert.deepEqual(calls[0].body.response_format, { type: "json_object" });
  assert.equal(calls[1].body.response_format, undefined);
});

test("openrouter goes to its own address and sends max_tokens", async () => {
  process.env.FRENCHPREP_OPENROUTER_MAX_OUTPUT_TOKENS = "99";
  const calls = record(ok(RECORDED.openrouter.complete));
  await GENERATION_PROVIDERS.openrouter.complete({ prompt: "p" });
  assert.match(calls[0].url, /^https:\/\/openrouter\.ai\/api\/v1\//u);
  assert.equal(calls[0].body.max_tokens, 99);
});

test("openrouter treats a rate limit inside a 200 reply as RateLimited", async () => {
  record(ok(OPENROUTER_BODY_ERRORS.rateLimited));
  await assert.rejects(
    GENERATION_PROVIDERS.openrouter.complete({ prompt: "p" }),
    ProviderRateLimitedError,
  );
});

test("openrouter treats an upstream failure inside a 200 reply as Transient", async () => {
  const calls = record(
    ok(OPENROUTER_BODY_ERRORS.midReply),
    ok(OPENROUTER_BODY_ERRORS.midReply),
  );
  await assert.rejects(
    GENERATION_PROVIDERS.openrouter.complete({ prompt: "p" }),
    ProviderTransientError,
  );
  assert.equal(calls.length, 2);
});

test("gemini reports a bad key sent as a 400 as Auth", async () => {
  record({
    status: 400,
    body: { error: { code: 400, message: "API key not valid", status: "INVALID_ARGUMENT" } },
  });
  await assert.rejects(GENERATION_PROVIDERS.gemini.complete({ prompt: "p" }), ProviderAuthError);
});

test("a retry-after header is kept on RateLimited", async () => {
  record({
    status: 429,
    body: RECORDED.openai.error(429),
    headers: { "retry-after": "7" },
  });
  await assert.rejects(GENERATION_PROVIDERS.openai.complete({ prompt: "p" }), (error) => {
    assert.ok(error instanceof ProviderRateLimitedError);
    assert.equal(error.retryAfterMs, 7_000);
    return true;
  });
});

test("gemini sends images, audio and files; others refuse audio and files clearly", async () => {
  const media = { mimeType: "audio/mpeg", data: "AA==" };
  const file = { mimeType: "video/mp4", fileUri: "files/1" };
  const calls = record(ok(RECORDED.gemini.complete));
  await GENERATION_PROVIDERS.gemini.complete({
    prompt: "p",
    image: { mimeType: "image/png", data: "AA==" },
    audio: [media],
    files: [file],
  });
  const contents = calls[0].body.contents as { parts: unknown[] }[];
  assert.equal(contents[0].parts.length, 4);

  for (const id of ["anthropic", "openai", "openrouter"] as const) {
    const none = record();
    await assert.rejects(
      GENERATION_PROVIDERS[id].complete({ prompt: "p", audio: [media] }),
      (error) => {
        assert.ok(error instanceof ProviderRejectedError);
        assert.match(error.message, /audio/u);
        return true;
      },
    );
    await assert.rejects(
      GENERATION_PROVIDERS[id].complete({ prompt: "p", files: [file] }),
      ProviderRejectedError,
    );
    assert.equal(none.length, 0);
  }
});

test("anthropic and the OpenAI-style providers send images", async () => {
  const image = { mimeType: "image/png", data: "AA==" };
  const anthropic = record(ok(RECORDED.anthropic.complete));
  await GENERATION_PROVIDERS.anthropic.complete({ prompt: "p", image });
  const sent = anthropic[0].body.messages as { content: { type: string }[] }[];
  assert.equal(sent[0].content[1].type, "image");

  const openai = record(ok(RECORDED.openai.complete));
  await GENERATION_PROVIDERS.openai.complete({ prompt: "p", image });
  const sentOpenai = openai[0].body.messages as { content: { type: string }[] }[];
  assert.equal(sentOpenai[0].content[1].type, "image_url");
});
