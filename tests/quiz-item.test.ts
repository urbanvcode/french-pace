// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grammarQuestionSchema } from "../src/lib/generated-content";
import type { GeneratedUnit } from "../src/lib/competency-exam";
import type { ExamUnit } from "../src/lib/reading-exam";
import {
  activityExerciseSchema,
  type ActivityExercise,
} from "../src/lib/schedule/activity-content";
import { listeningExerciseSchema } from "../src/lib/schedule/listening-content";
import {
  exerciseToQuizItems,
  fromActivityQuestion,
  quizItemsToExercise,
  toExerciseQuestion,
  type ActivityQuestion,
} from "../src/lib/quiz/activity-adapter";
import {
  fromCompetencyUnit,
  fromQuizQuestionRow,
  fromReadingExamUnit,
  toCompetencyQuestion,
  toQuizQuestionRow,
  toReadingExamQuestion,
} from "../src/lib/quiz/exam-adapter";
import { clickQuizItemKinds, quizItemSchema, type QuizItem } from "../src/lib/quiz/schema";

// Real rows copied from the study database, unchanged; see `_about` in the file.
const samples = JSON.parse(readFileSync("tests/fixtures/quiz-stored-samples.json", "utf8")) as {
  activityQuestions: { shape: string; origin: string; question: ActivityQuestion }[];
  activityExercises: Exclude<ActivityExercise, { format: "writing" | "speaking" | "atelier" }>[];
  readingExamUnits: ExamUnit[];
  competencyUnits: GeneratedUnit[];
  quizQuestionRows: Parameters<typeof fromQuizQuestionRow>[0][];
};
// The repo's own seed of real-shaped grammar lessons and exercise sets.
const seed = JSON.parse(readFileSync("tests/fixtures/browser-seed.json", "utf8")) as {
  GrammarExerciseSet: { questionsJson: string }[];
  GrammarLesson: { lessonJson: string }[];
};
const seedQuestions: ActivityQuestion[] = [
  ...seed.GrammarExerciseSet.flatMap((set) => JSON.parse(set.questionsJson)),
  ...seed.GrammarLesson.flatMap((lesson) => JSON.parse(lesson.lessonJson).questions ?? []),
];
const stored = samples.activityQuestions.map((sample) => sample.question);
const listeningQuestionSchema = listeningExerciseSchema.shape.questions.element;
const withoutSource = (item: QuizItem) => {
  const { source: _source, ...model } = item;
  return model as QuizItem;
};
const listeningShell = samples.activityExercises.find((exercise) => exercise.format === "listening")!;
const interactiveShell = { format: "interactive" as const, title: "Exercice converti", instructions: "Répondez aux questions.", hints: [] };

test("samples cover every stored question shape and every QuizItem kind", () => {
  const kinds = new Set(stored.map((question) => fromActivityQuestion(question).kind));
  assert.deepEqual([...kinds].sort(), [...clickQuizItemKinds, "legacyTyped"].sort());
  assert.deepEqual(
    samples.activityExercises.map((exercise) => exercise.format),
    ["interactive", "reading", "listening"],
  );
});

for (const { shape, origin, question } of samples.activityQuestions) {
  test(`stored question comes back unchanged: ${shape} [${origin}]`, () => {
    // These are real rows that today's schema accepts, not just any JSON.
    assert.ok((question.evidence ? listeningQuestionSchema : grammarQuestionSchema).safeParse(question).success);
    const before = structuredClone(question);
    const item = fromActivityQuestion(question);
    assert.equal(quizItemSchema.safeParse(item).success, true);
    assert.equal(item.kind, shape.split("|")[0]);
    assert.deepEqual(toExerciseQuestion(item), question);
    assert.deepEqual(question, before, "the adapter must not change its input");
  });
}

test("every seeded grammar question comes back unchanged", () => {
  assert.ok(seedQuestions.length > 30);
  for (const question of seedQuestions)
    assert.deepEqual(toExerciseQuestion(fromActivityQuestion(question)), question);
});

test("feedback rules move into perOption (made-up rules: no stored question has any)", () => {
  const choice = stored.find((q) => q.responseType === "choice" && !q.evidence)!;
  const rules = [
    { answer: choice.options[0], explanation: "Raison.", explanationEnglish: "Reason." },
    { answer: "réponse tapée", explanation: "Sans traduction." },
  ] as ActivityQuestion["feedbackRules"];
  const question = { ...choice, feedbackRules: rules };
  const item = fromActivityQuestion(question);
  assert.deepEqual(item.rationale.perOption, [
    { answer: choice.options[0], why: "Raison.", whyEnglish: "Reason." },
    { answer: "réponse tapée", why: "Sans traduction." },
  ]);
  assert.equal(item.source?.fields.feedbackRules, undefined);
  assert.deepEqual(toExerciseQuestion(item), question);
  const empty = { ...choice, feedbackRules: [] };
  assert.deepEqual(toExerciseQuestion(fromActivityQuestion(empty)), empty);
});

test("the model alone carries the question: no answer depends on the kept stored fields", () => {
  const answerKeys: Record<string, string[]> = {
    choice: ["options", "correctIndex"],
    match: ["pairs"],
    gapText: ["turns", "gaps"],
    build: ["tokens", "expectedAnswer"],
    repeat: ["audioText"],
    order: ["task"],
    classify: ["task"],
  };
  const shared = ["id", "question", "explanation", "evidence", "evidenceTurnIndex", "feedbackRules"];
  for (const question of stored) {
    const item = fromActivityQuestion(question);
    if (item.kind === "legacyTyped") continue;
    for (const key of [...answerKeys[item.kind], ...shared])
      assert.equal(item.source?.fields[key], undefined, `${item.kind} keeps ${key} outside the model`);
    const model = withoutSource(item);
    const output = toExerciseQuestion(model);
    const parsed = (question.evidence ? listeningQuestionSchema : grammarQuestionSchema).parse(output);
    assert.deepEqual(withoutSource(fromActivityQuestion(parsed as ActivityQuestion)), model);
  }
});

test("sorting tasks are click items with their evidence, and a new one reads as a task", () => {
  const order = fromActivityQuestion(stored.find((q) => q.task?.kind === "chronology")!);
  const classify = fromActivityQuestion(stored.find((q) => q.task?.kind === "classification")!);
  assert.equal(order.kind, "order");
  assert.equal(classify.kind, "classify");
  if (order.kind !== "order") return;
  assert.ok(order.rationale.evidence.some((entry) => entry.itemId === order.items[0].id));
  assert.deepEqual([...order.correctOrder].sort(), order.items.map((entry) => entry.id).sort());
  const fresh = toExerciseQuestion(withoutSource(order));
  assert.equal(fresh.task?.kind, "chronology");
  assert.ok(fresh.expectedAnswer?.includes(" → "));
});

test("old typed questions become display-only legacy items, and a new one cannot exist", () => {
  const typed = stored.filter((q) => (q.responseType === "text" && !q.task) || q.responseType === "listening_gaps");
  assert.ok(typed.length >= 6);
  for (const question of typed) {
    const item = fromActivityQuestion(question);
    assert.equal(item.kind, "legacyTyped");
    assert.deepEqual(toExerciseQuestion(item), question);
  }
  const item = fromActivityQuestion(typed[0]);
  assert.equal(quizItemSchema.safeParse(withoutSource(item)).success, false);
  assert.ok(!(clickQuizItemKinds as readonly string[]).includes("legacyTyped"));
  assert.equal(quizItemSchema.safeParse({ ...fromActivityQuestion(stored[0]), v: 2 }).success, false);
});

test("a stored exercise goes to QuizItems and back through activityExerciseSchema", () => {
  for (const exercise of samples.activityExercises) {
    const items = exerciseToQuizItems(exercise);
    assert.equal(items.length, (exercise as { questions: unknown[] }).questions.length);
    assert.deepEqual(quizItemsToExercise(exercise, items), activityExerciseSchema.parse(exercise));
  }
});

test("reading exam units come back unchanged and become valid exercise questions", () => {
  assert.ok(samples.readingExamUnits.length >= 3);
  const items = samples.readingExamUnits.flatMap((unit) => {
    const converted = fromReadingExamUnit(unit);
    assert.deepEqual(converted.map(toReadingExamQuestion), unit.questions);
    assert.equal(converted[0].source?.unitId, unit.id);
    return converted;
  });
  const exercise = quizItemsToExercise(interactiveShell, items);
  assert.equal(exercise.format, "interactive");
  if (exercise.format !== "interactive") return;
  exercise.questions.forEach((question, index) => {
    const again = fromActivityQuestion(question);
    const item = items[index];
    assert.equal(again.kind, "choice");
    assert.equal(question.responseType, "choice");
    assert.deepEqual(question.options, item.options);
    assert.equal(question.correctIndex, item.correctIndex);
    assert.equal(question.explanation, item.rationale.whyCorrect);
    assert.deepEqual(
      again.rationale.perOption.map(({ answer, why }) => ({ answer, why })),
      item.rationale.perOption,
    );
    // Since 5.3 reading and interactive questions keep their evidence quote.
    assert.deepEqual(again.rationale.evidence, item.rationale.evidence.slice(0, 1).map(({ quote, turnIndex: _turn }) => ({ quote })));
  });
});

test("competency units come back unchanged, and a listening exercise keeps their evidence", () => {
  assert.deepEqual(fromCompetencyUnit(samples.competencyUnits.at(-1)!), []);
  const items = samples.competencyUnits.flatMap((unit) => {
    const converted = fromCompetencyUnit(unit);
    assert.deepEqual(converted.map(toCompetencyQuestion), unit.questions);
    return converted;
  });
  assert.ok(items.length >= 4);
  const exercise = quizItemsToExercise(listeningShell, items);
  assert.equal(exercise.format, "listening");
  if (exercise.format !== "listening") return;
  exercise.questions.forEach((question, index) =>
    assert.equal(question.evidence, items[index].rationale.evidence[0].quote),
  );
});

test("QuizQuestion rows come back unchanged and become valid exercise questions", () => {
  assert.equal(samples.quizQuestionRows.length, 5);
  const items = samples.quizQuestionRows.map((row) => {
    const item = fromQuizQuestionRow(row);
    assert.deepEqual(toQuizQuestionRow(item), row);
    assert.equal(item.options[item.correctIndex], (row as never as Record<string, string>)[`option${row.correctOption}`]);
    assert.equal(item.rationale.perOption.length, 4);
    return item;
  });
  assert.equal(quizItemsToExercise(interactiveShell, items).format, "interactive");
});

test("a QuizQuestion note in plain text stays intact (made-up row: stored notes are all JSON)", () => {
  const row = { ...samples.quizQuestionRows[0], distractorNotes: "Trop général.", questionEnglish: null };
  const item = fromQuizQuestionRow(row);
  assert.deepEqual(item.rationale.perOption, []);
  assert.deepEqual(toQuizQuestionRow(item), row);
});

test("adapters refuse what would break a question", () => {
  const sorting = fromActivityQuestion(stored.find((q) => q.task)!);
  assert.throws(() => quizItemsToExercise(interactiveShell, [sorting]), /tâche de tri/);
  const activityItem = fromActivityQuestion(stored[0]);
  assert.throws(() => toReadingExamQuestion(activityItem), /ne vient pas/);
  assert.throws(() => toCompetencyQuestion(activityItem), /ne vient pas/);
  assert.throws(() => toQuizQuestionRow(activityItem), /ne vient pas/);
  assert.throws(() => fromQuizQuestionRow({ ...samples.quizQuestionRows[0], correctOption: "E" }));
});
