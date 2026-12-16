// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";

/**
 * A word card's one contextual question on the quiz shell, with no React and no fetch. The word's
 * stored exercise, or one the model has just written, holds its own key in the browser, as it always
 * did, and is marked at once when a choice is made. Nothing is stored: a question is for the moment.
 */
export type WordQuizData = {
  questionType?: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

const labels: Record<string, string> = {
  phrase_completion: "Phrase à compléter",
  collocation: "Association naturelle",
  preposition_choice: "Préposition en contexte",
  best_reply: "Réponse dans un dialogue",
  register_choice: "Registre adapté",
  paraphrase_choice: "Reformulation",
  error_detection: "Repérer l’erreur",
};
export function quizTypeLabel(type?: string) {
  return type ? labels[type] || "Question en contexte" : "Question en contexte";
}

/** The question's id: one question, so one. */
export const wordQuizId = "word-quiz";

export function toWordQuizQuestion(quiz: WordQuizData): ChoiceQuestionData {
  return {
    id: wordQuizId,
    prompt: { text: quiz.question, section: quizTypeLabel(quiz.questionType) },
    options: quiz.options,
  };
}

export function wordQuizGrade(quiz: WordQuizData, choice: number): ChoiceGrade {
  return {
    verdict: choice === quiz.correctIndex ? "correct" : "incorrect",
    correctIndex: quiz.correctIndex,
    why: quiz.explanation,
  };
}
