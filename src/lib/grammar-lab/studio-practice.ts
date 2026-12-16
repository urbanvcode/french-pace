// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { StudioLesson } from "./studio-fixtures";
import type { PracticeQuestion } from "../grammar";
import { quizRevision } from "../quiz-attempts";
import {
  gradeInteractiveAnswer,
  interactiveExpectedAnswer,
  publicInteractiveFields,
  type InteractiveQuestion,
} from "../interactive-practice";
import type {
  PracticeRunnerAdapter,
  PublicQuestion,
} from "@/components/PracticeRunner";

export type StudioQuestion = {
  id: string;
  kind: "choice" | "gap" | "order" | "transform" | "repair" | "matching";
  title: string;
  prompt: string;
  source?: string;
  explanation: string;
  answers?: string[];
  options?: { text: string; correct: boolean; feedback: string }[];
  tokens?: string[];
  pairs?: { left: string; right: string; why: string }[];
};
export const STUDIO_FORMATS = [
  { id: "choice", label: "Choisir" },
  { id: "gap", label: "Compléter" },
  { id: "order", label: "Remettre en ordre" },
  { id: "matching", label: "Associer" },
  { id: "transform", label: "Transformer" },
  { id: "repair", label: "Corriger" },
] as const;
const material: Record<
  string,
  {
    tokens: string[];
    ordered: string;
    transform: string;
    transformed: string;
    pairs: NonNullable<StudioQuestion["pairs"]>;
  }
> = {
  past: {
    tokens: ["quand", "Léa", "préparais", "a", "appelé.", "Je", "le", "dîner"],
    ordered: "Je préparais le dîner quand Léa a appelé.",
    transform: "Je prépare le dîner. Léa appelle pendant ce temps.",
    transformed: "Je préparais le dîner quand Léa a appelé.",
    pairs: [
      {
        left: "Je préparais le dîner.",
        right: "La scène vue dans son déroulement",
        why: "L’imparfait installe la préparation en cours.",
      },
      {
        left: "Léa a appelé.",
        right: "L’événement présenté comme un tout",
        why: "Le passé composé fait ressortir l’appel.",
      },
    ],
  },
  pronouns: {
    tokens: ["trois.", "achète", "J’en"],
    ordered: "J’en achète trois.",
    transform: "J’achète trois pommes.",
    transformed: "J’en achète trois.",
    pairs: [
      {
        left: "Je vais au marché.",
        right: "J’y vais.",
        why: "Y reprend le lieu : au marché.",
      },
      {
        left: "J’achète trois pommes.",
        right: "J’en achète trois.",
        why: "EN reprend les pommes ; trois conserve la quantité.",
      },
    ],
  },
  agreement: {
    tokens: ["sont", "Les", "noires.", "chaussures"],
    ordered: "Les chaussures sont noires.",
    transform: "La chaussure est noire.",
    transformed: "Les chaussures sont noires.",
    pairs: [
      {
        left: "Une veste…",
        right: "noire",
        why: "Veste est féminin singulier.",
      },
      {
        left: "Des chaussures…",
        right: "noires",
        why: "Chaussures est féminin pluriel.",
      },
    ],
  },
};
export function studioQuestions(lesson: StudioLesson): StudioQuestion[] {
  const m = material[lesson.id];
  return [
    {
      id: "recognition",
      kind: "choice",
      title: "Choisissez le sens juste",
      prompt: lesson.practice.question,
      options: lesson.practice.options,
      explanation: lesson.objective,
    },
    {
      id: "completion",
      kind: "gap",
      title: "Complétez la phrase",
      prompt: lesson.practice.manipulation.prompt,
      source: lesson.practice.manipulation.before,
      answers: lesson.practice.manipulation.answers,
      explanation: lesson.practice.manipulation.explanation,
    },
    {
      id: "ordering",
      kind: "order",
      title: "Construisez la phrase",
      prompt: "Utilisez tous les éléments pour former une phrase.",
      tokens: m.tokens,
      answers: [m.ordered],
      explanation:
        lesson.id === "past"
          ? "Je préparais installe la scène ; quand Léa a appelé situe l’événement."
          : lesson.id === "pronouns"
            ? "EN se place devant achète. J’ garde le sujet et trois conserve la quantité."
            : "Les chaussures commande le féminin pluriel de noires. Sont s’accorde avec le sujet pluriel.",
    },
    {
      id: "association",
      kind: "matching",
      title: "Retrouvez les liens",
      prompt: "Associez chaque élément à son sens ou à sa reformulation.",
      pairs: m.pairs,
      explanation:
        "Chaque association doit respecter le sens et la construction de départ.",
    },
    {
      id: "transformation",
      kind: "transform",
      title: "Changez la construction",
      prompt:
        lesson.id === "past"
          ? "Racontez au passé, avec la préparation en cours et l’appel comme événement. Reliez les deux faits avec quand."
          : lesson.id === "pronouns"
            ? "Reprenez les pommes avec EN, en conservant leur nombre."
            : "Mettez toute la phrase au pluriel.",
      source: m.transform,
      answers:
        lesson.id === "past"
          ? [m.transformed, "Quand Léa a appelé, je préparais le dîner."]
          : lesson.id === "pronouns"
            ? [m.transformed, "J’en achète 3."]
            : [m.transformed],
      explanation:
        lesson.id === "agreement"
          ? "La devient les, chaussure devient chaussures, est devient sont et noire devient noires."
          : lesson.id === "pronouns"
            ? "EN remplace les pommes ; trois reste après le verbe."
            : "La préparation est à l’imparfait et l’appel au passé composé.",
    },
    {
      id: "correction",
      kind: "repair",
      title: "Réparez une seule erreur",
      prompt: "Réécrivez la phrase en corrigeant sa construction.",
      source: lesson.traps.items[0].before,
      answers: [lesson.traps.items[0].after.text],
      explanation: lesson.traps.items[0].why,
    },
  ];
}

/** Map prepared content into the production quiz contract; all UI and grading are shared. */
export function studioQuizSnapshot(lesson: StudioLesson, format = "all") {
  const items = studioQuestions(lesson).filter(
    (q) => format === "all" || q.kind === format,
  );
  if (!items.length) throw new Error("Format d’exercice inconnu.");
  const full = new Map<string, PracticeQuestion>();
  const questions: PublicQuestion[] = items.map((item) => {
    const responseType =
      item.kind === "choice"
        ? "choice"
        : item.kind === "order"
          ? "tiles"
          : item.kind === "matching"
            ? "matching"
            : "text";
    const question: InteractiveQuestion = {
      instruction: item.prompt,
      sourceText: item.source || "",
      answerMode:
        item.kind === "choice"
          ? "selection"
          : item.kind === "matching"
            ? "pairs"
            : item.kind === "order"
              ? "sequence"
              : item.kind === "gap"
                ? "word"
                : "sentence",
      responseType,
      practiceFormat:
        item.kind === "gap"
          ? "typed_gap"
          : item.kind === "order"
            ? "sentence_builder"
            : item.kind,
      question: item.source ? `${item.prompt} : ${item.source}` : item.prompt,
      options: item.options?.map((o) => o.text) || [],
      correctIndex: item.options?.findIndex((o) => o.correct) ?? 0,
      expectedAnswer: item.answers?.[0],
      acceptedAnswers: item.answers?.slice(1),
      tokens: item.tokens,
      pairs: item.pairs?.map((p) => ({ left: p.left, right: p.right })),
      matchLeftLanguage: "fr",
      matchRightLanguage: "fr",
    };
    full.set(item.id, {
      ...question,
      id: item.id,
      question: question.question!,
      correctIndex: question.correctIndex ?? 0,
      explanation: item.explanation,
      learningObjective: lesson.objective,
      grammarTargets: lesson.concepts.map((c) => c.label),
      gradingPolicy: "grammar_strict",
      feedbackRules: item.options?.map((o) => ({
        answer: o.text,
        explanation: o.feedback,
        explanationEnglish: "",
      })),
    });
    return {
      id: item.id,
      question: question.question!,
      options: question.options,
      ...publicInteractiveFields(question),
      questionType:
        item.kind === "repair"
          ? "sentence_correction"
          : item.kind === "transform"
            ? "transformation"
            : item.kind === "gap"
              ? "fill_blank"
              : item.kind,
    };
  });
  return { items, full, questions };
}
export function createStudioQuizAdapter(
  lesson: StudioLesson,
  format = "all",
): PracticeRunnerAdapter {
  const { items, full, questions } = studioQuizSnapshot(lesson, format);
  const scores = new Map<string, boolean>();
  const sessionPrefix = `studio-v3-${lesson.id}-${format}-`;
  return {
    storageKey: `frenchprep.quiz.studio.v3:${lesson.id}:${format}`,
    diagnosisContext: { studioLessonId: lesson.id, format },
    async start() {
      scores.clear();
      return { id: `${sessionPrefix}${Date.now()}`, questions };
    },
    async answer(input) {
      const question = full.get(input.questionId),
        item = items.find((q) => q.id === input.questionId);
      if (!question || !item || !input.sessionId.startsWith(sessionPrefix))
        throw new Error("Question étrangère à ce prototype.");
      const correct = gradeInteractiveAnswer(
        question,
        input.answer,
        input.responseText,
      );
      scores.set(input.questionId, correct);
      const expectedAnswer = interactiveExpectedAnswer(question) || "";
      const explanation =
        item.kind === "choice"
          ? item.options![input.answer!]?.feedback || item.explanation
          : item.kind === "matching"
            ? item.pairs!.map((p) => p.why).join(" ")
            : item.explanation;
      const correctedSentence =
        item.kind === "gap" && item.source && /_{2,}/.test(item.source)
          ? item.source.replace(/_{2,}/, expectedAnswer)
          : ["gap", "transform", "repair", "order"].includes(item.kind)
            ? expectedAnswer
            : undefined;
      return {
        attemptId: crypto.randomUUID(),
        questionRevision: await quizRevision(question),
        correct,
        verdict: correct ? "correct" : "incorrect",
        correctIndex: question.correctIndex ?? 0,
        expectedAnswer,
        correctedSentence,
        correctedQuestion: {
          ...question,
          id: item.id,
          question: question.question!,
        },
        explanation,
        score: [...scores.values()].filter(Boolean).length,
        answered: scores.size,
        total: items.length,
      };
    },
  };
}
