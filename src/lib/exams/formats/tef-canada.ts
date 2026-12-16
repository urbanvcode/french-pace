// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Check, CefrBand, CefrTable, ExamFormat, NclcTable } from "./types";

const format: Check = { status: "confirmed", sources: ["cci-tef-canada"] };
const readingParts: Check = {
  status: "confirmed",
  sources: ["cci-tef-samples-reading"],
};
const listeningParts: Check = {
  status: "confirmed",
  sources: ["cci-tef-samples-listening"],
};
const listeningSplit: Check = {
  status: "unconfirmed",
  sources: ["cci-tef-samples-listening"],
  question: "tef-listening-split",
};
const writing: Check = {
  status: "confirmed",
  sources: ["cci-tef-canada", "cci-tef-samples-writing"],
};
const speaking: Check = {
  status: "confirmed",
  sources: ["cci-tef-canada", "cci-tef-samples-speaking"],
};

export const tefCanadaFormat: ExamFormat = {
  exam: "tef",
  product: "TEF Canada",
  version: "tef-canada-2026-11",
  checkedOn: "2026-11-07",
  check: format,
  statedTotalMinutes: null,
  scoreTables: "tef-2023-12-11",
  scoreMaximum: { reading: 699, listening: 699, writing: 699, speaking: 699 },
  listening: {
    kind: "comprehension",
    questionCount: 40,
    durationSeconds: 2400,
    choicesPerQuestion: 4,
    audioPlays: 1,
    check: {
      status: "confirmed",
      sources: ["cci-tef-canada", "cci-tef-samples-listening"],
    },
    parts: [
      {
        type: "picture_dialogue",
        label: "Conversations avec dessins",
        firstQuestion: 1,
        lastQuestion: 4,
        questionsPerUnit: 1,
        previewSeconds: 5,
        responseSeconds: 10,
        presentation: "visual",
        check: listeningParts,
      },
      {
        type: "announcement",
        label: "Annonces publiques et messages sur répondeur",
        firstQuestion: 5,
        lastQuestion: 12,
        questionsPerUnit: 1,
        previewSeconds: 10,
        responseSeconds: 10,
        presentation: "written",
        check: listeningSplit,
      },
      {
        type: "street_interview",
        label: "Micros-trottoirs",
        firstQuestion: 13,
        lastQuestion: 20,
        questionsPerUnit: 1,
        previewSeconds: 5,
        responseSeconds: 15,
        presentation: "written",
        check: listeningSplit,
      },
      {
        type: "reportage",
        label: "Chroniques radio, interviews et reportages",
        firstQuestion: 21,
        lastQuestion: 30,
        questionsPerUnit: 2,
        previewSeconds: 20,
        responseSeconds: 30,
        presentation: "written",
        check: {
          status: "conflict",
          sources: ["cci-tef-samples-listening"],
          question: "tef-listening-21-30",
        },
      },
      {
        type: "miscellaneous",
        label: "Documents audio divers",
        firstQuestion: 31,
        lastQuestion: 40,
        questionsPerUnit: 1,
        previewSeconds: 10,
        responseSeconds: 15,
        presentation: "written",
        check: listeningParts,
      },
    ],
  },
  reading: {
    kind: "comprehension",
    questionCount: 40,
    durationSeconds: 3600,
    choicesPerQuestion: 4,
    check: {
      status: "confirmed",
      sources: ["cci-tef-canada", "cci-tef-samples-reading"],
    },
    parts: [
      {
        type: "everyday",
        label: "Documents de la vie quotidienne",
        firstQuestion: 1,
        lastQuestion: 7,
        questionsPerUnit: 1,
        check: readingParts,
      },
      {
        type: "sentence_cloze",
        label: "Phrases lacunaires",
        firstQuestion: 8,
        lastQuestion: 13,
        questionsPerUnit: 1,
        check: readingParts,
      },
      {
        type: "text_cloze",
        label: "Textes lacunaires",
        firstQuestion: 14,
        lastQuestion: 17,
        questionsPerUnit: 2,
        check: readingParts,
      },
      {
        type: "comparison",
        label: "Lecture rapide de textes",
        firstQuestion: 18,
        lastQuestion: 21,
        questionsPerUnit: 1,
        check: readingParts,
      },
      {
        type: "graph",
        label: "Lecture de graphiques",
        firstQuestion: 22,
        lastQuestion: 22,
        questionsPerUnit: 1,
        check: readingParts,
      },
      {
        type: "professional",
        label: "Documents administratifs et professionnels",
        firstQuestion: 23,
        lastQuestion: 32,
        questionsPerUnit: 2,
        check: readingParts,
      },
      {
        type: "press",
        label: "Articles de presse",
        firstQuestion: 33,
        lastQuestion: 40,
        questionsPerUnit: 2,
        check: readingParts,
      },
    ],
  },
  writing: {
    kind: "expression",
    durationSeconds: 3600,
    check: writing,
    tasks: [
      {
        id: "sectionA",
        label: "Section A",
        taskType: "Écrire la suite d'un article de presse (fait divers)",
        seconds: 1500,
        prepSeconds: 0,
        minWords: 80,
        maxWords: null,
        documents: 1,
        check: writing,
      },
      {
        id: "sectionB",
        label: "Section B",
        taskType:
          "Exprimer son point de vue sur une affirmation de journal et le justifier",
        seconds: 2100,
        prepSeconds: 0,
        minWords: 200,
        maxWords: null,
        documents: 1,
        check: writing,
      },
    ],
  },
  speaking: {
    kind: "expression",
    durationSeconds: 900,
    check: speaking,
    tasks: [
      {
        id: "sectionA",
        label: "Section A",
        taskType: "Obtenir des renseignements sur une annonce",
        seconds: 300,
        prepSeconds: 0,
        minWords: null,
        maxWords: null,
        documents: 1,
        check: speaking,
      },
      {
        id: "sectionB",
        label: "Section B",
        taskType: "Présenter une annonce à un ami et le convaincre",
        seconds: 600,
        prepSeconds: 0,
        minWords: null,
        maxWords: null,
        documents: 1,
        check: speaking,
      },
    ],
  },
  listeningShortSeries: {
    questionCount: 12,
    durationSeconds: 900,
    check: { status: "app-choice", sources: [] },
  },
};

// IRCC prints 4 to 10 with a 546-699 top row. Le français des affaires continues to 11 and 12 with
// the same lower bounds, and states the certificate runs to NCLC 12.
export const tefNclcTable: NclcTable = {
  id: "tef-nclc-2023-12-11",
  exam: "tef",
  appliesFrom: "2023-12-11",
  appliesTo: null,
  firstLevel: 4,
  topLevelIsOpen: false,
  lowerBounds: {
    reading: [306, 352, 393, 434, 462, 503, 546, 573, 615],
    listening: [306, 352, 393, 434, 462, 503, 546, 573, 615],
    writing: [268, 330, 379, 428, 472, 512, 558, 577, 619],
    speaking: [328, 387, 422, 456, 494, 518, 556, 592, 642],
  },
  check: {
    status: "confirmed",
    sources: [
      "cci-tef-nclc",
      "cci-tef-results",
      "ircc-language-test",
      "ircc-pgwp-language",
    ],
  },
};

// Kept for reading old certificates: same bounds for all four tests.
const tef2019Bounds = [300, 350, 400, 450, 500, 533, 566] as const;
export const tefNclcTable2019: NclcTable = {
  id: "tef-nclc-2019-10-01",
  exam: "tef",
  appliesFrom: "2019-10-01",
  appliesTo: "2023-12-10",
  firstLevel: 4,
  topLevelIsOpen: false,
  lowerBounds: {
    reading: tef2019Bounds,
    listening: tef2019Bounds,
    writing: tef2019Bounds,
    speaking: tef2019Bounds,
  },
  check: {
    status: "confirmed",
    sources: ["cci-tef-nclc", "ircc-language-test", "ircc-pgwp-language"],
  },
};

const bands: readonly CefrBand[] = (
  [
    ["A1", 100],
    ["A2", 200],
    ["B1", 300],
    ["B2", 400],
    ["C1", 500],
    ["C2", 600],
  ] as const
).map(([level, from]) => ({
  level,
  from,
  check: { status: "confirmed", sources: ["cci-tef-cecr", "cci-tef-results"] },
}));

export const tefCefrTable: CefrTable = {
  id: "tef-cefr-2024-09",
  exam: "tef",
  bands: { reading: bands, listening: bands, writing: bands, speaking: bands },
};
