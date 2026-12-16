// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.2: recurring writing mistakes reach Analyser and Mes tendances, fed the way the other skills are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import {
  countVerdicts,
  type AnswerAnalysis,
} from "../src/lib/quiz/answer-analysis";
import {
  RECURRING_ATTEMPTS,
  buildPatterns,
  isWritingTarget,
  targetRate,
} from "../src/lib/quiz/patterns";
import {
  writingQuestions,
  writingTarget,
} from "../src/lib/quiz/writing-analysis";
import {
  loadAnswerAnalysis,
  AnalysisUnavailable,
} from "../src/lib/server/answer-analysis";
import { loadPatterns } from "../src/lib/server/answer-patterns";
import { judgementVersion } from "../src/lib/writing/judgement";

const text =
  "Hier je suis aller au marché. Les pommes était belles. Je t’écris donc il pleuvait.";
const at = (part: string) => ({
  start: text.indexOf(part),
  end: text.indexOf(part) + part.length,
});
const corrections = [
  {
    original: "suis aller",
    corrected: "suis allé",
    explanation: "Après être, le participe.",
    kind: "error",
    category: "tense",
    span: at("suis aller"),
  },
  {
    original: "était",
    corrected: "étaient",
    explanation: "Le verbe s’accorde avec « les pommes ».",
    kind: "error",
    category: "agreement",
    span: at("était"),
  },
  {
    original: "Je t’écris",
    corrected: "Je vous écris",
    explanation: "Plus poli.",
    kind: "suggestion",
    category: "register",
    span: at("Je t’écris"),
  },
  {
    original: "donc il pleuvait",
    corrected: "alors qu’il pleuvait",
    explanation: "Pas une conséquence.",
    kind: "error",
    span: at("donc il pleuvait"),
  },
];

test("each categorised error is a wrong question; suggestions and uncategorised (old) corrections stay out", () => {
  const questions = writingQuestions(corrections, text);
  assert.deepEqual(
    questions.map((q) => q.target?.id),
    ["writing:tense", "writing:agreement"],
  );
  assert.ok(questions.every((q) => q.verdict === "incorrect"));
  assert.deepEqual(
    questions.map((q) => q.number),
    [1, 2],
  );
  const [first, second] = questions;
  assert.equal(first.sourceText, "Hier je suis aller au marché.");
  assert.equal(
    first.sourceText!.slice(first.errorRange!.start, first.errorRange!.end),
    "suis aller",
  );
  assert.equal(second.sourceText, "Les pommes était belles.");
  assert.deepEqual(first.body, {
    kind: "sentence",
    yours: "suis aller",
    expected: "suis allé",
    others: [],
    compared: true,
  });
  assert.equal(first.target?.label, "Temps et conjugaison");
});

test("a span that no longer matches the text shows the fix without a highlight", () => {
  const [question] = writingQuestions(
    [{ ...corrections[0], span: { start: 0, end: 4 } }],
    text,
  );
  assert.equal(question.sourceText, null);
  assert.equal(question.errorRange, null);
});

const writingAttempt = (
  id: string,
  finishedAt: string,
  categories: string[],
): AnswerAnalysis => {
  const questions = writingQuestions(
    categories.map((category) => ({
      original: "x",
      corrected: "y",
      explanation: "Règle.",
      kind: "error",
      category,
    })),
    "x",
  );
  return {
    source: "writing",
    id,
    title: id,
    formatLabel: "Expression écrite",
    finishedAt,
    documents: [],
    questions,
    counts: countVerdicts(questions),
  };
};

test("recurring writing: the same category in 2 texts, as a share of all texts written", () => {
  const analyses = [
    writingAttempt("t1", "2026-11-01T10:00:00Z", [
      "agreement",
      "agreement",
      "tense",
    ]),
    writingAttempt("t2", "2026-11-02T10:00:00Z", ["agreement"]),
    writingAttempt("t3", "2026-11-03T10:00:00Z", ["accent"]),
  ];
  const patterns = buildPatterns(analyses, { writingTexts: 5 });
  const agreement = patterns.targets.find(
    (t) => t.id === writingTarget("agreement").id,
  )!;
  assert.equal(agreement.missedAttempts, 2);
  assert.equal(
    agreement.attempts,
    5,
    "every text written counts, not only those with the mistake",
  );
  assert.equal(targetRate(agreement), 2 / 5);
  assert.ok(RECURRING_ATTEMPTS === 2);
  assert.deepEqual(
    patterns.recurring.map((t) => t.id),
    ["writing:agreement"],
  );
  assert.equal(patterns.writingFaults, 5);
  assert.equal(
    patterns.scored,
    0,
    "writing mistakes don't count as wrong answers in the totals",
  );
  assert.ok(isWritingTarget(agreement));
  // Found in 2 of 10 texts is under the 30% rate: not recurring.
  assert.deepEqual(buildPatterns(analyses, { writingTexts: 10 }).recurring, []);
});

async function submission(feedback: object, userText = text, at = new Date()) {
  return db.writingSubmission.create({
    data: {
      prompt: {
        create: {
          promptType: "tcf_task1",
          title: "Une invitation",
          instructions: "Invitez un ami.",
          examType: "tcf",
        },
      },
      userText,
      wordCount: 16,
      estimatedCefr: "A2",
      estimatedNclc: 4,
      scoreGrammar: 40,
      scoreVocabulary: 50,
      scoreCoherence: 50,
      feedbackJson: JSON.stringify(feedback),
      submittedAt: at,
    },
  });
}

test("Analyser opens a judged writing result; an old result without categories has nothing to analyse", async () => {
  const judged = await submission({
    judgementVersion,
    judgement: { judgementVersion },
    corrections,
  });
  const analysis = await loadAnswerAnalysis("writing", judged.id);
  assert.equal(analysis.source, "writing");
  assert.equal(analysis.formatLabel, "Expression écrite");
  assert.equal(analysis.questions.length, 2);
  const old = await submission({
    corrections: corrections.map(({ category: _c, span: _s, ...rest }) => rest),
  });
  await assert.rejects(
    loadAnswerAnalysis("writing", old.id),
    (error) =>
      error instanceof AnalysisUnavailable && error.code === "no_questions",
  );
  await assert.rejects(
    loadAnswerAnalysis("writing", randomUUID()),
    (error) =>
      error instanceof AnalysisUnavailable && error.code === "not_found",
  );
});

test("Mes tendances counts judged texts once each, and leaves old results out", async () => {
  const now = new Date("2030-01-10T12:00:00Z");
  const marker = `Texte ${randomUUID()}.`;
  const fresh = (category: string, extra = "") => [
    {
      original: marker,
      corrected: marker.toUpperCase(),
      explanation: "Règle.",
      kind: "error",
      category,
      span: { start: 0, end: marker.length },
    },
    ...(extra
      ? [
          {
            original: "x",
            corrected: "y",
            explanation: "Règle.",
            kind: "error",
            category: extra,
          },
        ]
      : []),
  ];
  await submission(
    { judgementVersion, corrections: fresh("elision") },
    marker,
    new Date("2030-01-05T10:00:00Z"),
  );
  // The same text marked again: counts once.
  await submission(
    { judgementVersion, corrections: fresh("elision") },
    marker,
    new Date("2030-01-06T10:00:00Z"),
  );
  await submission(
    { judgementVersion, corrections: fresh("elision") },
    `${marker} Autre texte.`,
    new Date("2030-01-07T10:00:00Z"),
  );
  await submission(
    {
      corrections: [
        {
          original: marker,
          corrected: "z",
          explanation: "Ancien.",
          kind: "error",
        },
      ],
    },
    `${marker} Ancien.`,
    new Date("2030-01-08T10:00:00Z"),
  );
  const patterns = await loadPatterns({ days: 7, now });
  const elision = patterns.targets.find((t) => t.id === "writing:elision")!;
  assert.equal(elision.missedAttempts, 2);
  assert.equal(elision.attempts, 2);
  assert.ok(patterns.recurring.some((t) => t.id === "writing:elision"));
  assert.ok(
    patterns.formats.some(
      (f) => f.label === "Expression écrite" && f.count === 2,
    ),
  );
});

test("a written exam opens in Analyser with each task's mistakes in its section", async () => {
  const set = await db.practiceSession.create({
    data: {
      kind: "competency_exam_set",
      questionsJson: JSON.stringify([{ id: "u1" }, { id: "u2" }]),
      metaJson: JSON.stringify({ config: { exam: "tcf", skill: "writing" } }),
    },
  });
  const row = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      status: "completed",
      reference: set.id,
      questionsJson: "[]",
      completedAt: new Date(),
      metaJson: JSON.stringify({
        drafts: { u1: text, u2: "Rien à corriger ici." },
        result: { score: 0, total: 2 },
        evaluation: {
          audioAssessed: false,
          tasks: [
            { id: "u1", cefr: "A2", criteria: [], summary: "", corrections },
            {
              id: "u2",
              cefr: "B1",
              criteria: [],
              summary: "",
              corrections: [],
            },
          ],
        },
      }),
    },
  });
  const analysis = await loadAnswerAnalysis("competency_exam", row.id);
  assert.equal(analysis.title, "Examen d’expression écrite");
  assert.deepEqual(
    analysis.questions.map((q) => q.section),
    ["Tâche 1", "Tâche 1"],
  );
  // An oral or an old written exam still has nothing to analyse here.
  const oldRow = await db.practiceSession.create({
    data: {
      ...row,
      id: undefined,
      metaJson: JSON.stringify({
        drafts: {},
        result: { score: 0 },
        evaluation: { tasks: [{ id: "u1", criteria: [], summary: "" }] },
      }),
    } as never,
  });
  await assert.rejects(
    loadAnswerAnalysis("competency_exam", oldRow.id),
    (error) => error instanceof AnalysisUnavailable,
  );
});
