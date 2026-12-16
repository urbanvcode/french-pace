// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { PracticeQuestion } from "../src/lib/grammar";
import { validateInteractiveQuestion, type InteractiveQuestion } from "../src/lib/interactive-practice";
import { assertFreshQuizIntegrity } from "../src/lib/quiz-integrity";
import { fromActivityQuestion, type ActivityQuestion } from "../src/lib/quiz/activity-adapter";
import { checkListeningExercise, checkQuizItems, quizDefectCodes, type QuizDefect } from "../src/lib/quiz/checks";
import type { QuizItem, QuizItemOf } from "../src/lib/quiz/schema";
import { listeningExerciseSchema, validateListeningExercise, type ListeningExercise } from "../src/lib/schedule/listening-content";
import { validateNewListeningExercise } from "../src/lib/schedule/listening-quality";
import type { Activity } from "../src/lib/schedule/planner";
import { listeningActivity } from "./fixtures/listening-activity";
import { modernListeningExercise } from "./fixtures/listening-modern";
import { cleanChoice, cleanSet, pastDefects } from "./fixtures/quiz-defects";

const samples = JSON.parse(readFileSync("tests/fixtures/quiz-stored-samples.json", "utf8")) as {
  activityQuestions: { question: ActivityQuestion }[];
  activityExercises: ({ format: string; questions: ActivityQuestion[] } & Record<string, unknown>)[];
};
const seed = JSON.parse(readFileSync("tests/fixtures/browser-seed.json", "utf8")) as {
  GrammarExerciseSet: { questionsJson: string }[];
  GrammarLesson: { lessonJson: string }[];
};
const storedQuestions: ActivityQuestion[] = [
  ...samples.activityQuestions.map((sample) => sample.question),
  ...samples.activityExercises.flatMap((exercise) => exercise.questions),
  ...seed.GrammarExerciseSet.flatMap((set) => JSON.parse(set.questionsJson)),
  ...seed.GrammarLesson.flatMap((lesson) => JSON.parse(lesson.lessonJson).questions ?? []),
];
const codes = (defects: QuizDefect[]) => defects.map((defect) => defect.code);
const newItems = (output: unknown, extra = {}) => checkQuizItems(output, { mode: "new", ...extra });

test("a question that meets every rule has no defect", async () => {
  assert.deepEqual(await newItems(cleanSet), []);
});

for (const fixture of pastDefects)
  test(`past defect, ${fixture.name}`, async () => {
    const defects = await newItems(fixture.output, { targets: fixture.targets, formsFor: fixture.formsFor });
    assert.deepEqual(codes(defects), fixture.expected);
    assert.ok(defects.every((defect) => defect.message.length > 0));
  });

test("the fixtures cover all six past defects, and every code is in the catalogue", () => {
  const covered = new Set(pastDefects.flatMap((fixture) => fixture.expected));
  assert.deepEqual(
    [...covered].sort(),
    ["ambiguous_answer", "answer_leak", "malformed_output", "missing_key", "repeated_stem", "weak_distractor"],
  );
  for (const code of covered) assert.ok(quizDefectCodes.includes(code));
});

test("all defects are reported together, each on its own question", async () => {
  const defects = await newItems([
    { ...cleanChoice, id: "a", correctIndex: 9, rationale: { ...cleanChoice.rationale, evidence: [] } },
    { ...cleanChoice, id: "b", prompt: { ...cleanChoice.prompt, sourceText: "Autre phrase avec ____." }, options: ["oui", "Oui !", "non", "peut-être"] },
  ]);
  assert.deepEqual(
    defects.filter((defect) => defect.questionId === "a").map((defect) => defect.code),
    ["missing_key", "missing_evidence"],
  );
  assert.deepEqual(
    defects.filter((defect) => defect.questionId === "b").map((defect) => defect.code),
    ["ambiguous_answer", "missing_option_rationale"],
  );
});

test("a missing key on a gap, an order or a classification gets its own code", async () => {
  const shared = { v: 1, id: "s", prompt: { text: "Consigne", instruction: "Consigne", sourceText: "" }, rationale: cleanChoice.rationale, targets: cleanChoice.targets };
  const items = [{ id: "1", text: "un" }, { id: "2", text: "deux" }];
  const categories = [{ id: "x", label: "X" }, { id: "y", label: "Y" }];
  const cases = [
    { ...shared, kind: "order", items, correctOrder: ["1", "1"] },
    { ...shared, kind: "classify", items, categories, correctCategories: { "1": "x", "2": "z" } },
    { ...shared, kind: "gapText", turns: [{ speaker: "A", french: "{{g1}}", english: "x" }], gaps: [{ id: "g1", options: ["a", "b"], correctIndex: 5 }] },
    { ...shared, kind: "gapText", turns: [{ speaker: "A", french: "{{g1}}", english: "x" }], gaps: [{ id: "g1", options: ["a", "b"] }] },
    { ...shared, kind: "build", tokens: ["a", "b"], answer: "" },
  ];
  for (const item of cases)
    assert.ok(codes(await checkQuizItems([item], { mode: "stored" })).includes("missing_key"), JSON.stringify(item));
});

test("a new question needs evidence and per-option rationale; a stored one is not rejected for lacking them", async () => {
  const bare: QuizItem = {
    ...cleanChoice,
    rationale: { whyCorrect: "Explication.", perOption: [], evidence: [] },
    source: { from: "activity", fields: {} },
  };
  assert.deepEqual(codes(await newItems([bare])), ["missing_evidence", "missing_option_rationale"]);
  assert.deepEqual(await checkQuizItems([bare], { mode: "stored" }), []);
  const short: QuizItem = {
    ...cleanChoice,
    rationale: { ...cleanChoice.rationale, perOption: cleanChoice.options.map((answer) => ({ answer, why: "Non." })) },
  };
  assert.deepEqual(codes(await newItems([short])), ["missing_option_rationale"]);
});

test("evidence: a document needs an exact quote, and sorting needs a proof per item", async () => {
  const document = "Léa propose le cinéma, puis Marc réserve deux places.";
  const quoted = (quote: string) => ({ ...cleanChoice, rationale: { ...cleanChoice.rationale, evidence: [{ quote }] } });
  assert.deepEqual(await newItems([quoted("Marc réserve deux places")], { document }), []);
  assert.deepEqual(codes(await newItems([quoted("Marc réserve trois places")], { document })), ["evidence_not_in_source"]);
  assert.deepEqual(codes(await checkQuizItems([quoted("Marc réserve trois places")], { mode: "stored", document })), ["evidence_not_in_source"]);
  assert.deepEqual(codes(await newItems([cleanChoice], { document })), ["missing_evidence"], "reasoning alone is no proof on a document");

  const order: QuizItemOf<"order"> = {
    v: 1,
    id: "o",
    kind: "order",
    prompt: { text: "Remettez dans l’ordre." },
    items: [{ id: "1", text: "Léa propose" }, { id: "2", text: "Marc réserve" }],
    correctOrder: ["1", "2"],
    rationale: {
      whyCorrect: "L’ordre suit le dialogue.",
      perOption: [],
      evidence: [{ quote: "puis Marc" }, { itemId: "1", quote: "Léa propose" }],
    },
    targets: {},
  };
  assert.deepEqual(codes(await newItems([order], { document })), ["missing_evidence"]);
  order.rationale.evidence.push({ itemId: "2", quote: "Marc réserve" });
  assert.deepEqual(await newItems([order], { document }), []);
});

test("a typed question can be read from storage but not authored", async () => {
  const typed = fromActivityQuestion(storedQuestions.find((q) => q.responseType === "text" && !q.task && q.expectedAnswer)!);
  assert.equal(typed.kind, "legacyTyped");
  assert.ok(codes(await newItems([typed])).includes("typed_answer"));
  assert.ok(!codes(await checkQuizItems([typed], { mode: "stored" })).includes("typed_answer"));
  const { source: _source, ...withoutSource } = typed;
  assert.ok(codes(await newItems([withoutSource])).includes("malformed_output"), "a typed item without a stored origin isn't a QuizItem");
});

test("stored questions: the checks agree with validateInteractiveQuestion on every real sample", async () => {
  assert.ok(storedQuestions.length > 100);
  for (const question of storedQuestions) {
    const defects = await checkQuizItems([fromActivityQuestion(question)], { mode: "stored" });
    // A sorting task's rules are in listening validation, not the old validator.
    if (question.task) {
      assert.deepEqual(defects, [], question.id);
      continue;
    }
    assert.equal(defects.length === 0, validateInteractiveQuestion(question as InteractiveQuestion), `${question.id}: ${JSON.stringify(defects)}`);
  }
});

test("stored mode never reports an authoring code on a real sample", async () => {
  const defects = await checkQuizItems(storedQuestions.map(fromActivityQuestion), { mode: "stored" });
  const authoring = ["missing_evidence", "missing_rationale", "missing_option_rationale", "typed_answer", "weak_distractor", "repeated_stem", "duplicate_id", "missing_instruction", "missing_objective"];
  assert.deepEqual(defects.filter((defect) => authoring.includes(defect.code)), []);
});

// assertFreshQuizIntegrity: each of its refusals gets a code.
const fresh: PracticeQuestion = {
  id: "f1",
  question: "Choisissez la forme.",
  instruction: "Choisissez le verbe au présent.",
  sourceText: "Je ____ français.",
  answerMode: "selection",
  practiceFormat: "choice",
  responseType: "choice",
  options: ["parle", "parles"],
  correctIndex: 0,
  explanation: "Avec je, parler prend la terminaison e.",
  feedbackRules: [
    { answer: "parle", explanation: "Terminaison e avec je.", explanationEnglish: "Ending e." },
    { answer: "parles", explanation: "Cette terminaison va avec tu.", explanationEnglish: "That ending goes with tu." },
  ],
  learningObjective: "Former le présent avec je",
  grammarTargets: ["présent"],
  gradingPolicy: "grammar_strict",
};
const freshCases: { name: string; code: string; questions: PracticeQuestion[] }[] = [
  { name: "repeated id", code: "duplicate_id", questions: [fresh, { ...fresh, sourceText: "Tu ____ français." }] },
  { name: "no instruction", code: "missing_instruction", questions: [{ ...fresh, instruction: " " }] },
  { name: "no source", code: "missing_instruction", questions: [{ ...fresh, sourceText: undefined }] },
  { name: "no objective", code: "missing_objective", questions: [{ ...fresh, learningObjective: " " }] },
  { name: "no targets", code: "missing_objective", questions: [{ ...fresh, grammarTargets: [] }] },
  { name: "broken structure", code: "ambiguous_answer", questions: [{ ...fresh, options: ["parle", "Parle !"] }] },
  { name: "an option unexplained", code: "missing_option_rationale", questions: [{ ...fresh, feedbackRules: fresh.feedbackRules!.slice(0, 1) }] },
  { name: "a short explanation", code: "missing_option_rationale", questions: [{ ...fresh, feedbackRules: fresh.feedbackRules!.map((rule) => ({ ...rule, explanation: "Non." })) }] },
  { name: "the answer in the prompt", code: "answer_leak", questions: [{ ...fresh, responseType: "tiles", practiceFormat: "sentence_builder", options: [], tokens: ["je", "parle"], expectedAnswer: "je parle", sourceText: "Je parle" }] },
  { name: "tiles that don't rebuild", code: "tokens_mismatch", questions: [{ ...fresh, responseType: "tiles", practiceFormat: "sentence_builder", options: [], tokens: ["je", "dors"], expectedAnswer: "je parle", sourceText: "" }] },
  { name: "repair without an error", code: "repair_without_error", questions: [{ ...fresh, responseType: "text", practiceFormat: "repair", answerMode: "sentence", options: [], sourceText: "Je parle.", expectedAnswer: "Je parle" }] },
  { name: "a typed gap with two blanks", code: "typed_answer", questions: [{ ...fresh, responseType: "text", practiceFormat: "typed_gap", answerMode: "word", options: [], sourceText: "Je ___ et ___.", expectedAnswer: "parle" }] },
];
test("assertFreshQuizIntegrity's accepted question has only evidence missing, the one rule it doesn't hold", async () => {
  assert.doesNotThrow(() => assertFreshQuizIntegrity([fresh]));
  assert.deepEqual(codes(await newItems([fromActivityQuestion(fresh as ActivityQuestion)])), ["missing_evidence"]);
});
for (const { name, code, questions } of freshCases)
  test(`assertFreshQuizIntegrity's refusal, ${name}, gets ${code}`, async () => {
    assert.throws(() => assertFreshQuizIntegrity(questions));
    assert.ok(codes(await newItems(questions.map((q) => fromActivityQuestion(q as ActivityQuestion)))).includes(code as never));
  });

// Listening validation: each refusal gets a code. Every case is a stored-shape exercise.
const activity = listeningActivity as unknown as Activity;
const change = (edit: (exercise: ListeningExercise) => void) => {
  const copy = structuredClone(modernListeningExercise);
  edit(copy);
  return copy;
};
const choice = (exercise: ListeningExercise) => exercise.questions.find((q) => q.responseType === "choice" && !q.task)!;
const withTask = (exercise: ListeningExercise) => exercise.questions.find((q) => q.task)!;
const listeningCases: {
  name: string;
  code: string;
  edit: (exercise: ListeningExercise) => void;
  activity?: Partial<Activity>;
  recent?: boolean;
  /** Refused only by the extra checks on new content. */
  newOnly?: boolean;
}[] = [
  { name: "mcq mode with a sorting task", code: "format_not_allowed", edit: () => {}, activity: { listeningQuestionMode: "mcq" } },
  { name: "too many voices for a talk", code: "speaker_mismatch", edit: (e) => { e.speakers.push({ id: "c", name: "C", gender: "male" }, { id: "d", name: "D", gender: "male" }); e.turns[0].speakerId = "c"; e.turns[1].speakerId = "d"; }, activity: { listeningPresentation: "news" } },
  { name: "an unknown speaker", code: "speaker_mismatch", edit: (e) => { e.turns[0].speakerId = "inconnu"; } },
  { name: "a speaker who never talks", code: "speaker_mismatch", edit: (e) => { e.speakers.push({ id: "c", name: "C", gender: "male" }); } },
  { name: "one voice for a dialogue", code: "speaker_mismatch", edit: (e) => { e.speakers = e.speakers.slice(0, 1); for (const t of e.turns) t.speakerId = e.speakers[0].id; }, activity: { guidance: "Un dialogue." } },
  { name: "no summary for a summary deliverable", code: "mission_not_covered", edit: (e) => { for (const q of e.questions) delete q.purpose; } },
  { name: "an audio cue on absent words", code: "audio_cue_invalid", edit: (e) => { e.turns[1].audioCues = [{ before: "absent de la réplique", tag: "laughing", reason: "une raison assez longue", triggerTurn: 0 }]; } },
  { name: "a transcript too short", code: "transcript_length", edit: (e) => { e.turns = e.turns.map((t) => ({ ...t, text: "Oui." })); for (const q of e.questions) { q.evidence = "Oui."; if (q.task) for (const item of q.task.items) item.evidence = "Oui."; } } },
  { name: "evidence not in the transcript", code: "evidence_not_in_source", edit: (e) => { choice(e).evidence = "Une phrase jamais prononcée."; } },
  { name: "item evidence not in the transcript", code: "evidence_not_in_source", edit: (e) => { withTask(e).task!.items[0].evidence = "Une phrase jamais prononcée."; } },
  { name: "a task with the wrong response type", code: "format_not_allowed", edit: (e) => { withTask(e).responseType = "choice"; } },
  { name: "a task with repeated items", code: "malformed_output", edit: (e) => { const items = withTask(e).task!.items; items[1].id = items[0].id; } },
  { name: "an order missing an item", code: "missing_key", edit: (e) => { const task = e.questions.find((q) => q.task?.kind === "chronology")!.task!; if (task.kind === "chronology") task.correctOrder = task.correctOrder.slice(1); } },
  { name: "a classification with an unknown category", code: "missing_key", edit: (e) => { const task = e.questions.find((q) => q.task?.kind === "classification")!.task!; if (task.kind === "classification") task.correctCategories[task.items[0].id] = "inconnue"; } },
  { name: "a category with nothing in it", code: "malformed_output", edit: (e) => { const task = e.questions.find((q) => q.task?.kind === "classification")!.task!; if (task.kind === "classification") task.categories.push({ id: "vide", label: "Vide" }); } },
  { name: "a practice format listening doesn't use", code: "format_not_allowed", edit: (e) => { choice(e).practiceFormat = "matching"; } },
  { name: "a dictation answer not in the transcript", code: "dictation_not_in_source", edit: (e) => { choice(e).listeningObjective = "dictation"; } },
  { name: "a typed answer", code: "typed_answer", newOnly: true, edit: (e) => { const q = choice(e); q.responseType = "text"; q.practiceFormat = "typed_gap"; q.options = []; q.correctIndex = 0; q.expectedAnswer = "réponse"; } },
  { name: "an objective with no question", code: "mission_not_covered", newOnly: true, edit: () => {}, activity: { listeningObjectives: ["details", "inference"] } },
  { name: "no plan", code: "plan_incomplete", newOnly: true, edit: (e) => { delete e.dialoguePlan; } },
  { name: "no scene", code: "plan_incomplete", newOnly: true, edit: (e) => { delete e.scene; } },
  { name: "a speaker with no goal", code: "plan_incomplete", newOnly: true, edit: (e) => { e.dialoguePlan!.speakerGoals = e.dialoguePlan!.speakerGoals.slice(1); } },
  { name: "a turn in no beat", code: "plan_incomplete", newOnly: true, edit: (e) => { e.dialoguePlan!.beats[0].turnIndexes = e.dialoguePlan!.beats[0].turnIndexes.slice(1); } },
  { name: "a turn with no intent", code: "plan_incomplete", newOnly: true, edit: (e) => { delete e.turns[0].intent; } },
  { name: "chronology mission without an ordering task", code: "mission_not_covered", newOnly: true, edit: (e) => { const q = e.questions.find((x) => x.task?.kind === "chronology")!; delete q.task; q.responseType = "choice"; q.practiceFormat = "choice"; q.options = ["a b c", "d e f", "g h i", "j k l"]; q.correctIndex = 0; delete q.expectedAnswer; } },
  { name: "obligations mission without classifying", code: "mission_not_covered", newOnly: true, edit: (e) => { const q = e.questions.find((x) => x.task?.kind === "classification")!; delete q.task; q.responseType = "choice"; q.practiceFormat = "choice"; q.options = ["a b c", "d e f", "g h i", "j k l"]; q.correctIndex = 0; delete q.expectedAnswer; } },
  { name: "a summary that isn't a choice", code: "mission_not_covered", newOnly: true, edit: (e) => { const summary = e.questions.find((q) => q.purpose === "summary")!; delete summary.purpose; withTask(e).purpose = "summary"; } },
  { name: "the same dialogue as a recent one", code: "repeated_document", newOnly: true, edit: () => {}, recent: true },
];

test("the listening fixture passes the old validators and has only per-option rationale missing", async () => {
  assert.doesNotThrow(() => validateNewListeningExercise(modernListeningExercise, activity));
  const defects = await checkListeningExercise(modernListeningExercise, { mode: "new", activity });
  assert.deepEqual([...new Set(codes(defects))], ["missing_option_rationale"]);
  assert.deepEqual(await checkListeningExercise(modernListeningExercise, { mode: "stored", activity }), []);
});

for (const { name, code, edit, activity: overrides, recent, newOnly } of listeningCases)
  test(`listening refusal, ${name}, gets ${code}`, async () => {
    const exercise = change(edit);
    const mission = { ...activity, ...overrides } as Activity;
    const previous = recent ? [modernListeningExercise] : [];
    assert.throws(() => validateNewListeningExercise(exercise, mission, previous));
    assert.ok(codes(await checkListeningExercise(exercise, { mode: "new", activity: mission, recent: previous })).includes(code as never));
    if (newOnly) {
      assert.doesNotThrow(() => validateListeningExercise(exercise, mission));
      assert.ok(!codes(await checkListeningExercise(exercise, { mode: "stored", activity: mission })).includes(code as never));
    } else {
      assert.throws(() => validateListeningExercise(exercise, mission));
      assert.ok(codes(await checkListeningExercise(exercise, { mode: "stored", activity: mission })).includes(code as never));
    }
  });

test("a real stored listening exercise passes in stored mode", async () => {
  const stored = samples.activityExercises.find((exercise) => exercise.format === "listening")!;
  const exercise = listeningExerciseSchema.parse(stored);
  assert.doesNotThrow(() => validateListeningExercise(exercise));
  assert.deepEqual(await checkListeningExercise(exercise, { mode: "stored" }), []);
});
