import type {
  AnalysisQuestion,
  AnalysisSource,
  AnswerAnalysis,
} from "./answer-analysis";

/**
 * Chunk 11.4: results by target or section, recurring misses and what to review next. It only reads the
 * verdicts 11.1 already built from stored data, so it works the same on an old attempt and a new one, in
 * every format, and nothing here calls an AI. What has no verdict stays out of the counts, as in the results.
 */
export type ResultGroup = {
  id: string;
  label: string;
  right: number;
  partial: number;
  wrong: number;
  /** Questions in the group with no verdict to count: the choice wasn't kept, or nothing graded it. */
  other: number;
  /** Right, partly right and wrong: what the bar is made of. */
  scored: number;
};

const OTHER = { id: "other", label: "Autres questions" };

const emptyGroup = (id: string, label: string): ResultGroup => ({
  id,
  label,
  right: 0,
  partial: 0,
  wrong: 0,
  other: 0,
  scored: 0,
});

function tally(group: ResultGroup, question: AnalysisQuestion) {
  if (question.verdict === "correct") group.right++;
  else if (question.verdict === "partial") group.partial++;
  else if (question.verdict === "incorrect") group.wrong++;
  else group.other++;
  group.scored = group.right + group.partial + group.wrong;
}

export type GroupBy = "section" | "target";

/**
 * One attempt's questions grouped by part or target, in the order they first appear. A single group says
 * nothing a score doesn't, so fewer than two groups gives an empty list.
 */
export function groupResults(
  questions: AnalysisQuestion[],
  by: GroupBy,
): ResultGroup[] {
  const groups = new Map<string, ResultGroup>();
  for (const question of questions) {
    const named =
      by === "section"
        ? question.section
          ? { id: question.section, label: question.section }
          : null
        : question.target;
    const { id, label } = named ?? OTHER;
    const key = `${by}:${id}`;
    if (!groups.has(key)) groups.set(key, emptyGroup(id, label));
    tally(groups.get(key)!, question);
  }
  if (groups.size < 2) return [];
  // The catch-all is last whatever its size, so it never reads as a part of its own.
  return [...groups.values()].sort(
    (a, b) => Number(a.id === OTHER.id) - Number(b.id === OTHER.id),
  );
}

export const misses = (group: ResultGroup) => group.partial + group.wrong;

/**
 * A writing mistake's category (M.2) has no right answers to count against, since a text doesn't say how
 * many agreements it got right. So it is counted per text: its rate is the share of texts it was found in.
 */
export const isWritingTarget = (group: { id: string }) =>
  group.id.startsWith("writing:");

/** The share of a group's counted answers that weren't right. */
export const missRate = (group: ResultGroup) =>
  group.scored ? misses(group) / group.scored : 0;

/**
 * How much a target deserves the learner's time: misses weighted by how often they happen. Two misses out of
 * two weigh less than ten out of twenty-three, and a target missed once in fifty answers weighs almost nothing.
 */
export const priority = (group: ResultGroup) => misses(group) * missRate(group);

/** How often a target is missed: per answer, or for a writing category per text written. */
export const targetRate = (target: PatternTarget) =>
  isWritingTarget(target)
    ? target.attempts
      ? target.missedAttempts / target.attempts
      : 0
    : missRate(target);
const targetPriority = (target: PatternTarget) =>
  misses(target) * targetRate(target);

// Across attempts

export type PatternAttempt = {
  source: AnalysisSource;
  id: string;
  title: string;
  formatLabel: string;
  finishedAt: string | null;
};
export type MissedQuestion = {
  attempt: PatternAttempt;
  questionId: string;
  number: number;
  prompt: string;
  verdict: "partial" | "incorrect";
};
export type PatternTarget = ResultGroup & {
  /** Attempts holding at least one counted question for this target. */
  attempts: number;
  /** Of those, the attempts with at least one miss. */
  missedAttempts: number;
  /** The most recent attempt with this target had a miss: it hasn't settled yet. */
  stillMissing: boolean;
  /** The latest misses, newest first, so each can be reopened in its attempt. */
  missed: MissedQuestion[];
};
export type Patterns = {
  attempts: number;
  /** Counted questions, all targets together. Writing mistakes are apart, in `writingFaults`. */
  scored: number;
  /** Mistakes found in writing (M.2): they have no right answers beside them, so they aren't in `scored`. */
  writingFaults: number;
  right: number;
  /** Counted questions whose format stores no target. They are in the totals, not in a bar. */
  withoutTarget: number;
  /** Most worth the learner's time first: see `priority`. */
  targets: PatternTarget[];
  /** Missed in at least `RECURRING_ATTEMPTS` attempts, and in `RECURRING_RATE` of the answers. */
  recurring: PatternTarget[];
  /** Up to three: the recurring ones still missing last time, then others missed last time, each by `priority`. */
  next: PatternTarget[];
  /** The formats found in the period, to filter by, before any format filter. */
  formats: { label: string; count: number }[];
};

export type PatternFilter = {
  days?: number | null;
  format?: string | null;
  now?: Date;
  /** Texts written in the period, mistakes or not: a writing category's « sur N ». */
  writingTexts?: number;
};

const DAY = 86_400_000;
const MAX_MISSED = 3;
const MAX_NEXT = 3;
const MAX_PROMPT = 140;
/** A target comes back when it was missed in at least this many attempts, and at least this share of its answers. */
export const RECURRING_ATTEMPTS = 2;
export const RECURRING_RATE = 0.3;

const finishedTime = (attempt: AnswerAnalysis) =>
  attempt.finishedAt
    ? Date.parse(attempt.finishedAt)
    : Number.NEGATIVE_INFINITY;

const shortPrompt = (text: string) => {
  const flat = text.replace(/\s+/gu, " ").trim();
  return flat.length > MAX_PROMPT
    ? `${flat.slice(0, MAX_PROMPT - 1).trimEnd()}…`
    : flat;
};

export function buildPatterns(
  analyses: AnswerAnalysis[],
  filter: PatternFilter = {},
): Patterns {
  const now = (filter.now ?? new Date()).getTime();
  // An attempt with no date can't be placed in a period, so it only shows when there's no period.
  const inPeriod = analyses.filter(
    (attempt) =>
      !filter.days || finishedTime(attempt) >= now - filter.days * DAY,
  );
  const formats = new Map<string, number>();
  for (const attempt of inPeriod)
    formats.set(
      attempt.formatLabel,
      (formats.get(attempt.formatLabel) ?? 0) + 1,
    );
  const shown = inPeriod
    .filter(
      (attempt) => !filter.format || attempt.formatLabel === filter.format,
    )
    .sort((a, b) => finishedTime(b) - finishedTime(a));

  const targets = new Map<string, PatternTarget>();
  let scored = 0;
  let right = 0;
  let withoutTarget = 0;
  let writingFaults = 0;
  for (const attempt of shown) {
    const head: PatternAttempt = {
      source: attempt.source,
      id: attempt.id,
      title: attempt.title,
      formatLabel: attempt.formatLabel,
      finishedAt: attempt.finishedAt,
    };
    const seen = new Map<string, { missed: boolean }>();
    for (const question of attempt.questions) {
      const counted =
        question.verdict === "correct" ||
        question.verdict === "partial" ||
        question.verdict === "incorrect";
      if (counted && question.target && isWritingTarget(question.target))
        writingFaults++;
      else if (counted) {
        scored++;
        if (question.verdict === "correct") right++;
      }
      if (!question.target) {
        if (counted) withoutTarget++;
        continue;
      }
      let entry = targets.get(question.target.id);
      if (!entry) {
        entry = {
          ...emptyGroup(question.target.id, question.target.label),
          attempts: 0,
          missedAttempts: 0,
          stillMissing: false,
          missed: [],
        };
        targets.set(question.target.id, entry);
      }
      tally(entry, question);
      if (!counted) continue;
      const here = seen.get(question.target.id) ?? { missed: false };
      seen.set(question.target.id, here);
      if (question.verdict === "partial" || question.verdict === "incorrect") {
        here.missed = true;
        if (entry.missed.length < MAX_MISSED)
          entry.missed.push({
            attempt: head,
            questionId: question.id,
            number: question.number,
            prompt: shortPrompt(question.prompt),
            verdict: question.verdict,
          });
      }
    }
    // Attempts run newest first, so the first one that holds a target decides whether it's still missing.
    for (const [id, { missed }] of seen) {
      const entry = targets.get(id)!;
      if (entry.attempts === 0) entry.stillMissing = missed;
      entry.attempts++;
      if (missed) entry.missedAttempts++;
    }
  }

  // A writing category counts every text written, not only those it was found in, when the caller knows them.
  const texts = filter.writingTexts ?? 0;
  for (const entry of targets.values())
    if (isWritingTarget(entry) && texts > entry.attempts)
      entry.attempts = texts;
  const ranked = [...targets.values()]
    .filter((entry) => entry.scored > 0)
    .sort(
      (a, b) =>
        targetPriority(b) - targetPriority(a) ||
        misses(b) - misses(a) ||
        b.scored - a.scored ||
        a.label.localeCompare(b.label, "fr"),
    );
  const recurring = ranked.filter(
    (entry) =>
      entry.missedAttempts >= RECURRING_ATTEMPTS &&
      targetRate(entry) >= RECURRING_RATE,
  );
  const byUrgency = (a: PatternTarget, b: PatternTarget) =>
    targetPriority(b) - targetPriority(a) ||
    b.missedAttempts - a.missedAttempts;
  const next = [
    ...recurring.filter((entry) => entry.stillMissing).sort(byUrgency),
    ...ranked
      .filter((entry) => !recurring.includes(entry) && entry.stillMissing)
      .sort(byUrgency),
  ];
  return {
    attempts: shown.length,
    scored,
    right,
    writingFaults,
    withoutTarget,
    targets: ranked,
    recurring,
    next: next.slice(0, MAX_NEXT),
    formats: [...formats]
      .map(([label, count]) => ({ label, count }))
      .sort(
        (a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"),
      ),
  };
}
