// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import type { QuizItem } from "./schema";

/**
 * Thin adapters from the engine's questions to the shapes the five quiz generators have always
 * stored and returned (6.8). Each screen reads these shapes, so nothing about them changes: a
 * saved set from before the engine opens the same way as one made on it. Click-only, always.
 */

type Choice = Extract<QuizItem, { kind: "choice" }>;

const choiceOf = (item: QuizItem): Choice => {
  if (item.kind !== "choice" || item.options.length !== 4 || item.correctIndex < 0 || item.correctIndex > 3)
    throw new Error("Une question générée n’est pas un choix à quatre options.");
  return item;
};
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const whyOf = (item: Choice, option: string) =>
  item.rationale.perOption.find((entry) => fold(entry.answer) === fold(option))?.why ?? "";
const englishOf = (item: Choice) => item.optionsEnglish?.length === 4 ? item.optionsEnglish : item.options;

// ---------- a lesson's new quiz: PracticeSession `lesson_quiz` ----------

export const lessonQuizSkills = ["main_idea", "detail", "inference", "tone_opinion", "author_purpose", "paraphrase", "reference", "sequence", "claim_evidence"] as const;
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export type LessonQuizRow = {
  id: string;
  questionFrench: string;
  questionEnglish: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D";
  targetSkill: (typeof lessonQuizSkills)[number];
  cefrLevel: (typeof levels)[number];
  explanation: string;
  distractorNotes: string;
};

export function lessonQuizRows(items: QuizItem[], lessonLevel: string, newId: () => string = randomUUID): LessonQuizRow[] {
  const level = (levels as readonly string[]).includes(lessonLevel) ? (lessonLevel as LessonQuizRow["cefrLevel"]) : "B1";
  return items.map((raw) => {
    const item = choiceOf(raw);
    const skill = item.targets.skill ?? "";
    const quote = item.rationale.evidence.find((entry) => entry.quote?.trim())?.quote?.trim();
    const [optionA, optionB, optionC, optionD] = item.options;
    return {
      id: newId(),
      questionFrench: item.prompt.text,
      questionEnglish: item.prompt.textEnglish ?? "",
      optionA,
      optionB,
      optionC,
      optionD,
      correctOption: (["A", "B", "C", "D"] as const)[item.correctIndex],
      targetSkill: (lessonQuizSkills as readonly string[]).includes(skill) ? (skill as LessonQuizRow["targetSkill"]) : "detail",
      cefrLevel: level,
      // The same shape the old path saved: the reason, then the passage it rests on.
      explanation: quote ? `${item.rationale.whyCorrect}\n\n« ${quote} »` : item.rationale.whyCorrect,
      distractorNotes: JSON.stringify({ A: whyOf(item, optionA), B: whyOf(item, optionB), C: whyOf(item, optionC), D: whyOf(item, optionD) }),
    };
  });
}

// ---------- Révision and Essentials: RevisionQuestion in PracticeSession ----------

export type RevisionTarget = { id: string; kind: "vocabulary" | "grammar"; title: string; level?: string };

/** What `generateQuizQuestions` stores for each generated question. */
export function revisionQuestionFrom(raw: QuizItem, target: RevisionTarget, newId: () => string = randomUUID) {
  const item = choiceOf(raw);
  return {
    id: `${target.kind}-${newId()}`,
    kind: target.kind,
    sourceId: target.id,
    responseType: "choice" as const,
    questionType: item.targets.questionType,
    title: target.title,
    topicTitle: target.kind === "grammar" ? target.title : undefined,
    topicId: target.kind === "grammar" ? target.id : undefined,
    wordId: target.kind === "vocabulary" ? target.id : undefined,
    cefrLevel: target.level || undefined,
    question: item.prompt.text,
    questionEnglish: item.prompt.textEnglish ?? "",
    options: item.options,
    optionsEnglish: englishOf(item),
    correctIndex: item.correctIndex,
    explanation: item.rationale.whyCorrect,
    expectedAnswer: item.options[item.correctIndex],
  };
}

/** What `createEssentialQuestions` stores. */
export function essentialQuestionFrom(
  raw: QuizItem,
  topic: { id: string; title: string; level: string },
  index: number,
  newId: () => string = randomUUID,
) {
  const item = choiceOf(raw);
  return {
    id: `essential-${topic.id}-${index}-${newId()}`,
    kind: "essentials" as const,
    responseType: "choice" as const,
    questionType: item.targets.questionType,
    title: topic.title,
    topicId: topic.id,
    topicTitle: topic.title,
    cefrLevel: topic.level,
    question: item.prompt.text,
    questionEnglish: item.prompt.textEnglish ?? "",
    options: item.options,
    optionsEnglish: englishOf(item),
    correctIndex: item.correctIndex,
    expectedAnswer: item.options[item.correctIndex],
    explanation: item.rationale.whyCorrect,
  };
}

// ---------- the word card's quiz: `/api/vocabulary/quiz` ----------

export function wordQuizFrom(raw: QuizItem) {
  const item = choiceOf(raw);
  return {
    questionType: item.targets.questionType ?? "phrase_completion",
    question: item.prompt.text,
    options: item.options,
    correctIndex: item.correctIndex,
    explanation: item.rationale.whyCorrect,
  };
}

// ---------- one vocabulary exercise: `/api/vocabulary/exercise` ----------

export function vocabularyExerciseFrom(raw: QuizItem, type: string, word: { title: string }) {
  const item = choiceOf(raw);
  const english = englishOf(item);
  return {
    type,
    title: word.title,
    question: item.prompt.text,
    questionEnglish: item.prompt.textEnglish ?? "",
    choices: item.options.map((french, at) => ({ french, english: english[at] })),
    answer: item.options[item.correctIndex],
    answerEnglish: english[item.correctIndex],
    explanation: item.rationale.whyCorrect,
    explanationEnglish: item.rationale.whyCorrectEnglish ?? "",
    targetWord: word.title,
    hint: "",
    audioText: "",
  };
}
