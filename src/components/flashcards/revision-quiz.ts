// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityGrade, ActivityResults } from "@/lib/schedule/activity-results";
import {
  activityIsAnswered,
  activityKeyAnswer,
  answerFromStored,
  answerToStored,
  toActivityQuizQuestion,
  type ActivityQuizAnswer,
  type ActivityQuizQuestion,
  type PublicActivityQuestion,
} from "./activity-quiz";

/**
 * A revision session on the quiz shell, with no React and no fetch. The server sends each question's
 * key only once it has been answered, in that answer's `grade`. Nothing here works out an answer.
 */
export type RevisionMode = "vocabulary" | "grammar" | "mixed" | "flashcards" | "essentials";
export type RevisionAnswerRow = {
  selected: number;
  responseText: string | null;
  correct: boolean;
  revealed: boolean;
  grade?: ActivityGrade;
};
export type PublicRevisionQuestion = Omit<PublicActivityQuestion, "id" | "options"> & {
  id: string;
  kind: "vocabulary" | "grammar" | "flashcards" | "essentials";
  responseType: string;
  questionType?: string;
  topicTitle?: string;
  cefrLevel?: string;
  options: string[];
  front?: string;
  back?: string;
  contextSentence?: string | null;
  notes?: string | null;
  answer: RevisionAnswerRow | null;
};
export type RevisionMeta = {
  mode?: RevisionMode;
  targetMode?: "time" | "count";
  targetValue?: number;
  topicTitles?: string[];
  wordTitles?: string[];
  vocabCount?: number;
  grammarCount?: number;
  flashcardCount?: number;
  seriesId?: string | null;
  /** Every series the session drew from (4 Dec 2026); seriesId keeps the first, for older readers. */
  seriesIds?: string[];
};
export type RevisionSession = {
  id: string;
  kind: RevisionMode;
  status: "in_progress" | "completed" | "abandoned";
  createdAt: string;
  completedAt: string | null;
  questionCount: number;
  score: number;
  durationSeconds: number | null;
  meta: RevisionMeta;
  questions: PublicRevisionQuestion[];
  results?: ActivityResults | null;
};

export const recallLabels = ["À revoir", "Difficile", "Bien", "Facile"];

export type FlashcardQuizQuestion = {
  id: string;
  kind: "flashcard";
  section: string;
  front: string;
  back: string | null;
  contextSentence: string | null;
  notes: string | null;
};
export type RevisionQuizQuestion = ActivityQuizQuestion | FlashcardQuizQuestion;

/** "Je ne sais pas": no answer, but the question is over. */
export const revealedAnswer = { revealed: true } as const;
export type RevealedAnswer = typeof revealedAnswer;
/** A card is turned over before it can be rated. */
export const turnedOver = "turned-over";
export type RevisionQuizAnswer = ActivityQuizAnswer | RevealedAnswer | typeof turnedOver;
export type RevisionQuizGrade = ActivityGrade;

export const isRevealed = (answer: unknown): answer is RevealedAnswer =>
  typeof answer === "object" && answer !== null && (answer as RevealedAnswer).revealed === true;

const questionTypeLabels: Record<string, string> = {
  phrase_completion: "Compléter la phrase",
  word_choice: "Choisir le mot juste",
  connector_choice: "Choisir le connecteur",
  sentence_correction: "Corriger la phrase",
  natural_expression: "Expression naturelle",
  form_selection: "Choisir la bonne forme",
  dialogue_response: "Compléter le dialogue",
  collocation_choice: "Association de mots",
  rewrite_transformation: "Reformulation",
  error_identification: "Repérer l’erreur",
  sentence_order: "Ordre des mots",
  register_choice: "Choisir le registre",
  contextual_meaning: "Sens en contexte",
  preposition_choice: "Choisir la préposition",
  pronoun_reference: "Référent du pronom",
  paraphrase_choice: "Choisir la reformulation",
  best_reply: "Meilleure réponse",
  sentence_pair: "Même sens",
  number_recognition: "Reconnaître un nombre",
};

/** What a question works on, its level and its kind, in one quiet line. */
export function revisionSection(question: PublicRevisionQuestion) {
  const subject =
    question.kind === "vocabulary"
      ? "Vocabulaire en contexte"
      : question.kind === "flashcards"
        ? "Carte mémoire"
        : question.topicTitle || (question.kind === "essentials" ? "Essentiels" : "Grammaire");
  return [subject, question.cefrLevel, question.questionType && questionTypeLabels[question.questionType]]
    .filter(Boolean)
    .join(" · ");
}

/** Older generated dialogues sometimes put both speakers on one line. */
export const dialogueLines = (text: string) => text.replace(/\s+(?=[AB]\s*[:：])/g, "\n");

export function toRevisionQuizQuestion(question: PublicRevisionQuestion, index: number): RevisionQuizQuestion {
  const section = revisionSection(question);
  if (question.responseType === "flashcard")
    return {
      id: question.id,
      kind: "flashcard",
      section,
      front: question.front || question.question,
      back: question.back ?? null,
      contextSentence: question.contextSentence ?? null,
      notes: question.notes ?? null,
    };
  return toActivityQuizQuestion(
    {
      ...question,
      section,
      question: dialogueLines(question.question ?? ""),
      ...(question.questionEnglish ? { questionEnglish: dialogueLines(question.questionEnglish) } : {}),
      options: question.options.map(dialogueLines),
      ...(question.optionsEnglish ? { optionsEnglish: question.optionsEnglish.map(dialogueLines) } : {}),
    },
    index,
  );
}

/** The answer a stored row means for the renderer. */
export function answerOfRow(question: RevisionQuizQuestion, row: RevisionAnswerRow): RevisionQuizAnswer | undefined {
  if (row.revealed) return revealedAnswer;
  if (question.kind === "flashcard") return row.selected;
  if (question.kind === "choice" && row.selected >= 0) return row.selected;
  return answerFromStored(question, row.responseText ?? undefined);
}

/** What `answerRevision` takes for this answer, as the old screen sent it. */
export function answerBody(question: RevisionQuizQuestion, answer: RevisionQuizAnswer) {
  if (isRevealed(answer) || question.kind === "legacyTyped") return { reveal: true };
  if (question.kind === "flashcard" || question.kind === "choice") return { answer: answer as number };
  return { responseText: answerToStored(question, answer as ActivityQuizAnswer) };
}

export function revisionIsAnswered(question: RevisionQuizQuestion, answer: RevisionQuizAnswer | undefined) {
  if (isRevealed(answer)) return true;
  if (question.kind === "flashcard") return typeof answer === "number";
  return activityIsAnswered(question, answer as ActivityQuizAnswer | undefined);
}

/** A pick says all there is to say, and a rating too: these grade at once. Built answers wait for "Vérifier". */
export function gradesAtOnce(question: RevisionQuizQuestion, answer: RevisionQuizAnswer) {
  if (isRevealed(answer)) return true;
  if (question.kind === "flashcard") return typeof answer === "number";
  return question.kind === "choice";
}

export function revisionKeyAnswer(question: RevisionQuizQuestion, number: number, answer: RevisionQuizAnswer | undefined) {
  if (question.kind === "flashcard") return answer === turnedOver && number <= recallLabels.length ? number - 1 : undefined;
  return activityKeyAnswer(question, number);
}

/** Back to the first question still open, as the old screen did. */
export function firstOpenIndex(questions: PublicRevisionQuestion[]) {
  const open = questions.findIndex((question) => !question.answer);
  return open < 0 ? Math.max(0, questions.length - 1) : open;
}

/** What this browser keeps between visits: answers not yet checked, and the flags. */
export const revisionViewKey = (sessionId: string) => `frenchprep:revision-view:${sessionId}`;
export function readRevisionView(text: string | null, questions: PublicRevisionQuestion[]) {
  const open = new Set(questions.filter((question) => !question.answer).map((question) => question.id));
  const known = new Set(questions.map((question) => question.id));
  try {
    const view = JSON.parse(text || "null");
    const answers = view?.answers && typeof view.answers === "object" ? (view.answers as Record<string, RevisionQuizAnswer>) : {};
    return {
      flags: Array.isArray(view?.flags) ? (view.flags as unknown[]).filter((id): id is string => typeof id === "string" && known.has(id)) : [],
      answers: Object.fromEntries(Object.entries(answers).filter(([id]) => open.has(id))),
    };
  } catch {
    return { flags: [], answers: {} as Record<string, RevisionQuizAnswer> };
  }
}

export function formatDuration(value: number | null) {
  if (value === null) return "—";
  if (value < 60) return `${value} s`;
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
}

/** Questions to take again: wrong ones that can still be answered with a click. A card has no such thing. */
export function missedCount(session: Pick<RevisionSession, "kind" | "questions">, questions: RevisionQuizQuestion[]) {
  if (session.kind === "flashcards") return 0;
  return session.questions.filter(
    (question, index) => question.answer && !question.answer.correct && questions[index]?.kind !== "legacyTyped",
  ).length;
}
