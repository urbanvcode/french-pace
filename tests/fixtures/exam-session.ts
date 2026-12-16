// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Exam sets for the session tests. Every part of an answer key carries the word SECRETKEY, so a
// reply can be searched for it without knowing which field might have leaked.
import type { PrismaClient } from "@prisma/client-frenchprep-v4";
import { blueprint, type Config, type Plan, type Unit } from "../../src/lib/competency-exam";
import { makeBlueprint, type ExamConfig, type ExamUnit } from "../../src/lib/reading-exam";

export const KEY_MARK = "SECRETKEY";
/** Field names that hold a key, a transcript or a hidden option. None may reach an unfinished session. */
export const KEY_FIELDS = [
  "answer",
  "correctOption",
  "evidence",
  "explanation",
  "distractors",
  "distractorNotes",
  "corrections",
  "correction",
  "practiceCorrections",
  "review",
  "graphCondition",
  "difficultyReason",
  "facts",
  "turns",
  "spokenPrompt",
];

/** The field names of a reply's question and unit data, at any depth, that hold a key. */
export function keyFieldsIn(value: unknown, path = "reply"): string[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => keyFieldsIn(item, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => [
    // An attempt's own conversation is the learner's, and an absent field in a reply is undefined.
    ...(KEY_FIELDS.includes(key) && item !== undefined && !(key === "turns" && path.endsWith(".state")) ? [`${path}.${key}`] : []),
    ...keyFieldsIn(item, `${path}.${key}`),
  ]);
}

const plan = (fields: Partial<Plan> & Pick<Plan, "id" | "type">): Plan => ({
  level: "B1",
  count: 0,
  prep: 0,
  seconds: 0,
  min: null,
  max: null,
  preview: 10,
  response: 15,
  presentation: "written",
  ...fields,
});

const listeningQuestion = (id: string, answer: number, spoken = false) => ({
  id,
  prompt: spoken ? `${KEY_MARK} spoken prompt ${id}` : `Question ${id}`,
  options: spoken ? [0, 1, 2, 3].map((n) => `${KEY_MARK} spoken option ${n}`) : ["Un", "Deux", "Trois", "Quatre"],
  answer,
  evidence: `${KEY_MARK} evidence ${id}`,
  explanation: `${KEY_MARK} explanation ${id}`,
  distractors: [0, 1, 2, 3].map((n) => `${KEY_MARK} distractor ${n}`),
  difficultyLevel: "B1" as const,
  difficultyReason: `${KEY_MARK} difficulty reason ${id}`,
});

const bareUnit = {
  documents: [],
  turns: [{ speaker: "a" as const, text: `${KEY_MARK} transcript` }],
  spokenPrompt: `${KEY_MARK} spoken`,
  visualOptions: [],
  questions: [],
  opening: "Bonjour",
  facts: [`${KEY_MARK} fact`],
};

/** Two audio tasks: u1 has a 10 s preview, 20 s audio and 15 s to answer; u2 goes straight to 30 s of audio. */
export function listeningUnits(): Unit[] {
  const audio = (duration: number) => ({
    url: "/api/exams/assets/x.mp3",
    duration,
    segments: [{ text: `${KEY_MARK} segment`, start: 0, end: 1 }],
  });
  return [
    {
      ...bareUnit,
      id: "u1",
      title: "Un",
      instructions: "Écoutez",
      plan: plan({ id: "u1", type: "dialogue", count: 2, preview: 10, response: 15 }),
      audio: audio(20),
      questions: [listeningQuestion("u1q1", 2), listeningQuestion("u1q2", 0)],
    },
    {
      ...bareUnit,
      id: "u2",
      title: "Deux",
      instructions: "Écoutez",
      plan: plan({ id: "u2", type: "spoken", count: 1, preview: 0, response: 10, presentation: "spoken" }),
      audio: audio(30),
      questions: [listeningQuestion("u2q1", 1, true)],
    },
  ];
}

export function expressionUnits(config: Config): Unit[] {
  return blueprint(config).map((p) => ({
    ...bareUnit,
    turns: [],
    spokenPrompt: "",
    id: p.id,
    title: p.type,
    instructions: "Consigne",
    plan: p,
  }));
}

export const competencyConfig = (fields: Partial<Config> & Pick<Config, "exam" | "skill">): Config => ({
  scope: "short",
  level: "B1",
  theme: "",
  instructions: "",
  ...fields,
});

export async function createCompetencySet(db: PrismaClient, config: Config, units: Unit[], durationSeconds?: number) {
  return db.practiceSession.create({
    data: {
      kind: "competency_exam_set",
      status: "completed",
      questionsJson: JSON.stringify(units),
      metaJson: JSON.stringify({ config, title: "Épreuve de test" }),
      questionCount: units.reduce((n, u) => n + u.questions.length, 0),
      durationSeconds,
    },
  });
}

export const readingConfig = (fields: Partial<ExamConfig> = {}): ExamConfig => ({
  exam: "tcf",
  scope: "short",
  focus: "everyday",
  level: "B1",
  theme: "",
  instructions: "",
  ...fields,
});

/** Units following the real plan for the config; every right answer is B. */
export function readingUnits(config: ExamConfig, { withLevels = true } = {}): ExamUnit[] {
  return makeBlueprint(config).map((p) => ({
    id: p.id,
    type: p.type,
    ...(withLevels ? { difficultyLevel: p.level as "B1" } : {}),
    documents: [
      { id: `${p.id}-a`, kind: "note" as const, title: "Note", body: "Texte", heading: "", rows: [] },
    ],
    charts: [],
    graphCondition: { maximumAt: `${KEY_MARK} max`, minimumAt: `${KEY_MARK} min`, range: 1 },
    questions: Array.from({ length: p.count }, (_, i) => ({
      id: `${p.id}q${i + 1}`,
      ...(withLevels ? { difficultyLevel: p.level as "B1" } : {}),
      difficultyReason: `${KEY_MARK} difficulty reason`,
      questionFrench: "Quelle réponse ?",
      options: { A: "Un", B: "Deux", C: "Trois", D: "Quatre" },
      correctOption: "B" as const,
      sourceIds: [`${p.id}-a`],
      targetSkill: "detail" as const,
      explanation: `${KEY_MARK} explanation`,
      distractorNotes: {
        A: `${KEY_MARK} a`,
        B: `${KEY_MARK} b`,
        C: `${KEY_MARK} c`,
        D: `${KEY_MARK} d`,
      },
      evidence: { sourceId: `${p.id}-a`, quote: `${KEY_MARK} quote`, reasoning: `${KEY_MARK} reasoning` },
    })),
  }));
}

export async function createReadingSet(db: PrismaClient, config: ExamConfig, units: ExamUnit[]) {
  const lesson = await db.lesson.create({
    data: { title: "Lecture de test", sourceType: "generated-reading-exam", rawText: "" },
  });
  await db.practiceSession.create({
    data: {
      kind: "reading_exam_set",
      reference: lesson.id,
      status: "completed",
      questionsJson: JSON.stringify(units),
      metaJson: JSON.stringify({ config }),
      questionCount: units.reduce((n, u) => n + u.questions.length, 0),
    },
  });
  return lesson.id;
}
