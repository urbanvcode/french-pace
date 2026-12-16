// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { GET } from "../src/app/api/answer-patterns/route";
import { countVerdicts, type AnalysisQuestion, type AnalysisVerdict, type AnswerAnalysis } from "../src/lib/quiz/answer-analysis";
import {
  RECURRING_ATTEMPTS,
  RECURRING_RATE,
  buildPatterns,
  groupResults,
  misses,
  missRate,
  priority,
} from "../src/lib/quiz/patterns";
import { targetOf } from "../src/lib/quiz/targets";
import { loadPatterns } from "../src/lib/server/answer-patterns";

// Pure rules first: hand-built analyses, no database.

const target = (id: string, label = id) => ({ id: `task:${id}`, label });
const question = (
  id: string,
  verdict: AnalysisVerdict,
  options: { target?: ReturnType<typeof target> | null; section?: string | null; prompt?: string; number?: number } = {},
): AnalysisQuestion => ({
  id,
  number: options.number ?? 1,
  prompt: options.prompt ?? `Question ${id} ?`,
  instruction: null,
  sourceText: null,
  errorRange: null,
  heardText: null,
  section: options.section ?? null,
  target: options.target === undefined ? null : options.target,
  verdict,
  body: { kind: "repeat", text: "" },
  explanation: null,
  comment: null,
  evidence: [],
  documentIds: [],
});
const attempt = (
  id: string,
  finishedAt: string | null,
  questions: AnalysisQuestion[],
  formatLabel = "Exercices",
): AnswerAnalysis => ({
  source: "activity",
  id,
  title: `Titre ${id}`,
  formatLabel,
  finishedAt,
  documents: [],
  questions,
  counts: countVerdicts(questions),
});
const form = target("form_choice", "Choisir la forme");
const gap = target("phrase_completion", "Compléter la phrase");

test("a question's target comes from what it stores: skill, then task, then grammar point", () => {
  assert.deepEqual(targetOf({ skill: "main_idea", questionType: "form_choice" }), { id: "skill:main_idea", label: "Idée générale" });
  assert.deepEqual(targetOf({ skill: "chronology" }), { id: "skill:chronology", label: "Reconstruire la chronologie" });
  assert.deepEqual(targetOf({ questionType: "form_choice" }), { id: "task:form_choice", label: "Choisir la forme" });
  assert.deepEqual(targetOf({ questionType: "some_new_task" }), { id: "task:some_new_task", label: "Some new task" });
  assert.deepEqual(targetOf({ grammar: ["", "  Le subjonctif "] }), { id: "grammar:le subjonctif", label: "Le subjonctif" });
});

test("a question that stores no target has none: a free-text objective is worded for one question only", () => {
  assert.equal(targetOf({}), null);
  assert.equal(targetOf({ objective: "Reconnaître les étapes du déménagement.", skill: " ", grammar: [" "] }), null);
});

test("an attempt's chart groups by part, in the order they appear, with the unnamed ones last", () => {
  const groups = groupResults(
    [
      question("a", "correct", { section: "Le dialogue" }),
      question("b", "incorrect"),
      question("c", "partial", { section: "Le message" }),
      question("d", "incorrect", { section: "Le dialogue" }),
      question("e", "not_recorded", { section: "Le message" }),
    ],
    "section",
  );
  assert.deepEqual(
    groups.map((group) => [group.label, group.right, group.partial, group.wrong, group.other, group.scored]),
    [
      ["Le dialogue", 1, 0, 1, 0, 2],
      ["Le message", 0, 1, 0, 1, 1],
      ["Autres questions", 0, 0, 1, 0, 1],
    ],
  );
});

test("one group says nothing a score doesn't, so an attempt with one part or one target has no chart", () => {
  const same = [question("a", "correct", { section: "Le dialogue", target: form }), question("b", "incorrect", { section: "Le dialogue", target: form })];
  assert.deepEqual(groupResults(same, "section"), []);
  assert.deepEqual(groupResults(same, "target"), []);
  assert.deepEqual(groupResults([question("a", "correct"), question("b", "correct")], "target"), []);
  assert.equal(groupResults([question("a", "correct", { target: form }), question("b", "correct", { target: gap })], "target").length, 2);
});

test("a target only seen on an answer that wasn't kept isn't an attempt of its own, and a partly right answer is a miss", () => {
  const patterns = buildPatterns([
    attempt("a1", dated(1), [question("a", "not_recorded", { target: form }), question("b", "partial", { target: gap })]),
    attempt("a2", dated(2), [question("a", "correct", { target: form }), question("b", "partial", { target: gap }), question("c", "correct", { target: gap })]),
  ]);
  const found = Object.fromEntries(patterns.targets.map((entry) => [entry.label, entry]));
  assert.deepEqual([found["Choisir la forme"].attempts, found["Choisir la forme"].missedAttempts], [1, 0]);
  const partial = found["Compléter la phrase"];
  assert.deepEqual([partial.right, partial.partial, partial.wrong, partial.attempts, partial.missedAttempts], [1, 2, 0, 2, 2]);
  assert.equal(missRate(partial), 2 / 3);
  assert.deepEqual(patterns.recurring.map((entry) => entry.label), ["Compléter la phrase"]);
});

test("a choice that wasn't kept is never counted as wrong, in a group or in the totals", () => {
  const [group] = groupResults(
    [question("a", "not_recorded", { target: form }), question("b", "ungraded", { target: form }), question("c", "correct", { target: gap })],
    "target",
  );
  assert.equal(group.label, "Choisir la forme");
  assert.deepEqual([group.right, group.wrong, group.other, group.scored], [0, 0, 2, 0]);
  const patterns = buildPatterns([attempt("x", "2026-11-01T10:00:00Z", [question("a", "not_recorded", { target: form }), question("c", "correct", { target: gap })])]);
  assert.equal(patterns.scored, 1);
  assert.deepEqual(patterns.targets.map((entry) => entry.label), ["Compléter la phrase"]);
});

test("priority weighs misses by how often they happen", () => {
  const tally = (right: number, wrong: number) => ({ id: "x", label: "x", right, partial: 0, wrong, other: 0, scored: right + wrong });
  assert.equal(misses(tally(0, 2)), 2);
  assert.equal(missRate(tally(13, 10)), 10 / 23);
  assert.ok(priority(tally(13, 10)) > priority(tally(0, 2)));
  assert.ok(priority(tally(49, 1)) < priority(tally(1, 1)));
  assert.equal(missRate(tally(0, 0)), 0);
});

const dated = (day: number) => `2026-11-0${day}T10:00:00Z`;

test("a miss comes back only when it happened in two attempts and in enough of the answers", () => {
  assert.equal(RECURRING_ATTEMPTS, 2);
  assert.equal(RECURRING_RATE, 0.3);
  const patterns = buildPatterns([
    // Missed twice in two attempts out of four answers: it comes back.
    attempt("a1", dated(1), [question("q1", "incorrect", { target: form }), question("q2", "correct", { target: gap })]),
    attempt("a2", dated(2), [question("q1", "incorrect", { target: form }), question("q2", "correct", { target: gap })]),
    // Missed once in a single attempt: not yet a pattern.
    attempt("a3", dated(3), [question("q1", "correct", { target: form }), question("q2", "incorrect", { target: gap }), question("q3", "incorrect", { target: target("solo", "Seule fois") })]),
  ]);
  assert.deepEqual(patterns.recurring.map((entry) => entry.label), ["Choisir la forme"]);
  const found = patterns.targets.find((entry) => entry.label === "Choisir la forme")!;
  assert.deepEqual([found.attempts, found.missedAttempts, found.right, found.wrong, found.scored], [3, 2, 1, 2, 3]);
});

test("a target missed many times among many answers doesn't come back", () => {
  const manyRight = Array.from({ length: 12 }, (_, index) => question(`r${index}`, "correct", { target: form }));
  const patterns = buildPatterns([
    attempt("a1", dated(1), [question("w1", "incorrect", { target: form }), ...manyRight]),
    attempt("a2", dated(2), [question("w2", "incorrect", { target: form }), ...manyRight.map((entry) => ({ ...entry, id: `${entry.id}b` }))]),
  ]);
  assert.equal(patterns.targets[0].missedAttempts, 2);
  assert.ok(missRate(patterns.targets[0]) < RECURRING_RATE);
  assert.deepEqual(patterns.recurring, []);
});

test("the newest attempt decides whether a target is still missing, however the attempts are listed", () => {
  const attempts = [
    attempt("old", dated(1), [question("a", "incorrect", { target: form })]),
    attempt("mid", dated(2), [question("a", "incorrect", { target: form })]),
    attempt("new", dated(3), [question("a", "correct", { target: form })]),
  ];
  for (const list of [attempts, [...attempts].reverse()]) {
    const [found] = buildPatterns(list).recurring;
    assert.equal(found.label, "Choisir la forme");
    assert.equal(found.stillMissing, false);
  }
  const still = buildPatterns([attempts[0], attempts[1], attempt("new", dated(3), [question("a", "partial", { target: form })])]);
  assert.equal(still.recurring[0].stillMissing, true);
});

test("what to review next: recurring and still missing first, then the others missed last time, three at most", () => {
  const targets = ["a", "b", "c", "d", "e"].map((id) => target(id, id.toUpperCase()));
  const patterns = buildPatterns([
    attempt("a1", dated(1), [
      question("a", "incorrect", { target: targets[0] }),
      question("b", "incorrect", { target: targets[1] }),
      question("c", "incorrect", { target: targets[2] }),
      question("d", "incorrect", { target: targets[3] }),
      question("e", "correct", { target: targets[4] }),
    ]),
    attempt("a2", dated(2), [
      question("a", "incorrect", { target: targets[0] }),
      question("b", "correct", { target: targets[1] }),
      question("c", "incorrect", { target: targets[2] }),
      question("d", "incorrect", { target: targets[3] }),
      question("e", "incorrect", { target: targets[4] }),
    ]),
  ]);
  // A, C, D come back and are still missing; B came back once and settled; E was missed once, last time.
  assert.deepEqual(patterns.recurring.map((entry) => entry.label).sort(), ["A", "C", "D"]);
  assert.equal(patterns.next.length, 3);
  assert.ok(patterns.next.every((entry) => entry.stillMissing && entry.missedAttempts === 2));
  const more = buildPatterns([
    attempt("a1", dated(1), [question("a", "incorrect", { target: targets[0] }), question("b", "correct", { target: targets[1] })]),
    attempt("a2", dated(2), [question("a", "correct", { target: targets[0] }), question("b", "incorrect", { target: targets[1] })]),
  ]);
  // Neither has come back twice in a row, A settled, B was missed last time.
  assert.deepEqual(more.next.map((entry) => entry.label), ["B"]);
  assert.equal(more.recurring.length, 0);
});

test("each miss keeps its question to reopen, newest first, three at most, with a short stem", () => {
  const long = `Choisissez ${"la bonne forme ".repeat(30)}`;
  const patterns = buildPatterns([
    attempt("a1", dated(1), [question("q", "incorrect", { target: form, number: 4, prompt: "Ancienne" })]),
    attempt("a2", dated(2), [question("q", "incorrect", { target: form, number: 2, prompt: long }), question("r", "partial", { target: form, number: 3 })]),
    attempt("a3", dated(3), [question("q", "incorrect", { target: form, number: 1, prompt: "Récente" })]),
    attempt("a4", dated(4), [question("q", "incorrect", { target: form, number: 9, prompt: "La plus récente" })]),
  ]);
  const { missed } = patterns.targets[0];
  assert.equal(missed.length, 3);
  assert.deepEqual(missed.map((entry) => [entry.attempt.id, entry.questionId, entry.number]), [["a4", "q", 9], ["a3", "q", 1], ["a2", "q", 2]]);
  assert.deepEqual([missed[0].attempt.source, missed[0].attempt.title], ["activity", "Titre a4"]);
  const stem = buildPatterns([attempt("a", dated(1), [question("q", "incorrect", { target: form, prompt: long })])]).targets[0].missed[0].prompt;
  assert.ok(stem.length <= 140 && stem.endsWith("…"), stem);
});

test("a period keeps the attempts inside it, and one with no date only shows when there's no period", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const attempts = [
    attempt("recent", "2026-11-08T10:00:00Z", [question("a", "incorrect", { target: form })]),
    attempt("old", "2026-09-01T10:00:00Z", [question("a", "incorrect", { target: gap })]),
    attempt("undated", null, [question("a", "incorrect", { target: gap })]),
  ];
  assert.equal(buildPatterns(attempts, { now }).attempts, 3);
  const week = buildPatterns(attempts, { now, days: 7 });
  assert.equal(week.attempts, 1);
  assert.deepEqual(week.targets.map((entry) => entry.label), ["Choisir la forme"]);
  assert.equal(buildPatterns(attempts, { now, days: 90 }).attempts, 2);
});

test("a format filter narrows the counts but keeps every format of the period to choose from", () => {
  const attempts = [
    attempt("e1", dated(1), [question("a", "incorrect", { target: form })], "Exercices"),
    attempt("e2", dated(2), [question("a", "incorrect", { target: form })], "Exercices"),
    attempt("g1", dated(3), [question("a", "incorrect", { target: gap })], "Grammaire"),
  ];
  const patterns = buildPatterns(attempts, { format: "Grammaire" });
  assert.equal(patterns.attempts, 1);
  assert.deepEqual(patterns.targets.map((entry) => entry.label), ["Compléter la phrase"]);
  assert.deepEqual(patterns.formats, [{ label: "Exercices", count: 2 }, { label: "Grammaire", count: 1 }]);
});

test("questions without a target are counted in the totals and named, not hidden in a bar", () => {
  const patterns = buildPatterns([attempt("a", dated(1), [question("a", "correct"), question("b", "incorrect"), question("c", "correct", { target: form })])]);
  assert.deepEqual([patterns.scored, patterns.right, patterns.withoutTarget], [3, 2, 2]);
  assert.equal(patterns.targets.length, 1);
});

test("nothing to count gives empty lists, not an error", () => {
  const none = buildPatterns([]);
  assert.deepEqual([none.attempts, none.scored, none.targets, none.recurring, none.next, none.formats], [0, 0, [], [], [], []]);
});

// The reading of real rows. Test files share one database and run side by side, so these read only their
// own rows: each names a grammar point of its own, and its attempts are dated far ahead so they come first.

const tag = randomUUID().slice(0, 8);
// A grammar point is the one target that takes any wording, so each test can name its own.
const label = (name: string) => `Point ${tag} ${name}`;
const scheduleIds: string[] = [];
const attemptIds: string[] = [];
const sessionIds: string[] = [];
const quizIds: string[] = [];
let day = 0;
const later = () => new Date(Date.UTC(2099, 0, 1 + day++));
async function schedule() {
  const row = await db.studySchedule.create({
    data: {
      title: "Tendances",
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
  scheduleIds.push(row.id);
  return row.id;
}
const right = `Juste ${tag}`;
const wrong = `Faux ${tag}`;
const choice = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  question: `Question ${id} ${tag} ?`,
  options: [wrong, right, `Autre ${tag}`, `Encore ${tag}`],
  correctIndex: 1,
  explanation: `La règle le dit ${tag}.`,
  explanationEnglish: "The rule says so.",
  responseType: "choice",
  practiceFormat: "choice",
  ...extra,
});
async function activity(input: {
  objective?: string;
  questions: Record<string, unknown>[];
  answers: Record<string, string>;
  status?: string;
  format?: string;
  completedAt?: Date;
  raw?: string;
}) {
  const status = input.status ?? "completed";
  // The stored schema wants at least three questions; the extra ones are left unanswered, so they count for nothing.
  const questions = [...input.questions, ...Array.from({ length: Math.max(3 - input.questions.length, 0) }, (_, index) => choice(`filler${index}`))];
  const exercise = { format: "interactive", title: "Exercices du jour", instructions: "Faites les exercices.", questions, hints: [], positionsBalanced: true };
  const verdicts = Object.entries(input.answers).map(([questionId, text]) => ({
    questionId,
    verdict: text === right ? "correct" : "incorrect",
  }));
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: await schedule(),
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "grammar", title: "Activité", minutes: 10, cefrLevel: "B1", ...(input.objective ? { objective: input.objective } : {}) }),
      format: input.format ?? "interactive",
      generatedJson: input.raw ?? JSON.stringify(exercise),
      responseJson: JSON.stringify(input.answers),
      feedbackJson: JSON.stringify({ summary: "Bilan", nextStep: "Suite", answers: verdicts }),
      status,
      provider: "openai",
      completedAt: status === "completed" ? (input.completedAt ?? later()) : null,
    },
  });
  attemptIds.push(row.id);
  return row.id;
}
const mine = async (filter = {}, limit?: number) => {
  const patterns = await loadPatterns(filter, limit);
  const byLabel = new Map(patterns.targets.map((entry) => [entry.label, entry]));
  return { patterns, byLabel };
};

test("real rows: finished attempts are read, others and unreadable ones drop out, and the counts agree", async () => {
  const form = { grammarTargets: [label("form")] };
  await activity({
    objective: `Objectif ${tag}`,
    questions: [choice("q1", form), choice("q2"), choice("q3", form)],
    answers: { q1: wrong, q2: wrong, q3: right },
  });
  await activity({ questions: [choice("q1", form)], answers: { q1: wrong } });
  await activity({ questions: [choice("q1", form)], answers: { q1: wrong }, status: "in_progress" });
  await activity({ questions: [choice("q1", form)], answers: { q1: wrong }, format: "writing" });
  await activity({ questions: [], answers: {}, raw: "{ not json" });
  const { patterns, byLabel } = await mine();
  const found = byLabel.get(label("form"))!;
  // The unfinished, writing and unreadable attempts add nothing: two attempts, three answers, one right.
  assert.deepEqual([found.right, found.wrong, found.partial, found.attempts, found.missedAttempts], [1, 2, 0, 2, 2]);
  // A question that stores no task of its own takes its activity's objective.
  const objective = byLabel.get(`Objectif ${tag}`)!;
  assert.deepEqual([objective.wrong, objective.attempts], [1, 1]);
  assert.ok(patterns.recurring.some((entry) => entry.label === label("form")));
  assert.equal(patterns.truncated, false);
  assert.ok(patterns.formats.some((entry) => entry.label === "Exercices" && entry.count >= 2));
  assert.equal(found.missed[0].attempt.source, "activity");
  assert.ok(attemptIds.includes(found.missed[0].attempt.id));
});

test("real rows: a period leaves out older attempts before they are read, and a format keeps its own", async () => {
  const old = { grammarTargets: [label("old")] };
  await activity({ questions: [choice("q1", old)], answers: { q1: wrong }, completedAt: new Date(Date.now() - 400 * 86_400_000) });
  assert.ok((await mine({ days: 3650 })).byLabel.has(label("old")));
  assert.ok(!(await mine({ days: 30 })).byLabel.has(label("old")));
  assert.ok(!(await mine({ format: "Grammaire" })).byLabel.has(label("form")));
  assert.ok((await mine({ format: "Exercices" })).byLabel.has(label("form")));
});

test("real rows: more attempts than the limit leaves out the oldest and says so", async () => {
  const first = { grammarTargets: [label("limit1")] };
  const second = { grammarTargets: [label("limit2")] };
  const third = { grammarTargets: [label("limit3")] };
  await activity({ questions: [choice("q1", first)], answers: { q1: wrong } });
  await activity({ questions: [choice("q1", second)], answers: { q1: wrong } });
  await activity({ questions: [choice("q1", third)], answers: { q1: wrong } });
  const { patterns, byLabel } = await mine({}, 2);
  assert.equal(patterns.truncated, true);
  assert.equal(patterns.attempts, 2);
  assert.ok(byLabel.has(label("limit3")) && byLabel.has(label("limit2")));
  assert.ok(!byLabel.has(label("limit1")));
  assert.equal((await mine({}, 3000)).patterns.truncated, false);
});

const lessonQuestion = (id: string, lessonId: string) => ({
  id,
  lessonId,
  questionFrench: `Question ${id} ?`,
  questionEnglish: null,
  optionA: "Réponse A",
  optionB: "Réponse B",
  optionC: "Réponse C",
  optionD: "Réponse D",
  correctOption: "B",
  targetSkill: "claim_evidence",
  cefrLevel: "B1",
  explanation: "Explication.",
  distractorNotes: JSON.stringify({ A: "x", B: "x", C: "x", D: "x" }),
});
const readingUnit = {
  id: "u1",
  type: "everyday",
  documents: [{ id: "u1-a", kind: "note", title: "Message", body: "Il n’y a plus de lait. Peux-tu en acheter ?", heading: "Cuisine", rows: [["Lait", "Absent"]] }],
  charts: [],
  questions: [
    {
      id: "u1q1",
      questionFrench: "Que doit faire Lucas ?",
      options: { A: "Nettoyer", B: "Acheter du lait", C: "Travailler", D: "Dormir" },
      correctOption: "B",
      sourceIds: ["u1-a"],
      targetSkill: "inference",
      explanation: "Le message le demande.",
      distractorNotes: { A: "x", B: "x", C: "x", D: "x" },
      evidence: { sourceId: "u1-a", quote: "Peux-tu en acheter ?", reasoning: "x" },
    },
  ],
};

test("real rows: a lesson quiz counts under its skill, and a reading exam counts once, not again as its quiz row", async () => {
  const lesson = await db.lesson.create({ data: { title: "Leçon", sourceType: "text", rawText: "x" } });
  await db.quizQuestion.create({ data: lessonQuestion(`qq-${lesson.id}`, lesson.id) });
  const lessonQuiz = await db.quizAttempt.create({
    data: { lessonId: lesson.id, answersJson: JSON.stringify({ [`qq-${lesson.id}`]: "A" }), score: 0, total: 1, createdAt: later() },
  });
  quizIds.push(lessonQuiz.id);
  const reference = `lesson-${randomUUID()}`;
  const set = await db.practiceSession.create({
    data: { kind: "reading_exam_set", reference, status: "completed", questionsJson: JSON.stringify([readingUnit]), metaJson: "{}" },
  });
  const mirror = await db.quizAttempt.create({ data: { lessonId: reference, answersJson: JSON.stringify({ u1q1: "A" }), score: 0, total: 1, createdAt: later() } });
  const exam = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference,
      status: "completed",
      questionsJson: JSON.stringify({ u1q1: "A" }),
      metaJson: JSON.stringify({ quizAttemptId: mirror.id, result: { score: 0, total: 1 } }),
      completedAt: later(),
    },
  });
  quizIds.push(mirror.id);
  sessionIds.push(set.id, exam.id);
  const { patterns, byLabel } = await mine();
  assert.equal(byLabel.get("Affirmation et preuve")?.missed.some((miss) => miss.attempt.source === "quiz" && miss.attempt.id === lessonQuiz.id), true);
  assert.ok(patterns.formats.some((entry) => entry.label === "Leçon"));
  // The exam's one answer is counted once: its mirrored quiz row adds nothing of its own.
  const misses = byLabel.get("Inférence")!.missed;
  assert.equal(misses.filter((miss) => miss.attempt.id === exam.id).length, 1);
  assert.equal(misses.filter((miss) => miss.attempt.id === mirror.id).length, 0);
});

test("the endpoint answers with counts only: no answer key, no source text, no options", async () => {
  await activity({
    questions: [choice("q1", { grammarTargets: [label("secret")], sourceText: `Texte source ${tag} secret.` })],
    answers: { q1: wrong },
  });
  const response = await GET(new Request("http://local/api/answer-patterns"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const raw = await response.text();
  for (const secret of [`Texte source ${tag}`, right, `Autre ${tag}`, "correctIndex", `La règle le dit ${tag}`]) assert.ok(!raw.includes(secret), secret);
  const body = JSON.parse(raw);
  const found = body.targets.find((entry: { label: string }) => entry.label === label("secret"));
  assert.match(found.missed[0].prompt, new RegExp(`Question q1 ${tag}`));
});

test("the endpoint refuses a period that isn't a number of days", async () => {
  for (const query of ["days=abc", "days=0", "days=99999", `format=${"x".repeat(81)}`]) {
    const response = await GET(new Request(`http://local/api/answer-patterns?${query}`));
    assert.ok(response.status >= 400 && response.status < 500, `${query} → ${response.status}`);
  }
  assert.equal((await GET(new Request("http://local/api/answer-patterns?days=30&format=Exercices"))).status, 200);
});

after(async () => {
  await db.scheduledActivityAttempt.deleteMany({ where: { id: { in: attemptIds } } });
  await db.quizAttempt.deleteMany({ where: { id: { in: quizIds } } });
  await db.practiceSession.deleteMany({ where: { id: { in: sessionIds } } });
  await db.studySchedule.deleteMany({ where: { id: { in: scheduleIds } } });
});
