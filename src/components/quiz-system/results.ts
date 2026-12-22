// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { AnalysisBody, AnalysisQuestion, AnalysisSource, AnalysisVerdict } from "@/lib/quiz/answer-analysis";

/**
 * The results screen's rules, with no React. One review entry is 11.1's answer analysis of a question,
 * built once it is graded: it holds the key, so it only ever arrives with the end of an attempt, in
 * what `adapter.finish` or a finished `adapter.load` returns. Nothing here works out an answer.
 */
export type ReviewBody =
  | AnalysisBody
  /** A card the learner rated: there is no answer to compare, only how well it came back. */
  | { kind: "flashcard"; recall: string | null; back: string | null; context: string | null; notes: string | null };
export type ReviewItem = Pick<
  AnalysisQuestion,
  "id" | "number" | "prompt" | "instruction" | "sourceText" | "errorRange" | "section" | "verdict" | "explanation" | "comment"
> & {
  body: ReviewBody;
  /** The learner really left it empty, which counts as wrong. Not the same as an answer that wasn't kept. */
  leftBlank?: boolean;
  /** Replaces "Question 3", for a quiz whose items aren't questions. */
  itemLabel?: string;
  /** Where the document says it, once corrected: a listening shows who said it. */
  evidence?: AnalysisQuestion["evidence"];
  /** Replaces the verdict's own word on the row; the verdict still decides its colour and icon. */
  verdictWord?: string;
};

export type ResultsFilter = "review" | "all";

/** Only what the screen draws, so a mount doesn't send the rest of the analysis along. */
export function toReviewItem(question: AnalysisQuestion): ReviewItem {
  const { id, number, prompt, instruction, sourceText, errorRange, section, verdict, body, explanation, comment, evidence } = question;
  return { id, number, prompt, instruction, sourceText, errorRange, section, verdict, body, explanation, comment, ...(evidence?.length ? { evidence } : {}) };
}

/**
 * For a mount that knows the question was left empty, as in an exam. `analyseItem` can't tell that
 * from an answer that wasn't kept, and only an empty answer may count against the score.
 */
export function asLeftBlank(item: ReviewItem): ReviewItem {
  return item.verdict === "not_recorded" ? { ...item, verdict: "incorrect", leftBlank: true } : item;
}

const plural = (count: number, word: string) => `${word}${count > 1 ? "s" : ""}`;
const countOf = (items: ReviewItem[], verdict: AnalysisVerdict) => items.filter((item) => item.verdict === verdict).length;

/**
 * The one score. It counts right answers, as the app's other results do; a partly right answer is told
 * apart but isn't half a point. What has no verdict stays out of the total instead of counting as wrong.
 */
export function summarize(items: ReviewItem[]) {
  const right = countOf(items, "correct");
  const partial = countOf(items, "partial");
  const incorrect = countOf(items, "incorrect");
  const blank = items.filter((item) => item.leftBlank).length;
  const notRecorded = countOf(items, "not_recorded");
  const ungraded = countOf(items, "ungraded");
  return {
    right,
    partial,
    /** Wrong answers given; the ones left empty are `blank`. */
    wrong: incorrect - blank,
    blank,
    notRecorded,
    ungraded,
    scored: right + partial + incorrect,
    toReview: items.length - right,
    total: items.length,
  };
}
export type ResultsSummary = ReturnType<typeof summarize>;

export function scoreCaption(summary: ResultsSummary) {
  return `${plural(summary.right, "réponse")} ${plural(summary.right, "juste")}`;
}

export function headline(summary: ResultsSummary) {
  if (!summary.scored) return "Vos choix n’ont pas été enregistrés. Les bonnes réponses restent à relire.";
  if (summary.right === summary.scored && !summary.notRecorded && !summary.ungraded) return "Toutes vos réponses sont justes.";
  if (summary.right === 0) return "Aucune réponse juste cette fois : tout est à relire ci-dessous.";
  return `${summary.toReview} ${plural(summary.toReview, "question")} à revoir.`;
}

/** Says why the total is smaller than the number of questions. Null when it isn't. */
export function unscoredNote(summary: ResultsSummary) {
  if (!summary.scored) return null;
  const parts: string[] = [];
  if (summary.notRecorded) parts.push(`${summary.notRecorded} ${plural(summary.notRecorded, "question")} sans choix enregistré`);
  if (summary.ungraded) parts.push(`${summary.ungraded} ${plural(summary.ungraded, "question")} sans verdict`);
  if (!parts.length) return null;
  const many = summary.notRecorded + summary.ungraded > 1;
  return `${parts.join(" et ")} ne ${many ? "comptent" : "compte"} pas dans ce score.`;
}

export type VerdictLook = "correct" | "partial" | "incorrect" | "blank" | "not_recorded" | "ungraded";

export const lookOf = (item: ReviewItem): VerdictLook => (item.leftBlank ? "blank" : item.verdict);

/** What the score doesn't already say, one badge a kind. Right answers are the score itself. */
export function summaryBadges(summary: ResultsSummary) {
  const badges: { look: VerdictLook; count: number; word: string }[] = [
    { look: "partial", count: summary.partial, word: "en partie juste" + (summary.partial > 1 ? "s" : "") },
    { look: "incorrect", count: summary.wrong, word: plural(summary.wrong, "fausse") },
    { look: "blank", count: summary.blank, word: "sans réponse" },
    { look: "not_recorded", count: summary.notRecorded, word: "sans choix enregistré" },
    { look: "ungraded", count: summary.ungraded, word: "sans verdict" },
  ];
  return badges.filter((badge) => badge.count > 0);
}

export const needsReview = (item: ReviewItem) => item.verdict !== "correct";

export const visibleItems = (items: ReviewItem[], filter: ResultsFilter) => (filter === "all" ? items : items.filter(needsReview));

/** Opens on what is left to work on; with nothing left, on everything rather than on an empty list. */
export function startingFilter(items: ReviewItem[], kept: string | null): ResultsFilter {
  if (kept === "all" || kept === "review") return kept;
  return items.some(needsReview) ? "review" : "all";
}

/** One row a part, in the order they first appear. A quiz with one part or none has no breakdown. */
export function sectionBreakdown(items: ReviewItem[]) {
  const sections = new Map<string, ReviewItem[]>();
  for (const item of items) {
    const name = item.section?.trim() || "Autres questions";
    sections.set(name, [...(sections.get(name) ?? []), item]);
  }
  if (sections.size < 2) return [];
  return [...sections].map(([name, group]) => ({ name, summary: summarize(group) }));
}

/** The 11.1 page for a finished attempt. */
export const analysisHref = (attempt: { source: AnalysisSource; id: string }, questionId?: string) =>
  `/analyser?source=${attempt.source}&id=${encodeURIComponent(attempt.id)}${questionId ? `&question=${encodeURIComponent(questionId)}` : ""}`;
