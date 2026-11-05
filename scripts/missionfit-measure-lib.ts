// Counting for scripts/missionfit-measure-run.mts. No database, no network, no provider: pure
// functions and a ledger, so the tests can prove the counting on scripted replies.
//
// The unit is a listening quality check: one reviewer exchange that returned a readable verdict.
// It is counted from two sides that must agree:
//   A. the reviewer's reply, seen by the generator wrapper (counts every check, passes included);
//   B. the app's own rejection message "Contrôle qualité de l’écoute (…) :", as it reaches the
//      repair prompt (the DÉFAUT À CORRIGER line) or the activity's final error.
// A third number, the telemetry count of `activity-review` calls, is kept only as a cross-check.
import { z } from "zod";
import { parseGeneratedJson } from "../src/lib/ai/parse-generated-json";

export const CHECK_KEYS = [
  "missionFit",
  "answerSupport",
  "levelFit",
  "deliveryFit",
  "freshSituation",
] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];

export const REVIEW_PREFIX = "CONTRÔLE QUALITÉ INDÉPENDANT D’ÉCOUTE";
export const REPAIR_PREFIX = "RÉPARATION CIBLÉE D’ACTIVITÉ";
export const AUDIT_PREFIX = "AUDIT FACTUEL";
export const REJECTION_PREFIX = "Contrôle qualité de l’écoute (";
const CURRENT_ISSUE = "DÉFAUT À CORRIGER : ";

/** The same shape as `reviewSchema` in src/lib/schedule/listening-quality.ts (not exported there). */
const reviewSchema = z.object({
  missionFit: z.boolean(),
  answerSupport: z.boolean(),
  levelFit: z.boolean(),
  freshSituation: z.boolean(),
  deliveryFit: z.boolean(),
  issues: z
    .array(
      z
        .string()
        .min(3)
        .transform((issue) => issue.slice(0, 500)),
    )
    .max(8),
  textFixes: z
    .array(
      z.object({ from: z.string().min(2).max(300), to: z.string().max(300) }),
    )
    .max(6)
    .default([]),
});
export type ParsedReview = z.infer<typeof reviewSchema>;

export type CallKind = "review" | "audit" | "draft" | "repair";
/** Which of the app's calls a prompt is, and the feature/task the app itself would have used
 * (scheduled-activities.ts: `generate(provider, p, { feature, task })`). `draftSideCalls` is how
 * many draft/repair calls this activity already made: the app calls the first one a draft and
 * every later one a repair, even when it only repeats an empty reply. */
export function classifyCall(prompt: string, draftSideCalls: number) {
  if (prompt.startsWith(REVIEW_PREFIX))
    return {
      kind: "review" as const,
      feature: "activity-review",
      task: "assessment",
    };
  if (prompt.startsWith(AUDIT_PREFIX))
    return {
      kind: "audit" as const,
      feature: "listening-factual-audit",
      task: "assessment",
    };
  return draftSideCalls > 0
    ? {
        kind: "repair" as const,
        feature: "activity-repair",
        task: "assessment",
      }
    : {
        kind: "draft" as const,
        feature: "activity-draft",
        task: "activity-content",
      };
}

export type ReviewVerdict =
  | { readable: false; reason: string }
  | {
      readable: true;
      keysFalse: CheckKey[];
      issues: string[];
      textFixes: number;
      /** The app's label for the rejection, or null for a pass. Unapplied text fixes can only add to it. */
      label: string | null;
      pass: boolean;
    };
export function readReview(reply: string): ReviewVerdict {
  let value: unknown;
  try {
    value = parseGeneratedJson(reply);
  } catch (error) {
    return {
      readable: false,
      reason:
        error instanceof Error ? error.message.slice(0, 120) : "unparseable",
    };
  }
  const parsed = reviewSchema.safeParse(value);
  if (!parsed.success)
    return {
      readable: false,
      reason: parsed.error.issues[0]?.path.join(".") || "schema",
    };
  const review = parsed.data;
  const keysFalse = CHECK_KEYS.filter((key) => !review[key]);
  const pass = !keysFalse.length && !review.issues.length;
  return {
    readable: true,
    keysFalse,
    issues: review.issues,
    textFixes: review.textFixes.length,
    label: pass ? null : keysFalse.join(", ") || "issues",
    pass,
  };
}

/** Rejection messages in a text, as the app writes them: "Contrôle qualité de l’écoute (a, b) : …". */
export function rejectionLabels(text: string) {
  return [...text.matchAll(/Contrôle qualité de l’écoute \(([^)]*)\) :/gu)].map(
    (match) => match[1],
  );
}
/** The defect a repair prompt is about (one line), not the earlier defects it lists after it. */
export function currentIssueOf(repairPrompt: string) {
  const at = repairPrompt.indexOf(CURRENT_ISSUE);
  if (at < 0) return "";
  const rest = repairPrompt.slice(at + CURRENT_ISSUE.length);
  const end = rest.indexOf("\n");
  return end < 0 ? rest : rest.slice(0, end);
}

export type LedgerEvent =
  | {
      type: "check";
      pass: boolean;
      label: string | null;
      keysFalse: CheckKey[];
      issues: string[];
      at: number;
    }
  | { type: "unreadable"; reason: string; at: number }
  | { type: "repair"; labels: string[]; at: number };

/** One activity's record. Built from the generator wrapper's events plus the attempt's final state. */
export class ActivityLedger {
  readonly events: LedgerEvent[] = [];
  calls = { draft: 0, repair: 0, review: 0, audit: 0 };
  draftSideCalls = 0;
  outcome: "finished" | "failed" | "pending" = "pending";
  finalError = "";
  providerErrors: { kind: string; message: string }[] = [];
  startedAt = 0;
  endedAt = 0;
  constructor(
    readonly activityId: string,
    readonly title: string,
  ) {}

  /** Called by the wrapper before the provider is asked, with the app's own prompt. */
  noteCall(prompt: string) {
    const kind = classifyCall(prompt, this.draftSideCalls);
    this.calls[kind.kind]++;
    if (kind.kind === "draft" || kind.kind === "repair") this.draftSideCalls++;
    if (kind.kind === "repair")
      this.events.push({
        type: "repair",
        labels: rejectionLabels(currentIssueOf(prompt)),
        at: Date.now(),
      });
    return kind;
  }
  /** Called with the reviewer's reply (side A). */
  noteReviewReply(reply: string) {
    const verdict = readReview(reply);
    if (!verdict.readable)
      this.events.push({
        type: "unreadable",
        reason: verdict.reason,
        at: Date.now(),
      });
    else
      this.events.push({
        type: "check",
        pass: verdict.pass,
        label: verdict.label,
        keysFalse: verdict.keysFalse,
        issues: verdict.issues,
        at: Date.now(),
      });
    return verdict;
  }
  finish(outcome: "finished" | "failed", error = "") {
    this.outcome = outcome;
    this.finalError = error;
    this.endedAt = Date.now();
  }
  get checks() {
    return this.events.filter(
      (e): e is Extract<LedgerEvent, { type: "check" }> => e.type === "check",
    );
  }
  get unreadableReplies() {
    return this.events.filter((e) => e.type === "unreadable").length;
  }

  /** Side B against side A. Every rejecting check must show up in the repair prompt that follows it,
   * or, if no repair follows, in the activity's final error (failed) or be a shipped soft remark
   * (finished). A repair prompt that cites a rejection no check produced is counted as `extraB`. */
  reconcile() {
    let matchedByRepair = 0;
    let terminalFailed = 0;
    let terminalShipped = 0;
    let unmatched = 0;
    const consumed = new Set<number>();
    const lastReview = [...this.events.keys()]
      .reverse()
      .find(
        (i) =>
          this.events[i].type === "check" ||
          this.events[i].type === "unreadable",
      );
    this.events.forEach((event, index) => {
      if (event.type !== "check" || event.pass) return;
      let repairAt = -1;
      for (let j = index + 1; j < this.events.length; j++) {
        const next = this.events[j];
        if (next.type === "check" || next.type === "unreadable") break;
        if (next.type === "repair") {
          repairAt = j;
          break;
        }
      }
      if (repairAt >= 0) {
        const repair = this.events[repairAt] as Extract<
          LedgerEvent,
          { type: "repair" }
        >;
        if (repair.labels.includes(event.label!)) {
          matchedByRepair++;
          consumed.add(repairAt);
        } else unmatched++;
      } else if (
        index === lastReview &&
        this.outcome === "failed" &&
        rejectionLabels(this.finalError).includes(event.label!)
      )
        terminalFailed++;
      else if (
        index === lastReview &&
        this.outcome === "finished" &&
        !event.keysFalse.includes("answerSupport")
      )
        terminalShipped++;
      else unmatched++;
    });
    const citedInRepairs = this.events.reduce(
      (n, e) => n + (e.type === "repair" ? e.labels.length : 0),
      0,
    );
    const extraB = citedInRepairs - matchedByRepair;
    const rejectedA = this.checks.filter((c) => !c.pass).length;
    return {
      rejectedA,
      matchedByRepair,
      terminalFailed,
      terminalShipped,
      unmatched,
      extraB,
      consistent: unmatched === 0 && extraB === 0,
    };
  }
}

export type KeyTally = { checks: number; rejections: number };
export type Tally = {
  activities: number;
  finished: number;
  failed: number;
  checks: number;
  passes: number;
  rejectedChecks: number;
  issuesOnlyRejections: number;
  unreadableReplies: number;
  perKey: Record<CheckKey, KeyTally>;
  calls: { draft: number; repair: number; review: number; audit: number };
  reconciled: {
    consistent: number;
    inconsistent: number;
    extraB: number;
    unmatched: number;
  };
};
export function tally(ledgers: ActivityLedger[]): Tally {
  const perKey = Object.fromEntries(
    CHECK_KEYS.map((key) => [key, { checks: 0, rejections: 0 }]),
  ) as Record<CheckKey, KeyTally>;
  const out: Tally = {
    activities: ledgers.length,
    finished: 0,
    failed: 0,
    checks: 0,
    passes: 0,
    rejectedChecks: 0,
    issuesOnlyRejections: 0,
    unreadableReplies: 0,
    perKey,
    calls: { draft: 0, repair: 0, review: 0, audit: 0 },
    reconciled: { consistent: 0, inconsistent: 0, extraB: 0, unmatched: 0 },
  };
  for (const ledger of ledgers) {
    if (ledger.outcome === "finished") out.finished++;
    if (ledger.outcome === "failed") out.failed++;
    out.unreadableReplies += ledger.unreadableReplies;
    for (const kind of Object.keys(out.calls) as (keyof Tally["calls"])[])
      out.calls[kind] += ledger.calls[kind];
    for (const check of ledger.checks) {
      out.checks++;
      for (const key of CHECK_KEYS) perKey[key].checks++;
      if (check.pass) out.passes++;
      else out.rejectedChecks++;
      if (!check.pass && !check.keysFalse.length) out.issuesOnlyRejections++;
      for (const key of check.keysFalse) perKey[key].rejections++;
    }
    const rec = ledger.reconcile();
    if (rec.consistent) out.reconciled.consistent++;
    else out.reconciled.inconsistent++;
    out.reconciled.extraB += rec.extraB;
    out.reconciled.unmatched += rec.unmatched;
  }
  return out;
}

/** Every missionFit rejection with the reviewer's issue text, for the manager's own reading. */
export function missionFitRejections(ledgers: ActivityLedger[]) {
  return ledgers.flatMap((ledger) =>
    ledger.checks
      .map((check, order) => ({ check, order: order + 1 }))
      .filter(({ check }) => check.keysFalse.includes("missionFit"))
      .map(({ check, order }) => ({
        activityId: ledger.activityId,
        title: ledger.title,
        checkNumber: order,
        keysFalse: check.keysFalse,
        issues: check.issues,
      })),
  );
}

/** The comparison the manager asked for: the audit had 25 missionFit rejections in 34 checks, and the
 * target is under 5 of 34. For another sample size the target is scaled on the same ratio. */
export const AUDIT_CHECKS = 34;
export const TARGET_REJECTIONS = 5;
export function scaledTarget(checks: number) {
  return {
    limitExclusive: (TARGET_REJECTIONS * checks) / AUDIT_CHECKS,
    ratio: TARGET_REJECTIONS / AUDIT_CHECKS,
  };
}
export function verdictFor(missionFitRejections: number, checks: number) {
  const { limitExclusive } = scaledTarget(checks);
  return {
    checks,
    missionFitRejections,
    scaledLimit: +limitExclusive.toFixed(2),
    met: checks > 0 && missionFitRejections < limitExclusive,
  };
}

/** The gateway script's definition: over 3x the median of earlier calls and over 30 s, once 5 were seen. */
export function findStalls(durationsMs: number[]) {
  const samples: number[] = [];
  const stalls: number[] = [];
  for (const ms of durationsMs) {
    const sorted = [...samples].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    if (sorted.length >= 5 && ms > 30_000 && ms > 3 * median) stalls.push(ms);
    else samples.push(ms);
  }
  return stalls;
}

export type FailureKind = "usage-limit" | "provider" | "content";
/** An activity fails for the provider’s sake when a call it made threw (the wrapper records each
 * thrown call with the app’s own error kind); otherwise its content was rejected. */
export function classifyFailure(
  providerErrors: { kind: string; message: string }[],
  finalError = "",
): FailureKind {
  if (
    providerErrors.some((e) => e.kind === "rate_limit") ||
    /429|quota|rate.?limit|usage limit|resource_exhausted/iu.test(finalError)
  )
    return "usage-limit";
  return providerErrors.length ? "provider" : "content";
}

export const LIVE_PROVIDER = "codex-cli";
export const LIVE_MODEL = "gpt-6-luna";
/** Why a run must not start, or null. A real run needs FRENCHPREP_LIVE_EVAL=1, the Codex provider and
 * Luna as the model of every task it can use. A dry run makes no AI call, so it always may start. */
export function liveGuard(options: {
  dry: boolean;
  liveEval: string | undefined;
  provider: string;
  models: Record<string, string>;
}) {
  if (options.dry) return null;
  if (options.liveEval !== "1")
    return "This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry (no AI).";
  if (options.provider !== LIVE_PROVIDER)
    return `Refusing: the provider is ${options.provider}, not ${LIVE_PROVIDER}.`;
  const off = Object.entries(options.models).filter(
    ([, model]) => model !== LIVE_MODEL,
  );
  if (off.length || !Object.keys(options.models).length)
    return `Refusing: Codex is set to ${JSON.stringify(options.models)}, not ${LIVE_MODEL} for every task.`;
  return null;
}
