// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  buildEvalCells,
  defaultEvalOptions,
  parseEvalArgs,
  selectEvalCells,
} from "../src/lib/generation/eval/matrix";
import {
  percentile,
  renderEvalReport,
  summarizeEval,
  type EvalCellResult,
} from "../src/lib/generation/eval/report";
import type { GenerationCallRecord } from "../src/lib/ai/telemetry";

test("the default run is small, because it spends real quota", () => {
  const options = parseEvalArgs([]);
  assert.equal(options.maxCells, 1);
  assert.deepEqual(options.providers, ["codex-cli"]);
  assert.equal(selectEvalCells(buildEvalCells(options), options.maxCells).length, 1);
});

test("the matrix covers skills, modes and levels, with link lessons for comprehension only", () => {
  const cells = buildEvalCells(defaultEvalOptions);
  // 4 skills × 3 modes × 4 levels, plus link for 2 skills × 4 levels.
  assert.equal(cells.length, 56);
  assert.equal(new Set(cells.map((cell) => cell.id)).size, cells.length);
  assert.ok(
    cells
      .filter((cell) => cell.mode === "link")
      .every((cell) => ["listening", "reading"].includes(cell.skill)),
  );
});

test("a small budget spreads over skills instead of testing one", () => {
  const picked = selectEvalCells(buildEvalCells(defaultEvalOptions), 8);
  assert.equal(picked.length, 8);
  assert.equal(new Set(picked.map((cell) => cell.skill)).size, 4);
  assert.deepEqual(picked, selectEvalCells(buildEvalCells(defaultEvalOptions), 8));
});

test("options are parsed and bad values are refused", () => {
  const options = parseEvalArgs([
    "--skills", "reading,listening",
    "--modes", "link",
    "--levels", "B2",
    "--providers", "gemini,codex-cli",
    "--max-cells", "4",
    "--max-calls", "12",
    "--cell-timeout-minutes", "5",
    "--dry-run",
  ]);
  assert.deepEqual(options.skills, ["reading", "listening"]);
  assert.deepEqual(options.providers, ["gemini", "codex-cli"]);
  assert.equal(options.maxCalls, 12);
  assert.equal(options.dryRun, true);
  assert.throws(() => parseEvalArgs(["--skills", "cooking"]), /--skills accepts/u);
  assert.throws(() => parseEvalArgs(["--max-cells", "0"]), /positive/u);
  assert.throws(() => parseEvalArgs(["--max-calls"]), /needs a value/u);
  assert.throws(() => parseEvalArgs(["--everything", "yes"]), /Unknown option/u);
});

test("the runner refuses to spend quota without its opt-in", () => {
  const { FRENCHPREP_LIVE_EVAL: _optIn, ...env } = process.env;
  const result = spawnSync(process.execPath, ["scripts/live-eval.mjs"], {
    encoding: "utf8",
    env,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /FRENCHPREP_LIVE_EVAL=1/u);
});

const call = (overrides: Partial<GenerationCallRecord> = {}): GenerationCallRecord => ({
  at: "2026-11-04T10:00:00.000Z",
  provider: "codex-cli",
  model: "test-model",
  task: "activity-content",
  reasoning: "high",
  queueWaitMs: 0,
  durationMs: 60_000,
  promptChars: 100,
  outputChars: 100,
  outcome: "ok",
  ...overrides,
});

const result = (overrides: Partial<EvalCellResult> = {}): EvalCellResult => ({
  cell: {
    id: "codex-cli/reading/custom/B1",
    skill: "reading",
    mode: "custom",
    level: "B1",
    provider: "codex-cli",
  },
  status: "usable",
  firstContentMs: 90_000,
  completeMs: 90_000,
  repairs: 1,
  calls: [call(), call({ task: "assessment" })],
  setupCalls: [],
  criticalDefects: [],
  notes: [],
  ...overrides,
});

test("percentiles use the nearest rank", () => {
  assert.equal(percentile([], 0.9), null);
  assert.equal(percentile([5], 0.9), 5);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9), 9);
  assert.equal(percentile([30, 10, 20], 0.5), 20);
});

test("reliability counts cells that ran, and timings only cover usable ones", () => {
  const summary = summarizeEval([
    result(),
    result({ completeMs: 30_000, firstContentMs: 30_000 }),
    result({
      status: "failed",
      completeMs: null,
      firstContentMs: null,
      repairs: null,
      error: "invalid",
      calls: [call({ outcome: "error", errorKind: "other", durationMs: 5000 })],
    }),
    result({ status: "skipped", calls: [], completeMs: null, repairs: null }),
  ]);
  assert.equal(summary.cells, 3);
  assert.equal(summary.usable, 2);
  assert.equal(summary.usableRate, 2 / 3);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.completeMsP90, 90_000);
  assert.equal(summary.callsFailed, 1);
  assert.equal(summary.repairsPerCell, 1);
  assert.equal(summary.byTask["assessment · high"].calls, 2);
});

test("a defect counts as critical in the summary and appears in the report", () => {
  const results = [
    result({ status: "failed", criticalDefects: ["answer key | outside the options"] }),
  ];
  assert.equal(summarizeEval(results).criticalDefects, 1);
  const report = renderEvalReport(results, {
    startedAt: "start",
    finishedAt: "end",
    stoppedEarly: "Call budget of 12 reached.",
  });
  assert.match(report, /\*\*Usable:\*\* 0 of 1 \(0%\)/u);
  assert.match(report, /\*\*Critical defects:\*\* 1/u);
  assert.match(report, /Call budget of 12 reached/u);
  assert.match(report, /answer key \\\| outside/u);
  assert.match(report, /activity-content · high/u);
});
