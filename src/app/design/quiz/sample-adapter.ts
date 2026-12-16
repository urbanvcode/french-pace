// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { assessInteractiveAnswer, type InteractiveQuestion } from "@/lib/interactive-practice";
import {
  QuizConflictError,
  type ChoiceGrade,
  type ReviewItem,
  type ChoiceQuestionData,
  type QuizAdapter,
  type QuizMode,
  type QuizSnapshot,
} from "@/components/quiz-system";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import realSamples from "./choice-samples.json";
import { choiceItem, fixturesOf, reviewOf, type Fixture, type ResultState } from "./results-samples";

/**
 * Sample only: stands in for a real screen's server routes, so the shell can be seen and tested
 * with no quiz moved onto it. The answer keys stay in here, as they stay on the server in the app;
 * the shell and the renderer only get the public questions. Grading goes through
 * `assessInteractiveAnswer`, the app's single grading path.
 */
export type SampleQuestion = ChoiceQuestionData;
export type SampleGrade = ChoiceGrade;
export type SampleResult = {
  review: ReviewItem[];
  /** A stored attempt to open on the 11.1 page. An attempt only played here has none. */
  attempt?: { source: AnalysisSource; id: string };
  nextStep?: string;
};
export type SampleAnswer = number;
export type SampleFault = "save" | "conflict" | "grade" | "finish" | "load";
export type SampleAdapter = QuizAdapter<SampleQuestion, SampleAnswer, SampleGrade, SampleResult>;

type SampleEntry = SampleQuestion & { correctIndex: number; why: string; whyEnglish?: string };

const plainBank: { id: string; text: string; options: string[]; correctIndex: number; why: string; hint?: string }[] = [
  {
    id: "q1",
    text: "Que peut-on dire du rôle des bibliothécaires depuis cette expérience ?",
    options: [
      "Ils ont quitté la bibliothèque pour travailler dans les écoles.",
      "Ils s’occupent davantage d’animation que de prêt.",
      "Ils ouvrent la bibliothèque le soir à la place de la mairie.",
      "Ils vérifient les cartes des habitants à l’entrée.",
    ],
    correctIndex: 1,
    why: "Le texte dit qu’ils consacrent leurs journées aux ateliers et aux visites : leur travail a changé.",
    hint: "Cherchez ce qu’ils font de leurs journées, pas où ils travaillent.",
  },
  {
    id: "q2",
    text: "Que font les habitants quand ils ne trouvent pas un livre ?",
    options: ["Ils appellent la mairie.", "Ils reviennent aux heures d’ouverture.", "Ils laissent un mot.", "Ils demandent à un bibliothécaire."],
    correctIndex: 2,
    why: "La première phrase le dit directement : ils empruntent seuls et laissent un mot.",
  },
  {
    id: "q3",
    text: "Quand la fréquentation a-t-elle le plus augmenté ?",
    options: ["Le matin.", "À midi.", "Le soir.", "Le dimanche."],
    correctIndex: 2,
    why: "La fréquentation a doublé, « surtout le soir ».",
  },
  {
    id: "q4",
    text: "Depuis combien de temps l’expérience dure-t-elle ?",
    options: ["Six semaines.", "Six mois.", "Un an.", "Deux ans."],
    correctIndex: 1,
    why: "Le texte indique « six mois plus tard ».",
  },
  {
    id: "q5",
    text: "Quel est le ton général du texte ?",
    options: ["Plutôt favorable.", "Très inquiet.", "Ironique.", "Indigné."],
    correctIndex: 0,
    why: "Le texte présente des résultats positifs, sans réserve marquée.",
  },
];

const bank: SampleEntry[] = plainBank.map(({ text, hint, ...rest }) => ({
  ...rest,
  prompt: { text },
  ...(hint ? { hint } : {}),
}));

type RealSample = {
  key: string;
  question: string;
  questionEnglish?: string;
  instruction?: string;
  sourceText?: string;
  errorSpan?: string;
  section?: string;
  options: string[];
  optionsEnglish?: string[];
  audioText?: string;
  correctIndex: number;
  explanation: string;
  explanationEnglish?: string;
};

/** Real stored questions, copied unchanged, one per shape. `key` names the shape. */
const realBank: (SampleEntry & { key: string })[] = (realSamples as RealSample[]).map((row) => ({
  id: row.key,
  key: row.key,
  prompt: {
    text: row.question,
    ...(row.questionEnglish ? { textEnglish: row.questionEnglish } : {}),
    ...(row.instruction ? { instruction: row.instruction } : {}),
    ...(row.sourceText ? { sourceText: row.sourceText } : {}),
    ...(row.errorSpan ? { errorSpan: row.errorSpan } : {}),
    ...(row.section ? { section: row.section } : {}),
  },
  options: row.options,
  ...(row.optionsEnglish?.length ? { optionsEnglish: row.optionsEnglish } : {}),
  ...(row.audioText ? { audioText: row.audioText } : {}),
  correctIndex: row.correctIndex,
  why: row.explanation,
  ...(row.explanationEnglish ? { whyEnglish: row.explanationEnglish } : {}),
}));

export const sampleSets = ["plain", "real"] as const;
export type SampleSet = (typeof sampleSets)[number];

const entriesFor = (set: SampleSet, count: number, only: string[]): SampleEntry[] => {
  if (set === "real")
    return only.length ? only.flatMap((key) => realBank.filter((entry) => entry.key === key)) : realBank;
  return Array.from({ length: count }, (_, index) => {
    const base = bank[index % bank.length];
    return { ...base, id: index < bank.length ? base.id : `${base.id}-${index}` };
  });
};

const assess = (entry: SampleEntry, answer: number | undefined, withKey: boolean): SampleGrade => {
  const verdict =
    answer === undefined
      ? "incorrect"
      : assessInteractiveAnswer(
          { responseType: "choice", correctIndex: entry.correctIndex, options: entry.options } as unknown as InteractiveQuestion,
          answer,
        ).verdict;
  const open = withKey || verdict === "correct";
  return {
    verdict,
    // A learner who may try again doesn't get the answer with a wrong try.
    ...(open ? { correctIndex: entry.correctIndex, why: entry.why } : {}),
    ...(open && entry.whyEnglish ? { whyEnglish: entry.whyEnglish } : {}),
  };
};

const storageKey = (mode: QuizMode, set: SampleSet = "plain") =>
  `frenchprep:quiz-sample:${mode}${set === "plain" ? "" : `:${set}`}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type SampleCalls = {
  load: number;
  save: QuizSnapshot<number, SampleGrade>[];
  grade: string[];
  finish: number;
  /** What `load` handed to the page, to prove no key or review went with it. */
  loaded?: unknown;
};

/** The questions of a finished sample attempt, with only what the shell may hold. */
function finishedAttempt(state: ResultState): {
  questions: SampleQuestion[];
  answers: Record<string, number>;
  grades: Record<string, SampleGrade>;
  result: SampleResult;
} {
  const list: Fixture[] = fixturesOf(state);
  const review = reviewOf(list);
  const questions = list.map(({ item }): SampleQuestion => ({
    id: item.id,
    prompt: { text: item.prompt.text },
    options: item.kind === "choice" ? item.options : [],
  }));
  const answers: Record<string, number> = {};
  const grades: Record<string, SampleGrade> = {};
  list.forEach(({ item, raw }, index) => {
    const verdict = review[index].verdict;
    if (verdict !== "correct" && verdict !== "partial" && verdict !== "incorrect") return;
    if (item.kind === "choice" && typeof raw.index === "number") answers[item.id] = raw.index;
    grades[item.id] = {
      verdict,
      ...(item.kind === "choice" ? { correctIndex: item.correctIndex } : {}),
      ...(item.rationale.whyCorrect ? { why: item.rationale.whyCorrect } : {}),
    };
  });
  // Only an attempt the app stored has a page of answers: `missing-all` stands for one that wasn't.
  const stored = state !== "missing-all";
  return {
    questions,
    answers,
    grades,
    result: {
      review,
      ...(stored ? { attempt: { source: "activity" as const, id: `exemple-${state}` } } : {}),
      ...(state === "mixed" ? { nextStep: "Relisez le passage sur les horaires, puis refaites les deux questions de grammaire." } : {}),
    },
  };
}

export function createSampleAdapter(
  mode: QuizMode,
  options: {
    count: number;
    delay: number;
    faults: Set<SampleFault>;
    calls: SampleCalls;
    set?: SampleSet;
    only?: string[];
    retryable?: boolean;
    /** Opens on a finished attempt's results. */
    results?: ResultState | null;
  },
): SampleAdapter {
  const { count, delay, faults, calls, set = "plain", only = [], retryable = false, results = null } = options;
  const entries = entriesFor(set, count, only);
  // What a server would send: the question, with no key and no explanation.
  const publicQuestions: SampleQuestion[] = entries.map((entry) => {
    const question: Partial<SampleEntry> = { ...entry };
    delete question.correctIndex;
    delete question.why;
    delete question.whyEnglish;
    return question as SampleQuestion;
  });
  const entry = (id: string) => entries.find((item) => item.id === id)!;

  return {
    async load() {
      calls.load += 1;
      await wait(delay);
      if (faults.has("load")) throw new Error("sample load fault");
      if (results) {
        const attempt = finishedAttempt(results);
        return {
          questions: attempt.questions,
          saved: { answers: attempt.answers },
          finished: { result: attempt.result, grades: attempt.grades },
        };
      }
      if (mode === "review") {
        // A finished attempt: one wrong, one left blank, the rest right.
        const answers: Record<string, number> = {};
        entries.forEach((item, index) => {
          if (index === 1) answers[item.id] = (item.correctIndex + 1) % item.options.length;
          else if (index !== 3) answers[item.id] = item.correctIndex;
        });
        const grades = Object.fromEntries(entries.map((item) => [item.id, assess(item, answers[item.id], true)]));
        return { questions: publicQuestions, saved: { answers, grades } };
      }
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(storageKey(mode, set)) || "null");
      } catch {}
      calls.loaded = { questions: publicQuestions, saved };
      return { questions: publicQuestions, saved };
    },
    async save(snapshot) {
      calls.save.push(snapshot);
      await wait(delay);
      if (faults.has("conflict")) throw new QuizConflictError();
      if (faults.has("save")) throw new Error("sample save fault");
      localStorage.setItem(storageKey(mode, set), JSON.stringify(snapshot));
    },
    async grade({ questionId, answer }) {
      calls.grade.push(questionId);
      await wait(delay);
      if (faults.has("grade")) throw new Error("sample grade fault");
      return assess(entry(questionId), answer, !retryable);
    },
    async finish(snapshot) {
      calls.finish += 1;
      await wait(delay);
      if (faults.has("finish")) throw new Error("sample finish fault");
      const grades = Object.fromEntries(entries.map((item) => [item.id, assess(item, snapshot.answers[item.id], true)]));
      localStorage.removeItem(storageKey(mode, set));
      // Only now does the review, with its keys, leave the "server".
      const played: Fixture[] = entries.map((item) => {
        const answer = snapshot.answers[item.id];
        return {
          item: {
            ...choiceItem(item.id, item.prompt.text, item.options, item.correctIndex, item.why),
            prompt: item.prompt,
          },
          raw: answer === undefined ? {} : { index: answer },
          graded: grades[item.id].verdict,
          leftBlank: answer === undefined,
        };
      });
      return { grades, result: { review: reviewOf(played) } };
    },
  };
}

export const clearSample = (mode: QuizMode, set: SampleSet = "plain") => localStorage.removeItem(storageKey(mode, set));
