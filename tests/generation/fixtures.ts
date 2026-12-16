// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Recorded shapes of AI responses that have broken generation.
 * tests/generation-failures.test.ts runs them; no fixture reaches a provider. */
export const completeResponse = JSON.stringify({ title: "Une séance complète" });

export const brokenResponses = {
  /** The output limit cut the reply mid-string. */
  truncated: '{"title":"Une séance","questions":[{"id":"q1","question":"Que décide',
  empty: "",
  whitespace: " \n\t ",
} as const;

export const recoverableResponses = {
  markdownFence: `\`\`\`json\n${completeResponse}\n\`\`\``,
  proseWrapped: `Voici le JSON demandé :\n${completeResponse}\nBonne séance !`,
  fencedWithProse: `Voici la réponse :\n\`\`\`json\n${completeResponse}\n\`\`\`\nN’hésitez pas.`,
  /** Models sometimes close one object too many deep inside a long answer. */
  strayClosers: '{"title":"Une séance","questions":[{"id":"q1"}]},"level":"B1"}',
} as const;

const question = (index: number) => ({
  questionFrench: `Quelle information le texte donne-t-il sur le point ${index} ?`,
  questionEnglish: "",
  optionA: `Première lecture du point ${index}`,
  optionB: `Deuxième lecture du point ${index}`,
  optionC: `Troisième lecture du point ${index}`,
  optionD: `Quatrième lecture du point ${index}`,
  correctOption: "B",
  targetSkill: "detail",
  cefrLevel: "B1",
  explanation: "Le texte confirme cette lecture par une phrase précise.",
  evidence: "Une phrase précise du texte.",
  distractorNotes: {
    A: "Détail inversé.",
    B: "Correspond au texte.",
    C: "Interprétation trop large.",
    D: "Hors du passage.",
  },
});

const connector = {
  connector: "donc",
  category: "consequence",
  explanation: "Introduit une conséquence.",
  register: "courant",
};

const sentence = (index: number) => ({
  frenchText: `Phrase numéro ${index} de la source.`,
  englishText: `Sentence number ${index} of the source.`,
  startTimeMs: null,
  endTimeMs: null,
});

/** The single response /api/analyze must produce for a link lesson. */
export function linkAnalysis(overrides: Record<string, unknown> = {}) {
  return {
    cefrLevel: "B1",
    sentences: [sentence(1), sentence(2)],
    vocabularies: [],
    connectors: [connector],
    quizQuestions: [question(1), question(2), question(3)],
    ...overrides,
  };
}

export const analysisDefects = {
  /** The reported "L’analyse générée était incomplète": one row outside an enum. */
  badConnectorCategory: () =>
    linkAnalysis({
      connectors: [connector, { ...connector, connector: "alors", category: "temps" }],
    }),
  /** Two usable questions fall below the minimum, so the rest is discarded too. */
  tooFewQuestions: () =>
    linkAnalysis({ quizQuestions: [question(1), question(2)] }),
  /** Long captions can exceed the sentence limit. Not yet confirmed on real
   * captions; Chunk 1.3 checks this. */
  tooManySentences: () =>
    linkAnalysis({
      sentences: Array.from({ length: 600 }, (_, index) => sentence(index + 1)),
    }),
};

export const harmlessAnalysisVariation = () =>
  linkAnalysis({
    quizQuestions: [
      { ...question(1), targetSkill: "Main Idea" },
      { ...question(2), targetSkill: "something new" },
      { ...question(3), distractorNotes: undefined },
    ],
  });

const choice = (index: number, correctIndex = 1) => ({
  id: `q${index}`,
  question: `Que retient-on du passage au sujet du point ${index} ?`,
  practiceFormat: "choice",
  responseType: "choice",
  options: [
    `Première lecture du point ${index}`,
    `Deuxième lecture du point ${index}`,
    `Troisième lecture du point ${index}`,
    `Quatrième lecture du point ${index}`,
  ],
  correctIndex,
  explanation: "Le passage confirme cette lecture par une phrase précise.",
});

export function readingExercise(questions = [1, 2, 3, 4, 5, 6].map((index) => choice(index))) {
  return {
    format: "reading",
    title: "Une rue qui change",
    instructions: "Lisez le texte, puis répondez aux questions.",
    passages: [
      {
        title: "Texte — La rue du marché",
        text: "La rue du marché a changé en quelques mois. Les voitures ont laissé la place aux vélos, et plusieurs commerçants ont d’abord craint de perdre leurs clients. Pourtant, la boulangerie du coin a vu sa fréquentation augmenter dès le printemps. Le maire annonce maintenant un bilan public pour décider si cette expérience sera prolongée l’an prochain.",
        englishTranslation: "Market street changed within a few months, and the mayor now announces a public review.",
      },
    ],
    questions,
    hints: [],
  };
}

export const criticalDefects = {
  answerKeyOutOfRange: () =>
    readingExercise([choice(1, 7), ...[2, 3, 4, 5, 6].map((index) => choice(index))]),
  missingAnswerKey: () => {
    const { correctIndex: _removed, ...withoutKey } = choice(1);
    return readingExercise([
      withoutKey as ReturnType<typeof choice>,
      ...[2, 3, 4, 5, 6].map((index) => choice(index)),
    ]);
  },
};

export const duplicateOptionsQuestion = {
  ...choice(1),
  options: ["Le vélo", "le vélo !", "La voiture", "Le train"],
};
