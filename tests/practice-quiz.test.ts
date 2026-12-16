// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  attemptCountOf,
  currentOf,
  firstTryCount,
  gradeFromFeedback,
  practiceReviewItems,
  readLocalPractice,
  responseFor,
  snapshotFromRestored,
  toPracticeQuestions,
  withNewerLocalDraft,
  type Feedback,
  type PracticeResponse,
  type PracticeRestored,
  type PublicQuestion,
} from "../src/components/practice-quiz";
import { createQuizSession } from "../src/components/quiz-system/quiz-session";
import { assessInteractiveAnswer, practiceIsTypedOnly, publicInteractiveFields, type InteractiveQuestion } from "../src/lib/interactive-practice";
import real from "./fixtures/real-practice-questions.json";

type Stored = InteractiveQuestion & { id: string; question: string; options: string[]; correctIndex: number; explanation: string };
const pool = real as unknown as Record<"choice" | "tiles" | "matching" | "conversation" | "repeat" | "text", Stored[]>;
// Real questions come from different sessions, so their short ids repeat across kinds.
const uniqueId = (q: Stored) => `${q.responseType ?? "choice"}-${q.id}`;
const publicOf = (q: Stored): PublicQuestion =>
  ({ id: uniqueId(q), question: q.question, options: q.options, ...publicInteractiveFields(q) }) as PublicQuestion;
const feedback = (over: Partial<Feedback> = {}): Feedback => ({
  correct: true,
  verdict: "correct",
  correctIndex: 0,
  explanation: "Parce que.",
  score: 1,
  answered: 1,
  total: 1,
  ...over,
});
const restoredOf = (over: Partial<PracticeRestored>): PracticeRestored => ({
  recorded: {},
  attempts: {},
  index: 0,
  responseText: "",
  choice: null,
  feedback: null,
  finished: false,
  ...over,
});

test("a public question reaches the shell with no key, in the right format", () => {
  const list = [pool.choice[0], pool.tiles[0], pool.matching[0], pool.conversation[0], pool.repeat[0], pool.text[0]].map(publicOf);
  const questions = toPracticeQuestions(list);
  assert.deepEqual(
    questions.map((question) => question.kind),
    ["choice", "build", "match", "gapText", "repeat", "legacyTyped"],
  );
  const text = JSON.stringify(questions);
  assert.ok(!text.includes("correctIndex"));
  assert.ok(!text.includes("expectedAnswer"));
  assert.ok(!text.includes("acceptedAnswers"));
  assert.ok(!text.includes('"pairs"'));
});

test("every click format sends what the route's own grader accepts as right", () => {
  const build = pool.tiles[0];
  const [buildQuestion] = toPracticeQuestions([publicOf(build)]);
  const tiles = (build.expectedAnswer as string).split(/\s+/u).map((word) => build.tokens!.indexOf(word));
  assert.ok(tiles.every((index) => index >= 0));
  const built = responseFor(buildQuestion, tiles);
  assert.equal(assessInteractiveAnswer(build, undefined, built.responseText).verdict, "correct");

  const match = pool.matching[0];
  const [matchQuestion] = toPracticeQuestions([publicOf(match)]);
  const pairs = Object.fromEntries(match.pairs!.map((pair) => [pair.left, pair.right]));
  assert.equal(assessInteractiveAnswer(match, undefined, responseFor(matchQuestion, pairs).responseText).verdict, "correct");

  const gaps = pool.conversation[0];
  const [gapQuestion] = toPracticeQuestions([publicOf(gaps)]);
  const chosen = Object.fromEntries(gaps.gaps!.map((gap) => [gap.id, gap.correctIndex])) as Record<string, number>;
  assert.equal(assessInteractiveAnswer(gaps, undefined, responseFor(gapQuestion, chosen).responseText).verdict, "correct");

  const repeat = pool.repeat[0];
  const [repeatQuestion] = toPracticeQuestions([publicOf(repeat)]);
  assert.equal(assessInteractiveAnswer(repeat, undefined, responseFor(repeatQuestion, true).responseText).verdict, "correct");

  const [choiceQuestion] = toPracticeQuestions([publicOf(pool.choice[0])]);
  assert.deepEqual(responseFor(choiceQuestion, 2), { answer: 2 });
});

test("a grade takes each format's key from the correction, and only from there", () => {
  const [choice, match, gaps, build, typed] = toPracticeQuestions(
    [pool.choice[0], pool.matching[0], pool.conversation[0], pool.tiles[0], pool.text[0]].map(publicOf),
  );
  assert.deepEqual(gradeFromFeedback(choice, feedback({ correctIndex: 2, correct: false, verdict: "incorrect" })).verdict, "incorrect");
  assert.equal((gradeFromFeedback(choice, feedback({ correctIndex: 2 })) as { correctIndex?: number }).correctIndex, 2);
  // Older feedback has only `correct`.
  assert.equal(gradeFromFeedback(choice, feedback({ verdict: undefined, correct: false })).verdict, "incorrect");
  assert.deepEqual(
    (gradeFromFeedback(match, feedback({ correctedQuestion: { pairs: [{ left: "a", right: "b" }] } as PublicQuestion })) as { pairs?: unknown }).pairs,
    [{ left: "a", right: "b" }],
  );
  assert.deepEqual(
    (gradeFromFeedback(gaps, feedback({ correctedQuestion: { gaps: [{ id: "g", options: ["x", "y"], correctIndex: 1 }] } as unknown as PublicQuestion })) as { correct?: unknown }).correct,
    { g: 1 },
  );
  assert.equal((gradeFromFeedback(build, feedback({ expectedAnswer: "Une phrase." })) as { answer?: string }).answer, "Une phrase.");
  assert.equal((gradeFromFeedback(typed, feedback({ expectedAnswer: "malgré" })) as { expectedAnswer?: string }).expectedAnswer, "malgré");
  assert.equal(gradeFromFeedback(build, feedback({ attemptId: "a1" })).feedback.attemptId, "a1");
});

test("a restored session shows its corrections and answers", () => {
  const list = [pool.choice[0], pool.tiles[0]].map(publicOf);
  const questions = toPracticeQuestions(list);
  const tile = pool.tiles[0].tokens![0];
  const snapshot = snapshotFromRestored(
    questions,
    restoredOf({
      index: 1,
      recorded: { [list[0].id]: { choice: 1, feedback: feedback() } },
      attempts: { [list[0].id]: [{ choice: 0, feedback: feedback() }, { choice: 1, feedback: feedback() }] },
      responseText: tile,
    }),
    { flags: [list[1].id] },
  );
  assert.equal(snapshot.answers![list[0].id], 1);
  assert.ok(snapshot.grades![list[0].id]);
  assert.equal(snapshot.attempts![list[0].id], 1);
  assert.deepEqual(snapshot.answers![list[1].id], [pool.tiles[0].tokens!.indexOf(tile)]);
  assert.equal(snapshot.index, 1);
  assert.deepEqual(snapshot.flags, [list[1].id]);
});

test("a second try left open comes back open, and the record keeps its last answer", () => {
  const list = [pool.choice[0]].map(publicOf);
  const questions = toPracticeQuestions(list);
  const recorded = { [list[0].id]: { choice: 1, feedback: feedback({ correct: false, verdict: "incorrect" }) } };
  const open = snapshotFromRestored(questions, restoredOf({ recorded, feedback: null }));
  assert.equal(open.grades![list[0].id], undefined);
  assert.equal(open.answers![list[0].id], undefined);
  assert.equal(open.attempts![list[0].id], 1);
  const shown = snapshotFromRestored(questions, restoredOf({ recorded, feedback: recorded[list[0].id].feedback }));
  assert.ok(shown.grades![list[0].id]);
  assert.equal(shown.answers![list[0].id], 1);
});

test("an old typed answer stays readable with its correction, and is never reopened", () => {
  const list = [pool.text[0]].map(publicOf);
  const questions = toPracticeQuestions(list);
  const recorded = { [list[0].id]: { choice: -1, responseText: "malgré", feedback: feedback({ correct: false, verdict: "incorrect", expectedAnswer: "grâce à" }) } };
  const snapshot = snapshotFromRestored(questions, restoredOf({ recorded }));
  assert.equal(snapshot.answers![list[0].id], "malgré");
  assert.ok(snapshot.grades![list[0].id]);
});

test("the browser's old record reads, a bad one doesn't, and it never needs the new fields", () => {
  const session = { id: "s", questions: [publicOf(pool.choice[0])] };
  const firstId = uniqueId(pool.choice[0]);
  const recorded = { [firstId]: { choice: 0, feedback: feedback() } };
  const old = readLocalPractice(JSON.stringify({ session, index: 0, choice: 0, recorded, feedback: feedback() }));
  assert.ok(old);
  assert.deepEqual(old.attempts, { [firstId]: [recorded[firstId]] });
  assert.equal(old.responseText, "");
  assert.equal(old.finished, false);
  assert.equal(readLocalPractice("{not json"), null);
  assert.equal(readLocalPractice(null), null);
  assert.equal(readLocalPractice(JSON.stringify({ session, index: 5 })), null);
  assert.equal(readLocalPractice(JSON.stringify({ session, index: -1 })), null);
  assert.equal(readLocalPractice(JSON.stringify({ session: { id: "s" }, index: 0 })), null);
});

test("a newer local draft only wins over the server's snapshot of the very same state", () => {
  const questions = [publicOf(pool.choice[0]), publicOf(pool.choice[1])];
  const first = { choice: 0, feedback: feedback({ attemptId: "a" }) };
  const server = {
    id: "s",
    questions,
    restored: restoredOf({ recorded: { x: first }, index: 0, updatedAt: "2026-11-07T10:00:00.000Z" }),
  };
  const local = {
    ...restoredOf({ recorded: { x: first }, index: 1, choice: 2 }),
    session: { id: "s", questions },
    savedAt: Date.parse("2026-11-07T10:00:01.000Z"),
  };
  assert.equal(withNewerLocalDraft(server, local).restored?.index, 1);
  assert.equal(withNewerLocalDraft(server, local).restored?.choice, 2);
  for (const other of [
    { ...local, session: { id: "other", questions } },
    { ...local, savedAt: Date.parse("2026-11-07T09:00:00.000Z") },
    { ...local, feedback: feedback() },
    { ...local, finished: true },
    { ...local, recorded: {} },
    { ...local, recorded: { x: { choice: 0, feedback: feedback({ attemptId: "b" }) } } },
    { ...local, index: 9 },
  ])
    assert.equal(withNewerLocalDraft(server, other).restored?.index, 0);
  assert.equal(withNewerLocalDraft(server, null), server);
});

test("the record and the cursor say what the old screen said", () => {
  const list = [pool.choice[0], pool.tiles[0]].map(publicOf);
  const questions = toPracticeQuestions(list);
  const grade = gradeFromFeedback(questions[0], feedback());
  assert.deepEqual(currentOf(questions, { answers: { [list[0].id]: 2 }, grades: { [list[0].id]: grade }, index: 0 }), {
    index: 0,
    responseText: "",
    choice: 2,
    feedback: grade.feedback,
  });
  const tile = pool.tiles[0].tokens![0];
  assert.deepEqual(currentOf(questions, { answers: { [list[1].id]: [0] }, grades: {}, index: 1 }), {
    index: 1,
    responseText: tile,
    choice: null,
    feedback: null,
  });
  const recorded: Record<string, PracticeResponse> = {
    a: { choice: 0, feedback: feedback({ attemptNumber: 3, firstAttemptCorrect: false }) },
    b: { choice: 0, feedback: feedback({}) },
  };
  assert.equal(attemptCountOf(recorded), 4);
  assert.equal(firstTryCount(recorded), 1);
});

test("results rows follow the stored verdict, and a question never answered holds no key", () => {
  const choice = publicOf(pool.choice[0]);
  const match = publicOf(pool.matching[0]);
  const typed = publicOf(pool.text[0]);
  const tiles = publicOf(pool.tiles[0]);
  const items = practiceReviewItems([choice, match, typed, tiles], {
    [choice.id]: {
      choice: 1,
      feedback: feedback({ correct: false, verdict: "incorrect", correctIndex: pool.choice[0].correctIndex, explanation: "La raison." }),
    },
    [match.id]: {
      choice: -1,
      responseText: JSON.stringify(pool.matching[0].pairs),
      feedback: feedback({ correctedQuestion: { ...match, pairs: pool.matching[0].pairs } }),
    },
    [tiles.id]: {
      choice: -1,
      responseText: pool.tiles[0].expectedAnswer,
      feedback: feedback({ verdict: "partial", expectedAnswer: pool.tiles[0].expectedAnswer }),
    },
  });
  assert.deepEqual(
    items.map((item) => item.verdict),
    ["incorrect", "correct", "not_recorded", "partial"],
  );
  assert.deepEqual(items.map((item) => item.number), [1, 2, 3, 4]);
  assert.equal(items[0].explanation, "La raison.");
  assert.equal(items[0].body.kind, "choice");
  assert.equal(items[1].body.kind, "pairs");
  assert.equal(items[2].body.kind, "sentence");
  assert.equal(items[3].body.kind, "sentence");
  const never = JSON.stringify(items[2]);
  assert.ok(!never.includes(String(pool.text[0].expectedAnswer)));
});

test("only a question with no click form counts as typed", () => {
  assert.equal(practiceIsTypedOnly({ responseType: "text" }), true);
  assert.equal(practiceIsTypedOnly({ responseType: "listening_gaps" }), true);
  assert.equal(practiceIsTypedOnly({ responseType: "something-new" }), true);
  assert.equal(practiceIsTypedOnly({ options: [] }), true);
  for (const responseType of ["matching", "conversation", "tiles", "repeat"]) assert.equal(practiceIsTypedOnly({ responseType }), false);
  assert.equal(practiceIsTypedOnly({ options: ["a", "b"] }), false);
  assert.equal(practiceIsTypedOnly({ responseType: "choice", options: ["a", "b"] }), false);
  assert.equal(practiceIsTypedOnly({ responseType: "text", task: {} }), false);
});

/* ---- The shell's `readOnly` rule ---- */

type Q = { id: string };
function readOnlySession() {
  const grades: string[] = [];
  const session = createQuizSession<Q, number, { verdict: "correct" }, string>({
    mode: "practice-immediate",
    retryable: true,
    readOnly: (question) => question.id === "typed",
    adapter: {
      load: async () => ({ questions: [{ id: "a" }, { id: "typed" }] }),
      save: async () => {},
      grade: async ({ questionId }) => {
        grades.push(questionId);
        return { verdict: "correct" };
      },
      finish: async () => ({ result: "done" }),
    },
  });
  return { session, grades };
}

test("a read-only question has no check, is never graded and doesn't hold up the end", async () => {
  const { session, grades } = readOnlySession();
  await session.load();
  assert.equal(session.primaryAction(), "check");
  session.answer("a", 1);
  await session.check();
  session.moveTo(1);
  assert.equal(session.getState().index, 1);
  assert.equal(session.primaryAction(), "finish");
  await session.check();
  assert.deepEqual(grades, ["a"]);
  assert.equal(session.doneCount(), 2);
  await session.finish();
  assert.equal(session.getState().phase, "finished");
});

test("a read-only question that was graded keeps its correction and offers no second try", async () => {
  const session = createQuizSession<Q, number, { verdict: "correct" }, string>({
    mode: "practice-immediate",
    retryable: true,
    readOnly: () => true,
    adapter: {
      load: async () => ({ questions: [{ id: "typed" }], saved: { grades: { typed: { verdict: "correct" } } } }),
      save: async () => {},
      grade: async () => ({ verdict: "correct" }),
      finish: async () => ({ result: "done" }),
    },
  });
  await session.load();
  assert.equal(session.view("typed").grade?.verdict, "correct");
  session.tryAgain("typed");
  assert.equal(session.view("typed").grade?.verdict, "correct");
});

test("a read-only question is not graded even when its old draft counts as an answer", async () => {
  const graded: string[] = [];
  const session = createQuizSession<Q, number, { verdict: "correct" }, string>({
    mode: "practice-immediate",
    readOnly: () => true,
    isAnswered: () => true,
    adapter: {
      load: async () => ({ questions: [{ id: "typed" }], saved: { answers: { typed: 1 } } }),
      save: async () => {},
      grade: async ({ questionId }) => {
        graded.push(questionId);
        return { verdict: "correct" };
      },
      finish: async () => ({ result: "done" }),
    },
  });
  await session.load();
  await session.check();
  assert.deepEqual(graded, []);
  assert.equal(session.view("typed").grade, null);
});

test("without `readOnly`, and outside immediate mode, nothing changes", async () => {
  const plain = createQuizSession<Q, number, { verdict: "correct" }, string>({
    mode: "practice-immediate",
    adapter: {
      load: async () => ({ questions: [{ id: "typed" }] }),
      save: async () => {},
      grade: async () => ({ verdict: "correct" }),
      finish: async () => ({ result: "done" }),
    },
  });
  await plain.load();
  assert.equal(plain.primaryAction(), "check");
  assert.equal(plain.doneCount(), 0);
  const batch = createQuizSession<Q, number, { verdict: "correct" }, string>({
    mode: "practice-batch",
    readOnly: () => true,
    adapter: {
      load: async () => ({ questions: [{ id: "typed" }] }),
      save: async () => {},
      finish: async () => ({ result: "done" }),
    },
  });
  await batch.load();
  assert.equal(batch.doneCount(), 0);
});

/* ---- What's gone ---- */

test("the old question card and results are gone from the runner", () => {
  const screen = fs.readFileSync("src/components/PracticeRunner.tsx", "utf8");
  const css = fs.readFileSync("src/components/PracticeRunner.module.css", "utf8");
  for (const old of ["revision-answer-option", "grammar-practice-result", "PracticeQuestionPrompt", "InteractivePracticeAnswer", "<textarea", "<input"])
    assert.ok(!screen.includes(old), old);
  assert.ok(!/#[0-9a-f]{3,8}\b/iu.test(css));
  const globals = fs.readFileSync("src/app/globals.css", "utf8");
  assert.ok(!globals.includes(".grammar-result-"));
  assert.ok(globals.includes(".grammar-v3-quiz-dialog > .practice-runner"));
});
