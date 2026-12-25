// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Chunk 6.0: the usage and errors report. Pure functions only: they turn saved queue
 * rows, saved replies and gateway telemetry into aggregates. Reading the files is in
 * `usage-report-io.ts`. Nothing here keeps prompt or reply text; text is read only to
 * sort a row into a kind, a verdict or an error type, and then dropped.
 *
 * Two row shapes are handled:
 *  - old: no feature on the row, a retry deleted the error, « Effacer » overwrote the
 *    status with `deleted`, and a background call is a `DIRECT` row with an unnamed label;
 *  - new (5.5 and 5.6): the call names its feature, a retry appends to `attempts`, and
 *    « Effacer » records `clearedFrom`.
 */
import type { GenerationCallRecord } from "./telemetry";

// ---------------------------------------------------------------------------
// Error types
// ---------------------------------------------------------------------------

export const ERROR_TYPES = {
  rule: "App rule on the content",
  reviewer: "AI reviewer rejected and repairs ran out",
  provider: "Provider, connection or limit",
  shape: "Shape check on the reply",
  bug: "App bug",
  malformed: "Malformed or incomplete reply",
  nosource: "No source found",
  other: "Other (not a failure of the generation itself)",
  unclassified: "Unclassified",
} as const;
export type ErrorType = keyof typeof ERROR_TYPES;

/** Classifies a saved error by its wording. The groups are the audit's (section 4); the
 * order matters, because a reviewer's text can also contain words from a shape check. */
export function classifyErrorText(text: string): ErrorType {
  const t = text.replace(/\s+/gu, " ");
  if (/requestId: Invalid UUID|Cannot read propert|Invalid `[\w.]+\(\)` invocation|EBUSY|ENOENT|EPERM/u.test(t))
    return "bug";
  if (/Aucune source trouvée/u.test(t)) return "nosource";
  if (/Contrôle qualité de l’écoute|editorialQuality|Revue pédagogique|Relecture Studio/u.test(t))
    return "reviewer";
  if (
    /\b50[34]\b|\b429\b|UNAVAILABLE|high demand|DEADLINE_EXCEEDED|usage limit|timed out|fetch failed|ECONN|ENOTFOUND|could not complete|OPENAI_API_KEY|Check your login/u.test(
      t,
    ) ||
    /très sollicité|limite d’utilisation|a interrompu la demande|a pris trop de temps|doit être vérifiée|injoignable|n’a pas abouti/u.test(
      t,
    )
  )
    return "provider";
  if (
    /JSON invalide ou incomplet|analyse générée était incomplète|Invalid JSON|vide ou incomplète/u.test(t)
  )
    return "malformed";
  if (
    /Invalid input|Invalid option|Invalid discriminator|Too big|Too small|expected (?:array|object|number|string|boolean)/u.test(
      t,
    )
  )
    return "shape";
  if (/n’a pas de réponse enregistrée/u.test(t)) return "other";
  if (
    /chevauch|Concept inconnu|Annotation absente|doit|doivent|manque|manquants|énoncé répété|exige|Format non pris en charge|utilisent? des QCM|ne contient que|Conservez|séparez|ne correspondent pas|série invalide ou incomplète/u.test(
      t,
    )
  )
    return "rule";
  return "unclassified";
}

// ---------------------------------------------------------------------------
// Features, kinds and groups
// ---------------------------------------------------------------------------

/** Names the route a queue row came from. `action` is the body's `action`, if any. */
export function featureOfRoute(path: string, action = ""): string {
  const p = path.split("?")[0].replace(/cm[a-z0-9]{20,}/gu, ":id");
  if (p === "/api/scheduled-activities") {
    if (action === "generate") return "activity-generation";
    if (action === "help") return "activity-help";
    if (action === "evaluate") return "activity-marking";
    return "activity-other";
  }
  if (p === "/api/vocabulary/search") return "word-card";
  if (p === "/api/vocabulary/daily") return "word-series";
  if (p === "/api/vocabulary/context") return "word-context-help";
  if (p === "/api/vocabulary/translate") return "word-translation";
  if (p.startsWith("/api/vocabulary/")) return "vocabulary-other";
  if (p === "/api/grammar-lab/studio/lessons/generate") return "studio-lesson";
  if (p === "/api/grammar-lab/studio/exercises/generate") return "studio-exercises";
  if (p === "/api/grammar-lab/studio/examples" || p === "/api/grammar-lab/studio/scene") return "studio-examples";
  if (p === "/api/grammar-lab/studio/writing") return "studio-writing";
  if (p.startsWith("/api/grammar-lab")) return "grammar-lab";
  if (p === "/api/grammar/generate") return "grammar-lesson";
  if (p === "/api/analyze") return "link-analysis";
  if (p === "/api/practice/diagnosis") return "practice-diagnosis";
  if (p === "/api/writing") return "writing-correction";
  if (p === "/api/writing/assist") return "writing-help";
  if (p.startsWith("/api/writing/")) return "writing-other";
  if (p.startsWith("/api/easy-news/")) return "news";
  if (p.startsWith("/api/daily-french")) return "daily-french";
  if (p.startsWith("/api/tutor")) return "tutor";
  if (p === "/api/learning-help") return "learning-help";
  if (p.startsWith("/api/schedule/")) return "course-plan";
  return `route:${p.split("/").slice(0, 3).join("/")}`;
}

type Kind = { label: string; feature: string; group: Group };
type Group = "activity-learner" | "activity-background" | "studio-lab" | "vocabulary" | "other";

/** What a background call was, from the opening words of its saved prompt. The audit
 * found that nineteen openings cover all 798 unnamed rows of the study app. */
const KINDS: [RegExp, string, Kind][] = [
  [/^ÉDITION ET VÉRIFICATION INDÉPENDANTES D[’']UNE PARTIE/u, "grammar-part", { label: "Grammar part edit-and-check", feature: "grammar-activity", group: "activity-background" }],
  [/^Crée une nouvelle activité de français pour cette mission planifiée/u, "planned-draft", { label: "Planned activity draft", feature: "activity-draft", group: "activity-background" }],
  [/^REVUE RÉDACTIONNELLE INDÉPENDANTE/u, "editorial-review", { label: "Activity editorial review", feature: "activity-review", group: "activity-background" }],
  [/^RÉPARATION CIBLÉE D[’']ACTIVITÉ/u, "activity-repair", { label: "Activity repair", feature: "activity-repair", group: "activity-background" }],
  [/^CONTRÔLE QUALITÉ INDÉPENDANT D[’']ÉCOUTE/u, "listening-quality", { label: "Listening quality check", feature: "listening-quality", group: "activity-background" }],
  [/^Tu es réalisateur vocal/u, "voice-director", { label: "Voice Director", feature: "voice-director", group: "other" }],
  [/^Relecture pédagogique indépendante d[’']une leçon/u, "studio-review", { label: "Studio lesson review", feature: "studio-review", group: "studio-lab" }],
  [/^Relecture pédagogique indépendante d[’']un quiz/u, "quiz-review", { label: "Quiz review", feature: "quiz-review", group: "activity-background" }],
  [/^Tu enseignes le français avec exactitude/u, "grammar-lesson-writing", { label: "Grammar lesson writing", feature: "grammar-lesson", group: "studio-lab" }],
  [/^Crée une activité autonome d[’']écoute/u, "custom-listening-draft", { label: "Custom listening draft", feature: "activity-draft", group: "activity-background" }],
  [/^ÉDITION ET VÉRIFICATION INDÉPENDANTES D[’']UN EXERCICE/u, "exercise-edit", { label: "Other: whole-exercise edit-and-check", feature: "grammar-activity", group: "activity-background" }],
  [/^Répare uniquement les questions citées de ce quiz/u, "quiz-repair", { label: "Other: quiz repair", feature: "quiz-repair", group: "activity-background" }],
  [/^Analyse une activité d[’']expression orale/u, "speaking-analysis", { label: "Other: speaking activity analysis", feature: "speaking-notes", group: "activity-background" }],
  [/^Tu es un professeur de français précis/u, "lesson-analysis", { label: "Other: lesson analysis", feature: "lesson-deep-analysis", group: "studio-lab" }],
  [/^Complète uniquement les diagnostics/u, "quiz-diagnostics", { label: "Other: quiz diagnostics", feature: "quiz-repair", group: "activity-background" }],
  [/^Crée UNE nouvelle tâche d[’']expression écrite/u, "writing-task-draft", { label: "Other: writing task draft", feature: "activity-draft", group: "activity-background" }],
  [/^Répare uniquement les références textuelles/u, "reference-repair", { label: "Other: lesson reference repair", feature: "studio-repair", group: "studio-lab" }],
  [/^Crée une activité originale qui apprend à l[’']élève QUOI DIRE/u, "speaking-draft", { label: "Other: speaking activity draft", feature: "activity-draft", group: "activity-background" }],
  [/^Corrige uniquement les libellés et définitions/u, "concept-labels", { label: "Other: concept labels", feature: "studio-repair", group: "studio-lab" }],
];
/** Kinds the audit lists as one row, « All other kinds (9) ». */
const AUDIT_OTHER_KINDS = new Set(KINDS.filter(([, , k]) => k.label.startsWith("Other:")).map(([, key]) => key));

export function kindOfPrompt(prompt: string): string | null {
  const head = prompt.slice(0, 120);
  for (const [pattern, key] of KINDS) if (pattern.test(head)) return key;
  return null;
}
const kindInfo = (key: string) => KINDS.find(([, k]) => k === key)![2];

function groupOfFeature(feature: string): Group {
  if (feature === "activity-generation") return "activity-learner";
  if (/^(?:studio-|grammar-lab|grammar-lesson)/u.test(feature)) return "studio-lab";
  if (/^(?:word-|vocabulary)/u.test(feature)) return "vocabulary";
  if (/^(?:activity-|grammar-activity|listening-|quiz-)/u.test(feature)) return "activity-background";
  return "other";
}

// ---------------------------------------------------------------------------
// Normalised records
// ---------------------------------------------------------------------------

/** What the reader gives for one saved queue row. Text fields are parsed by the caller. */
export type RawRequestRow = {
  createdAt: number;
  completedAt: number | null;
  status: string;
  seed: { path?: string; method?: string; body?: string };
  meta: {
    label?: string;
    error?: string;
    response?: string;
    responseStatus?: number;
    startedAt?: number;
    attempts?: { at: string; status: string; error?: string; responseStatus?: number }[];
    clearedFrom?: string;
  };
};
export type Outcome = "ok" | "failed" | "stopped" | "unknown" | "open";
export type RequestRecord = {
  createdAt: number;
  /** Feature of the job: the route's feature, the call's own name, or the kind of a background call. */
  feature: string;
  group: Group;
  /** True for a one-call row that had no route behind it. */
  background: boolean;
  /** The kind of an unnamed background call, from its prompt. */
  kind?: string;
  outcome: Outcome;
  errorType?: ErrorType;
  /** Earlier failed or stopped attempts that a retry kept (new shape only). */
  attempts: { status: string; errorType?: ErrorType }[];
  /** Seconds from the row's creation to the start of its last call. */
  waitSec: number | null;
  /** Seconds from creation to the end, when the row has an end time. */
  durationSec: number | null;
  /** The row's end time, or null. */
  completedAt: number | null;
  startedAt: number | null;
  /** Whether the row's saved status was hidden by « Effacer » before 5.6 recorded it. */
  clearedWithoutHistory: boolean;
  /** How many saved replies the row has (route rows only). A row with one is a single call. */
  savedCalls?: number;
  /** Verdict of a review row, read from its reply. */
  review?: { approved: boolean; critical?: boolean | null; reChecked?: boolean; checks?: string[] };
  /** Repair rows: whether the defect it fixes came from an AI reviewer. */
  repairFromReviewer?: boolean;
};

const parseJson = <T>(text: string | undefined): T | null => {
  try {
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
};

/** The saved reply of a background call, or null. */
function savedResult(meta: RawRequestRow["meta"]): unknown {
  const response = parseJson<{ result?: unknown }>(meta.response);
  if (!response || response.result === undefined) return null;
  return typeof response.result === "string" ? parseJson<unknown>(response.result) : response.result;
}

const LISTENING_CHECKS = ["missionFit", "answerSupport", "levelFit", "freshSituation", "deliveryFit"] as const;

export function normaliseRequest(row: RawRequestRow): RequestRecord {
  const { seed, meta } = row;
  const body = parseJson<Record<string, unknown>>(seed.body) ?? {};
  const direct = seed.method === "DIRECT";
  let feature: string;
  let kind: string | undefined;
  let group: Group;
  let prompt = "";
  if (direct) {
    prompt = typeof body.prompt === "string" ? body.prompt : "";
    const named = typeof body.feature === "string" ? body.feature : null;
    kind = (prompt && kindOfPrompt(prompt)) || undefined;
    if (kind) {
      feature = kindInfo(kind).feature;
      group = kindInfo(kind).group;
    } else {
      feature = named ?? "unnamed-saved-call";
      group = groupOfFeature(feature);
    }
    if (named && !kind) feature = named;
  } else {
    const action = typeof body.action === "string" ? body.action : "";
    feature = featureOfRoute(seed.path ?? "", action);
    group = groupOfFeature(feature);
    if (feature.startsWith("route:")) group = "other";
  }
  // The status « Effacer » hid, when it was kept.
  const status = row.status === "deleted" && meta.clearedFrom ? meta.clearedFrom : row.status;
  let outcome: Outcome;
  if (status === "completed") outcome = "ok";
  else if (status === "failed" || meta.error) outcome = "failed";
  else if (status === "stopped") outcome = "stopped";
  else if (status === "deleted") {
    // Before 5.6, clearing overwrote how a row ended. Only what it saved tells.
    if (meta.response && (meta.responseStatus ?? 200) < 400) outcome = "ok";
    else if (row.completedAt) outcome = "ok";
    else outcome = "unknown";
  } else outcome = "open";
  if (outcome === "failed" && !meta.error && meta.response && (meta.responseStatus ?? 200) < 400) outcome = "ok";
  const startedAt = typeof meta.startedAt === "number" ? meta.startedAt : null;
  const record: RequestRecord = {
    createdAt: row.createdAt,
    feature,
    group,
    background: direct,
    kind,
    outcome,
    errorType: meta.error ? classifyErrorText(meta.error) : undefined,
    attempts: (meta.attempts ?? []).map((a) => ({
      status: a.status,
      ...(a.error ? { errorType: classifyErrorText(a.error) } : {}),
    })),
    waitSec: startedAt !== null ? Math.max(0, (startedAt - row.createdAt) / 1000) : null,
    durationSec: row.completedAt ? Math.max(0, (row.completedAt - row.createdAt) / 1000) : null,
    completedAt: row.completedAt,
    startedAt,
    clearedWithoutHistory: row.status === "deleted" && !meta.clearedFrom,
  };
  if (direct && kind === "editorial-review") {
    const out = savedResult(meta) as Record<string, unknown> | null;
    if (out && typeof out.approved === "boolean")
      record.review = {
        approved: out.approved,
        critical: typeof out.critical === "boolean" ? out.critical : null,
        reChecked: prompt.includes("VERSION CORRIGÉE APRÈS REVUE"),
      };
  } else if (direct && kind === "listening-quality") {
    const out = savedResult(meta) as Record<string, unknown> | null;
    if (out && typeof out === "object") {
      const failed = LISTENING_CHECKS.filter((k) => out[k] === false);
      const issues = Array.isArray(out.issues) ? out.issues.length : 0;
      record.review = { approved: failed.length === 0 && issues === 0, checks: failed };
    }
  } else if (direct && (kind === "studio-review" || kind === "quiz-review")) {
    const out = savedResult(meta) as Record<string, unknown> | null;
    if (out && typeof out === "object") {
      const issues = Array.isArray(out.issues) ? out.issues.length : 0;
      const approved = typeof out.approved === "boolean" ? out.approved : issues === 0;
      record.review = { approved };
    }
  } else if (direct && kind === "activity-repair") {
    const at = prompt.indexOf("DÉFAUT À CORRIGER : ");
    if (at >= 0) {
      const issue = prompt.slice(at + 20, at + 80);
      record.repairFromReviewer =
        /^(?:editorialQuality|Contrôle qualité|answerSupport|levelFit|freshSituation|deliveryFit)/u.test(issue);
    }
  }
  return record;
}

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

export type CallRecord = {
  at: number;
  feature: string;
  /** Seconds the call ran (not counting its wait). */
  seconds: number;
  waitSec: number | null;
  outcome: "ok" | "failed" | "replayed" | "empty";
  /** The provider's error category, or a text-based type for imported rows. */
  failure?: string;
  /** Where the number comes from. */
  source: "telemetry" | "queue-row" | "saved-reply";
};

/** A telemetry line, as the gateway writes it. Older lines lack feature and profile. */
export function callFromTelemetry(record: GenerationCallRecord): CallRecord {
  return {
    at: Date.parse(record.at) || 0,
    feature: record.feature ?? `task:${record.task}`,
    seconds: record.durationMs / 1000,
    waitSec: record.queueWaitMs / 1000,
    outcome:
      record.outcome === "error" ? "failed" : record.outcome === "replayed" ? "replayed" : record.outcome === "empty" ? "empty" : "ok",
    ...(record.errorKind ? { failure: record.errorKind } : {}),
    source: "telemetry",
  };
}

/** A one-call row of the old shape is one call: its start to its end is the call. */
export function callFromBackgroundRow(row: RequestRecord): CallRecord | null {
  if (!row.background) return null;
  const seconds =
    row.completedAt !== null && row.startedAt !== null ? Math.max(0, (row.completedAt - row.startedAt) / 1000) : 0;
  return {
    at: row.createdAt,
    feature: row.feature,
    seconds,
    waitSec: row.waitSec,
    outcome: row.outcome === "failed" ? "failed" : "ok",
    ...(row.errorType ? { failure: row.errorType } : {}),
    source: "queue-row",
  };
}

export type SavedReply = { createdAt: number; reference: string; shape: "review" | "document" | "unparsed" | "other" };

/** Calls inside a route job, from its saved replies. A call's time is the gap since the
 * previous saved reply (or the row's creation), which is exact for sequential calls and
 * approximate where calls ran side by side. */
export function callsFromSavedReplies(
  job: { createdAt: number; feature: string; startedAt?: number | null },
  replies: SavedReply[],
): CallRecord[] {
  const sorted = [...replies].sort((a, b) => a.createdAt - b.createdAt);
  let previous = job.createdAt;
  let documents = 0;
  return sorted.map((reply) => {
    const seconds = Math.max(0, (reply.createdAt - previous) / 1000);
    previous = reply.createdAt;
    let feature = job.feature;
    if (job.feature === "activity-generation") {
      if (reply.shape === "review") feature = "activity-review";
      else if (reply.shape === "document") feature = documents++ === 0 ? "activity-draft" : "activity-repair";
      // A reply that doesn't parse can't be the first document, but a later one was a rewrite.
      else if (reply.shape === "unparsed" && documents > 0) feature = "activity-repair";
    }
    return { at: reply.createdAt, feature, seconds, waitSec: null, outcome: "ok" as const, source: "saved-reply" as const };
  });
}

/** The shape of a saved reply: a verdict is a review, anything else a document. */
export function shapeOfReply(output: string): SavedReply["shape"] {
  const value = parseJson<unknown>(output);
  if (value === null) return "unparsed";
  if (typeof value !== "object" || Array.isArray(value)) return "other";
  const record = value as Record<string, unknown>;
  if (
    typeof record.approved === "boolean" ||
    "supported" in record ||
    LISTENING_CHECKS.some((k) => typeof record[k] === "boolean")
  )
    return "review";
  return "document";
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

/** Linear-interpolated percentile of a list (the usual "inclusive" rule), or null when empty. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (sorted.length - 1) * p;
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Monday (UTC) of the week containing the time, as YYYY-MM-DD. */
export function weekOf(ms: number): string {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export type FeatureRow = {
  feature: string;
  requests: number;
  ok: number;
  failed: number;
  stopped: number;
  unknown: number;
  /** Requests that were retried (new shape only). */
  retried: number;
  /** Failed or stopped attempts a retry kept. */
  keptAttempts: number;
  /** Failed share of requests whose end is known. */
  errorRate: number;
  errorTypes: Partial<Record<ErrorType, number>>;
  waitP50: number | null;
  waitP90: number | null;
  durationP50: number | null;
  durationP90: number | null;
  hours: number;
  weekly: Record<string, { requests: number; failed: number }>;
};

export function summariseRequests(rows: RequestRecord[]): FeatureRow[] {
  const byFeature = new Map<string, RequestRecord[]>();
  for (const row of rows) byFeature.set(row.feature, [...(byFeature.get(row.feature) ?? []), row]);
  return [...byFeature].map(([feature, list]) => summariseGroup(feature, list)).sort((a, b) => b.requests - a.requests);
}

export function summariseGroup(feature: string, list: RequestRecord[]): FeatureRow {
  const count = (o: Outcome) => list.filter((r) => r.outcome === o).length;
  const failed = count("failed");
  const stopped = count("stopped");
  const ok = count("ok");
  const errorTypes: Partial<Record<ErrorType, number>> = {};
  const weekly: FeatureRow["weekly"] = {};
  for (const r of list) {
    if (r.outcome === "failed" && r.errorType) errorTypes[r.errorType] = (errorTypes[r.errorType] ?? 0) + 1;
    const w = weekOf(r.createdAt);
    weekly[w] ??= { requests: 0, failed: 0 };
    weekly[w].requests++;
    if (r.outcome === "failed") weekly[w].failed++;
  }
  const waits = list.map((r) => r.waitSec).filter((x): x is number => x !== null);
  const durations = list.map((r) => r.durationSec).filter((x): x is number => x !== null);
  return {
    feature,
    requests: list.length,
    ok,
    failed,
    stopped,
    unknown: count("unknown"),
    retried: list.filter((r) => r.attempts.length).length,
    keptAttempts: sum(list.map((r) => r.attempts.length)),
    errorRate: list.length ? failed / list.length : 0,
    errorTypes,
    waitP50: percentile(waits, 0.5),
    waitP90: percentile(waits, 0.9),
    durationP50: percentile(durations, 0.5),
    durationP90: percentile(durations, 0.9),
    hours: sum(durations) / 3600,
    weekly,
  };
}

export type CallRow = {
  feature: string;
  calls: number;
  seconds: number;
  secondsP50: number | null;
  secondsP90: number | null;
  failures: number;
  failuresByKind: Record<string, number>;
  replayed: number;
  waitP50: number | null;
  waitP90: number | null;
  waitTotalSec: number;
};

export function summariseCalls(calls: CallRecord[]): CallRow[] {
  const byFeature = new Map<string, CallRecord[]>();
  for (const call of calls) byFeature.set(call.feature, [...(byFeature.get(call.feature) ?? []), call]);
  return [...byFeature]
    .map(([feature, list]) => {
      const ran = list.filter((c) => c.outcome !== "replayed");
      const waits = list.map((c) => c.waitSec).filter((x): x is number => x !== null);
      const failuresByKind: Record<string, number> = {};
      for (const c of list)
        if (c.outcome === "failed") failuresByKind[c.failure ?? "other"] = (failuresByKind[c.failure ?? "other"] ?? 0) + 1;
      const secs = ran.map((c) => c.seconds);
      return {
        feature,
        calls: list.length,
        seconds: sum(secs),
        secondsP50: percentile(secs, 0.5),
        secondsP90: percentile(secs, 0.9),
        failures: list.filter((c) => c.outcome === "failed").length,
        failuresByKind,
        replayed: list.length - ran.length,
        waitP50: percentile(waits, 0.5),
        waitP90: percentile(waits, 0.9),
        waitTotalSec: sum(waits),
      };
    })
    .sort((a, b) => b.seconds - a.seconds);
}

/** Features that are used a lot and fail a lot, worst first. */
export function hotSpots(rows: FeatureRow[], minRequests = 20, minRate = 0.1): FeatureRow[] {
  return rows
    .filter((r) => r.requests >= minRequests && r.errorRate >= minRate)
    .sort((a, b) => b.failed - a.failed);
}

export const AUDIT_GROUPS = [
  "Activity generation, learner-started",
  "Grammar Studio, new lesson",
  "Link analysis (/api/analyze)",
  "Practice diagnosis",
  "Word series",
  "Word card",
  "Writing help",
  "Writing correction",
  "Other named features",
  "Background rows (per call)",
] as const;
const AUDIT_BY_FEATURE: Record<string, (typeof AUDIT_GROUPS)[number]> = {
  "activity-generation": AUDIT_GROUPS[0],
  "studio-lesson": AUDIT_GROUPS[1],
  "link-analysis": AUDIT_GROUPS[2],
  "practice-diagnosis": AUDIT_GROUPS[3],
  "word-series": AUDIT_GROUPS[4],
  "word-card": AUDIT_GROUPS[5],
  "writing-help": AUDIT_GROUPS[6],
  "writing-correction": AUDIT_GROUPS[7],
};
/** The audit's section 4 grouping, so the report can be set beside its tables. */
export function auditGroupOf(row: RequestRecord): (typeof AUDIT_GROUPS)[number] {
  if (row.background) return AUDIT_GROUPS[9];
  return AUDIT_BY_FEATURE[row.feature] ?? AUDIT_GROUPS[8];
}

/** Section 5's grouping of hours. */
export function hoursGroupOf(row: RequestRecord): string {
  switch (row.group) {
    case "studio-lab":
      return "Grammar Studio and Lab";
    case "activity-learner":
      return "Activity generation, learner-started";
    case "activity-background":
      return "Activity generation, background";
    case "vocabulary":
      return "Vocabulary (cards, series, context)";
    default:
      return "Everything else";
  }
}

// ---------------------------------------------------------------------------
// The whole report
// ---------------------------------------------------------------------------

export type ReportInput = {
  /** Imported from the study app, read only. */
  before: { rows: RequestRecord[]; replays: { feature: string; calls: CallRecord[] }[]; sourceNote: string; savedReplies: number } | null;
  /** This branch's own queue rows and gateway telemetry. */
  now: { rows: RequestRecord[]; calls: CallRecord[]; sourceNote: string } | null;
  generatedAt: string;
};

const BY_ERROR_COLUMNS = ["activity-generation", "studio-lesson", "word-series+word-card"] as const;

export function buildReport(input: ReportInput) {
  const sections: Record<string, unknown> = { generatedAt: input.generatedAt };
  for (const side of ["before", "now"] as const) {
    const data = input[side];
    if (!data) continue;
    const rows = data.rows;
    const failed = rows.filter((r) => r.outcome === "failed");
    const byAudit = AUDIT_GROUPS.map((name) => {
      const list = rows.filter((r) => auditGroupOf(r) === name);
      return { group: name, requests: list.length, errors: list.filter((r) => r.outcome === "failed").length };
    });
    const typeColumn = (r: RequestRecord) =>
      r.feature === "activity-generation" ? BY_ERROR_COLUMNS[0] : r.feature === "studio-lesson" ? BY_ERROR_COLUMNS[1] : r.feature === "word-series" || r.feature === "word-card" ? BY_ERROR_COLUMNS[2] : "other";
    const byType = (Object.keys(ERROR_TYPES) as ErrorType[]).map((type) => {
      const list = failed.filter((r) => r.errorType === type);
      return {
        type,
        total: list.length,
        activity: list.filter((r) => typeColumn(r) === BY_ERROR_COLUMNS[0]).length,
        studio: list.filter((r) => typeColumn(r) === BY_ERROR_COLUMNS[1]).length,
        words: list.filter((r) => typeColumn(r) === BY_ERROR_COLUMNS[2]).length,
      };
    });
    const keptFailedAttempts = sum(rows.map((r) => r.attempts.filter((a) => a.status === "failed").length));
    sections[side] = {
      note: data.sourceNote,
      requests: rows.length,
      withoutFeatureName: rows.filter((r) => r.background).length,
      errorsSaved: failed.length,
      keptFailedAttempts,
      byAudit,
      byType,
      features: summariseRequests(rows),
      hotSpots: hotSpots(summariseRequests(rows.filter((r) => !r.background))),
    };
  }
  return sections;
}

/** The reviewer loop of the study app, from the verdicts saved in the review rows. */
export function reviewerLoop(rows: RequestRecord[]) {
  const kinds: [string, string][] = [
    ["editorial-review", "Activity editorial, first look and later looks"],
    ["listening-quality", "Listening quality check"],
    ["quiz-review", "Grammar quiz review"],
    ["studio-review", "Studio lesson review"],
  ];
  const reviewers = kinds.map(([kind, label]) => {
    const list = rows.filter((r) => r.kind === kind && r.review);
    return { reviewer: label, saw: list.length, rejected: list.filter((r) => !r.review!.approved).length, rows: rows.filter((r) => r.kind === kind).length };
  });
  const editorial = rows.filter((r) => r.kind === "editorial-review" && r.review);
  const rejected = editorial.filter((r) => !r.review!.approved);
  const first = editorial.filter((r) => !r.review!.reChecked);
  const again = editorial.filter((r) => r.review!.reChecked);
  const repairs = rows.filter((r) => r.kind === "activity-repair");
  const listening = rows.filter((r) => r.kind === "listening-quality" && r.review && !r.review.approved);
  const checks: Record<string, number> = {};
  for (const r of listening) for (const c of r.review!.checks ?? []) checks[c] = (checks[c] ?? 0) + 1;
  return {
    reviewers,
    editorialFirst: { saw: first.length, rejected: first.filter((r) => !r.review!.approved).length },
    editorialAfterRepair: { saw: again.length, rejected: again.filter((r) => !r.review!.approved).length },
    repairRounds: repairs.length,
    repairsFromReviewer: repairs.filter((r) => r.repairFromReviewer).length,
    editorialRejections: {
      total: rejected.length,
      critical: rejected.filter((r) => r.review!.critical === true).length,
      notCritical: rejected.filter((r) => r.review!.critical === false).length,
      noValue: rejected.filter((r) => r.review!.critical === null).length,
    },
    listeningRejectionChecks: checks,
  };
}

/** The 43%: which kinds the unnamed background rows were. */
export function backgroundKinds(rows: RequestRecord[]) {
  const background = rows.filter((r) => r.background);
  const table = new Map<string, number>();
  let unmatched = 0;
  for (const r of background) {
    if (!r.kind) {
      unmatched++;
      continue;
    }
    const key = AUDIT_OTHER_KINDS.has(r.kind) ? "All other kinds" : kindInfo(r.kind).label;
    table.set(key, (table.get(key) ?? 0) + 1);
  }
  return {
    total: background.length,
    unmatched,
    otherKinds: AUDIT_OTHER_KINDS.size,
    kinds: [...table].map(([kind, rows]) => ({ kind, rows })).sort((a, b) => b.rows - a.rows),
  };
}

/** Steps inside learner-started activity jobs, with timing by saved-reply gaps. */
export function learnerActivitySteps(calls: CallRecord[]) {
  const table = (feature: string) => {
    const list = calls.filter((c) => c.feature === feature);
    return { feature, calls: list.length, seconds: sum(list.map((c) => c.seconds)), averageSeconds: list.length ? sum(list.map((c) => c.seconds)) / list.length : 0 };
  };
  return ["activity-draft", "activity-review", "activity-repair"].map(table);
}

/** Wait before the last call started, over rows that recorded a start. */
export function queueWaitSummary(rows: RequestRecord[]) {
  // Only single-call rows: on a job with several calls the saved start is its last call's.
  const waits = rows
    .filter((r) => r.background || r.savedCalls === 1)
    .map((r) => r.waitSec).filter((x): x is number => x !== null);
  return { rows: waits.length, totalSec: sum(waits), maxSec: waits.length ? Math.max(...waits) : 0, averageSec: waits.length ? sum(waits) / waits.length : 0 };
}

/** Time buckets of the whole job list, week by week. */
export function weeklyTotals(rows: RequestRecord[]) {
  const weeks = new Map<string, { requests: number; failed: number; hours: number }>();
  for (const r of rows) {
    const w = weekOf(r.createdAt);
    const e = weeks.get(w) ?? { requests: 0, failed: 0, hours: 0 };
    e.requests++;
    if (r.outcome === "failed") e.failed++;
    if (r.durationSec !== null) e.hours += r.durationSec / 3600;
    weeks.set(w, e);
  }
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([week, v]) => ({ week, ...v }));
}
