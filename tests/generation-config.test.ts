import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  GENERATION_STAGES,
  generationSettingsFile,
  readGenerationSettings,
  resolveGenerationConfig,
  type GenerationSettings,
} from "../src/lib/generation/config";
import { generateWithCli } from "../src/lib/ai/local-cli";

const resolve = (
  input: Partial<Parameters<typeof resolveGenerationConfig>[0]> = {},
) =>
  resolveGenerationConfig({
    provider: "codex-cli",
    settings: {},
    env: {},
    ...input,
  });

const env = (values: Record<string, string>) => values;

test("Codex defaults follow the baseline for every stage", () => {
  for (const stage of GENERATION_STAGES) {
    const config = resolve({ stage });
    assert.equal(config.model, "gpt-6-luna");
    assert.equal(config.reasoning, stage === "audit" ? "low" : "medium");
    assert.equal(config.timeoutMs, 300_000);
    assert.equal(config.softTimeoutMs, 240_000);
    assert.equal(config.retries, 0);
    assert.equal(config.maxOutputTokens, null);
  }
});

test("feature labels: drafts and activity checks drop to medium, grading and unmeasured work stay", () => {
  assert.equal(resolve({ task: "activity-content" }).reasoning, "medium");
  assert.equal(resolve({ task: "assessment" }).reasoning, "medium");
  assert.equal(resolve({ task: "answer-grading" }).reasoning, "high");
  assert.equal(resolve({ task: "lesson-analysis" }).reasoning, "high");
  assert.equal(resolve({ task: "translation" }).reasoning, "low");
  assert.equal(resolve().reasoning, "medium");
});

test("API providers keep today's limits", () => {
  const anthropic = resolve({ provider: "anthropic" });
  assert.equal(anthropic.maxOutputTokens, 14_000);
  assert.equal(anthropic.timeoutMs, 120_000);
  assert.equal(anthropic.retries, 1);
  assert.equal(anthropic.reasoning, null);
  assert.deepEqual(resolve({ provider: "gemini" }).fallbackModels, [
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
  ]);
  assert.equal(resolve({ provider: "openai" }).maxOutputTokens, null);
  assert.equal(resolve({ provider: "gemini-cli" }).timeoutMs, 300_000);
});

test("resolution order is default, then settings, then environment", () => {
  const settings: GenerationSettings = {
    "codex-cli": {
      all: { reasoning: "low", timeoutMs: 111_000 },
      stages: { review: { reasoning: "high", retries: 2 } },
    },
  };
  // Settings beat the default; a stage setting beats one for all stages.
  assert.equal(resolve({ stage: "document", settings }).reasoning, "low");
  assert.equal(resolve({ stage: "review", settings }).reasoning, "high");
  assert.equal(resolve({ stage: "review", settings }).retries, 2);
  assert.equal(resolve({ stage: "document", settings }).retries, 0);
  // Settings beat a feature label's default.
  assert.equal(resolve({ task: "translation", settings }).reasoning, "low");
  assert.equal(resolve({ task: "answer-grading", settings }).reasoning, "high");
  assert.equal(resolve({ task: "lesson-analysis", settings }).reasoning, "low");
  // The environment beats everything, for every overridable field.
  const config = resolve({
    stage: "review",
    settings,
    env: env({
      FRENCHPREP_CODEX_MODEL: "other-model",
      FRENCHPREP_CODEX_REASONING: "medium",
      FRENCHPREP_CODEX_TIMEOUT_MS: "5000",
      FRENCHPREP_CODEX_SOFT_TIMEOUT_MS: "4000",
      FRENCHPREP_CODEX_MAX_OUTPUT_TOKENS: "900",
      FRENCHPREP_CODEX_RETRIES: "0",
      FRENCHPREP_CODEX_FALLBACK_MODELS: "a, b",
      FRENCHPREP_CODEX_RETRY_DELAY_MS: "5",
    }),
  });
  assert.deepEqual(config, {
    model: "other-model",
    reasoning: "medium",
    timeoutMs: 5000,
    softTimeoutMs: 4000,
    maxOutputTokens: 900,
    retries: 0,
    retryDelayMs: 5,
    fallbackModels: ["a", "b"],
    maxParallelCalls: 2,
    limitCooldownMs: 30_000,
  });
});

test("invalid values fall through to the next layer", () => {
  const settings = {
    "codex-cli": {
      all: { reasoning: "extreme", timeoutMs: -1, model: " ", retries: 1.5 },
    },
  } as unknown as GenerationSettings;
  const config = resolve({
    settings,
    env: env({
      FRENCHPREP_CODEX_REASONING: "auto",
      FRENCHPREP_CODEX_TIMEOUT_MS: "soon",
      FRENCHPREP_CODEX_RETRIES: "",
      FRENCHPREP_CODEX_MODEL: "",
    }),
  });
  assert.equal(config.reasoning, "medium");
  assert.equal(config.timeoutMs, 300_000);
  assert.equal(config.retries, 0);
  assert.equal(config.model, "gpt-6-luna");
});

test("settings only apply to their own provider, and env prefixes don't cross", () => {
  const settings: GenerationSettings = {
    "codex-cli": { all: { timeoutMs: 1000 } },
  };
  assert.equal(resolve({ provider: "openai", settings }).timeoutMs, 120_000);
  assert.equal(
    resolve({
      provider: "gemini-cli",
      env: env({ FRENCHPREP_CODEX_TIMEOUT_MS: "1000" }),
    }).timeoutMs,
    300_000,
  );
});

test("the settings file is read when present, and bad or missing files are ignored", async () => {
  assert.equal(path.basename(generationSettingsFile()), "generation-settings.json");
  // Its own folder: test files run in parallel, and others read the shared path.
  const folder = await mkdtemp(path.join(tmpdir(), "frenchprep-config-test-"));
  const file = path.join(folder, "generation-settings.json");
  try {
    assert.deepEqual(readGenerationSettings(file), {});
    await writeFile(
      file,
      JSON.stringify({ "codex-cli": { all: { reasoning: "low" } } }),
    );
    assert.equal(
      resolve({ settings: readGenerationSettings(file) }).reasoning,
      "low",
    );
    await writeFile(file, "{ not json");
    assert.deepEqual(readGenerationSettings(file), {});
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a configured timeout is what actually stops a Codex call", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "frenchprep-config-test-"));
  const entry = path.join(folder, "slow-cli.cjs");
  await writeFile(entry, "setInterval(() => {}, 1000);");
  const keys = ["CODEX_CLI_PATH", "FRENCHPREP_CODEX_TIMEOUT_MS"];
  const old = keys.map((key) => process.env[key]);
  process.env.CODEX_CLI_PATH = entry;
  process.env.FRENCHPREP_CODEX_TIMEOUT_MS = "300";
  try {
    await assert.rejects(
      generateWithCli("codex-cli", "bonjour", "general"),
      /timed out/,
    );
  } finally {
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    });
    await rm(folder, { recursive: true, force: true });
  }
});
