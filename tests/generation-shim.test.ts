// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { generate } from "../src/lib/ai/client";
import { ProviderRejectedError } from "../src/lib/generation/providers";
import { COMPLETE, PARTIAL, RECORDED } from "./generation/provider-responses";

/** `generate()` runs through the real queue and SDK; only `fetch` is replaced. */
const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let bodies: Record<string, unknown>[] = [];

function reply(body: unknown) {
  bodies = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

beforeEach(() => {
  delete process.env.FRENCHPREP_BLOCK_AI;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "gemini-test";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

test("generate() returns the reply from the provider's adapter", async () => {
  reply(RECORDED.gemini.complete);
  assert.equal(await generate("gemini", "p", { feature: "explain" }), COMPLETE);
  assert.equal(bodies.length, 1);
  assert.match(JSON.stringify(bodies[0]), /application\/json/u);
});

test("generate() with json: false asks for plain text", async () => {
  reply(RECORDED.gemini.complete);
  await generate("gemini", "p", { feature: "explain", json: false });
  assert.doesNotMatch(JSON.stringify(bodies[0]), /application\/json/u);
});

test("generate() hands a cut-off reply to its caller as text, as it always has", async () => {
  reply(RECORDED.gemini.truncated);
  assert.equal(await generate("gemini", "p", { feature: "explain" }), PARTIAL);
});

test("generate() passes audio to a provider that takes it", async () => {
  reply(RECORDED.gemini.complete);
  await generate("gemini", "p", {
    feature: "explain",
    audio: [{ mimeType: "audio/webm", data: "QUJD" }],
  });
  assert.match(JSON.stringify(bodies[0]), /audio\/webm/u);
});

for (const provider of ["codex-cli", "gemini-cli", "anthropic", "openai", "openrouter"] as const) {
  test(`generate() refuses audio on ${provider} instead of dropping it`, async () => {
    process.env.ANTHROPIC_API_KEY = process.env.OPENAI_API_KEY = process.env.OPENROUTER_API_KEY = "k";
    process.env.ANTHROPIC_MODEL = process.env.OPENAI_MODEL = process.env.OPENROUTER_MODEL = "m";
    await assert.rejects(
      generate(provider, "p", { feature: "explain", audio: [{ mimeType: "audio/webm", data: "QUJD" }] }),
      (error: Error) =>
        error instanceof ProviderRejectedError && /does not accept audio/u.test(error.message),
    );
  });

  test(`generate() refuses files on ${provider} instead of dropping them`, async () => {
    process.env.ANTHROPIC_API_KEY = process.env.OPENAI_API_KEY = process.env.OPENROUTER_API_KEY = "k";
    process.env.ANTHROPIC_MODEL = process.env.OPENAI_MODEL = process.env.OPENROUTER_MODEL = "m";
    await assert.rejects(
      generate(provider, "p", { feature: "explain", files: [{ mimeType: "audio/webm", fileUri: "files/a" }] }),
      /does not accept files/u,
    );
  });
}
