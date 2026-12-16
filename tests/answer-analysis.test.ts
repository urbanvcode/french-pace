// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { GET } from "../src/app/api/answer-analysis/route";
import type { AnalysisQuestion, AnalysisVerdict, AnswerAnalysis } from "../src/lib/quiz/answer-analysis";
import { balanceChoiceAnswers, type ActivityExercise } from "../src/lib/schedule/activity-content";
import { findQuote, findTermRanges, mergeRanges, splitAtRanges } from "../src/lib/text-ranges";

const call = async (source: string, id: string) => {
  const response = await GET(new Request(`http://local/api/answer-analysis?source=${source}&id=${id}`));
  return { status: response.status, body: await response.json(), raw: response };
};
const opened = async (source: string, id: string) => {
  const { status, body } = await call(source, id);
  assert.equal(status, 200, JSON.stringify(body));
  return body as AnswerAnalysis;
};
const question = (analysis: AnswerAnalysis, id: string) => {
  const found = analysis.questions.find((entry) => entry.id === id);
  assert.ok(found, `question ${id}`);
  return found;
};
const bodyOf = <K extends AnalysisQuestion["body"]["kind"]>(q: AnalysisQuestion, kind: K) => {
  assert.equal(q.body.kind, kind);
  return q.body as Extract<AnalysisQuestion["body"], { kind: K }>;
};

const scheduleIds: string[] = [];
async function attemptRow(input: {
  format: string;
  exercise: unknown;
  responses?: Record<string, string>;
  feedback?: unknown;
  status?: string;
  raw?: string;
}) {
  const schedule = await db.studySchedule.create({
    data: {
      title: "Analyse",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      profileJson: "{}",
      summaryJson: "{}",
    },
  });
  scheduleIds.push(schedule.id);
  const status = input.status ?? "completed";
  return db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "reading", title: "Activité", minutes: 10, cefrLevel: "B1" }),
      format: input.format,
      generatedJson: input.raw ?? JSON.stringify(input.exercise),
      responseJson: JSON.stringify(input.responses ?? {}),
      feedbackJson: input.feedback ? JSON.stringify(input.feedback) : "",
      status,
      provider: "openai",
      completedAt: status === "completed" ? new Date() : null,
    },
  });
}

const choice = (id: string, correctIndex = 1, extra: Record<string, unknown> = {}) => ({
  id,
  question: `Question ${id} ?`,
  options: ["Première réponse", "Deuxième réponse", "Troisième réponse", "Quatrième réponse"],
  correctIndex,
  explanation: "La phrase du texte le dit.",
  explanationEnglish: "The text says so.",
  responseType: "choice",
  practiceFormat: "choice",
  ...extra,
});
const feedbackFor = (answers: object[]) => ({ summary: "Bilan", nextStep: "Suite", answers });
// The stored schema has minimum lengths; these fill them without any answer attached.
const longEnough =
  " Le reste du texte décrit le quartier, ses commerces, ses rues et ses habitudes, sans rien changer aux réponses de cet exercice, afin que le passage ait bien la longueur que demande une activité de lecture enregistrée dans la base.";
const filled = (questions: unknown[], minimum: number) => [
  ...questions,
  ...Array.from({ length: Math.max(minimum - questions.length, 0) }, (_, index) => choice(`filler${index}`)),
];
const passages = [
  { title: "Texte A", text: `Le marché ouvre à neuf heures.\nIl ferme le soir.${longEnough}`, englishTranslation: "x" },
  { title: "Texte B", text: `La mairie reste fermée lundi.${longEnough}`, englishTranslation: "x" },
];
const readingExercise = (questions: unknown[]) => ({
  format: "reading",
  title: "Lecture du quartier",
  instructions: "Lisez bien les deux textes.",
  passages,
  questions: filled(questions, 4),
  hints: [],
  positionsBalanced: true,
});
const interactiveExercise = (questions: unknown[]) => ({
  format: "interactive",
  title: "Exercices du jour",
  instructions: "Faites les exercices.",
  questions: filled(questions, 3),
  hints: [],
  positionsBalanced: true,
});
const listeningExercise = (questions: unknown[]) => ({
  format: "listening",
  listeningType: "details",
  title: "Une discussion",
  instructions: "Écoutez bien le dialogue.",
  speakers: [
    { id: "lina", name: "Lina", gender: "female", role: "Sœur", channel: "direct" },
    { id: "nora", name: "Nora", gender: "female", role: "Sœur", channel: "direct" },
  ],
  turns: [
    { speakerId: "lina", text: "On commence par le bail.", channel: "direct", emotion: "calm", intent: "propose" },
    { speakerId: "nora", text: "Ensuite, nous préparons les cartons.", channel: "direct", emotion: "calm", intent: "propose" },
    { speakerId: "lina", text: "Enfin, le canapé arrivera samedi.", channel: "direct", emotion: "calm", intent: "propose" },
  ],
  questions: filled(questions, 4).map((question) => ({ evidence: "On commence par le bail", ...(question as object) })),
  hints: [],
  positionsBalanced: true,
});

after(async () => {
  await db.scheduledActivityAttempt.deleteMany({ where: { scheduleId: { in: scheduleIds } } });
  await db.studySchedule.deleteMany({ where: { id: { in: scheduleIds } } });
});

// Answers aren't exposed before grading

const secretKeys = ["correctIndex", "evidence", "explanation", "options", "questions", "documents", "Deuxième réponse", "La phrase du texte"];
function assertNoContent(body: unknown) {
  const text = JSON.stringify(body);
  for (const secret of secretKeys) assert.ok(!text.includes(secret), `leaked ${secret}: ${text}`);
}

test("an activity not yet corrected refuses and sends nothing of its content", async () => {
  for (const status of ["pending", "in_progress", "evaluating"]) {
    const row = await attemptRow({
      format: "reading",
      status,
      exercise: readingExercise([choice("q1")]),
      responses: { q1: "Deuxième réponse" },
    });
    const { status: code, body } = await call("activity", row.id);
    assert.equal(code, 409);
    assert.equal(body.code, "not_graded");
    assertNoContent(body);
  }
});

test("a row marked finished without any correction still refuses", async () => {
  const row = await attemptRow({
    format: "reading",
    status: "completed",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Deuxième réponse" },
  });
  const { status, body } = await call("activity", row.id);
  assert.equal(status, 409);
  assertNoContent(body);
});

test("practice, reading and listening exams in progress refuse and send nothing", async () => {
  const practice = await db.practiceSession.create({
    data: { kind: "grammar", questionsJson: JSON.stringify([choice("q1")]), status: "in_progress" },
  });
  const reading = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", questionsJson: JSON.stringify({ u1q1: "B" }), status: "in_progress", metaJson: "{}" },
  });
  const listening = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", questionsJson: "[]", status: "in_progress", metaJson: JSON.stringify({ answers: { u1q1: 1 } }) },
  });
  for (const [source, id] of [
    ["practice", practice.id],
    ["reading_exam", reading.id],
    ["competency_exam", listening.id],
  ]) {
    const { status, body } = await call(source, id);
    assert.equal(status, 409, source);
    assertNoContent(body);
  }
});

test("an exam marked completed without its result refuses", async () => {
  const reading = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", questionsJson: "{}", status: "completed", metaJson: "{}" },
  });
  const { status, body } = await call("reading_exam", reading.id);
  assert.equal(status, 409);
  assertNoContent(body);
});

test("an unfinished attempt that already holds a correction or a result still refuses", async () => {
  const row = await attemptRow({
    format: "reading",
    status: "in_progress",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Deuxième réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const activity = await call("activity", row.id);
  assert.equal(activity.status, 409);
  assertNoContent(activity.body);
  const reading = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      status: "in_progress",
      questionsJson: "{}",
      metaJson: JSON.stringify({ result: { score: 1, total: 1 } }),
    },
  });
  const exam = await call("reading_exam", reading.id);
  assert.equal(exam.status, 409);
  assertNoContent(exam.body);
});

test("a quiz row merely mentioned in an exam's data doesn't open as that exam", async () => {
  const reference = `lesson-${randomUUID()}`;
  const quiz = await db.quizAttempt.create({ data: { lessonId: reference, answersJson: "{}", score: 0, total: 2 } });
  await db.practiceSession.create({
    data: { kind: "reading_exam_set", reference, status: "completed", questionsJson: JSON.stringify([readingUnit]), metaJson: "{}" },
  });
  await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference,
      status: "completed",
      questionsJson: "{}",
      metaJson: JSON.stringify({ quizAttemptId: "another", note: quiz.id, result: { score: 0, total: 2 } }),
    },
  });
  assert.equal((await call("quiz", quiz.id)).body.code, "no_questions");
});

test("unknown attempts, other kinds of session and bad requests don't open", async () => {
  assert.equal((await call("activity", "nothing")).status, 404);
  const queue = await db.practiceSession.create({
    data: { kind: "ai_request_queue", questionsJson: "[]", status: "completed" },
  });
  assert.equal((await call("practice", queue.id)).status, 404);
  assert.equal((await call("reading_exam", queue.id)).status, 404);
  assert.equal((await call("nonsense", "x")).status, 400);
});

test("the reply is never cached and refusals are in French", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Deuxième réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const { raw } = await call("activity", row.id);
  assert.equal(raw.headers.get("cache-control"), "no-store");
  const refused = await call("activity", "missing");
  assert.match(refused.body.error, /tentative/);
});

// Answer map

test("answer map: your choice, the correct one, and a reason only where one is stored for that option", async () => {
  const rule = { answer: "Première réponse", explanation: "Le texte dit le contraire.", explanationEnglish: "x" };
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1", 1, { feedbackRules: [rule] }), choice("q2", 2)]),
    responses: { q1: "Première réponse", q2: "Troisième réponse" },
    feedback: feedbackFor([
      { questionId: "q1", verdict: "incorrect", correction: "Deuxième réponse", explanation: "Vous avez confondu.", alternatives: [] },
      { questionId: "q2", verdict: "correct", correction: "Troisième réponse", explanation: "Exact.", alternatives: [] },
    ]),
  });
  const analysis = await opened("activity", row.id);
  const first = question(analysis, "q1");
  assert.equal(first.verdict, "incorrect");
  const options = bodyOf(first, "choice").options;
  assert.deepEqual(options.filter((o) => o.yours).map((o) => o.text), ["Première réponse"]);
  assert.deepEqual(options.filter((o) => o.correct).map((o) => o.text), ["Deuxième réponse"]);
  assert.equal(options[0].reason, "Le texte dit le contraire.");
  // No invented reason on the options nothing was saved for.
  assert.deepEqual(options.slice(1).map((o) => o.reason), [null, null, null]);
  assert.equal(first.explanation, "La phrase du texte le dit.");
  assert.equal(first.comment, "Vous avez confondu.");
  assert.equal(question(analysis, "q2").verdict, "correct");
  assert.deepEqual(analysis.counts, { correct: 1, partial: 0, incorrect: 1, not_recorded: 2, ungraded: 0 } satisfies Record<AnalysisVerdict, number>);
});

test("old content keeps the option positions the learner saw", async () => {
  const exercise = { ...readingExercise([choice("q1", 0)]), positionsBalanced: undefined };
  const row = await attemptRow({
    format: "reading",
    exercise,
    responses: { q1: "Première réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const analysis = await opened("activity", row.id);
  const shown = balanceChoiceAnswers(exercise as unknown as ActivityExercise, row.id) as { questions: { options: string[]; correctIndex: number }[] };
  const options = bodyOf(question(analysis, "q1"), "choice").options;
  assert.deepEqual(options.map((o) => o.text), shown.questions[0].options);
  assert.equal(options.findIndex((o) => o.correct), shown.questions[0].correctIndex);
  assert.equal(options.find((o) => o.yours)?.text, "Première réponse");
});

test("the correction's comment is dropped when it disagrees with the key", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Première réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "Première réponse", explanation: "Bravo, c’est juste.", alternatives: [] }]),
  });
  const first = question(await opened("activity", row.id), "q1");
  assert.equal(first.verdict, "incorrect");
  assert.equal(first.comment, null);
});

// Where the choice wasn't recorded

test("a missing choice says not recorded and marks nothing as the learner's", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1"), choice("q2")]),
    responses: { q2: "   " },
    feedback: feedbackFor([
      { questionId: "q1", verdict: "incorrect", correction: "Deuxième réponse", explanation: "Vous avez choisi la première.", alternatives: [] },
      { questionId: "q2", verdict: "incorrect", correction: "Deuxième réponse", explanation: "x", alternatives: [] },
    ]),
  });
  const analysis = await opened("activity", row.id);
  for (const id of ["q1", "q2"]) {
    const q = question(analysis, id);
    assert.equal(q.verdict, "not_recorded");
    const options = bodyOf(q, "choice").options;
    assert.equal(options.filter((o) => o.yours).length, 0);
    assert.equal(options.filter((o) => o.correct).length, 1);
    assert.equal(q.comment, null, "a comment about an answer we can't show is not repeated");
  }
  assert.equal(analysis.counts.not_recorded, 4, "the two here and the two that fill the exercise");
});

test("a saved answer that matches no option is kept apart, not fitted to an option", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Une réponse qui n’existe plus" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "incorrect", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const body = bodyOf(question(await opened("activity", row.id), "q1"), "choice");
  assert.equal(body.otherAnswer, "Une réponse qui n’existe plus");
  assert.equal(body.options.filter((o) => o.yours).length, 0);
});

test("an empty matching answer says not recorded instead of wrong", async () => {
  const q = {
    id: "m1",
    question: "Associez.",
    options: [],
    correctIndex: 0,
    explanation: "x",
    explanationEnglish: "x",
    responseType: "matching",
    practiceFormat: "matching",
    pairs: [
      { left: "un bail", right: "le contrat" },
      { left: "un loyer", right: "la somme" },
      { left: "les charges", right: "les frais" },
    ],
  };
  const row = await attemptRow({
    format: "interactive",
    exercise: interactiveExercise([q]),
    responses: { m1: "[]" },
    feedback: feedbackFor([{ questionId: "m1", verdict: "incorrect", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const first = question(await opened("activity", row.id), "m1");
  assert.equal(first.verdict, "not_recorded");
  assert.ok(bodyOf(first, "pairs").rows.every((r) => r.yours === null && r.right === null && r.correct));
});

test("a question that can't be read stays one line and the others open", async () => {
  const practice = await db.practiceSession.create({
    data: {
      kind: "grammar",
      status: "completed",
      questionsJson: JSON.stringify([choice("q1"), { id: "broken" }]),
      answers: { create: [{ questionId: "q1", answer: 1, correct: true }] },
    },
  });
  const analysis = await opened("practice", practice.id);
  assert.equal(question(analysis, "q1").verdict, "correct");
  assert.equal(question(analysis, "broken").body.kind, "unreadable");
  assert.equal(analysis.counts.ungraded, 1);
});

test("unreadable content and non-JSON stored answers refuse in words, without crashing", async () => {
  const row = await attemptRow({ format: "reading", raw: "{not json", exercise: null, feedback: feedbackFor([]) });
  assert.equal((await call("activity", row.id)).body.code, "unreadable");
  const broken = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: {},
    feedback: feedbackFor([]),
  });
  await db.scheduledActivityAttempt.update({ where: { id: broken.id }, data: { responseJson: "nope" } });
  assert.equal(question(await opened("activity", broken.id), "q1").verdict, "not_recorded");
});

// Evidence

test("listening evidence: located in its turn with the turn number and the speaker", async () => {
  const q = choice("q1", 1, {
    evidence: "nous préparons les cartons",
    evidenceTurnIndex: 1,
  });
  const row = await attemptRow({
    format: "listening",
    exercise: listeningExercise([q]),
    responses: { q1: "Deuxième réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "Deuxième réponse", explanation: "y", alternatives: [] }]),
  });
  const analysis = await opened("activity", row.id);
  const location = question(analysis, "q1").evidence[0].location!;
  assert.equal(location.turnNumber, 2);
  assert.equal(location.blockId, "turn-1");
  const block = analysis.documents[0].blocks[1];
  assert.equal(block.speaker, "Nora");
  assert.equal(block.text.slice(location.start, location.end), "nous préparons les cartons");
});

test("a turn number pointing elsewhere follows the quote, and a quote not in the document is never highlighted", async () => {
  const row = await attemptRow({
    format: "listening",
    exercise: listeningExercise([
      choice("wrongTurn", 1, { evidence: "le canapé arrivera samedi", evidenceTurnIndex: 0 }),
      choice("invented", 1, { evidence: "un passage inventé", evidenceTurnIndex: 0 }),
    ]),
    responses: { wrongTurn: "Deuxième réponse", invented: "Deuxième réponse" },
    feedback: feedbackFor([
      { questionId: "wrongTurn", verdict: "correct", correction: "x", explanation: "y", alternatives: [] },
      { questionId: "invented", verdict: "correct", correction: "x", explanation: "y", alternatives: [] },
    ]),
  });
  const analysis = await opened("activity", row.id);
  assert.equal(question(analysis, "wrongTurn").evidence[0].location?.turnNumber, 3);
  const invented = question(analysis, "invented").evidence[0];
  assert.equal(invented.quote, "un passage inventé");
  assert.equal(invented.location, null);
});

test("a question with no stored evidence gets none; the passage is still there", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Deuxième réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const analysis = await opened("activity", row.id);
  assert.deepEqual(question(analysis, "q1").evidence, []);
  assert.deepEqual(analysis.documents.map((d) => d.title), ["Texte A", "Texte B"]);
  assert.equal(analysis.documents[0].blocks.length, 2);
});

test("findQuote: spacing, capitals, apostrophes and final punctuation don't count; words and order do", () => {
  const text = "L’école  ouvre à neuf heures. Ensuite, le monde arrive.";
  const slice = (quote: string) => {
    const range = findQuote(text, quote);
    return range && text.slice(range.start, range.end);
  };
  assert.equal(slice("l'école ouvre à neuf heures."), "L’école  ouvre à neuf heures");
  assert.equal(slice("LE MONDE ARRIVE !"), "le monde arrive");
  assert.equal(slice("ouvre l’école"), null);
  assert.equal(slice("mond"), null, "a partial word is not a quote");
  assert.equal(slice("mon"), null);
  assert.equal(slice("..."), null);
  assert.equal(slice(""), null);
  // The whole-word rule keeps looking past a partial match.
  assert.deepEqual(findQuote("monde mon", "mon"), { start: 6, end: 9 });
});

test("highlight ranges: first place of each term, no overlap, and cuts that lose nothing", () => {
  const text = "Le Grand marché et le grand parc";
  const ranges = findTermRanges(text, ["grand marché", "marché", "parc"]);
  assert.deepEqual(ranges, [
    { start: 3, end: 15 },
    { start: 28, end: 32 },
  ]);
  const pieces = splitAtRanges(text, ranges);
  assert.equal(pieces.map((p) => p.text).join(""), text);
  assert.deepEqual(pieces.filter((p) => p.marked).map((p) => p.text), ["Grand marché", "parc"]);
});

// Order, classification, sentences, gaps

test("order comparison: your order, the right one, position by position", async () => {
  const q = choice("o1", 0, {
    options: [],
    responseType: "text",
    practiceFormat: "typed_gap",
    expectedAnswer: "x",
    evidence: "On commence par le bail",
    evidenceTurnIndex: 0,
    task: {
      kind: "chronology",
      items: [
        { id: "bail", text: "Le bail", evidence: "On commence par le bail", evidenceTurnIndex: 0 },
        { id: "cartons", text: "Les cartons", evidence: "nous préparons les cartons", evidenceTurnIndex: 1 },
        { id: "canape", text: "Le canapé", evidence: "le canapé arrivera samedi", evidenceTurnIndex: 2 },
      ],
      correctOrder: ["bail", "cartons", "canape"],
    },
  });
  const row = await attemptRow({
    format: "listening",
    exercise: listeningExercise([q]),
    responses: { o1: JSON.stringify({ order: ["bail", "canape", "cartons"] }) },
    feedback: feedbackFor([{ questionId: "o1", verdict: "partial", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const first = question(await opened("activity", row.id), "o1");
  assert.equal(first.verdict, "partial");
  const body = bodyOf(first, "order");
  assert.deepEqual(body.yours!.map((r) => [r.id, r.right]), [["bail", true], ["canape", false], ["cartons", false]]);
  assert.deepEqual(body.correct.map((r) => r.id), ["bail", "cartons", "canape"]);
  const labelled = first.evidence.filter((e) => e.itemLabel);
  assert.deepEqual(labelled.map((e) => e.itemLabel), ["Le bail", "Les cartons", "Le canapé"]);
  assert.deepEqual(labelled.map((e) => e.location?.turnNumber), [1, 2, 3]);
});

test("classification comparison: each item's place, with an unplaced one shown as not recorded", async () => {
  const task = {
    kind: "classification",
    items: [
      { id: "i1", text: "Le bail", evidence: "On commence par le bail", evidenceTurnIndex: 0 },
      { id: "i2", text: "Les cartons", evidence: "nous préparons les cartons", evidenceTurnIndex: 1 },
      { id: "i3", text: "Le canapé", evidence: "le canapé arrivera samedi", evidenceTurnIndex: 2 },
    ],
    categories: [
      { id: "avant", label: "Avant" },
      { id: "apres", label: "Après" },
    ],
    correctCategories: { i1: "avant", i2: "avant", i3: "apres" },
  };
  const q = choice("c1", 0, { options: [], responseType: "text", practiceFormat: "typed_gap", expectedAnswer: "x", evidence: "bail", evidenceTurnIndex: 0, task });
  const complete = await attemptRow({
    format: "listening",
    exercise: listeningExercise([q]),
    responses: { c1: JSON.stringify({ categories: { i1: "avant", i2: "apres", i3: "apres" } }) },
    feedback: feedbackFor([{ questionId: "c1", verdict: "partial", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const first = question(await opened("activity", complete.id), "c1");
  assert.equal(first.verdict, "partial");
  assert.deepEqual(bodyOf(first, "classify").rows.map((r) => [r.label, r.yours, r.correct, r.right]), [
    ["Le bail", "Avant", "Avant", true],
    ["Les cartons", "Après", "Avant", false],
    ["Le canapé", "Après", "Après", true],
  ]);
  const partial = await attemptRow({
    format: "listening",
    exercise: listeningExercise([q]),
    responses: { c1: JSON.stringify({ categories: { i1: "avant" } }) },
    feedback: feedbackFor([{ questionId: "c1", verdict: "partial", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const rows = bodyOf(question(await opened("activity", partial.id), "c1"), "classify").rows;
  assert.deepEqual(rows.map((r) => [r.yours, r.right]), [["Avant", true], [null, null], [null, null]]);
});

test("sentence comparison: compares with the closest accepted answer, and leaves a right rewording alone", async () => {
  const tiles = {
    id: "t1",
    question: "Remettez la phrase dans l’ordre.",
    options: [],
    correctIndex: 0,
    explanation: "x",
    explanationEnglish: "x",
    responseType: "tiles",
    practiceFormat: "sentence_builder",
    tokens: ["Le", "bail", "a", "commencé", "le", "1er", "juin."],
    expectedAnswer: "Le bail a commencé le 1er juin.",
    acceptedAnswers: ["Le 1er juin, le bail a commencé."],
  };
  const typedRight = {
    id: "r1",
    question: "Que dit-elle ?",
    options: [],
    correctIndex: 0,
    explanation: "x",
    explanationEnglish: "x",
    responseType: "text",
    practiceFormat: "typed_gap",
    expectedAnswer: "Elle ne garde pas l’instrument.",
  };
  const typedWrong = { ...typedRight, id: "r2" };
  const typedFar = { ...typedRight, id: "r3" };
  const row = await attemptRow({
    format: "interactive",
    exercise: interactiveExercise([tiles, typedRight, typedWrong, typedFar]),
    responses: {
      t1: "Le 1er juin, le bail commencé.",
      r1: "Elle rend la guitare après.",
      r2: "Elle garde pas l’instrument.",
      r3: "Tout à fait autre chose ici.",
    },
    feedback: feedbackFor([
      { questionId: "t1", verdict: "incorrect", correction: "x", explanation: "y", alternatives: [] },
      { questionId: "r1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] },
      { questionId: "r2", verdict: "incorrect", correction: "x", explanation: "y", alternatives: [] },
      { questionId: "r3", verdict: "incorrect", correction: "x", explanation: "y", alternatives: [] },
    ]),
  });
  const analysis = await opened("activity", row.id);
  const built = bodyOf(question(analysis, "t1"), "sentence");
  assert.equal(built.expected, "Le 1er juin, le bail a commencé.");
  assert.deepEqual(built.others, ["Le bail a commencé le 1er juin."]);
  assert.equal(built.compared, true);
  assert.equal(question(analysis, "t1").verdict, "incorrect");
  // Judged by the correction alone: its verdict stands, and no word list against a valid rewording.
  assert.equal(question(analysis, "r1").verdict, "correct");
  assert.equal(bodyOf(question(analysis, "r1"), "sentence").compared, false);
  assert.equal(bodyOf(question(analysis, "r2"), "sentence").compared, true);
  assert.equal(bodyOf(question(analysis, "r3"), "sentence").compared, false);
});

test("gap text: each gap's options, your pick and the right one; a gap left out says so", async () => {
  const q = {
    id: "g",
    question: "Complétez.",
    options: [],
    correctIndex: 0,
    explanation: "g1 — calculais : le texte le demande. g2 — serais. Le mot g12 reste.",
    explanationEnglish: "x",
    responseType: "conversation",
    practiceFormat: "conversation_gaps",
    questionType: "dialogue_completion",
    speakerNames: { A: "Inès", B: "Hugo" },
    turns: [
      { speaker: "A", french: "Si tu {{g1}} le budget, tu {{g2}} tranquille.", english: "x" },
      { speaker: "B", french: "D’accord.", english: "x" },
    ],
    gaps: [
      { id: "g1", options: ["calcules", "calculais", "calculeras", "calculerais"], correctIndex: 1 },
      { id: "g2", options: ["seras", "serais", "es", "étais"], correctIndex: 1 },
    ],
  };
  const row = await attemptRow({
    format: "interactive",
    exercise: interactiveExercise([q]),
    responses: { g: JSON.stringify([{ id: "g1", answer: "calcules" }]) },
    feedback: feedbackFor([{ questionId: "g", verdict: "incorrect", correction: "x", explanation: "Pour g1, relisez. Pour g2, rien.", alternatives: [] }]),
  });
  const first = question(await opened("activity", row.id), "g");
  const body = bodyOf(first, "gaps");
  assert.equal(body.gaps[0].yours, "calcules");
  assert.equal(body.gaps[0].correct, "calculais");
  assert.deepEqual(body.gaps[0].options.map((o) => [o.text, o.yours, o.correct]).slice(0, 3), [["calcules", true, false], ["calculais", false, true], ["calculeras", false, false]]);
  assert.equal(body.gaps[1].yours, null);
  assert.equal(body.gaps[1].correct, "serais");
  assert.equal(body.passage[0].speaker, "Inès");
  assert.deepEqual(body.passage[0].parts[1], { gapId: "g1" });
  // The learner knows gaps by number, not by their internal names.
  assert.equal(first.explanation, "la lacune 1 — calculais : le texte le demande. la lacune 2 — serais. Le mot g12 reste.");
  assert.equal(first.comment, "Pour la lacune 1, relisez. Pour la lacune 2, rien.");
});

// Older shapes

test("practice answers: an option position, typed text and blanks, with attempts from the session log", async () => {
  const blanks = {
    ...choice("b"),
    options: [],
    responseType: "listening_gaps",
    practiceFormat: "listening_gaps",
    blanks: [
      { id: "b1", expectedAnswer: "finissions", acceptedAnswers: [] },
      { id: "b2", expectedAnswer: "partions", acceptedAnswers: [] },
    ],
  };
  const typed = { ...choice("t"), options: [], responseType: "text", practiceFormat: "typed_gap", question: "Il faut qu’il ____ vite.", expectedAnswer: "parte" };
  const snapshot = { ...choice("q"), question: "Question telle qu’elle a été vue ?" };
  const session = await db.practiceSession.create({
    data: {
      kind: "grammar",
      status: "completed",
      questionsJson: JSON.stringify([choice("q"), typed, blanks, choice("missing")]),
      metaJson: JSON.stringify({
        quizAttempts: [
          { id: "1", questionId: "t", verdict: "partial", correct: true, questionSnapshot: typed },
          { id: "2", questionId: "q", verdict: "incorrect", correct: false, questionSnapshot: snapshot },
        ],
      }),
      answers: {
        create: [
          { questionId: "q", answer: 0, correct: false },
          { questionId: "t", answer: -1, correct: true, responseText: "partes" },
          { questionId: "b", answer: -1, correct: false, responseText: JSON.stringify([{ id: "b1", answer: "finission" }]) },
        ],
      },
    },
  });
  const analysis = await opened("practice", session.id);
  const q = question(analysis, "q");
  assert.equal(q.prompt, "Question telle qu’elle a été vue ?");
  assert.equal(bodyOf(q, "choice").options[0].yours, true);
  const t = question(analysis, "t");
  assert.equal(t.verdict, "partial");
  assert.equal(bodyOf(t, "sentence").expected, "parte");
  const b = bodyOf(question(analysis, "b"), "pairs").rows;
  assert.deepEqual(b.map((r) => [r.yours, r.correct, r.right]), [["finission", "finissions", false], [null, "partions", null]]);
  assert.equal(question(analysis, "missing").verdict, "not_recorded");
});

test("a revealed answer is not treated as the learner's choice", async () => {
  const session = await db.practiceSession.create({
    data: {
      kind: "vocabulary",
      status: "completed",
      questionsJson: JSON.stringify([choice("q")]),
      answers: { create: [{ questionId: "q", answer: 1, correct: false, revealed: true }] },
    },
  });
  assert.equal(question(await opened("practice", session.id), "q").verdict, "not_recorded");
});

test("a scheduled activity's session opens as its attempt", async () => {
  const row = await attemptRow({
    format: "reading",
    exercise: readingExercise([choice("q1")]),
    responses: { q1: "Deuxième réponse" },
    feedback: feedbackFor([{ questionId: "q1", verdict: "correct", correction: "x", explanation: "y", alternatives: [] }]),
  });
  const session = await db.practiceSession.create({
    data: { kind: "scheduled_activity", status: "completed", questionsJson: "[]" },
  });
  await db.scheduledActivityAttempt.update({ where: { id: row.id }, data: { practiceSessionId: session.id } });
  assert.equal((await opened("practice", session.id)).source, "activity");
});

const lessonRow = (id: string, lessonId: string, correctOption = "B") => ({
  id,
  lessonId,
  questionFrench: `Question ${id} ?`,
  questionEnglish: null,
  optionA: "Réponse A",
  optionB: "Réponse B",
  optionC: "Réponse C",
  optionD: "Réponse D",
  correctOption,
  targetSkill: "detail",
  cefrLevel: "B1",
  explanation: "Explication.",
  distractorNotes: JSON.stringify({ A: "Hors sujet.", B: "Correct.", C: "Trop large.", D: "Faux." }),
});
async function lesson() {
  return db.lesson.create({ data: { title: "Leçon", sourceType: "text", rawText: "x" } });
}

test("quiz attempts: the plain answer map reads the lesson's questions, and notes reach their options", async () => {
  const { id: lessonId } = await lesson();
  await db.quizQuestion.create({ data: lessonRow(`qq-${lessonId}`, lessonId) });
  const attempt = await db.quizAttempt.create({
    data: { lessonId, answersJson: JSON.stringify({ [`qq-${lessonId}`]: "A" }), score: 0, total: 1 },
  });
  const analysis = await opened("quiz", attempt.id);
  const body = bodyOf(analysis.questions[0], "choice");
  assert.equal(analysis.questions[0].verdict, "incorrect");
  assert.equal(body.options[0].yours, true);
  assert.equal(body.options[1].correct, true);
  assert.equal(body.options[0].reason, "Hors sujet.");
  assert.equal(body.options[2].reason, "Trop large.");
});

test("quiz attempts: the envelope holds its own questions; an interrupted one opens only what was answered", async () => {
  const rows = [lessonRow("e1", "gone", "A"), lessonRow("e2", "gone", "B")];
  const full = await db.quizAttempt.create({
    data: { lessonId: "gone", answersJson: JSON.stringify({ answers: { e1: "A", e2: "C" }, questions: rows }), score: 1, total: 2 },
  });
  assert.equal((await opened("quiz", full.id)).questions.length, 2);
  const stopped = await db.quizAttempt.create({
    data: { lessonId: "gone", answersJson: JSON.stringify({ answers: { e1: "A" }, questions: rows, interrupted: true }), score: 1, total: 2 },
  });
  const { body } = await call("quiz", stopped.id);
  assert.deepEqual((body as AnswerAnalysis).questions.map((q) => q.id), ["e1"]);
  assert.ok(!JSON.stringify(body).includes("Question e2"), "the unanswered question stays closed");
});

test("quiz attempts: no questions anywhere says so; unreadable answers don't crash", async () => {
  const attempt = await db.quizAttempt.create({
    data: { lessonId: "nowhere", answersJson: JSON.stringify({ u1q1: "C" }), score: 0, total: 39 },
  });
  assert.equal((await call("quiz", attempt.id)).body.code, "no_questions");
  const bad = await db.quizAttempt.create({ data: { lessonId: "nowhere", answersJson: "pas du json", score: 0, total: 1 } });
  assert.equal((await call("quiz", bad.id)).body.code, "no_questions");
});

const readingUnit = {
  id: "u1",
  type: "everyday",
  documents: [
    { id: "u1-a", kind: "note", title: "Message", body: "Il n’y a plus de lait. Peux-tu en acheter ?", heading: "Cuisine", rows: [["Lait", "Absent"]] },
  ],
  charts: [],
  questions: [
    {
      id: "u1q1",
      questionFrench: "Que doit faire Lucas ?",
      options: { A: "Nettoyer", B: "Acheter du lait", C: "Travailler", D: "Dormir" },
      correctOption: "B",
      sourceIds: ["u1-a"],
      targetSkill: "detail",
      explanation: "Le message le demande.",
      distractorNotes: { A: "Rien sur le ménage.", B: "Correct.", C: "Il rentre déjà.", D: "Rien non plus." },
      evidence: { sourceId: "u1-a", quote: "Peux-tu en acheter ?", reasoning: "La demande est directe." },
    },
    {
      id: "u1q2",
      questionFrench: "Que manque-t-il ?",
      options: { A: "Du pain", B: "Du lait", C: "Du café", D: "Du sel" },
      correctOption: "B",
      sourceIds: ["u1-a"],
      targetSkill: "detail",
      explanation: "x",
      distractorNotes: { A: "x", B: "x", C: "x", D: "x" },
      evidence: { sourceId: "u1-a", quote: "plus de lait", reasoning: "x" },
    },
  ],
};

test("a reading exam: letters, per-option notes, evidence in its document, and an unanswered question", async () => {
  const reference = `lesson-${randomUUID()}`;
  await db.practiceSession.create({
    data: { kind: "reading_exam_set", reference, status: "completed", questionsJson: JSON.stringify([readingUnit]), metaJson: "{}" },
  });
  const quiz = await db.quizAttempt.create({ data: { lessonId: reference, answersJson: JSON.stringify({ u1q1: "A" }), score: 0, total: 2 } });
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference,
      status: "completed",
      questionsJson: JSON.stringify({ u1q1: "A" }),
      metaJson: JSON.stringify({ quizAttemptId: quiz.id, result: { score: 0, total: 2 } }),
    },
  });
  const analysis = await opened("reading_exam", attempt.id);
  const first = question(analysis, "u1q1");
  assert.equal(first.verdict, "incorrect");
  assert.equal(bodyOf(first, "choice").options[0].reason, "Rien sur le ménage.");
  assert.equal(first.evidence[0].reasoning, "La demande est directe.");
  const location = first.evidence[0].location!;
  assert.equal(location.documentId, "u1-a");
  assert.equal(location.turnNumber, null);
  assert.equal(question(analysis, "u1q2").verdict, "not_recorded");
  assert.deepEqual(first.documentIds, ["u1-a"]);
  // The quiz row a reading exam leaves behind opens as that exam, and no other row does.
  assert.equal((await opened("quiz", quiz.id)).source, "reading_exam");
  const other = await db.quizAttempt.create({ data: { lessonId: reference, answersJson: JSON.stringify({ u1q1: "B" }), score: 1, total: 2 } });
  assert.equal((await call("quiz", other.id)).body.code, "no_questions");
});

test("a listening exam: answers by position, evidence in the unit's dialogue; writing exams have nothing to analyse", async () => {
  const unit = {
    id: "u1",
    title: "Annonce",
    instructions: "x",
    documents: [],
    turns: [
      { speaker: "a", text: "Le train partira à midi." },
      { speaker: "b", text: "Merci de votre attention." },
    ],
    spokenPrompt: "",
    visualOptions: [],
    questions: [
      { id: "u1q1", prompt: "Quand part le train ?", options: ["À midi", "Le soir", "Demain", "Jamais"], answer: 0, evidence: "partira à midi", explanation: "L’annonce le dit.", distractors: ["Correct.", "Non.", "Non.", "Non."] },
    ],
    opening: "",
    facts: [],
    plan: { id: "u1", type: "x", level: "B1", count: 1, prep: 0, seconds: 0, min: null, max: null, preview: 0, response: 0, presentation: "written" },
  };
  const set = await db.practiceSession.create({ data: { kind: "competency_exam_set", status: "completed", questionsJson: JSON.stringify([unit]) } });
  const attempt = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: set.id, status: "completed", questionsJson: "[]", metaJson: JSON.stringify({ answers: { u1q1: 1 }, result: { score: 0 } }) },
  });
  const analysis = await opened("competency_exam", attempt.id);
  const first = analysis.questions[0];
  assert.equal(first.verdict, "incorrect");
  assert.equal(bodyOf(first, "choice").options[1].yours, true);
  assert.equal(first.evidence[0].location?.turnNumber, 1);
  assert.equal(analysis.documents[0].blocks[1].speaker, "Voix B");
  const writing = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: set.id, status: "completed", questionsJson: "[]", metaJson: JSON.stringify({ answers: {}, evaluation: {} }) },
  });
  assert.equal((await call("competency_exam", writing.id)).body.code, "no_questions");
});

test("writing and speaking activities have nothing to analyse here", async () => {
  const writing = await attemptRow({ format: "writing", exercise: { format: "writing" }, status: "in_progress" });
  assert.equal((await call("activity", writing.id)).body.code, "no_questions");
});

test("two quotes on the same words share one mark and keep both numbers; ranges side by side stay apart", () => {
  assert.deepEqual(
    mergeRanges([
      { start: 10, end: 14, numbers: [2] },
      { start: 0, end: 5 },
      { start: 3, end: 8, numbers: [1] },
      { start: 14, end: 16, numbers: [3] },
      { start: 15, end: 16, numbers: [4] },
    ]),
    [
      { start: 0, end: 8, numbers: [1] },
      { start: 10, end: 14, numbers: [2] },
      { start: 14, end: 16, numbers: [3, 4] },
    ],
  );
});
