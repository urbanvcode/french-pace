// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Chunk 6.0: turns the sources into the report's tables, as one JSON object (aggregates
 * only) and as Markdown. No prompt or reply text reaches either.
 */
import {
  AUDIT_GROUPS,
  ERROR_TYPES,
  auditGroupOf,
  backgroundKinds,
  hoursGroupOf,
  hotSpots,
  learnerActivitySteps,
  percentile,
  queueWaitSummary,
  reviewerLoop,
  summariseCalls,
  summariseRequests,
  sum,
  weekOf,
  weeklyTotals,
  type CallRecord,
  type ErrorType,
  type RequestRecord,
} from "./usage-report";
import type { QueueSource } from "./usage-report-io";

export type Side = {
  title: string;
  note: string;
  rows: RequestRecord[];
  calls: CallRecord[];
  learnerJobs: QueueSource["learnerJobs"];
  savedReplies?: number;
  /** Telemetry only: lines read and lines skipped. */
  telemetry?: { lines: number; skipped: number };
};

const round = (value: number | null, digits = 0) => (value === null ? "–" : value.toFixed(digits));
const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "–");
const table = (head: string[], body: (string | number)[][]) =>
  [`| ${head.join(" | ")} |`, `| ${head.map((_, i) => (i === 0 ? "---" : "---:")).join(" | ")} |`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n");

export function assembleSide(side: Side) {
  const { rows, calls } = side;
  const failed = rows.filter((r) => r.outcome === "failed");
  const features = summariseRequests(rows);
  const byAudit = AUDIT_GROUPS.map((group) => {
    const list = rows.filter((r) => auditGroupOf(r) === group);
    return { group, requests: list.length, errors: list.filter((r) => r.outcome === "failed").length };
  });
  const column = (r: RequestRecord) =>
    r.feature === "activity-generation" ? "activity" : r.feature === "studio-lesson" ? "studio" : r.feature === "word-series" || r.feature === "word-card" ? "words" : "other";
  const byType = (Object.keys(ERROR_TYPES) as ErrorType[])
    .map((type) => {
      const list = failed.filter((r) => r.errorType === type);
      return {
        type,
        total: list.length,
        activity: list.filter((r) => column(r) === "activity").length,
        studio: list.filter((r) => column(r) === "studio").length,
        words: list.filter((r) => column(r) === "words").length,
      };
    })
    .filter((r) => r.total > 0);
  const hours = new Map<string, { rows: number; seconds: number }>();
  for (const r of rows) {
    const g = hoursGroupOf(r);
    const e = hours.get(g) ?? { rows: 0, seconds: 0 };
    e.rows++;
    e.seconds += r.durationSec ?? 0;
    hours.set(g, e);
  }
  const learnerOk = side.learnerJobs.filter((j) => j.outcome === "ok" && j.seconds !== null).map((j) => j.seconds!);
  const learnerFailed = side.learnerJobs.filter((j) => j.outcome === "failed" && j.seconds !== null).map((j) => j.seconds!);
  const learnerCalls = (list: typeof side.learnerJobs) => (list.length ? sum(list.map((j) => j.calls)) / list.length : null);
  const startedAt = rows.length ? Math.min(...rows.map((r) => r.createdAt)) : 0;
  const endedAt = rows.length ? Math.max(...rows.map((r) => r.createdAt)) : 0;
  return {
    title: side.title,
    note: side.note,
    period: { from: startedAt ? new Date(startedAt).toISOString() : null, to: endedAt ? new Date(endedAt).toISOString() : null },
    requests: rows.length,
    withoutFeatureName: rows.filter((r) => r.background).length,
    errorsSaved: failed.length,
    outcomes: {
      ok: rows.filter((r) => r.outcome === "ok").length,
      failed: failed.length,
      stopped: rows.filter((r) => r.outcome === "stopped").length,
      unknown: rows.filter((r) => r.outcome === "unknown").length,
      open: rows.filter((r) => r.outcome === "open").length,
    },
    keptAttempts: sum(rows.map((r) => r.attempts.length)),
    keptFailedAttempts: sum(rows.map((r) => r.attempts.filter((a) => a.status === "failed").length)),
    retriedRequests: rows.filter((r) => r.attempts.length).length,
    clearedWithoutHistory: rows.filter((r) => r.clearedWithoutHistory).length,
    byAudit,
    byType,
    features,
    featuresNamed: summariseRequests(rows.filter((r) => !r.background)),
    hotSpots: hotSpots(summariseRequests(rows.filter((r) => !r.background))).map((f) => f.feature),
    callFeatures: summariseCalls(calls),
    weekly: weeklyTotals(rows),
    hoursByGroup: [...hours].map(([group, v]) => ({ group, rows: v.rows, hours: v.seconds / 3600 })).sort((a, b) => b.hours - a.hours),
    totalHours: sum(rows.map((r) => r.durationSec ?? 0)) / 3600,
    learnerActivity: {
      requests: side.learnerJobs.length,
      succeededP50: percentile(learnerOk, 0.5),
      succeededP90: percentile(learnerOk, 0.9),
      failedP50: percentile(learnerFailed, 0.5),
      failedMax: learnerFailed.length ? Math.max(...learnerFailed) : null,
      callsPerRequest: learnerCalls(side.learnerJobs),
      callsPerSuccess: learnerCalls(side.learnerJobs.filter((j) => j.outcome === "ok")),
      steps: learnerActivitySteps(calls.filter((c) => c.source === "saved-reply")),
    },
    queueWait: queueWaitSummary(rows),
    reviewerLoop: reviewerLoop(rows),
    backgroundKinds: backgroundKinds(rows),
    savedReplies: side.savedReplies ?? null,
    telemetry: side.telemetry ?? null,
  };
}
export type SideReport = ReturnType<typeof assembleSide>;

/** The audit's section 4 and 5 figures, to check the report against. */
export const AUDIT = {
  requests: 1822,
  withoutFeature: 798,
  errors: 78,
  byGroup: {
    "Activity generation, learner-started": [109, 36],
    "Grammar Studio, new lesson": [38, 17],
    "Link analysis (/api/analyze)": [2, 2],
    "Practice diagnosis": [3, 2],
    "Word series": [268, 9],
    "Word card": [310, 5],
    "Writing help": [28, 1],
    "Writing correction": [15, 1],
    "Other named features": [251, 2],
    "Background rows (per call)": [798, 3],
  } as Record<string, [number, number]>,
  byType: {
    rule: [23, 4, 10, 8],
    reviewer: [17, 15, 1, 0],
    provider: [14, 3, 4, 1],
    shape: [11, 7, 2, 2],
    bug: [9, 5, 0, 3],
    malformed: [3, 1, 0, 0],
    nosource: [1, 1, 0, 0],
  } as Record<string, number[]>,
  reviewers: { "Activity editorial, first look and later looks": [119, 95], "Listening quality check": [34, 30], "Grammar quiz review": [13, 10], "Studio lesson review": [21, 15] } as Record<string, number[]>,
  firstLooks: [100, 84],
  afterRepair: [53, 41],
  repairRounds: [93, 72],
  editorialRejections: [95, 21, 28, 46],
  kinds: { "Planned activity draft": 214, "Grammar part edit-and-check": 208, "Activity editorial review": 121, "Activity repair": 93, "Listening quality check": 35, "Voice Director": 31, "Studio lesson review": 21, "Quiz review": 13, "Grammar lesson writing": 12, "Custom listening draft": 7, "All other kinds": 43 } as Record<string, number>,
  hours: { total: 21.4, "Grammar Studio and Lab": 7.88, "Activity generation, learner-started": 4.76, "Activity generation, background": 4.28, "Vocabulary (cards, series, context)": 3.24, "Everything else": 1.21 } as Record<string, number>,
  learner: { succeededP50: 93, succeededP90: 310, failedP50: 157, failedMax: 522, callsPerRequest: 6, callsPerSuccess: 5.0 },
  steps: { "activity-draft": [97, 4643], "activity-review": [295, 4497], "activity-repair": [254, 7213] } as Record<string, number[]>,
  queueWait: { rows: 1303, totalSec: 2280 },
};

function check(label: string, audit: number | string, report: number | string) {
  const same = Number(audit) === Number(report) || String(audit) === String(report);
  return [label, audit, report, same ? "same" : "**differs**"];
}

export function auditComparison(side: SideReport) {
  const out: (string | number)[][] = [];
  out.push(check("Saved requests", AUDIT.requests, side.requests));
  out.push(check("Rows with no feature name", AUDIT.withoutFeature, side.withoutFeatureName));
  out.push(check("Errors saved", AUDIT.errors, side.errorsSaved));
  for (const g of side.byAudit) {
    const a = AUDIT.byGroup[g.group];
    if (a) {
      out.push(check(`${g.group}: requests`, a[0], g.requests));
      out.push(check(`${g.group}: errors`, a[1], g.errors));
    }
  }
  for (const [type, a] of Object.entries(AUDIT.byType)) {
    const r = side.byType.find((t) => t.type === type);
    const got = [r?.total ?? 0, r?.activity ?? 0, r?.studio ?? 0, r?.words ?? 0];
    ["total", "activity generation", "Studio", "word series and cards"].forEach((name, i) => out.push(check(`Type ${type}, ${name}`, a[i], got[i])));
  }
  const loop = side.reviewerLoop;
  for (const [name, a] of Object.entries(AUDIT.reviewers)) {
    const r = loop.reviewers.find((x) => x.reviewer === name);
    out.push(check(`${name}: saw`, a[0], r?.saw ?? 0));
    out.push(check(`${name}: rejected`, a[1], r?.rejected ?? 0));
  }
  out.push(check("First looks (all reviewers): saw", AUDIT.firstLooks[0], loop.editorialFirst.saw + (loop.reviewers.find((x) => x.reviewer === "Listening quality check")?.saw ?? 0)));
  out.push(check("Repair rounds", AUDIT.repairRounds[0], loop.repairRounds));
  out.push(check("Repair rounds started by an AI reviewer", AUDIT.repairRounds[1], loop.repairsFromReviewer));
  out.push(check("Editorial rejections", AUDIT.editorialRejections[0], loop.editorialRejections.total));
  out.push(check("… said critical", AUDIT.editorialRejections[1], loop.editorialRejections.critical));
  out.push(check("… said not critical", AUDIT.editorialRejections[2], loop.editorialRejections.notCritical));
  out.push(check("… gave no value", AUDIT.editorialRejections[3], loop.editorialRejections.noValue));
  for (const [kind, n] of Object.entries(AUDIT.kinds)) out.push(check(`Background kind: ${kind}`, n, side.backgroundKinds.kinds.find((k) => k.kind === kind)?.rows ?? 0));
  out.push(check("Total AI hours", AUDIT.hours.total, round(side.totalHours, 1)));
  for (const [group, h] of Object.entries(AUDIT.hours)) {
    if (group === "total") continue;
    out.push(check(`Hours: ${group}`, h, round(side.hoursByGroup.find((x) => x.group === group)?.hours ?? 0, 2)));
  }
  const l = side.learnerActivity;
  out.push(check("Learner activities: P50 when they succeed (s)", AUDIT.learner.succeededP50, round(l.succeededP50)));
  out.push(check("Learner activities: P90 when they succeed (s)", AUDIT.learner.succeededP90, round(l.succeededP90)));
  out.push(check("Learner activities: P50 when they fail (s)", AUDIT.learner.failedP50, round(l.failedP50)));
  out.push(check("Learner activities: longest failure (s)", AUDIT.learner.failedMax, round(l.failedMax)));
  out.push(check("Calls per learner request", AUDIT.learner.callsPerRequest, round(l.callsPerRequest, 1)));
  for (const [step, a] of Object.entries(AUDIT.steps)) {
    const s = l.steps.find((x) => x.feature === step);
    out.push(check(`Step ${step}: calls`, a[0], s?.calls ?? 0));
    out.push(check(`Step ${step}: seconds`, a[1], round(s?.seconds ?? 0)));
  }
  out.push(check("Queue wait: rows", AUDIT.queueWait.rows, side.queueWait.rows));
  out.push(check("Queue wait: total seconds", AUDIT.queueWait.totalSec, round(side.queueWait.totalSec)));
  return out;
}

function sparkline(weekly: Record<string, { requests: number; failed: number }>, weeks: string[]) {
  return weeks.map((w) => (weekly[w] ? `${weekly[w].requests}/${weekly[w].failed}` : "–")).join(" ");
}

export function renderSide(side: SideReport, options: { compare?: boolean } = {}) {
  const lines: string[] = [];
  const push = (...x: string[]) => lines.push(...x);
  push(`## ${side.title}`, "", side.note, "");
  if (!side.requests && !side.callFeatures.length) {
    push("_Nothing recorded for this source yet._", "");
    return lines.join("\n");
  }
  if (side.requests) {
    push(
      `**${side.requests} requests**${side.period.from ? ` from ${side.period.from.slice(0, 10)} to ${side.period.to!.slice(0, 10)}` : ""}. ${side.outcomes.ok} finished, ${side.outcomes.failed} failed (${pct(side.outcomes.failed, side.requests)}), ${side.outcomes.stopped} stopped, ${side.outcomes.unknown} with no known end, ${side.outcomes.open} still open. ${side.withoutFeatureName} rows (${pct(side.withoutFeatureName, side.requests)}) were single calls with no feature name; they were identified from their prompts.`,
      "",
    );
    push(
      `Retries: ${side.retriedRequests} requests were retried and kept ${side.keptAttempts} earlier attempts (${side.keptFailedAttempts} failed). Rows cleared before 5.6 kept no history, so their end is only known from what they saved: ${side.clearedWithoutHistory} rows.`,
      "",
    );
    push("### Errors by feature (the audit's grouping)", "", table(["Feature", "Requests", "Errors", "Rate"], side.byAudit.map((g) => [g.group, g.requests, g.errors, pct(g.errors, g.requests)])), "");
    push(
      "### Errors by type",
      "",
      table(
        ["Type", "Total", "Share", "Activity generation", "Studio lesson", "Word series and cards"],
        side.byType.map((t) => [ERROR_TYPES[t.type], t.total, pct(t.total, side.errorsSaved), t.activity, t.studio, t.words]),
      ),
      "",
    );
    const weeks = [...new Set(side.featuresNamed.flatMap((f) => Object.keys(f.weekly)))].sort();
    push(
      "### Every feature",
      "",
      "Requests with a route behind them. Wait and duration are in seconds (median, then 90th percentile). Weekly cells are requests/failures.",
      "",
      table(
        ["Feature", "Requests", "Failed", "Rate", "Stopped", "No end", "Retried", "Wait P50", "Wait P90", "Time P50", "Time P90", "Hours", ...weeks],
        side.featuresNamed.map((f) => [f.feature, f.requests, f.failed, pct(f.failed, f.requests), f.stopped, f.unknown, f.retried, round(f.waitP50, 1), round(f.waitP90, 1), round(f.durationP50), round(f.durationP90), round(f.hours, 2), ...weeks.map((w) => (f.weekly[w] ? `${f.weekly[w].requests}/${f.weekly[w].failed}` : "–"))]),
      ),
      "",
    );
    push(
      "### Heavy use and many errors",
      "",
      side.hotSpots.length
        ? `At least 20 requests and at least 10% failing, worst first: ${side.hotSpots.map((f) => `**${f}**`).join(", ")}.`
        : "No feature has both 20 requests and a 10% failure rate.",
      "",
    );
    push(
      "### Error types per feature",
      "",
      table(
        ["Feature", "Failed", ...(Object.keys(ERROR_TYPES) as ErrorType[]).filter((t) => side.featuresNamed.some((f) => f.errorTypes[t])).map((t) => ERROR_TYPES[t])],
        side.featuresNamed
          .filter((f) => f.failed)
          .map((f) => [f.feature, f.failed, ...(Object.keys(ERROR_TYPES) as ErrorType[]).filter((t) => side.featuresNamed.some((x) => x.errorTypes[t])).map((t) => f.errorTypes[t] ?? 0)]),
      ),
      "",
    );
    push("### Week by week", "", table(["Week starting", "Requests", "Failed", "Rate", "Hours"], side.weekly.map((w) => [w.week, w.requests, w.failed, pct(w.failed, w.requests), round(w.hours, 2)])), "");
  }
  push(
    "### Calls by feature",
    "",
    "A call is one provider request. Seconds exclude waiting. Failures are the provider's error category on telemetry, or the error type on imported rows.",
    "",
    table(
      ["Feature", "Calls", "Seconds", "P50", "P90", "Failures", "Failure kinds", "Replayed", "Wait total", "Wait P50", "Wait P90"],
      side.callFeatures.map((c) => [c.feature, c.calls, round(c.seconds), round(c.secondsP50, 1), round(c.secondsP90, 1), c.failures, Object.entries(c.failuresByKind).map(([k, n]) => `${k} ${n}`).join(", ") || "–", c.replayed, round(c.waitTotalSec), round(c.waitP50, 1), round(c.waitP90, 1)]),
    ),
    "",
  );
  if (side.requests) {
    push("### Unnamed background calls, by kind", "", `${side.backgroundKinds.total} rows, ${side.backgroundKinds.unmatched} not recognised.`, "", table(["Kind", "Rows"], side.backgroundKinds.kinds.map((k) => [k.kind, k.rows])), "");
    const loop = side.reviewerLoop;
    if (loop.reviewers.some((r) => r.rows)) {
      push(
        "### The reviewer loop",
        "",
        table(["Reviewer", "Rows", "Verdict read", "Rejected", "Rate"], loop.reviewers.map((r) => [r.reviewer, r.rows, r.saw, r.rejected, pct(r.rejected, r.saw)])),
        "",
        `- Editorial reviews of a first draft: ${loop.editorialFirst.rejected} of ${loop.editorialFirst.saw} rejected. Of a repaired draft (the prompt says so): ${loop.editorialAfterRepair.rejected} of ${loop.editorialAfterRepair.saw}. Listening reviews don't say in their prompt which look they are, so they are not split.`,
        `- Repair rounds: ${loop.repairRounds}, of which ${loop.repairsFromReviewer} were started by an AI reviewer's finding.`,
        `- Editorial rejections: ${loop.editorialRejections.total}. ${loop.editorialRejections.critical} said critical, ${loop.editorialRejections.notCritical} said not critical, ${loop.editorialRejections.noValue} gave no value.`,
        `- Listening checks that failed: ${Object.entries(loop.listeningRejectionChecks).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}.`,
        "",
      );
    }
    push(
      "### Where time goes",
      "",
      table(["Group", "Rows", "Hours", "Share"], side.hoursByGroup.map((g) => [g.group, g.rows, round(g.hours, 2), pct(g.hours, side.totalHours)])),
      "",
      `Total ${round(side.totalHours, 1)} hours (rows with an end time only).`,
      "",
    );
    const l = side.learnerActivity;
    if (l.requests)
      push(
        "### Learner-started activities",
        "",
        `${l.requests} requests. When they succeed: median ${round(l.succeededP50)}s, 90th percentile ${round(l.succeededP90)}s. When they fail: median ${round(l.failedP50)}s, longest ${round(l.failedMax)}s. About ${round(l.callsPerRequest, 1)} calls per request (${round(l.callsPerSuccess, 1)} on success).`,
        "",
        table(["Step", "Calls", "Seconds", "Average"], l.steps.map((s) => [s.feature, s.calls, round(s.seconds), round(s.averageSeconds, 1)])),
        "",
        "Steps are guessed from the shape of each saved reply (a verdict is a review, the first document a draft, later documents repairs), and times are the gaps between saved replies.",
        "",
      );
    push("### Waiting for a turn", "", `${side.queueWait.rows} rows recorded when their last call started. Total wait ${round(side.queueWait.totalSec)}s, average ${round(side.queueWait.averageSec, 2)}s, longest ${round(side.queueWait.maxSec)}s.`, "");
  }
  if (side.telemetry) push(`Telemetry lines read: ${side.telemetry.lines} (${side.telemetry.skipped} skipped as unreadable).`, "");
  if (options.compare) push("### Check against the audit", "", table(["Number", "Audit", "This report", ""], auditComparison(side)), "");
  return lines.join("\n");
}

export { weekOf };
