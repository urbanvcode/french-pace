// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";

/**
 * An Essentials practice session on the quiz shell. The server sends each question with its choices
 * and, only for one already answered, the key; the shell's choice question takes a position. Pure:
 * no React and no fetch. A key only reaches a screen inside a grade.
 */
export type EssentialAnswer = { selected: number; responseText: string | null; correct: boolean; revealed: boolean } | null;
export type EssentialQuestion = {
  id: string;
  kind: "essentials";
  responseType: "choice";
  questionType?: string;
  title: string;
  topicId: string;
  topicTitle: string;
  cefrLevel: string;
  question: string;
  questionEnglish: string;
  options: string[];
  optionsEnglish?: string[];
  correctIndex: number;
  expectedAnswer: string;
  explanation: string;
  answer: EssentialAnswer;
};
export type EssentialSession = {
  id: string;
  kind: "essentials";
  status: "in_progress" | "completed" | "abandoned";
  createdAt: string;
  completedAt: string | null;
  questionCount: number;
  score: number;
  durationSeconds: number | null;
  meta: { topicIds?: string[]; topicTitles?: string[]; practiceSource?: "curated" | "ai" };
  questions: EssentialQuestion[];
};

export const typeLabels: Record<string, string> = {
  phrase_completion: "Phrase à compléter",
  number_recognition: "Reconnaître un nombre",
  contextual_meaning: "En contexte",
  form_selection: "Choisir la bonne forme",
  sentence_order: "Se repérer dans une série",
  preposition_choice: "Repère de position",
  paraphrase_choice: "Même sens",
  best_reply: "Réponse naturelle",
  error_identification: "Repérer la règle",
  natural_expression: "Expression naturelle",
  word_choice: "Choisir le mot juste",
  dialogue_response: "Dans un dialogue",
};

/** The one line above a question: what kind it is and which notion it practises. */
export const essentialSection = (question: Pick<EssentialQuestion, "questionType" | "topicTitle">) =>
  [typeLabels[question.questionType || ""] || "Question", question.topicTitle].filter(Boolean).join(" · ");

/** The question as the shell's choice question: no key, no explanation. */
export function toEssentialQuestion(question: EssentialQuestion): ChoiceQuestionData {
  return {
    id: question.id,
    prompt: {
      text: question.question,
      ...(question.questionEnglish ? { textEnglish: question.questionEnglish } : {}),
      section: essentialSection(question),
    },
    options: question.options,
    ...(question.optionsEnglish?.length ? { optionsEnglish: question.optionsEnglish } : {}),
  };
}

/** What `/api/vocabulary/essentials` returns for one answer. */
export type EssentialCorrection = { correct: boolean; correctIndex: number; explanation: string };

/** The grade of one answer. This screen always told the right answer once a choice was made, so the grade does too. */
export function toEssentialGrade(correction: EssentialCorrection): ChoiceGrade {
  return {
    verdict: correction.correct ? "correct" : "incorrect",
    ...(Number.isInteger(correction.correctIndex) && correction.correctIndex >= 0 ? { correctIndex: correction.correctIndex } : {}),
    ...(correction.explanation?.trim() ? { why: correction.explanation } : {}),
  };
}

/**
 * Where a stored session stands: the choices already made, and the grades of those, which the server
 * already holds. A revealed answer has no choice. The learner opens on the first question left.
 */
export function restoreEssentials(session: EssentialSession) {
  const answers: Record<string, number> = {};
  const grades: Record<string, ChoiceGrade> = {};
  for (const question of session.questions) {
    const given = question.answer;
    if (!given || given.revealed || given.selected < 0 || given.selected >= question.options.length) continue;
    answers[question.id] = given.selected;
    grades[question.id] = toEssentialGrade({
      correct: given.correct,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
    });
  }
  const first = session.questions.findIndex((question) => answers[question.id] === undefined);
  return { answers, grades, index: first >= 0 ? first : Math.max(0, session.questions.length - 1) };
}
