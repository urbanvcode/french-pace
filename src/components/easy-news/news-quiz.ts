// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";
import { choiceReviewItem } from "@/lib/quiz/client-review";
import type { ReviewItem } from "@/components/quiz-system/results";
import type { EasyNewsStudyPack } from "@/lib/easy-news";

/**
 * An article's comprehension questions on the quiz shell, with no React and no fetch. The pack holds
 * each question's key in the browser, as it always did, and marks it at once when a choice is made.
 * Answers stay what the progress route keeps: question position to the chosen option, 0 to 3.
 */
export type NewsQuestion = EasyNewsStudyPack["questions"][number];
export type NewsQuizQuestion = ChoiceQuestionData;
export type NewsQuizGrade = ChoiceGrade;
export type NewsVersion = NewsQuestion["sourceVersion"];

/** The stored answers: only a whole number from 0 to 3 under a question's position counts. */
export function readNewsAnswers(raw: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([key, value]) => /^\d+$/.test(key) && Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 3,
      ),
    ) as Record<string, number>;
  } catch {
    return {};
  }
}

export const newsVersionLabel = (version: NewsVersion) =>
  version === "both" ? "Les deux versions" : version === "easy" ? "Français facile" : "Original";

export const newsQuestionId = (index: number) => String(index);

const instructionOf = (question: NewsQuestion) => `À propos de : ${newsVersionLabel(question.sourceVersion)}`;

export function toNewsQuizQuestion(question: NewsQuestion, index: number): NewsQuizQuestion {
  return {
    id: newsQuestionId(index),
    prompt: { text: question.questionFrench, instruction: instructionOf(question) },
    options: question.options,
  };
}

/** The mark, with its reason and the quote that proves it, as the article's quiz has always shown them. */
export function newsGrade(question: NewsQuestion, choice: number): NewsQuizGrade {
  const quote = question.evidenceQuote.replace(/^[«"\s]+|[»"\s]+$/gu, "");
  return {
    verdict: choice === question.correctIndex ? "correct" : "incorrect",
    correctIndex: question.correctIndex,
    why: `${question.explanation} Preuve : « ${quote} »`,
  };
}

/** Right answers, counted as the progress route stores them. */
export const newsScore = (questions: NewsQuestion[], answers: Record<string, number>) =>
  questions.reduce((sum, question, index) => sum + (answers[newsQuestionId(index)] === question.correctIndex ? 1 : 0), 0);

export function newsReview(questions: NewsQuestion[], answers: Record<string, number>): ReviewItem[] {
  return questions.map((question, index) =>
    choiceReviewItem({
      id: newsQuestionId(index),
      number: index + 1,
      prompt: question.questionFrench,
      instruction: instructionOf(question),
      options: question.options,
      picked: answers[newsQuestionId(index)],
      correctIndex: question.correctIndex,
      why: newsGrade(question, question.correctIndex).why,
    }),
  );
}

/** The first question with no answer yet, or the first when all have one. */
export function firstUnanswered(questions: NewsQuestion[], answers: Record<string, number>) {
  const open = questions.findIndex((_, index) => answers[newsQuestionId(index)] === undefined);
  return open < 0 ? 0 : open;
}
