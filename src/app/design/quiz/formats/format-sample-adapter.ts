// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { assessInteractiveAnswer, type InteractiveQuestion } from "@/lib/interactive-practice";
import { assessListeningTask, type ListeningTask } from "@/lib/listening-tasks";
import type { QuizItem } from "@/lib/quiz/schema";
import {
  QuizConflictError,
  toStoredBuild,
  toStoredClassify,
  toStoredGapText,
  toStoredMatch,
  toStoredOrder,
  toStoredRepeat,
  type BuildQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatKind,
  type FormatQuestionData,
  type GapTextQuestionData,
  type MatchQuestionData,
  type QuizAdapter,
  type QuizMode,
  type QuizSnapshot,
} from "@/components/quiz-system";
import { rightTiles } from "./right-tiles";

/**
 * Sample only: stands in for a real screen's server routes, as `../sample-adapter.ts` does for the
 * choice question. The questions are real stored ones (copied unchanged, no learner answers), and
 * their keys stay in here, as they stay on the server in the app. Grading goes through the app's
 * own functions, `assessInteractiveAnswer` and `assessListeningTask`, on the stored answer shapes.
 */
export { rightTiles };
export type FormatSampleResult = { score: number; total: number };
export type FormatSampleFault = "save" | "conflict" | "grade" | "finish" | "load";
export type FormatSampleAdapter = QuizAdapter<FormatQuestionData, FormatAnswer, FormatGrade, FormatSampleResult>;
export type FormatSampleCalls = { load: number; save: QuizSnapshot<FormatAnswer, FormatGrade>[]; grade: string[]; finish: number };

/** The stored question as the fake server holds it, keys included: never sent to the renderers. */
export type FormatSampleStored = {
  key: string;
  explanation?: string;
  explanationEnglish?: string;
  task?: unknown;
  expectedAnswer?: string;
  blanks?: { id: string; expectedAnswer?: string }[];
  [field: string]: unknown;
};
export type FormatSampleEntry = { key: string; kind: FormatKind; stored: FormatSampleStored; item: QuizItem; question: FormatQuestionData };

export const formatSampleSets = ["click", "legacy", "all"] as const;
export type FormatSampleSet = (typeof formatSampleSets)[number];

/** The right answer, from the key. Sample only: it exists so tests and the review mode can use it. */
export function rightAnswer(entry: FormatSampleEntry): FormatAnswer {
  const { item } = entry;
  switch (item.kind) {
    case "order":
      return item.correctOrder;
    case "classify":
      return item.correctCategories;
    case "match":
      return Object.fromEntries(item.pairs.map((pair) => [pair.left, pair.right]));
    case "gapText":
      return Object.fromEntries(item.gaps.map((gap) => [gap.id, gap.correctIndex]));
    case "build":
      return rightTiles((entry.question as BuildQuestionData).tokens, item.answer);
    case "repeat":
      return true;
    default:
      return item.kind === "legacyTyped" ? legacyAttempt(entry) : "";
  }
}

/** An answer that is complete and not right, for each format. */
export function wrongAnswer(entry: FormatSampleEntry): FormatAnswer {
  const { item } = entry;
  switch (item.kind) {
    case "order":
      return [...item.correctOrder].reverse();
    case "classify": {
      const ids = item.categories.map((category) => category.id);
      return Object.fromEntries(Object.entries(item.correctCategories).map(([id, category]) => [id, ids[(ids.indexOf(category) + 1) % ids.length]]));
    }
    case "match": {
      const rights = item.pairs.map((pair) => pair.right);
      return Object.fromEntries(item.pairs.map((pair, index) => [pair.left, rights[(index + 1) % rights.length]]));
    }
    case "gapText":
      return Object.fromEntries(item.gaps.map((gap) => [gap.id, (gap.correctIndex + 1) % gap.options.length]));
    case "build": {
      const count = (entry.question as BuildQuestionData).tokens.length;
      return Array.from({ length: count }, (_, index) => count - 1 - index);
    }
    default:
      return rightAnswer(entry);
  }
}

/** Made up for the sample: an old typed attempt, with one slip, so the readable display has one. */
function legacyAttempt(entry: FormatSampleEntry): string {
  const stored = entry.stored;
  if (stored.blanks?.length)
    return JSON.stringify(stored.blanks.map((blank, index) => ({ id: blank.id, answer: index === 0 ? `${blank.expectedAnswer}s` : blank.expectedAnswer })));
  const expected = stored.expectedAnswer ?? "";
  return expected ? expected.replace(/\p{L}\b/u, (letter) => (letter === "e" ? "a" : "e")) : "";
}

function stored(entry: FormatSampleEntry, answer: FormatAnswer | undefined): string {
  switch (entry.kind) {
    case "order":
      return toStoredOrder(answer as string[]);
    case "classify":
      return toStoredClassify(answer as Record<string, string>);
    case "match":
      return toStoredMatch(entry.question as MatchQuestionData, answer as Record<string, string>);
    case "gapText":
      return toStoredGapText(entry.question as GapTextQuestionData, answer as Record<string, number>);
    case "build":
      return toStoredBuild(entry.question as BuildQuestionData, answer as number[]);
    case "repeat":
      return toStoredRepeat(answer as boolean);
    default:
      return typeof answer === "string" ? answer : "";
  }
}

/** Marks an answer through the app's own graders. Old typed questions are graded from a typed row. */
function verdictOf(entry: FormatSampleEntry, answer: FormatAnswer | undefined) {
  if (answer === undefined) return "incorrect" as const;
  try {
    if (entry.kind === "order" || entry.kind === "classify")
      return assessListeningTask(entry.stored.task as ListeningTask, stored(entry, answer)).verdict as "correct" | "partial" | "incorrect";
    if (entry.kind === "legacyTyped") return entry.stored.expectedAnswer && stored(entry, answer).trim() === entry.stored.expectedAnswer ? "correct" : "incorrect";
    return assessInteractiveAnswer(entry.stored as unknown as InteractiveQuestion, undefined, stored(entry, answer)).verdict as "correct" | "partial" | "incorrect";
  } catch {
    return "incorrect" as const;
  }
}

/** The grade. A learner who may try again gets the verdict only, with no key. */
export function gradeEntry(entry: FormatSampleEntry, answer: FormatAnswer | undefined, withKey: boolean): FormatGrade {
  const verdict = verdictOf(entry, answer);
  const open = withKey || verdict === "correct";
  const why = { why: entry.stored.explanation, ...(entry.stored.explanationEnglish ? { whyEnglish: entry.stored.explanationEnglish } : {}) };
  if (!open) return { verdict };
  const { item } = entry;
  switch (item.kind) {
    case "order":
      return { verdict, correctOrder: item.correctOrder, ...why };
    case "classify":
      return { verdict, correctCategories: item.correctCategories, ...why };
    case "match":
      return { verdict, pairs: item.pairs, ...why };
    case "gapText":
      return { verdict, correct: Object.fromEntries(item.gaps.map((gap) => [gap.id, gap.correctIndex])), ...why };
    case "build":
      return { verdict, answer: item.answer, ...why };
    case "legacyTyped":
      return {
        verdict,
        ...(entry.stored.expectedAnswer ? { expectedAnswer: entry.stored.expectedAnswer } : {}),
        ...(entry.stored.blanks ? { blanks: entry.stored.blanks.map((blank) => ({ id: blank.id, expectedAnswer: blank.expectedAnswer ?? "" })) } : {}),
        ...why,
      };
    default:
      return { verdict, ...why };
  }
}

const storageKey = (mode: QuizMode, name: string) => `frenchprep:quiz-formats-sample:${mode}:${name}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const clearFormatSample = (mode: QuizMode, name: string) => localStorage.removeItem(storageKey(mode, name));

export function createFormatSampleAdapter(
  mode: QuizMode,
  options: { delay: number; faults: Set<FormatSampleFault>; calls: FormatSampleCalls; entries: FormatSampleEntry[]; name: string; retryable?: boolean },
): FormatSampleAdapter {
  const { delay, faults, calls, entries, name, retryable = false } = options;
  const entry = (id: string) => entries.find((item) => item.key === id)!;
  const questions = entries.map((item) => item.question);
  return {
    async load() {
      calls.load += 1;
      await wait(delay);
      if (faults.has("load")) throw new Error("sample load fault");
      if (mode === "review") {
        // A finished attempt: the second one wrong, the fourth (and the old typed text) left blank, the rest right.
        const answers: Record<string, FormatAnswer> = {};
        entries.forEach((item, index) => {
          if (index === 3 || item.key === "legacy-text") return;
          answers[item.key] = index === 1 ? wrongAnswer(item) : rightAnswer(item);
        });
        const grades = Object.fromEntries(entries.map((item) => [item.key, gradeEntry(item, answers[item.key], true)]));
        return { questions, saved: { answers, grades } };
      }
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(storageKey(mode, name)) || "null");
      } catch {}
      return { questions, saved };
    },
    async save(snapshot) {
      calls.save.push(snapshot);
      await wait(delay);
      if (faults.has("conflict")) throw new QuizConflictError();
      if (faults.has("save")) throw new Error("sample save fault");
      localStorage.setItem(storageKey(mode, name), JSON.stringify(snapshot));
    },
    async grade({ questionId, answer }) {
      calls.grade.push(questionId);
      await wait(delay);
      if (faults.has("grade")) throw new Error("sample grade fault");
      return gradeEntry(entry(questionId), answer, !retryable);
    },
    async finish(snapshot) {
      calls.finish += 1;
      await wait(delay);
      if (faults.has("finish")) throw new Error("sample finish fault");
      const grades = Object.fromEntries(entries.map((item) => [item.key, gradeEntry(item, snapshot.answers[item.key], true)]));
      localStorage.removeItem(storageKey(mode, name));
      return { grades, result: { score: Object.values(grades).filter((grade) => grade.verdict === "correct").length, total: entries.length } };
    },
  };
}
