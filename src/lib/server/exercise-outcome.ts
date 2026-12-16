// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityQuizGrade } from "@/components/flashcards/activity-quiz";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { exerciseSection, responseTypeOf, type Correction, type Exercise } from "@/components/vocabulary/exercise-quiz";
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import { analyseItem, type RawAnswer } from "@/lib/quiz/answer-analysis";
import { gradeOfItem } from "@/lib/schedule/activity-results";

/**
 * The exercise as the stored question the answer analysis reads, key included. Null when it can't be
 * read. Server side: the analysis pulls in the activity schemas, which a page can't carry.
 */
export function exerciseAsStored(exercise: Exercise) {
  const responseType = responseTypeOf(exercise.type);
  const correctIndex = exercise.choices.findIndex((choice) => choice.french === exercise.answer);
  const stored = {
    id: "exercise",
    question: exercise.question,
    questionEnglish: exercise.questionEnglish,
    section: exerciseSection(exercise),
    responseType,
    options: responseType === "choice" ? exercise.choices.map((choice) => choice.french) : [],
    optionsEnglish: responseType === "choice" ? exercise.choices.map((choice) => choice.english) : undefined,
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
    explanation: exercise.explanation,
    explanationEnglish: exercise.explanationEnglish,
    ...(responseType === "tiles" ? { tokens: exercise.choices.map((choice) => choice.french), expectedAnswer: exercise.answer } : {}),
    ...(exercise.audioText && ["order", "listen_order", "listen_repeat"].includes(exercise.type) ? { audioText: exercise.audioText } : {}),
    ...(responseType === "matching"
      ? { pairs: exercise.pairs, matchLeftLanguage: exercise.matchLeftLanguage, matchRightLanguage: exercise.matchRightLanguage }
      : {}),
    ...(responseType === "conversation" ? { turns: exercise.turns, gaps: exercise.gaps } : {}),
  } as unknown as ActivityQuestion;
  try {
    return fromActivityQuestion(stored);
  } catch {
    return null;
  }
}

export type ExerciseOutcome = { grade: ActivityQuizGrade; review: ReviewItem | null };

/**
 * The grade of one correction with the key of its format, and the review line for the results. The
 * correction's own explanation leads: it is the one that speaks of this answer. `answer` is the text
 * the route took. Never throws: an exercise it can't read gets a grade without a key and no review.
 */
export function exerciseOutcome(exercise: Exercise, answer: string, correction: Correction): ExerciseOutcome {
  const item = exerciseAsStored(exercise);
  const verdict = correction.verdict;
  const comment = correction.explanation?.trim() || undefined;
  const base = item ? gradeOfItem(item, { verdict, comment: comment ?? null }) : null;
  const english = correction.explanationEnglish?.trim() || exercise.explanationEnglish?.trim();
  const grade = {
    ...(base ?? { verdict }),
    ...(english ? { whyEnglish: english } : {}),
    ...(!base && comment ? { why: comment } : {}),
  } as ActivityQuizGrade;
  if (!item) return { grade, review: null };
  const raw: RawAnswer =
    responseTypeOf(exercise.type) === "choice" ? { index: exercise.choices.findIndex((choice) => choice.french === answer) } : { text: answer };
  try {
    const analysed = analyseItem({ item, number: 1, raw, graded: verdict, stored: { verdict, explanation: comment, correction: correction.corrected } });
    return { grade, review: toReviewItem(analysed) };
  } catch {
    return { grade, review: null };
  }
}
