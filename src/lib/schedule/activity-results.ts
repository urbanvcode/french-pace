// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade } from "@/components/quiz-system/choice";
import type { FormatGrade } from "@/components/quiz-system/formats";
import type { QuizVerdict } from "@/components/quiz-system/quiz-session";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import type { AnalysisQuestion } from "@/lib/quiz/answer-analysis";
import type { QuizItem } from "@/lib/quiz/schema";

export type ActivityGrade = ChoiceGrade | FormatGrade;
/** What a finished attempt adds for its results. It holds the keys, so it is only ever sent once corrected. */
export type ActivityResults = { review: ReviewItem[]; grades: Record<string, ActivityGrade> };

function keyOf(item: QuizItem): Partial<ActivityGrade> {
  switch (item.kind) {
    case "choice":
      return { correctIndex: item.correctIndex };
    case "order":
      return { correctOrder: item.correctOrder };
    case "classify":
      return { correctCategories: item.correctCategories };
    case "match":
      return { pairs: item.pairs.map(({ left, right }) => ({ left, right })) };
    case "gapText":
      return { correct: Object.fromEntries(item.gaps.map((gap) => [gap.id, gap.correctIndex])) };
    case "build":
      return { answer: item.answer };
    case "repeat":
      return {};
    case "legacyTyped": {
      const stored = item.source.fields.blanks;
      const blanks = Array.isArray(stored)
        ? (stored as { id?: unknown; expectedAnswer?: unknown }[]).flatMap((blank) =>
            typeof blank.id === "string" && typeof blank.expectedAnswer === "string"
              ? [{ id: blank.id, expectedAnswer: blank.expectedAnswer }]
              : [],
          )
        : [];
      return {
        ...(item.expectedAnswer ? { expectedAnswer: item.expectedAnswer } : {}),
        ...(item.acceptedAnswers?.length ? { acceptedAnswers: item.acceptedAnswers } : {}),
        ...(blanks.length ? { blanks } : {}),
      };
    }
  }
}

/** A question's grade for the shell's review. No verdict, or a choice that wasn't kept, makes no grade. */
export function gradeOfItem(item: QuizItem, analysed: Pick<AnalysisQuestion, "verdict" | "comment">): ActivityGrade | null {
  const { verdict } = analysed;
  if (verdict !== "correct" && verdict !== "partial" && verdict !== "incorrect") return null;
  const english = item.rationale.whyCorrectEnglish;
  const why = analysed.comment || item.rationale.whyCorrect;
  return {
    verdict: verdict satisfies QuizVerdict,
    ...keyOf(item),
    ...(why ? { why } : {}),
    // The correction's own comment has no translation.
    ...(!analysed.comment && english ? { whyEnglish: english } : {}),
  };
}

/** `questions` in the positions the learner saw them, `analysed` from `loadAnswerAnalysis`. */
export function activityResultsFrom(questions: readonly ActivityQuestion[], analysed: AnalysisQuestion[]): ActivityResults {
  const grades: Record<string, ActivityGrade> = {};
  analysed.forEach((entry, index) => {
    try {
      const grade = gradeOfItem(fromActivityQuestion(questions[index]), entry);
      if (grade) grades[entry.id] = grade;
    } catch {
      // A question that can't be read says so in its review; it just has no grade.
    }
  });
  return { review: analysed.map(toReviewItem), grades };
}

const seedOf = (seed: string) => [...seed].reduce((sum, character) => sum + character.charCodeAt(0), 0);

/**
 * The right-hand cards of a match question, in an order that depends only on `seed`, so a restored
 * attempt shows what it showed before. As in `publicInteractiveFields`, no card sits beside its clue.
 */
export function stableMatchRights(pairs: readonly { right: string }[], seed: string) {
  const rights = pairs.map((pair) => pair.right);
  if (rights.length < 2) return rights;
  const shift = seedOf(seed) % rights.length;
  const mixed = rights.slice(shift).concat(rights.slice(0, shift)).reverse();
  for (let index = 0; index < mixed.length; index++)
    if (mixed[index] === rights[index]) {
      const next = (index + 1) % mixed.length;
      [mixed[index], mixed[next]] = [mixed[next], mixed[index]];
    }
  return mixed;
}
