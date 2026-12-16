// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { GenerationCallRecord } from "@/lib/ai/telemetry";
import type { EvalCell, EvalSkill } from "./matrix";

export type EvalCellResult = {
  cell: EvalCell;
  status: "usable" | "failed" | "timeout" | "skipped";
  /** Learner-visible content first appeared. The legacy paths show nothing until
   * the end, so today this equals completeMs. */
  firstContentMs: number | null;
  completeMs: number | null;
  /** Writing rounds after the first one. Null when the path doesn't report rounds. */
  repairs: number | null;
  calls: GenerationCallRecord[];
  /** Calls spent preparing the cell, such as the first version of a new-version cell. */
  setupCalls: GenerationCallRecord[];
  criticalDefects: string[];
  notes: string[];
  error?: string;
  /** The generated content, kept so a person can judge its quality. */
  artifact?: unknown;
};

/** Nearest-rank percentile. */
export function percentile(values: number[], share: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];
}

const mean = (values: number[]) =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;

function summarizeGroup(results: EvalCellResult[]) {
  const usable = results.filter((result) => result.status === "usable");
  const complete = usable.flatMap((r) => (r.completeMs === null ? [] : [r.completeMs]));
  const first = usable.flatMap((r) => (r.firstContentMs === null ? [] : [r.firstContentMs]));
  return {
    cells: results.length,
    usable: usable.length,
    usableRate: results.length ? usable.length / results.length : null,
    completeMsP50: percentile(complete, 0.5),
    completeMsP90: percentile(complete, 0.9),
    firstContentMsP50: percentile(first, 0.5),
    firstContentMsP90: percentile(first, 0.9),
  };
}

/** Skipped cells never ran, so they don't count for or against reliability. */
export function summarizeEval(results: EvalCellResult[]) {
  const ran = results.filter((result) => result.status !== "skipped");
  const calls = ran.flatMap((result) => result.calls);
  const byTask = new Map<string, { calls: number; totalMs: number; maxMs: number }>();
  for (const call of calls) {
    const key = `${call.task} · ${call.reasoning ?? "n/a"}`;
    const entry = byTask.get(key) ?? { calls: 0, totalMs: 0, maxMs: 0 };
    entry.calls++;
    entry.totalMs += call.durationMs;
    entry.maxMs = Math.max(entry.maxMs, call.durationMs);
    byTask.set(key, entry);
  }
  const skills = [...new Set(ran.map((result) => result.cell.skill))] as EvalSkill[];
  return {
    ...summarizeGroup(ran),
    skipped: results.length - ran.length,
    criticalDefects: ran.reduce((sum, r) => sum + r.criticalDefects.length, 0),
    callsPerCell: mean(ran.map((result) => result.calls.length)),
    repairsPerCell: mean(ran.flatMap((r) => (r.repairs === null ? [] : [r.repairs]))),
    callsFailed: calls.filter((call) => call.outcome === "error").length,
    callsEmpty: calls.filter((call) => call.outcome === "empty").length,
    bySkill: Object.fromEntries(
      skills.map((skill) => [
        skill,
        summarizeGroup(ran.filter((result) => result.cell.skill === skill)),
      ]),
    ),
    byTask: Object.fromEntries(byTask),
  };
}

const seconds = (ms: number | null) => (ms === null ? "n/a" : `${(ms / 1000).toFixed(1)}s`);
const rate = (value: number | null) =>
  value === null ? "n/a" : `${(value * 100).toFixed(0)}%`;
const oneDecimal = (value: number | null) => (value === null ? "n/a" : value.toFixed(1));
const cellText = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");

export function renderEvalReport(
  results: EvalCellResult[],
  context: { startedAt: string; finishedAt: string; stoppedEarly?: string },
) {
  const summary = summarizeEval(results);
  const rows = results.map(
    (r) =>
      `| ${r.cell.id} | ${r.status} | ${seconds(r.completeMs)} | ${r.calls.length} | ${r.repairs ?? "n/a"} | ${cellText([...r.criticalDefects, r.error ?? "", ...r.notes].filter(Boolean).join("; ")) || " "} |`,
  );
  const tasks = Object.entries(summary.byTask).map(
    ([task, value]) =>
      `| ${task} | ${value.calls} | ${seconds(value.totalMs)} | ${seconds(value.maxMs)} |`,
  );
  return [
    "# Live generation eval",
    "",
    `${context.startedAt} to ${context.finishedAt}`,
    ...(context.stoppedEarly ? ["", `**Stopped early:** ${context.stoppedEarly}`] : []),
    "",
    "## Summary",
    "",
    `- **Usable:** ${summary.usable} of ${summary.cells} (${rate(summary.usableRate)})${summary.skipped ? `, ${summary.skipped} skipped` : ""}`,
    `- **Critical defects:** ${summary.criticalDefects}`,
    `- **First content:** P50 ${seconds(summary.firstContentMsP50)}, P90 ${seconds(summary.firstContentMsP90)}`,
    `- **Complete:** P50 ${seconds(summary.completeMsP50)}, P90 ${seconds(summary.completeMsP90)}`,
    `- **Calls per cell:** ${oneDecimal(summary.callsPerCell)}`,
    `- **Repairs per cell:** ${oneDecimal(summary.repairsPerCell)}`,
    `- **Calls failed:** ${summary.callsFailed}; **empty:** ${summary.callsEmpty}`,
    "",
    "## Cells",
    "",
    "| Cell | Status | Complete | Calls | Repairs | Notes |",
    "|---|---|---|---|---|---|",
    ...rows,
    "",
    "## Time by task and reasoning",
    "",
    "| Task | Calls | Total | Longest |",
    "|---|---|---|---|",
    ...tasks,
    "",
  ].join("\n");
}
