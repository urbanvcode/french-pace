// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { GET as quizGet, POST as quizPost } from "../src/app/api/quiz/route";
import { createLessonQuizAdapter, type LessonQuizStorage } from "../src/components/quiz/lesson-quiz-adapter";
import {
  formatClock,
  formatElapsedTime,
  lettersFor,
  readLessonDraft,
  describeStoredAnswer,
  readStoredAttempt,
  storedAttemptRows,
  toLessonGrade,
  toLessonQuizQuestion,
  writeLessonDraft,
  type PublicQuestion,
} from "../src/components/quiz/lesson-quiz";
import { db } from "../src/lib/db";
import { lessonQuizResults } from "../src/lib/server/lesson-quiz-results";

const row = (id: string, correctOption = "B", lessonId = "lesson-x") => ({
  id,
  lessonId,
  questionFrench: `Question ${id} ?`,
  questionEnglish: null,
  optionA: `Réponse A de ${id}`,
  optionB: `Réponse B de ${id}`,
  optionC: `Réponse C de ${id}`,
  optionD: `Réponse D de ${id}`,
  correctOption,
  targetSkill: "detail",
  cefrLevel: "B1",
  explanation: `Le texte dit ${correctOption} pour ${id}.`,
  distractorNotes: JSON.stringify({ A: "Hors sujet.", B: "", C: "Trop large.", D: "Non mentionné." }),
});
const publicRow = ({ id, questionFrench, optionA, optionB, optionC, optionD, targetSkill, cefrLevel }: ReturnType<typeof row>): PublicQuestion => ({
  id, questionFrench, optionA, optionB, optionC, optionD, targetSkill, cefrLevel,
});
const publicOf = (rows: ReturnType<typeof row>[]): PublicQuestion[] => rows.map(publicRow);

/* ---- What this browser keeps ---- */

test("a draft the old screen wrote still opens: letters become positions and flags stay", () => {
  const draft = readLessonDraft(
    JSON.stringify({ answers: { a: "B", b: "D", c: "Z", d: 2 }, flags: ["a", 7], index: 3, sessionId: null, elapsedSeconds: 125, stopped: true }),
  );
  assert.deepEqual(draft?.answers, { a: 1, b: 3 });
  assert.deepEqual(draft?.flags, ["a"]);
  assert.equal(draft?.index, 3);
  assert.equal(draft?.elapsedSeconds, 125);
  assert.equal(draft?.stopped, true);
  assert.equal(draft?.sessionId, null);
  assert.equal(draft?.attemptId, undefined);
});

test("a series is only kept with its questions; one without them falls back to the lesson's", () => {
  const questions = publicOf([row("s1"), row("s2")]);
  const withQuestions = readLessonDraft(JSON.stringify({ answers: {}, sessionId: "sess", questions }));
  assert.equal(withQuestions?.sessionId, "sess");
  assert.equal(withQuestions?.questions?.length, 2);
  assert.equal(readLessonDraft(JSON.stringify({ answers: {}, sessionId: "sess" }))?.sessionId, null);
  assert.equal(readLessonDraft(JSON.stringify({ answers: {}, sessionId: "sess", questions: [{ id: "x" }] }))?.sessionId, null);
});

test("a draft with a result is a finished test of the old screen: it opens nothing", () => {
  assert.equal(readLessonDraft(JSON.stringify({ answers: { a: "A" }, result: { score: 1, total: 1, questions: [] } })), null);
});

test("garbage, arrays and nothing at all read as no draft; bad numbers fall back", () => {
  for (const raw of [null, undefined, "", "{pas du json", "[]", "null", "3"]) assert.equal(readLessonDraft(raw as string), null, String(raw));
  const draft = readLessonDraft(JSON.stringify({ answers: {}, index: -2, elapsedSeconds: 1.5, stopped: "yes" }));
  assert.equal(draft?.index, 0);
  assert.equal(draft?.elapsedSeconds, 0);
  assert.equal(draft?.stopped, false);
});

test("what is written stays in letters, so the old screen could still read it, and reads back the same", () => {
  const questions = publicOf([row("s1")]);
  const written = writeLessonDraft({ answers: { a: 0, b: 3 }, flags: ["b"], index: 1, sessionId: "sess", questions, elapsedSeconds: 9, stopped: false, attemptId: "att" });
  const parsed = JSON.parse(written);
  assert.deepEqual(parsed.answers, { a: "A", b: "D" });
  assert.equal(parsed.attemptId, "att");
  assert.equal(parsed.questions.length, 1);
  assert.deepEqual(readLessonDraft(written)?.answers, { a: 0, b: 3 });
  // A lesson's own questions are never copied into the draft.
  const own = JSON.parse(writeLessonDraft({ answers: {}, flags: [], index: 0, sessionId: null, questions, elapsedSeconds: 0, stopped: false }));
  assert.equal(own.questions, undefined);
});

test("letters go to the server only for questions that exist", () => {
  assert.deepEqual(lettersFor([{ id: "a" }, { id: "b" }], { a: 2, b: 9, gone: 0 }), { a: "C" });
});

/* ---- What may leave the server, and what the shell is given ---- */

test("the shell's question holds no key and no explanation", () => {
  const source = row("q1");
  const shown = publicRow(source);
  assert.deepEqual(Object.keys(shown).sort(), ["cefrLevel", "id", "optionA", "optionB", "optionC", "optionD", "questionFrench", "targetSkill"]);
  const json = JSON.stringify(toLessonQuizQuestion(shown));
  assert.ok(!json.includes("correctOption") && !json.includes(source.explanation));
});

test("the shell's question has four options in order and the skill as its one line", () => {
  const question = toLessonQuizQuestion(publicRow(row("q1")));
  assert.deepEqual(question.options, ["Réponse A de q1", "Réponse B de q1", "Réponse C de q1", "Réponse D de q1"]);
  assert.equal(question.prompt.text, "Question q1 ?");
  assert.equal(question.prompt.section, "Détail");
  assert.equal(toLessonQuizQuestion({ ...publicRow(row("q1")), targetSkill: "some_new_skill" }).prompt.section, "some new skill");
});

test("a grade says right or wrong and always names the right answer, as the old screen did", () => {
  const correction = { id: "q1", correctOption: "C", explanation: "Parce que." };
  assert.deepEqual(toLessonGrade(correction, 2), { verdict: "correct", correctIndex: 2, why: "Parce que." });
  assert.deepEqual(toLessonGrade(correction, 0), { verdict: "incorrect", correctIndex: 2, why: "Parce que." });
  assert.equal(toLessonGrade({ ...correction, explanation: "  " }, 0).why, undefined);
  // A key that isn't a letter can't pass for a right answer.
  assert.equal(toLessonGrade({ ...correction, correctOption: "?" }, 0).verdict, "incorrect");
  assert.equal(toLessonGrade({ ...correction, correctOption: "?" }, 0).correctIndex, undefined);
});

test("the clock and the elapsed time read as the old screen said them", () => {
  assert.equal(formatElapsedTime(0), "0 min 0 s écoulées");
  assert.equal(formatElapsedTime(3725), "1 h 2 min 5 s écoulées");
  assert.equal(formatClock(65), "1:05");
  assert.equal(formatClock(3725), "1:02:05");
});

/* ---- Every shape an attempt was ever stored in ---- */

test("a stored attempt reads in its three shapes, and in none of the others", () => {
  const fallback = publicOf([row("a"), row("b")]);
  const plain = readStoredAttempt({ answersJson: JSON.stringify({ a: "A", b: "C" }) }, fallback);
  assert.deepEqual(plain, { answers: { a: "A", b: "C" }, questions: fallback, interrupted: false, elapsedSeconds: null });
  const series = publicOf([row("s1")]);
  const envelope = readStoredAttempt({ answersJson: JSON.stringify({ answers: { s1: "B" }, questions: series }) }, fallback);
  assert.equal(envelope.questions, series.length ? envelope.questions : null);
  assert.equal(envelope.questions[0].id, "s1");
  assert.equal(envelope.interrupted, false);
  const stopped = readStoredAttempt({ answersJson: JSON.stringify({ answers: {}, questions: series, interrupted: true, elapsedSeconds: 95 }) }, fallback);
  assert.equal(stopped.interrupted, true);
  assert.equal(stopped.elapsedSeconds, 95);
  for (const bad of ["pas du json", "[]", "null", "5"]) assert.deepEqual(readStoredAttempt({ answersJson: bad }, fallback).answers, {}, bad);
});

test("a stored letter is shown as the option's number and words, and what can't be matched says so", () => {
  const question = publicOf([row("a")])[0];
  assert.deepEqual(describeStoredAnswer(question, "C"), { kind: "answered", number: 3, text: "Réponse C de a" });
  assert.deepEqual(describeStoredAnswer(question, undefined), { kind: "blank" });
  assert.deepEqual(describeStoredAnswer(question, ""), { kind: "blank" });
  assert.deepEqual(describeStoredAnswer(question, "Z"), { kind: "unmatched", why: "letter" });
  assert.deepEqual(describeStoredAnswer(question, 2), { kind: "unmatched", why: "letter" });
  assert.deepEqual(describeStoredAnswer(null, "B"), { kind: "unmatched", why: "question" });
  assert.deepEqual(describeStoredAnswer({ ...question, optionB: "  " }, "B"), { kind: "unmatched", why: "question" });
});

test("an answer to a question that is gone gets its own row, never 'not answered'", () => {
  const questions = publicOf([row("a"), row("b")]);
  const rows = storedAttemptRows({ answers: { a: "D", gone: "B", junk: "?" }, questions, interrupted: false, elapsedSeconds: null });
  assert.deepEqual(rows.map((entry) => entry.id), ["a", "b", "gone", "junk"]);
  assert.equal(rows[0].answer.kind, "answered");
  assert.equal(rows[1].answer.kind, "blank");
  assert.deepEqual(rows[2].answer, { kind: "unmatched", why: "question" });
  assert.equal(rows[2].question, null);
  assert.deepEqual(rows[3].answer, { kind: "unmatched", why: "letter" });
});

/* ---- The adapter: the same routes, the same storage ---- */

function fakeStorage(initial: string | null = null, writable = true) {
  let value = initial;
  const writes: string[] = [];
  const storage: LessonQuizStorage = {
    read: () => value,
    write(next) {
      if (!writable) return false;
      value = next;
      writes.push(next);
      return true;
    },
  };
  return { storage, writes, value: () => value };
}

function adapterFor(options: {
  rows?: ReturnType<typeof row>[];
  draft?: string | null;
  sessionId?: string | null;
  writable?: boolean;
  post?: (url: string, body: any) => Promise<any>;
  get?: (url: string) => Promise<any>;
}) {
  const rows = options.rows ?? [row("a", "B"), row("b", "C"), row("c", "A")];
  const kept = fakeStorage(options.draft ?? null, options.writable ?? true);
  const calls: { url: string; body: any }[] = [];
  const attempts: unknown[] = [];
  let seconds = 40;
  let stopped = false;
  const post =
    options.post ??
    (async (url: string, body: any) => {
      if (body.questionId) {
        const found = rows.find((item) => item.id === body.questionId)!;
        return { question: { id: found.id, correctOption: found.correctOption, explanation: found.explanation } };
      }
      return { score: 2, total: rows.length, attempt: { id: "att-1" }, results: { review: [], grades: { a: { verdict: "correct", correctIndex: 1 } } } };
    });
  const handle = createLessonQuizAdapter({
    lessonId: "lesson-x",
    sessionId: options.sessionId ?? null,
    questions: publicOf(rows),
    draft: readLessonDraft(options.draft ?? null),
    post: async (url: string, body: unknown) => {
      calls.push({ url, body });
      return post(url, body);
    },
    get: options.get ?? (async () => ({ results: { review: [], grades: {} } })),
    storage: kept.storage,
    clock: { seconds: () => seconds, stopped: () => stopped },
    onAttempt: (attempt: unknown) => attempts.push(attempt),
  } as never);
  return { handle, kept, calls, attempts, setClock: (value: number, pause = false) => ((seconds = value), (stopped = pause)) };
}

test("a fresh open has no saved place, and a restored draft is checked again, answer by answer", async () => {
  const fresh = adapterFor({});
  const first = await fresh.handle.adapter.load();
  assert.equal(first.questions.length, 3);
  assert.equal(first.saved, null);
  assert.equal(fresh.calls.length, 0);

  const draft = JSON.stringify({ answers: { a: "B", b: "A" }, flags: ["c"], index: 1, elapsedSeconds: 7 });
  const restored = adapterFor({ draft });
  const loaded = await restored.handle.adapter.load();
  assert.deepEqual(loaded.saved?.answers, { a: 1, b: 0 });
  assert.equal(loaded.saved?.grades?.a.verdict, "correct");
  assert.equal(loaded.saved?.grades?.b.verdict, "incorrect");
  assert.equal(loaded.saved?.grades?.b.correctIndex, 2);
  assert.deepEqual(loaded.saved?.flags, ["c"]);
  assert.equal(loaded.saved?.index, 1);
  assert.deepEqual(restored.calls.map((call) => call.body.questionId).sort(), ["a", "b"]);
  assert.ok(restored.calls.every((call) => call.url === "/api/quiz" && call.body.lessonId === "lesson-x"));
});

test("an answer that can't be checked when the page opens stays answered and unchecked", async () => {
  const draft = JSON.stringify({ answers: { a: "B", b: "A" } });
  const { handle } = adapterFor({
    draft,
    post: async (_url, body) => {
      if (body.questionId === "b") throw new Error("Panne passagère.");
      return { question: { id: "a", correctOption: "B", explanation: "Oui." } };
    },
  });
  const loaded = await handle.adapter.load();
  assert.deepEqual(loaded.saved?.answers, { a: 1, b: 0 });
  assert.deepEqual(Object.keys(loaded.saved?.grades ?? {}), ["a"]);
});

test("a series sends its session with every check, and a lesson's own questions send none", async () => {
  const series = adapterFor({ sessionId: "sess-9" });
  await series.handle.adapter.grade!({ questionId: "a", answer: 1, attempt: 0 });
  assert.equal(series.calls[0].body.sessionId, "sess-9");
  assert.deepEqual(series.calls[0].body.answers, { a: "B" });
  const own = adapterFor({});
  await own.handle.adapter.grade!({ questionId: "a", answer: 1, attempt: 0 });
  assert.equal(own.calls[0].body.sessionId, undefined);
  await assert.rejects(() => own.handle.adapter.grade!({ questionId: "a", answer: 7, attempt: 0 }));
});

test("saving keeps letters, flags, the place and the clock in this browser, and says so when it can't", async () => {
  const { handle, kept, setClock } = adapterFor({});
  setClock(61, true);
  await handle.adapter.save({ answers: { a: 3 }, grades: {}, attempts: {}, flags: ["b"], index: 2 });
  const saved = JSON.parse(kept.value()!);
  assert.deepEqual(saved.answers, { a: "D" });
  assert.deepEqual(saved.flags, ["b"]);
  assert.equal(saved.index, 2);
  assert.equal(saved.elapsedSeconds, 61);
  assert.equal(saved.stopped, true);
  // The clock changes between saves: touching writes it with the last answers.
  setClock(90, false);
  handle.touch();
  assert.equal(JSON.parse(kept.value()!).elapsedSeconds, 90);
  assert.deepEqual(JSON.parse(kept.value()!).answers, { a: "D" });
  const blocked = adapterFor({ writable: false });
  await assert.rejects(() => blocked.handle.adapter.save({ answers: {}, grades: {}, attempts: {}, flags: [], index: 0 }));
});

test("finishing writes the attempt once with letters, remembers it, and hands the results over", async () => {
  const { handle, kept, calls, attempts } = adapterFor({ sessionId: "sess-1" });
  const snapshot = { answers: { a: 1, b: 2, c: 0 }, grades: {}, attempts: {}, flags: [], index: 2 };
  const done = await handle.adapter.finish(snapshot);
  assert.equal(calls.length, 1);
  assert.deepEqual({ ...calls[0].body, requestId: undefined }, { lessonId: "lesson-x", answers: { a: "B", b: "C", c: "A" }, sessionId: "sess-1", requestId: undefined });
  assert.match(calls[0].body.requestId, /^[\w.-]{8,80}$/u);
  assert.equal(done.result.attemptId, "att-1");
  assert.equal(done.result.score, 2);
  assert.equal(done.grades?.a.verdict, "correct");
  assert.deepEqual(attempts, [{ id: "att-1" }]);
  assert.equal(JSON.parse(kept.value()!).attemptId, "att-1");
  // Nothing written later can take the attempt back out of the draft.
  handle.touch();
  assert.equal(JSON.parse(kept.value()!).attemptId, "att-1");
});

test("the same answers sent again carry the same request id; changed answers or another run carry another", async () => {
  const first = adapterFor({});
  const snapshot = { answers: { a: 1, b: 2, c: 0 }, grades: {}, attempts: {}, flags: [], index: 0 };
  await first.handle.adapter.finish(snapshot);
  await first.handle.adapter.finish({ ...snapshot, flags: ["a"], index: 2 });
  await first.handle.adapter.finish({ ...snapshot, answers: { c: 0, b: 2, a: 1 } });
  await first.handle.adapter.finish({ ...snapshot, answers: { a: 0, b: 2, c: 0 } });
  const ids = first.calls.map((call) => call.body.requestId as string);
  assert.equal(ids[0], ids[1], "a flag or a place changes nothing");
  assert.equal(ids[0], ids[2], "the order of the answers changes nothing");
  assert.notEqual(ids[0], ids[3], "another answer is another try");
  const other = adapterFor({});
  await other.handle.adapter.finish(snapshot);
  assert.notEqual(other.calls[0].body.requestId, ids[0], "another run is another try");
  assert.notEqual(first.handle.requestKey("replace", { a: "B" }), first.handle.requestKey("finish", { a: "B" }));
});

test("a finish that fails leaves nothing remembered, so a retry is a clean try", async () => {
  const { handle, kept } = adapterFor({
    post: async () => {
      throw new Error("Panne passagère.");
    },
  });
  await assert.rejects(() => handle.adapter.finish({ answers: { a: 1 }, grades: {}, attempts: {}, flags: [], index: 0 }));
  assert.equal(kept.value(), null);
});

test("a page opened after the end fetches its results; if the attempt is gone it opens clean, not on its answers", async () => {
  const draft = JSON.stringify({ answers: { a: "B", b: "C", c: "A" }, attemptId: "att-1" });
  const asked: string[] = [];
  const opened = adapterFor({
    draft,
    get: async (url) => {
      asked.push(url);
      return { results: { review: [], grades: { a: { verdict: "correct", correctIndex: 1 } } } };
    },
  });
  const loaded = await opened.handle.adapter.load();
  assert.deepEqual(asked, ["/api/quiz?attemptId=att-1"]);
  assert.equal(loaded.finished?.result.attemptId, "att-1");
  assert.deepEqual(loaded.saved?.answers, { a: 1, b: 2, c: 0 });
  // Saving after the end writes nothing: the draft keeps the attempt.
  await opened.handle.adapter.save({ answers: {}, grades: {}, attempts: {}, flags: [], index: 0 });
  assert.equal(opened.kept.writes.length, 0);

  const gone = adapterFor({
    draft,
    get: async () => {
      throw new Error("introuvable");
    },
  });
  const clean = await gone.handle.adapter.load();
  assert.equal(clean.finished, undefined);
  assert.equal(clean.saved, null);
  assert.equal(gone.calls.length, 0);
});

/* ---- The server: the route, and what a finished attempt gives back ---- */

const request = (method: string, url: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
async function lesson(rows = [row("x1", "B"), row("x2", "C"), row("x3", "A")]) {
  const made = await db.lesson.create({ data: { title: "Leçon de test", sourceType: "text", rawText: "x" } });
  await db.quizQuestion.createMany({ data: rows.map((item) => ({ ...item, lessonId: made.id, id: `${made.id}-${item.id}` })) });
  return { lessonId: made.id, rows: rows.map((item) => ({ ...item, id: `${made.id}-${item.id}` })) };
}

test("the route's answer to one question is unchanged, and an attempt is written only by the end", async () => {
  const { lessonId, rows } = await lesson();
  const one = await quizPost(request("POST", "/api/quiz", { lessonId, answers: { [rows[0].id]: "A" }, questionId: rows[0].id }));
  assert.equal(one.status, 200);
  const body = await one.json();
  assert.equal(body.question.correctOption, "B");
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 0);
  const missing = await quizPost(request("POST", "/api/quiz", { lessonId, answers: {}, questionId: rows[0].id }));
  assert.equal(missing.status, 400);
});

test("finishing keeps the old reply and adds the review and the keys, for this attempt only", async () => {
  const { lessonId, rows } = await lesson();
  const answers = { [rows[0].id]: "B", [rows[1].id]: "A", [rows[2].id]: "A" };
  const reply = await quizPost(request("POST", "/api/quiz", { lessonId, answers }));
  assert.equal(reply.status, 200);
  const body = await reply.json();
  assert.equal(body.score, 2);
  assert.equal(body.total, 3);
  assert.equal(body.questions.length, 3);
  assert.ok(body.attempt.id);
  assert.equal(body.results.review.length, 3);
  assert.deepEqual(body.results.review.map((item: { verdict: string }) => item.verdict), ["correct", "incorrect", "correct"]);
  assert.equal(body.results.grades[rows[1].id].correctIndex, 2);
  assert.equal(body.results.grades[rows[1].id].verdict, "incorrect");
  assert.match(body.results.grades[rows[1].id].why, /Le texte dit C/u);
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
  // An incomplete set is still refused, and writes nothing.
  const refused = await quizPost(request("POST", "/api/quiz", { lessonId, answers: { [rows[0].id]: "B" } }));
  assert.equal(refused.status, 400);
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
});

test("the results of a stored attempt open in the plain shape and in the series shape, and not for a replaced one", async () => {
  const { lessonId, rows } = await lesson();
  const plain = await db.quizAttempt.create({
    data: { lessonId, answersJson: JSON.stringify({ [rows[0].id]: "B", [rows[1].id]: "A" }), score: 1, total: 3 },
  });
  const opened = await lessonQuizResults(plain.id);
  assert.equal(opened?.review.length, 3);
  assert.deepEqual(opened?.review.map((item) => item.verdict), ["correct", "incorrect", "not_recorded"]);
  assert.equal(opened?.grades[rows[2].id], undefined, "a question without a choice has no grade");
  assert.equal(opened?.grades[rows[0].id].correctIndex, 1);

  const series = [row("s1", "D", "gone"), row("s2", "A", "gone")];
  const envelope = await db.quizAttempt.create({
    data: { lessonId: "gone", answersJson: JSON.stringify({ answers: { s1: "D", s2: "B" }, questions: series }), score: 1, total: 2 },
  });
  const fromSeries = await lessonQuizResults(envelope.id);
  assert.deepEqual(fromSeries?.review.map((item) => item.verdict), ["correct", "incorrect"]);
  assert.equal(fromSeries?.grades.s2.correctIndex, 0);

  const replaced = await db.quizAttempt.create({
    data: { lessonId: "gone", answersJson: JSON.stringify({ answers: { s1: "D" }, questions: series, interrupted: true }), score: 1, total: 2 },
  });
  assert.equal(await lessonQuizResults(replaced.id), null);
  assert.equal(await lessonQuizResults("nope"), null);
  const unreadable = await db.quizAttempt.create({ data: { lessonId: "nowhere", answersJson: "pas du json", score: 0, total: 1 } });
  assert.equal(await lessonQuizResults(unreadable.id), null);
  // The same through the route.
  assert.equal((await quizGet(request("GET", `/api/quiz?attemptId=${plain.id}`))).status, 200);
  assert.equal((await quizGet(request("GET", `/api/quiz?attemptId=${replaced.id}`))).status, 404);
  assert.equal((await quizGet(request("GET", "/api/quiz"))).status, 400);
});

test("a series is checked and written from its own session, and the session is closed by the end", async () => {
  const lessonId = `series-${Date.now()}`;
  const rows = [row("t1", "C", lessonId), row("t2", "A", lessonId)];
  const session = await db.practiceSession.create({
    data: { kind: "lesson_quiz", reference: lessonId, status: "in_progress", questionsJson: JSON.stringify(rows), questionCount: 2 },
  });
  const checked = await quizPost(request("POST", "/api/quiz", { lessonId, sessionId: session.id, answers: { t1: "A" }, questionId: "t1" }));
  assert.equal((await checked.json()).question.correctOption, "C");
  const done = await (await quizPost(request("POST", "/api/quiz", { lessonId, sessionId: session.id, answers: { t1: "C", t2: "D" } }))).json();
  assert.equal(done.score, 1);
  assert.equal(done.results.review.length, 2);
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } })).status, "completed");
  // A replaced series keeps only what was answered, and its session says so.
  const other = await db.practiceSession.create({
    data: { kind: "lesson_quiz", reference: lessonId, status: "in_progress", questionsJson: JSON.stringify(rows), questionCount: 2 },
  });
  const stopped = await (
    await quizPost(request("POST", "/api/quiz", { lessonId, sessionId: other.id, answers: { t1: "C" }, interrupted: true, elapsedSeconds: 12 }))
  ).json();
  assert.equal(stopped.interrupted, true);
  assert.equal(JSON.parse(stopped.attempt.answersJson).elapsedSeconds, 12);
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: other.id } })).status, "interrupted");
});

const finishBody = (lessonId: string, rows: { id: string }[], requestId?: string, letter = "A") => ({
  lessonId,
  answers: Object.fromEntries(rows.map((item) => [item.id, letter])),
  ...(requestId ? { requestId } : {}),
});

test("two identical finish posts at the same moment save one attempt and return the same result", async () => {
  const { lessonId, rows } = await lesson();
  const before = await db.quizAttempt.count({ where: { lessonId } });
  const key = `req-${Date.now()}.abc123`;
  const [first, second] = await Promise.all([
    quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, key))),
    quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, key))),
  ]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const [a, b] = [await first.json(), await second.json()];
  assert.equal(a.attempt.id, key);
  assert.equal(b.attempt.id, key);
  assert.equal(a.score, b.score);
  assert.equal(a.total, b.total);
  assert.deepEqual(a.results.review.map((item: { verdict: string }) => item.verdict), b.results.review.map((item: { verdict: string }) => item.verdict));
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), before + 1);
  // A third, after the reply was lost for good, gives the stored attempt back as it was.
  const third = await (await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, key)))).json();
  assert.equal(third.attempt.id, key);
  assert.equal(third.score, a.score);
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), before + 1);
});

test("a repeat returns the score that was saved, even if the answers sent are different", async () => {
  const { lessonId, rows } = await lesson();
  const key = `req-${Date.now()}.same`;
  const saved = await (await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, key, "B")))).json();
  const again = await (await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, key, "D")))).json();
  assert.equal(again.score, saved.score);
  assert.equal(again.attempt.id, saved.attempt.id);
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
});

test("another request id, or none, still makes another attempt, as before, and old rows stay as they are", async () => {
  const { lessonId, rows } = await lesson();
  const old = await db.quizAttempt.create({ data: { lessonId, answersJson: JSON.stringify({ [rows[0].id]: "A" }), score: 0, total: 3 } });
  const snapshot = JSON.stringify(old);
  await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, "req-one-aaaa.1")));
  await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows, "req-two-bbbb.1")));
  await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows)));
  await quizPost(request("POST", "/api/quiz", finishBody(lessonId, rows)));
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 5);
  assert.equal(JSON.stringify(await db.quizAttempt.findUniqueOrThrow({ where: { id: old.id } })), snapshot);
});

test("a request id that belongs to another lesson, or is not an id, is refused and writes nothing", async () => {
  const one = await lesson();
  const two = await lesson();
  const key = `req-${Date.now()}.other`;
  assert.equal((await quizPost(request("POST", "/api/quiz", finishBody(one.lessonId, one.rows, key)))).status, 200);
  const stolen = await quizPost(request("POST", "/api/quiz", finishBody(two.lessonId, two.rows, key)));
  assert.equal(stolen.status, 400);
  assert.equal(await db.quizAttempt.count({ where: { lessonId: two.lessonId } }), 0);
  for (const bad of ["short", "has space in it", "a".repeat(81), "../../etc/passwd"]) {
    const reply = await quizPost(request("POST", "/api/quiz", finishBody(two.lessonId, two.rows, bad)));
    assert.equal(reply.status, 400, bad);
  }
});

test("a replaced series sent twice is one attempt, and its session is written once", async () => {
  const lessonId = `series-twice-${Date.now()}`;
  const rows = [row("t1", "C", lessonId), row("t2", "A", lessonId)];
  const session = await db.practiceSession.create({
    data: { kind: "lesson_quiz", reference: lessonId, status: "in_progress", questionsJson: JSON.stringify(rows), questionCount: 2 },
  });
  const body = { lessonId, sessionId: session.id, answers: { t1: "C" }, interrupted: true, elapsedSeconds: 12, requestId: `req-${Date.now()}.replace` };
  const [a, b] = await Promise.all([quizPost(request("POST", "/api/quiz", body)), quizPost(request("POST", "/api/quiz", body))]);
  assert.equal((await a.json()).attempt.id, (await b.json()).attempt.id);
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } })).status, "interrupted");
});

/* ---- What was removed and what the screen stands on ---- */

test("the screen is the shared shell and results, with no old question parts left", () => {
  const player = fs.readFileSync("src/components/quiz/QuizPlayer.tsx", "utf8");
  assert.match(player, /<QuizShell\b/u);
  assert.match(player, /<QuizResults\b/u);
  assert.match(player, /mode="practice-immediate"/u);
  assert.match(player, /<LessonQuizHistory\b/u);
  for (const gone of ["revision-answer-option", "revision-quiz", "lesson-quiz-(header|heading|stop|paused|footer|progress|generate)", "quiz-question-card", "revision-feedback", "PracticeAudioButton", "InteractiveText", "lucide-react", "analysis-quote-box", "coachFeedback", "question-map", "localStorage\\."])
    assert.doesNotMatch(player, new RegExp(gone, "u"), gone);
  assert.ok(!fs.existsSync("src/components/quiz/QuizResults.tsx"));
});

test("the pure parts import no React and no fetch, and know no key", () => {
  for (const file of ["lesson-quiz.ts", "lesson-quiz-adapter.ts"]) {
    const source = fs.readFileSync(`src/components/quiz/${file}`, "utf8");
    assert.doesNotMatch(source, /from "react"|fetch\(|document\.|window\./u, file);
  }
});
