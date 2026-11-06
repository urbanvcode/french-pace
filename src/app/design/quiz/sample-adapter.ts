import { assessInteractiveAnswer, type InteractiveQuestion } from "@/lib/interactive-practice";
import { QuizConflictError, type QuizAdapter, type QuizMode, type QuizSnapshot, type QuizVerdict } from "@/components/quiz-system";

/**
 * Sample only: stands in for a real screen's server routes, so the shell can be seen and tested
 * with no quiz moved onto it. The answer keys stay in here, as they stay on the server in the app;
 * the shell and the renderer only get the public questions. Grading goes through
 * `assessInteractiveAnswer`, the app's single grading path.
 */
export type SampleQuestion = { id: string; text: string; options: string[] };
export type SampleGrade = { verdict: QuizVerdict; why: string };
export type SampleResult = { score: number; total: number };
export type SampleAnswer = number;
export type SampleFault = "save" | "conflict" | "grade" | "finish" | "load";
export type SampleAdapter = QuizAdapter<SampleQuestion, SampleAnswer, SampleGrade, SampleResult>;

const bank: (SampleQuestion & { correctIndex: number; why: string })[] = [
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

const questionFor = (index: number) => {
  const base = bank[index % bank.length];
  return { ...base, id: index < bank.length ? base.id : `${base.id}-${index}` };
};

const assess = (entry: (typeof bank)[number], answer: number | undefined): SampleGrade => ({
  verdict:
    answer === undefined
      ? "incorrect"
      : assessInteractiveAnswer(
          { responseType: "choice", correctIndex: entry.correctIndex, options: entry.options } as unknown as InteractiveQuestion,
          answer,
        ).verdict,
  why: entry.why,
});

const storageKey = (mode: QuizMode) => `frenchprep:quiz-sample:${mode}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type SampleCalls = { load: number; save: QuizSnapshot<number, SampleGrade>[]; grade: string[]; finish: number };

export function createSampleAdapter(
  mode: QuizMode,
  options: { count: number; delay: number; faults: Set<SampleFault>; calls: SampleCalls },
): SampleAdapter {
  const { count, delay, faults, calls } = options;
  const entries = Array.from({ length: count }, (_, index) => questionFor(index));
  const publicQuestions = entries.map(({ id, text, options: choices }) => ({ id, text, options: choices }));
  const entry = (id: string) => entries.find((item) => item.id === id)!;

  return {
    async load() {
      calls.load += 1;
      await wait(delay);
      if (faults.has("load")) throw new Error("sample load fault");
      if (mode === "review") {
        // A finished attempt: one wrong, one left blank, the rest right.
        const answers: Record<string, number> = {};
        entries.forEach((item, index) => {
          if (index === 1) answers[item.id] = (item.correctIndex + 1) % item.options.length;
          else if (index !== 3) answers[item.id] = item.correctIndex;
        });
        const grades = Object.fromEntries(entries.map((item) => [item.id, assess(item, answers[item.id])]));
        return { questions: publicQuestions, saved: { answers, grades } };
      }
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(storageKey(mode)) || "null");
      } catch {}
      return { questions: publicQuestions, saved };
    },
    async save(snapshot) {
      calls.save.push(snapshot);
      await wait(delay);
      if (faults.has("conflict")) throw new QuizConflictError();
      if (faults.has("save")) throw new Error("sample save fault");
      localStorage.setItem(storageKey(mode), JSON.stringify(snapshot));
    },
    async grade({ questionId, answer }) {
      calls.grade.push(questionId);
      await wait(delay);
      if (faults.has("grade")) throw new Error("sample grade fault");
      return assess(entry(questionId), answer);
    },
    async finish(snapshot) {
      calls.finish += 1;
      await wait(delay);
      if (faults.has("finish")) throw new Error("sample finish fault");
      const grades = Object.fromEntries(entries.map((item) => [item.id, assess(item, snapshot.answers[item.id])]));
      localStorage.removeItem(storageKey(mode));
      return {
        grades,
        result: {
          score: Object.values(grades).filter((grade) => grade.verdict === "correct").length,
          total: entries.length,
        },
      };
    },
  };
}

export const clearSample = (mode: QuizMode) => localStorage.removeItem(storageKey(mode));
