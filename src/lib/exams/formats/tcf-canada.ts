import type { Check, CefrBand, CefrTable, ExamFormat, NclcTable } from "./types";

const format: Check = { status: "confirmed", sources: ["fei-tcf-canada"] };
const listeningSplit: Check = {
  status: "unconfirmed",
  sources: ["fei-tcf-canada", "fei-tcf-examples"],
  question: "tcf-listening-split",
};
const readingSplit: Check = {
  status: "unconfirmed",
  sources: ["fei-tcf-canada"],
  question: "tcf-reading-split",
};
const nclc: Check = {
  status: "confirmed",
  sources: ["ircc-language-test", "ircc-pgwp-language", "ircc-express-entry"],
};

export const tcfCanadaFormat: ExamFormat = {
  exam: "tcf",
  product: "TCF Canada",
  version: "tcf-canada-2026-11",
  checkedOn: "2026-11-07",
  check: format,
  statedTotalMinutes: 167,
  scoreTables: "tcf-2026-11",
  scoreMaximum: { reading: 699, listening: 699, writing: 20, speaking: 20 },
  listening: {
    kind: "comprehension",
    questionCount: 39,
    durationSeconds: 2100,
    choicesPerQuestion: 4,
    audioPlays: 1,
    check: format,
    parts: [
      {
        type: "spoken_propositions",
        label: "Quatre propositions orales pour une image",
        firstQuestion: 1,
        lastQuestion: 4,
        questionsPerUnit: 1,
        previewSeconds: 5,
        responseSeconds: 10,
        presentation: "visual",
        check: listeningSplit,
      },
      {
        type: "spoken_responses",
        label: "Question et réponses orales",
        firstQuestion: 5,
        lastQuestion: 10,
        questionsPerUnit: 1,
        previewSeconds: 0,
        responseSeconds: 15,
        presentation: "spoken",
        check: listeningSplit,
      },
      {
        type: "conversation",
        label: "Conversations, réponses écrites",
        firstQuestion: 11,
        lastQuestion: 20,
        questionsPerUnit: 1,
        previewSeconds: 10,
        responseSeconds: 15,
        presentation: "written",
        check: listeningSplit,
      },
      {
        type: "reportage",
        label: "Exposés et reportages, réponses écrites",
        firstQuestion: 21,
        lastQuestion: 39,
        questionsPerUnit: 1,
        previewSeconds: 10,
        responseSeconds: 15,
        presentation: "written",
        check: listeningSplit,
      },
    ],
  },
  reading: {
    kind: "comprehension",
    questionCount: 39,
    durationSeconds: 3600,
    choicesPerQuestion: 4,
    check: format,
    parts: [
      {
        type: "everyday",
        label: "Documents du quotidien",
        firstQuestion: 1,
        lastQuestion: 10,
        questionsPerUnit: 1,
        check: readingSplit,
      },
      {
        type: "professional",
        label: "Documents administratifs et professionnels",
        firstQuestion: 11,
        lastQuestion: 22,
        questionsPerUnit: 1,
        check: readingSplit,
      },
      {
        type: "press",
        label: "Articles de presse",
        firstQuestion: 23,
        lastQuestion: 39,
        questionsPerUnit: 1,
        check: readingSplit,
      },
    ],
  },
  writing: {
    kind: "expression",
    durationSeconds: 3600,
    check: format,
    tasks: [
      {
        id: "task1",
        label: "Tâche 1",
        taskType:
          "Message à un ou plusieurs destinataires : décrire, raconter, expliquer",
        seconds: 0,
        prepSeconds: 0,
        minWords: 60,
        maxWords: 120,
        documents: 0,
        check: format,
      },
      {
        id: "task2",
        label: "Tâche 2",
        taskType:
          "Article, courrier ou note : compte rendu ou récit, avec commentaires ou arguments",
        seconds: 0,
        prepSeconds: 0,
        minWords: 120,
        maxWords: 150,
        documents: 0,
        check: format,
      },
      {
        id: "task3",
        label: "Tâche 3",
        taskType: "Comparer deux points de vue donnés et donner son avis",
        seconds: 0,
        prepSeconds: 0,
        minWords: 120,
        maxWords: 180,
        documents: 2,
        check: format,
      },
    ],
  },
  speaking: {
    kind: "expression",
    durationSeconds: 720,
    check: format,
    tasks: [
      {
        id: "task1",
        label: "Tâche 1",
        taskType: "Entretien dirigé, sans préparation",
        seconds: 120,
        prepSeconds: 0,
        minWords: null,
        maxWords: null,
        documents: 0,
        check: format,
      },
      {
        id: "task2",
        label: "Tâche 2",
        taskType: "Interaction pour obtenir des informations, avec préparation",
        seconds: 210,
        prepSeconds: 120,
        minWords: null,
        maxWords: null,
        documents: 0,
        check: format,
      },
      {
        id: "task3",
        label: "Tâche 3",
        taskType: "Expression d'un point de vue, sans préparation",
        seconds: 270,
        prepSeconds: 0,
        minWords: null,
        maxWords: null,
        documents: 0,
        check: format,
      },
    ],
  },
  listeningShortSeries: {
    questionCount: 12,
    durationSeconds: 900,
    check: { status: "app-choice", sources: [] },
  },
};

// The official TCF table groups 10 and higher: IRCC stops at 10, with "10 and above" on Express Entry.
export const tcfNclcTable: NclcTable = {
  id: "tcf-nclc-2026-11",
  exam: "tcf",
  appliesFrom: null,
  appliesTo: null,
  firstLevel: 4,
  topLevelIsOpen: true,
  lowerBounds: {
    reading: [342, 375, 406, 453, 499, 524, 549],
    listening: [331, 369, 398, 458, 503, 523, 549],
    writing: [4, 6, 7, 10, 12, 14, 16],
    speaking: [4, 6, 7, 10, 12, 14, 16],
  },
  check: nclc,
};

const comprehensionBands: readonly CefrBand[] = [
  {
    level: "A1",
    from: 100,
    check: {
      status: "conflict",
      sources: ["fei-tcf-evaluation", "francecompetences-rs6460"],
      question: "tcf-comprehension-a1-floor",
    },
  },
  ...(
    [
      ["A2", 200],
      ["B1", 300],
      ["B2", 400],
      ["C1", 500],
      ["C2", 600],
    ] as const
  ).map(
    ([level, from]): CefrBand => ({
      level,
      from,
      check: {
        status: "unconfirmed",
        sources: ["francecompetences-rs6460", "fei-tcf-results"],
        question: "tcf-level-grid",
      },
    }),
  ),
];

const lowBands: Check = {
  status: "conflict",
  sources: ["francecompetences-rs6460", "francecompetences-rs6643"],
  question: "tcf-expression-low-bands",
};
const upperBands: Check = {
  status: "unconfirmed",
  sources: ["francecompetences-rs6460", "fei-tcf-results"],
  question: "tcf-level-grid",
};
const expressionBands: readonly CefrBand[] = [
  { level: "A1", from: 1, check: lowBands },
  { level: "A2", from: 4, check: lowBands },
  { level: "B1", from: 6, check: upperBands },
  { level: "B2", from: 10, check: upperBands },
  { level: "C1", from: 14, check: upperBands },
  { level: "C2", from: 18, check: upperBands },
];

export const tcfCefrTable: CefrTable = {
  id: "tcf-cefr-2026-11",
  exam: "tcf",
  bands: {
    reading: comprehensionBands,
    listening: comprehensionBands,
    writing: expressionBands,
    speaking: expressionBands,
  },
};
