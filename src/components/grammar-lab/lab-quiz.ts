// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  restoreTiles,
  toStoredBuild,
  type BuildAnswer,
  type BuildGrade,
  type BuildQuestionData,
  type LegacyTypedGrade,
  type LegacyTypedQuestionData,
  type MatchAnswer,
  type MatchGrade,
  type MatchQuestionData,
} from "@/components/quiz-system/formats";
import { choiceKeyAnswer, type ChoiceGrade, type ChoiceQuestionData } from "@/components/quiz-system/choice";
import type { ReviewItem } from "@/components/quiz-system/results";
import type { LabSentence, PublicLabCheck } from "@/lib/grammar-lab/schema";
import type { LabFeedback, LabResponse } from "./LabCheck";

/**
 * A grammar lab practice series on the quiz shell, with no React and no fetch. The server sends each
 * check without its key and sends the key back with the feedback of an answer, so nothing here works
 * out an answer: a grade is the server's feedback, read as the shell's.
 *
 * Click formats only: choice, order (the word tiles) and matching. A stored check that was answered
 * by typing (`gap`, `transform`, `repair`) can still be opened, but only read.
 */
export type LabChoiceQuestion = ChoiceQuestionData & { kind: "choice" };
export type LabQuizQuestion = LabChoiceQuestion | BuildQuestionData | MatchQuestionData | LegacyTypedQuestionData;

/** "Voir la réponse" without answering: the answer the shell holds for it. */
export const labRevealed = { revealed: true } as const;
export type LabRevealed = typeof labRevealed;
export const isLabRevealed = (answer: unknown): answer is LabRevealed =>
  typeof answer === "object" && answer !== null && !Array.isArray(answer) && (answer as LabRevealed).revealed === true;

export type LabQuizAnswer = number | BuildAnswer | MatchAnswer | string | LabRevealed;
/** The server's feedback as the shell's grade, with the finished sentence the lab shows beside the key. */
export type LabQuizGrade = (ChoiceGrade | BuildGrade | MatchGrade | LegacyTypedGrade) & {
  completed?: LabSentence;
  revealed: boolean;
};

/** The three formats a learner can answer with a click. Anything else is an old typed one. */
export const clickKinds = ["choice", "order", "matching"] as const;
export const isClickCheck = (check: Pick<PublicLabCheck, "kind">) => (clickKinds as readonly string[]).includes(check.kind);

export function toLabQuizQuestion(check: PublicLabCheck): LabQuizQuestion {
  const prompt = {
    text: check.prompt,
    ...(check.english ? { textEnglish: check.english } : {}),
    ...(check.sentence ? { sourceText: check.sentence } : {}),
  };
  switch (check.kind) {
    case "choice":
      return {
        id: check.id,
        kind: "choice",
        prompt,
        options: check.options.map((option) => option.text),
        ...(check.hint ? { hint: check.hint } : {}),
      };
    case "order":
      return { id: check.id, kind: "build", prompt, tokens: check.tokens };
    case "matching":
      return {
        id: check.id,
        kind: "match",
        prompt,
        lefts: check.pairs.map((pair) => pair.left),
        rights: check.matchOptions,
        leftLanguage: "fr",
        rightLanguage: "fr",
      };
    default:
      return { id: check.id, kind: "legacyTyped", prompt };
  }
}

/** The pairs a matching check's key says, from "gauche → droite ; gauche → droite". */
export function pairsOfKey(expected: string): { left: string; right: string }[] {
  return expected
    .split(" ; ")
    .flatMap((part) => {
      const at = part.indexOf(" → ");
      return at < 0 ? [] : [{ left: part.slice(0, at), right: part.slice(at + 3) }];
    });
}

/** What the learner had given, from the feedback stored with it. Undefined when it can't be read. */
export function labAnswerOf(question: LabQuizQuestion, feedback: LabFeedback | undefined): LabQuizAnswer | undefined {
  if (!feedback) return undefined;
  if (feedback.revealed && feedback.attempts === 0) return labRevealed;
  switch (question.kind) {
    case "choice":
      return Number.isInteger(feedback.choice) && feedback.choice! >= 0 && feedback.choice! < question.options.length
        ? feedback.choice
        : feedback.revealed
          ? labRevealed
          : undefined;
    case "build": {
      const order = feedback.order;
      if (
        Array.isArray(order) &&
        order.length === question.tokens.length &&
        new Set(order).size === order.length &&
        order.every((index) => Number.isInteger(index) && index >= 0 && index < question.tokens.length)
      )
        return order;
      const tiles = feedback.answer ? restoreTiles(question.tokens, feedback.answer) : [];
      return tiles.length ? tiles : feedback.revealed ? labRevealed : undefined;
    }
    case "match": {
      const answer: MatchAnswer = {};
      for (const pair of feedback.pairs ?? [])
        if (question.lefts.includes(pair.left) && question.rights.includes(pair.right)) answer[pair.left] = pair.right;
      return Object.keys(answer).length ? answer : feedback.revealed ? labRevealed : undefined;
    }
    case "legacyTyped":
      return feedback.answer || (feedback.revealed ? labRevealed : undefined);
    default:
      return undefined;
  }
}

/** The server's feedback as the shell's grade. A consulted answer is wrong, as the lab has always counted it. */
export function labGradeOf(question: LabQuizQuestion, feedback: LabFeedback): LabQuizGrade {
  const verdict = feedback.correct && !feedback.revealed ? "correct" : "incorrect";
  const base = { verdict, revealed: feedback.revealed, why: feedback.explanation, ...(feedback.completed ? { completed: feedback.completed } : {}) } as const;
  switch (question.kind) {
    case "choice":
      return { ...base, correctIndex: question.options.indexOf(feedback.expectedAnswer) };
    case "build":
      return { ...base, answer: feedback.expectedAnswer };
    case "match":
      return { ...base, pairs: pairsOfKey(feedback.expectedAnswer) };
    default:
      return {
        ...base,
        expectedAnswer: feedback.expectedAnswer,
        ...(feedback.acceptedAnswers.length ? { acceptedAnswers: feedback.acceptedAnswers } : {}),
      };
  }
}

/** What to post for an answer. A consulted answer and an old typed question post no answer at all. */
export function labReply(question: LabQuizQuestion, answer: LabQuizAnswer): { reveal: true } | { reveal: false; input: LabResponse } {
  if (isLabRevealed(answer) || question.kind === "legacyTyped") return { reveal: true };
  switch (question.kind) {
    case "choice":
      return { reveal: false, input: { choice: answer as number } };
    case "build":
      return { reveal: false, input: { answer: toStoredBuild(question, answer as BuildAnswer), order: answer as BuildAnswer } };
    default:
      return {
        reveal: false,
        input: { pairs: question.lefts.map((left) => ({ left, right: (answer as MatchAnswer)[left] })) },
      };
  }
}

export function labIsAnswered(question: LabQuizQuestion, answer: LabQuizAnswer | undefined) {
  // An old typed question has no answer to give: « Voir la réponse » is all there is.
  if (question.kind === "legacyTyped") return true;
  if (answer === undefined) return false;
  if (isLabRevealed(answer)) return true;
  switch (question.kind) {
    case "choice":
      return typeof answer === "number";
    case "build":
      return Array.isArray(answer) && answer.length === question.tokens.length;
    case "match":
      return typeof answer === "object" && !Array.isArray(answer) && question.lefts.every((left) => typeof (answer as MatchAnswer)[left] === "string");
    default:
      return false;
  }
}

export function labKeyAnswer(question: LabQuizQuestion, number: number) {
  return question.kind === "choice" ? choiceKeyAnswer(question, number) : undefined;
}

/** The first check with no answer yet, or the first one when all have one. */
export function firstOpenCheck(checks: { id: string }[], answers: Record<string, unknown>) {
  const open = checks.findIndex((check) => !answers[check.id]);
  return open < 0 ? 0 : open;
}


/**
 * One line of the review for a checked question. The key comes with the feedback, so the review of a
 * whole series can be drawn here, with nothing more asked of the server.
 */
export function labReviewItem(
  question: LabQuizQuestion,
  number: number,
  answer: LabQuizAnswer | undefined,
  feedback: LabFeedback,
): ReviewItem {
  const grade = labGradeOf(question, feedback);
  const consulted = feedback.revealed;
  const typedUnanswered = question.kind === "legacyTyped" && !feedback.answer;
  const common = {
    id: question.id,
    number,
    prompt: question.prompt.text,
    instruction: null,
    sourceText: question.prompt.sourceText ?? null,
    errorRange: null,
    section: null,
    explanation: feedback.explanation || null,
    comment: null,
    // The lab counts what is right at the first try, and a consulted answer as wrong. A right answer after
    // another try is told apart, not half a point. An old typed one that was only read has no answer to judge.
    verdict: typedUnanswered
      ? ("ungraded" as const)
      : grade.verdict === "correct" && !feedback.firstCorrect
        ? ("partial" as const)
        : grade.verdict,
    ...(consulted
      ? { verdictWord: "Réponse consultée" }
      : grade.verdict === "correct" && !feedback.firstCorrect
        ? { verdictWord: "Juste après un nouvel essai" }
        : {}),
  };
  switch (question.kind) {
    case "choice": {
      const picked = typeof answer === "number" ? answer : -1;
      return {
        ...common,
        body: {
          kind: "choice",
          keyMissing: (grade as ChoiceGrade).correctIndex === undefined || (grade as ChoiceGrade).correctIndex! < 0,
          otherAnswer: null,
          options: question.options.map((text, index) => ({
            text,
            yours: index === picked,
            correct: index === (grade as ChoiceGrade).correctIndex,
            reason: index === picked && !feedback.correct ? feedback.explanation || null : null,
          })),
        },
      };
    }
    case "build": {
      const tiles = Array.isArray(answer) ? answer : [];
      return {
        ...common,
        body: {
          kind: "sentence",
          yours: tiles.length ? toStoredBuild(question, tiles) : null,
          expected: feedback.expectedAnswer || null,
          others: feedback.acceptedAnswers.filter((other) => other !== feedback.expectedAnswer),
          compared: tiles.length > 0,
          built: true,
        },
      };
    }
    case "match": {
      const given = typeof answer === "object" && answer && !Array.isArray(answer) && !isLabRevealed(answer) ? (answer as MatchAnswer) : {};
      const key = (grade as MatchGrade).pairs ?? [];
      return {
        ...common,
        body: {
          kind: "pairs",
          labelTitle: "À associer",
          rows: question.lefts.map((left, index) => {
            const correct = key.find((pair) => pair.left === left)?.right ?? null;
            const yours = given[left] ?? null;
            return { id: `p${index}`, label: left, yours, correct, right: yours && correct ? yours === correct : null };
          }),
        },
      };
    }
    default: {
      const yours = typeof answer === "string" ? answer : null;
      return {
        ...common,
        body: {
          kind: "sentence",
          yours,
          expected: feedback.expectedAnswer || null,
          others: feedback.acceptedAnswers,
          compared: !!yours && !feedback.correct,
        },
      };
    }
  }
}
