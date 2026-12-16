// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizItem } from "@/lib/quiz/schema";
import type { AnswerState } from "@/components/ui/AnswerRow";
import type { QuizGradeBase, QuizQuestionBase } from "./quiz-session";

/**
 * What a choice question may show before it is marked. There is no answer key and no rationale in
 * this type: the key only ever arrives in a grade, so a screen can't draw it early by mistake.
 */
export type ChoiceQuestionData = QuizQuestionBase & {
  prompt: {
    text: string;
    textEnglish?: string;
    instruction?: string;
    sourceText?: string;
    errorSpan?: string;
    section?: string;
  };
  options: string[];
  optionsEnglish?: string[];
  /** A sentence to hear and recognise. Hearing the answers too would give it away. */
  audioText?: string;
  hint?: string;
  /** Answers made of two parallel rules get a break after their semicolon. */
  parallelOptions?: boolean;
};

export type ChoiceAnswer = number;

export type ChoiceGrade = QuizGradeBase & {
  /** Left out when the learner may still try again, so the answer isn't given away. */
  correctIndex?: number;
  why?: string;
  whyEnglish?: string;
};

type ChoiceItem = Extract<QuizItem, { kind: "choice" }>;

/** The stored question without what must stay on the server until it is marked. */
export function toChoiceQuestion(item: ChoiceItem, id: string = item.id): ChoiceQuestionData {
  const { text, textEnglish, instruction, sourceText, errorSpan, section } = item.prompt;
  const audioText = item.source?.fields.audioText;
  const hint = item.source?.fields.hint;
  return {
    id,
    prompt: {
      text,
      ...(textEnglish ? { textEnglish } : {}),
      ...(instruction ? { instruction } : {}),
      ...(sourceText ? { sourceText } : {}),
      ...(errorSpan ? { errorSpan } : {}),
      ...(section ? { section } : {}),
    },
    options: item.options,
    ...(item.optionsEnglish?.length ? { optionsEnglish: item.optionsEnglish } : {}),
    ...(typeof audioText === "string" && audioText ? { audioText } : {}),
    ...(typeof hint === "string" && hint ? { hint } : {}),
  };
}

/** Numbers 1 to 4 pick the answer with that number, if there is one. */
export const choiceKeyAnswer = (question: ChoiceQuestionData, number: number): ChoiceAnswer | undefined =>
  number <= question.options.length ? number - 1 : undefined;

/** The answer to mark right, taken only from the grade. A right verdict always means the pick. */
function rightIndex(grade: ChoiceGrade, answer: ChoiceAnswer | undefined) {
  if (grade.verdict === "correct" && answer !== undefined) return answer;
  return grade.correctIndex;
}

/** How one row looks and what it says, in every mode. Pure, so each rule has its own test. */
export function choiceRowState({
  index,
  answer,
  revealed,
  grade,
}: {
  index: number;
  answer: ChoiceAnswer | undefined;
  revealed: boolean;
  grade: ChoiceGrade | null;
}): { state: AnswerState; note?: string; picked: boolean } {
  const picked = answer === index;
  if (!revealed || !grade) return { state: picked ? "picked" : "idle", picked };
  const right = rightIndex(grade, answer);
  if (index === right) return { state: "right", note: picked ? "Votre réponse, juste" : "Bonne réponse", picked };
  if (!picked) return { state: "idle", picked };
  return grade.verdict === "partial"
    ? { state: "picked", note: "Votre réponse, en partie juste", picked }
    : { state: "wrong", note: "Votre réponse", picked };
}

/** Sound that can't be read aloud sensibly, as today: a sentence with a blank in it. */
export const speakable = (text: string) => Boolean(text.trim()) && !/\{\{|_{2,}|-{3,}|\.{4,}/u.test(text);
