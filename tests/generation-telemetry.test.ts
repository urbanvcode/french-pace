// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  classifyGenerationError,
  generationTelemetryFile,
  measureGenerationCall,
  onGenerationCall,
  type GenerationCallRecord,
} from "../src/lib/ai/telemetry";

const meta = {
  provider: "codex-cli",
  model: "test-model",
  task: "activity-content",
  reasoning: "high",
  promptChars: 12,
};

function clock(...times: number[]) {
  return () => times.shift()!;
}

async function capture(run: () => Promise<unknown>) {
  const records: GenerationCallRecord[] = [];
  const stop = onGenerationCall((record) => records.push(record));
  try {
    await run();
  } catch {
    // The test inspects the record.
  } finally {
    stop();
  }
  return records;
}

test("queue waiting is reported apart from provider time", async () => {
  const now = clock(1000, 1400, 4400, 4400);
  const [record] = await capture(() =>
    measureGenerationCall(
      meta,
      async (markStarted) => {
        markStarted();
        return "réponse";
      },
      now,
    ),
  );
  assert.equal(record.queueWaitMs, 400);
  assert.equal(record.durationMs, 3000);
  assert.equal(record.outputChars, 7);
  assert.equal(record.outcome, "ok");
});

test("an empty reply and a replay of saved output are told apart", async () => {
  const [empty] = await capture(() =>
    measureGenerationCall(meta, async (markStarted) => {
      markStarted();
      return "  ";
    }),
  );
  const [replayed] = await capture(() =>
    measureGenerationCall(meta, async () => "sortie enregistrée"),
  );
  assert.equal(empty.outcome, "empty");
  assert.equal(replayed.outcome, "replayed");
  assert.equal(replayed.durationMs, 0);
});

test("a failed call keeps its error, and the record holds only a category", async () => {
  const secret = "Quota dépassé 429 pour compte@example.com";
  const records: GenerationCallRecord[] = [];
  const stop = onGenerationCall((record) => records.push(record));
  await assert.rejects(
    measureGenerationCall(meta, async (markStarted) => {
      markStarted();
      throw new Error(secret);
    }),
    /Quota dépassé/u,
  );
  stop();
  assert.equal(records[0].outcome, "error");
  assert.equal(records[0].errorKind, "rate_limit");
  assert.doesNotMatch(JSON.stringify(records[0]), /compte@example/u);
});

test("errors are grouped into useful categories", () => {
  const cases = {
    "Génération annulée.": "cancelled",
    "Local AI timed out.": "timeout",
    "codex-cli did not reply within 300s.": "timeout",
    "Provider quota or rate limit reached.": "rate_limit",
    "Sign in using the CLI.": "auth",
    "Something else": "other",
  };
  for (const [message, kind] of Object.entries(cases))
    assert.equal(classifyGenerationError(new Error(message)), kind);
});

test("a broken listener can't affect generation", async () => {
  const stop = onGenerationCall(() => {
    throw new Error("listener failed");
  });
  const output = await measureGenerationCall(meta, async () => "résultat");
  stop();
  assert.equal(output, "résultat");
});

test("calls are logged locally without prompt or reply text", async () => {
  await measureGenerationCall(
    { ...meta, task: "log-check" },
    async (markStarted) => {
      markStarted();
      return "texte privé de la réponse";
    },
  );
  const entries = readFileSync(generationTelemetryFile(), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as GenerationCallRecord);
  const entry = entries.find((item) => item.task === "log-check");
  assert.ok(entry);
  assert.equal(entry.outcome, "ok");
  assert.doesNotMatch(JSON.stringify(entry), /texte privé/u);
});
