// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizItem, QuizItemOf } from "../../src/lib/quiz/schema";
import type { QuizDefectCode } from "../../src/lib/quiz/checks";

/** A new question that meets every authoring rule. Each fixture breaks one thing. */
export const cleanChoice: QuizItemOf<"choice"> = {
  v: 1,
  id: "q1",
  kind: "choice",
  prompt: {
    text: "Choisissez la forme correcte.",
    instruction: "Choisissez le temps qui exprime un regret dans le passé.",
    sourceText: "Si j’avais su, je ____ venu plus tôt.",
  },
  options: ["serais", "suis", "serai", "étais"],
  correctIndex: 0,
  rationale: {
    whyCorrect: "Le conditionnel passé répond à un plus-que-parfait après si.",
    perOption: [
      { answer: "serais", why: "Le conditionnel passé exprime ce regret." },
      { answer: "suis", why: "Le passé composé décrit un fait réel, pas un regret." },
      { answer: "serai", why: "Le futur antérieur ne suit pas une condition passée." },
      { answer: "étais", why: "Le plus-que-parfait appartient à la condition, pas au résultat." },
    ],
    evidence: [{ reasoning: "« Si j’avais su » pose une condition irréelle dans le passé." }],
  },
  targets: { objective: "Exprimer un regret avec le conditionnel passé", grammar: ["conditionnel passé"] },
};

const cleanBuild: QuizItemOf<"build"> = {
  v: 1,
  id: "q2",
  kind: "build",
  prompt: {
    text: "Reconstruisez la phrase.",
    instruction: "Remettez les mots dans l’ordre.",
    sourceText: "",
  },
  tokens: ["il", "faut", "que", "tu", "viennes"],
  answer: "il faut que tu viennes",
  rationale: {
    whyCorrect: "Il faut que est suivi du subjonctif.",
    perOption: [],
    evidence: [{ reasoning: "Le subjonctif suit « il faut que »." }],
  },
  targets: { objective: "Employer le subjonctif après il faut que", grammar: ["subjonctif"] },
};

const cleanSecondChoice: QuizItemOf<"choice"> = {
  ...cleanChoice,
  id: "q3",
  prompt: { ...cleanChoice.prompt, sourceText: "Si elle avait pu, elle ____ restée." },
};

const options = (item: QuizItemOf<"choice">, values: string[]): QuizItemOf<"choice"> => ({
  ...item,
  options: values,
  rationale: {
    ...item.rationale,
    perOption: values.map((answer) => ({ answer, why: "Une explication assez précise." })),
  },
});

const withoutKey = (item: QuizItem, field: string) =>
  Object.fromEntries(Object.entries(item).filter(([name]) => name !== field));

const forms = async () => ["découvrir", "découvrons"];

/**
 * One fixture per defect that has reached the learner or the database. `expected`
 * is the whole list of codes, so a fixture that sets off more than its own defect
 * fails too.
 */
export const pastDefects: {
  name: string;
  expected: QuizDefectCode[];
  output: unknown;
  targets?: string[];
  formsFor?: (word: string) => Promise<string[]>;
}[] = [
  {
    name: "ambiguous answer: two options that differ only by case and punctuation",
    expected: ["ambiguous_answer"],
    output: [options(cleanChoice, ["Je serais venu.", "je serais venu !", "Je suis venu.", "Je serai venu."])],
  },
  {
    name: "answer leak: the source shows the sentence to rebuild",
    expected: ["answer_leak"],
    output: [
      {
        ...cleanBuild,
        prompt: { ...cleanBuild.prompt, sourceText: "Il faut que tu viennes : remettez les mots dans l’ordre." },
      },
    ],
  },
  {
    name: "missing key: no correct index",
    expected: ["missing_key"],
    output: [withoutKey(cleanChoice, "correctIndex")],
  },
  {
    name: "missing key: the correct index points at no option",
    expected: ["missing_key"],
    output: [{ ...cleanChoice, correctIndex: 4 }],
  },
  {
    name: "weak distractor: only the correct option contains the target word",
    expected: ["weak_distractor"],
    targets: ["découvrir"],
    formsFor: forms,
    output: [
      options(
        {
          ...cleanChoice,
          prompt: { ...cleanChoice.prompt, text: "Laquelle de ces phrases emploie « découvrir » dans un contexte de loisirs ?" },
        },
        [
          "Nous découvrons un petit musée près du canal.",
          "Elle réserve deux billets pour le bus.",
          "Il a un billet dans sa poche.",
          "La visite est ouverte depuis mardi.",
        ],
      ),
    ],
  },
  {
    name: "repeated stem: a new id on the same question",
    expected: ["repeated_stem"],
    output: [cleanChoice, { ...cleanChoice, id: "q3" }],
  },
  {
    name: "malformed output: not JSON",
    expected: ["malformed_output"],
    output: "Voici les questions demandées : 1. Choisissez…",
  },
  {
    name: "malformed output: JSON that is not a list",
    expected: ["malformed_output"],
    output: { questions: [] },
  },
  {
    name: "malformed output: an unknown kind",
    expected: ["malformed_output"],
    output: [{ ...cleanChoice, kind: "essay" }],
  },
  {
    name: "malformed output: no options",
    expected: ["malformed_output"],
    output: [withoutKey(cleanChoice, "options")],
  },
];

/** Passes every check; proves the fixtures above fail for their own reason. */
export const cleanSet: QuizItem[] = [cleanChoice, cleanBuild, cleanSecondChoice];
