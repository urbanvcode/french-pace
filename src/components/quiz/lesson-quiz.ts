// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizAttempt, QuizQuestion } from "@prisma/client-frenchprep-v4";
import type { ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";

/**
 * A lesson's quiz on the shared quiz shell. The server sends public questions and the learner's
 * answers are letters; the shell's choice renderer takes a position. Everything between the two,
 * and what this browser keeps, lives here with no React and no fetch. A key only arrives with a grade.
 */
export type PublicQuestion = Pick<
  QuizQuestion,
  "id" | "questionFrench" | "optionA" | "optionB" | "optionC" | "optionD" | "targetSkill" | "cefrLevel"
>;

export type LessonQuizQuestion = ChoiceQuestionData;
export type Letter = "A" | "B" | "C" | "D";
export const letters: readonly Letter[] = ["A", "B", "C", "D"];

export const skillLabels: Record<string, string> = {
  main_idea: "Idée générale",
  detail: "Détail",
  inference: "Inférence",
  tone_opinion: "Ton et opinion",
  author_purpose: "Intention de l’auteur",
  paraphrase: "Reformulation",
  reference: "Référent",
  sequence: "Chronologie",
  claim_evidence: "Affirmation et preuve",
};

export const skillLabel = (skill: string) => skillLabels[skill] || skill.replaceAll("_", " ");

/** The public question as the shell's choice question. The level and the skill stay as one line above it. */
export function toLessonQuizQuestion(question: PublicQuestion): LessonQuizQuestion {
  return {
    id: question.id,
    prompt: { text: question.questionFrench, section: skillLabel(question.targetSkill) },
    options: [question.optionA, question.optionB, question.optionC, question.optionD],
  };
}

/** What `/api/quiz` returns for one question once an answer is given. */
export type LessonCorrection = Pick<QuizQuestion, "id" | "correctOption" | "explanation">;

export const letterOf = (index: number): Letter | undefined => letters[index];
export const indexOfLetter = (letter: unknown) => letters.indexOf(letter as Letter);

/** The grade of one answer. The old screen always told the right answer, so the grade does too. */
export function toLessonGrade(correction: LessonCorrection, answer: number): ChoiceGrade {
  const correctIndex = indexOfLetter(correction.correctOption);
  return {
    verdict: correctIndex === answer ? "correct" : "incorrect",
    ...(correctIndex >= 0 ? { correctIndex } : {}),
    ...(correction.explanation?.trim() ? { why: correction.explanation } : {}),
  };
}

export const lessonQuizKey = (lessonId: string) => `frenchprep:quiz:${lessonId}`;

export type LessonQuizDraft = {
  answers: Record<string, number>;
  flags: string[];
  index: number;
  /** A series made by `/api/quiz/generate`, with its questions: it replaces the lesson's own. */
  sessionId: string | null;
  questions?: PublicQuestion[];
  elapsedSeconds: number;
  stopped: boolean;
  /** The attempt this browser finished last: reopening the page shows its results again. */
  attemptId?: string;
};

const isPublicQuestion = (value: unknown): value is PublicQuestion => {
  const question = value as Partial<Record<keyof PublicQuestion, unknown>> | null;
  return (
    !!question &&
    typeof question === "object" &&
    typeof question.id === "string" &&
    typeof question.questionFrench === "string" &&
    ["optionA", "optionB", "optionC", "optionD"].every((key) => typeof question[key as "optionA"] === "string")
  );
};

/**
 * What an older or newer browser kept. Answers are stored as letters, as they always were, so a draft
 * opens either way. A draft the old screen left after a correction (it holds a `result`) means that
 * attempt is over and is in the history: it opens a fresh quiz, not a half-answered one.
 */
export function readLessonDraft(raw: string | null | undefined): LessonQuizDraft | null {
  if (!raw) return null;
  let saved: Record<string, unknown> | null;
  try {
    saved = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
  if (saved.result) return null;
  const answers: Record<string, number> = {};
  if (saved.answers && typeof saved.answers === "object")
    for (const [id, letter] of Object.entries(saved.answers)) {
      const position = indexOfLetter(letter);
      if (position >= 0) answers[id] = position;
    }
  const questions = Array.isArray(saved.questions) ? saved.questions.filter(isPublicQuestion) : [];
  const series = typeof saved.sessionId === "string" && saved.sessionId && questions.length;
  return {
    answers,
    flags: Array.isArray(saved.flags) ? saved.flags.filter((id): id is string => typeof id === "string") : [],
    index: Number.isInteger(saved.index) && (saved.index as number) >= 0 ? (saved.index as number) : 0,
    sessionId: series ? (saved.sessionId as string) : null,
    ...(series ? { questions } : {}),
    elapsedSeconds:
      Number.isInteger(saved.elapsedSeconds) && (saved.elapsedSeconds as number) >= 0 ? (saved.elapsedSeconds as number) : 0,
    stopped: saved.stopped === true,
    ...(typeof saved.attemptId === "string" && saved.attemptId ? { attemptId: saved.attemptId } : {}),
  };
}

export function writeLessonDraft(draft: LessonQuizDraft) {
  const answers: Record<string, Letter> = {};
  for (const [id, position] of Object.entries(draft.answers)) {
    const letter = letterOf(position);
    if (letter) answers[id] = letter;
  }
  return JSON.stringify({
    answers,
    flags: draft.flags,
    index: draft.index,
    sessionId: draft.sessionId,
    questions: draft.sessionId ? draft.questions : undefined,
    elapsedSeconds: draft.elapsedSeconds,
    stopped: draft.stopped,
    attemptId: draft.attemptId,
  });
}

/** The answers the server takes: letters, only for questions that exist. */
export function lettersFor(questions: readonly { id: string }[], answers: Record<string, number>) {
  const sent: Record<string, Letter> = {};
  for (const question of questions) {
    const letter = letterOf(answers[question.id]);
    if (letter) sent[question.id] = letter;
  }
  return sent;
}

export function formatElapsedTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours} h ${minutes} min ${seconds} s écoulées` : `${minutes} min ${seconds} s écoulées`;
}

/** The clock as it counts, short enough for a round tool. */
export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}

export type StoredAttempt = {
  answers: Record<string, string>;
  questions: PublicQuestion[];
  interrupted: boolean;
  elapsedSeconds: number | null;
};

/**
 * One stored attempt, in any shape it was ever saved: plain answers by question id (the lesson's own
 * questions), or an envelope that holds the series' questions too, with `interrupted` and the time
 * for one that was replaced. `fallback` is the lesson's questions, for the plain shape.
 */
export function readStoredAttempt(attempt: Pick<QuizAttempt, "answersJson">, fallback: PublicQuestion[]): StoredAttempt {
  const empty: StoredAttempt = { answers: {}, questions: fallback, interrupted: false, elapsedSeconds: null };
  try {
    const parsed = JSON.parse(attempt.answersJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    if (parsed.answers && Array.isArray(parsed.questions))
      return {
        answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
        questions: parsed.questions,
        interrupted: Boolean(parsed.interrupted),
        elapsedSeconds: Number.isInteger(parsed.elapsedSeconds) ? parsed.elapsedSeconds : null,
      };
    return { ...empty, answers: parsed };
  } catch {
    return empty;
  }
}

/**
 * What a stored letter means for one question: the option's position, as the quiz numbers it (1 to 4),
 * and its words. `unmatched` is an answer that is there but can't be tied to this question's options.
 */
export type StoredAnswerView =
  | { kind: "answered"; number: number; text: string }
  | { kind: "blank" }
  | { kind: "unmatched"; why: "letter" | "question" };

export function describeStoredAnswer(question: PublicQuestion | null, letter: unknown): StoredAnswerView {
  if (letter === undefined || letter === null || letter === "") return { kind: "blank" };
  const position = indexOfLetter(letter);
  if (position < 0) return { kind: "unmatched", why: "letter" };
  const options = question ? [question.optionA, question.optionB, question.optionC, question.optionD] : [];
  const text = options[position];
  if (typeof text !== "string" || !text.trim()) return { kind: "unmatched", why: "question" };
  return { kind: "answered", number: position + 1, text };
}

export type StoredAttemptRow = {
  id: string;
  /** Null for an answer whose question is no longer here. */
  question: PublicQuestion | null;
  answer: StoredAnswerView;
};

/**
 * The rows of one stored attempt, in the order of its questions. Answers to questions that can't be
 * found any more (a plain attempt reads the lesson's current questions) get a row of their own, so an
 * answer that was given is never shown as "not answered".
 */
export function storedAttemptRows(stored: StoredAttempt): StoredAttemptRow[] {
  const rows: StoredAttemptRow[] = stored.questions.map((question) => ({
    id: question.id,
    question,
    answer: describeStoredAnswer(question, stored.answers[question.id]),
  }));
  const known = new Set(stored.questions.map((question) => question.id));
  for (const [id, letter] of Object.entries(stored.answers))
    if (!known.has(id)) rows.push({ id, question: null, answer: describeStoredAnswer(null, letter) });
  return rows;
}
