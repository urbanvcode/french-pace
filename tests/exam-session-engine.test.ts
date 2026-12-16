// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What 13.2's engine adds to the routes' behaviour: versioned state, keys held on the server,
// and nothing about an attempt surviving only in memory.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { POST as examPOST } from "../src/app/api/exams/session/route";
import { POST as readingPOST } from "../src/app/api/reading/exam/session/route";
import { GET as attemptsGET } from "../src/app/api/exams/attempts/route";
import { publicUnits } from "../src/lib/competency-exam";
import { publicExam } from "../src/lib/reading-exam";
import { SESSION_STATE_VERSION } from "../src/lib/exams/session";
import { readAttemptMeta, readAttemptState } from "../src/lib/exams/session/state";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  KEY_MARK,
  keyFieldsIn,
  listeningUnits,
  readingConfig,
  readingUnits,
} from "./fixtures/exam-session";

const realNow = Date.now;
afterEach(() => {
  Date.now = realNow;
});
const clockAt = (ms: number) => {
  Date.now = () => ms;
};
const T0 = 1_800_000_000_000;
const SECOND = 1000;

async function call(POST: (r: Request) => Promise<Response>, body: unknown) {
  const response = await POST(
    new Request("http://127.0.0.1/session", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: response.status, body: await response.json() };
}
const exam = async (body: unknown) => {
  const reply = await call(examPOST, body);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body;
};
const reading = async (body: unknown) => {
  const reply = await call(readingPOST, body);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body;
};
const row = (id: string) => db.practiceSession.findUniqueOrThrow({ where: { id } });

const listeningConfig = competencyConfig({ exam: "tcf", skill: "listening" });
const listeningSet = async () => (await createCompetencySet(db, listeningConfig, listeningUnits())).id;
const shortReading = readingConfig();
const readingSet = () => createReadingSet(db, shortReading, readingUnits(shortReading));

function assertNoKeys(reply: unknown, label: string) {
  const text = JSON.stringify(reply);
  assert.ok(!text.includes(KEY_MARK), `${label}: a key reached the browser: ${text.slice(0, 1500)}`);
  assert.deepEqual(keyFieldsIn(reply), [], label);
}

// ----- answer keys -----

test("keys: a listening simulation sends none, in any reply, until it ends", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const replies: [string, unknown][] = [];
  const send = async (body: Record<string, unknown>) => {
    const reply = await exam({ setId, ...body });
    replies.push([String(body.action), reply]);
    return reply;
  };
  const { sessionId } = await send({ action: "start" });
  await send({ sessionId, action: "sync" });
  await send({ sessionId, action: "save", answers: { u1q1: 2 }, flags: ["u1q1"] });
  await send({ sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  await send({ sessionId, action: "sync" });
  clockAt(T0 + 30 * SECOND);
  await send({ sessionId, action: "audio-ended" });
  await send({ sessionId, action: "save", answers: { u1q1: 2, u1q2: 0 } });
  await send({ sessionId, action: "advance" });
  clockAt(T0 + 60 * SECOND);
  await send({ sessionId, action: "audio-ended" });
  await send({ sessionId, action: "save", answers: { u2q1: 1 } });
  assert.equal(replies.length, 10);
  for (const [action, reply] of replies) assertNoKeys(reply, action);
  // Refused requests say nothing about the key either.
  for (const body of [
    { sessionId, action: "save", answers: { u1q1: 2 } },
    { sessionId, action: "audio-ended", index: 9 },
    { sessionId, action: "navigate", target: 0 },
  ]) {
    const refused = await call(examPOST, { setId, ...body });
    assert.equal(refused.status, 400);
    assertNoKeys(refused.body, body.action);
  }
  const done = await exam({ setId, sessionId, action: "finish" });
  assert.ok(JSON.stringify(done).includes(KEY_MARK), "the keys come back once it has ended");
  assert.ok(done.state.result.corrections.length);
});

test("keys: an interrupted or expired attempt only sends them in the reply that ends it", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const { sessionId, state } = await exam({ setId, action: "start" });
  assertNoKeys(await exam({ setId, sessionId, action: "sync" }), "sync");
  clockAt(state.deadlineAt - 1);
  assertNoKeys(await exam({ setId, sessionId, action: "sync" }), "one moment before the deadline");
  clockAt(state.deadlineAt);
  assert.ok((await exam({ setId, sessionId, action: "sync" })).review);
});

test("keys: writing and speaking send no hidden facts", async () => {
  clockAt(T0);
  for (const skill of ["writing", "speaking"] as const) {
    const config = competencyConfig({ exam: "tcf", skill });
    const set = await createCompetencySet(db, config, expressionUnits(config));
    const { sessionId } = await exam({ setId: set.id, action: "start" });
    assertNoKeys(await exam({ setId: set.id, sessionId, action: "save", draft: "x" }), skill);
    assertNoKeys(await exam({ setId: set.id, sessionId, action: "advance" }), skill);
  }
});

test("keys: listening practice shows only questions already answered", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const { sessionId } = await exam({ setId, action: "start", mode: "practice" });
  await exam({ setId, sessionId, action: "save", answers: { u1q1: 2 } });
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "sync" });
  clockAt(T0 + 30 * SECOND);
  const reply = await exam({ setId, sessionId, action: "audio-ended" });
  assert.deepEqual(reply.practiceCorrections.map((c: { id: string }) => c.id), ["u1q1"]);
  const { practiceCorrections: _shown, ...rest } = reply;
  assertNoKeys(rest, "the rest of the reply");
  assert.ok(!JSON.stringify(reply).includes("evidence u1q2"), "an unanswered question's key stays");
});

test("keys: a reading simulation sends none, in any reply, until it ends", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const start = await reading({ lessonId, action: "start", mode: "simulation" });
  assertNoKeys(start, "start");
  const { sessionId } = start;
  assertNoKeys(await reading({ lessonId, sessionId, action: "save", answers: { u1q1: "B" } }), "save");
  assertNoKeys(
    await reading({ lessonId, sessionId, action: "correct", questionId: "u1q1", answers: { u1q1: "B" } }),
    "correct",
  );
  assertNoKeys(await reading({ lessonId, sessionId, action: "start" }), "resume");
  const done = await reading({ lessonId, sessionId, action: "finish" });
  assert.equal(done.result.corrections.length, 12);
});

test("keys: reading practice corrects only a question that has a saved answer", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const { sessionId } = await reading({ lessonId, action: "start" });
  // Changed in 13.2: this used to return the key to any question at all.
  const unanswered = await reading({ lessonId, sessionId, action: "correct", questionId: "u2q1" });
  assert.equal(unanswered.correction, undefined);
  assertNoKeys(unanswered, "a question with no answer");
  const otherAnswered = await reading({ lessonId, sessionId, action: "correct", questionId: "u2q1", answers: { u1q1: "B" } });
  assert.equal(otherAnswered.correction, undefined);
  // Only the correct action corrects: a question id on anything else gets nothing.
  const saved = await reading({ lessonId, sessionId, action: "save", questionId: "u1q1" });
  assert.equal(saved.correction, undefined);
  assertNoKeys(saved, "a save naming a question");
  const answered = await reading({ lessonId, sessionId, action: "correct", questionId: "u1q1" });
  assert.equal(answered.correction.correctOption, "B");
  assert.equal((await reading({ lessonId, sessionId, action: "correct", questionId: "missing" })).correction, undefined);
  // Once it has ended, any question can be looked at.
  const done = await reading({ lessonId, sessionId, action: "finish" });
  assert.ok(done.result);
  assert.equal(
    (await reading({ lessonId, sessionId, action: "correct", questionId: "u5q1" })).correction.id,
    "u5q1",
  );
});

test("keys: what the exam pages hand the players has none", () => {
  assertNoKeys(publicUnits(listeningUnits()), "listening units");
  const exam = publicExam("Lecture", shortReading, readingUnits(shortReading));
  assertNoKeys(exam, "reading exam");
});

test("keys: the review has what it shows, and still no solver's notes", () => {
  const review = publicUnits(listeningUnits(), true);
  assert.ok(review[1].questions[0].options.length);
  assert.ok(review[0].audio?.segments.length);
  assert.ok(!JSON.stringify(review).includes("difficulty reason"));
});

test("keys: the attempts list carries marks, not keys", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const { sessionId } = await exam({ setId, action: "start" });
  await exam({ setId, sessionId, action: "finish", answers: { u1q1: 2 } });
  const reply = await attemptsGET(
    new Request(`http://127.0.0.1/api/exams/attempts?reference=${setId}&family=competency`),
  );
  const { attempts } = await reply.json();
  assert.equal(attempts.length, 1);
  assertNoKeys(attempts, "attempts");
});

test("keys: no browser code imports the engine's working parts", () => {
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      const file = path.join(folder, name);
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.tsx?$/.test(name)) files.push(file);
    }
  };
  walk("src/components");
  const engine = /from\s+["'][^"']*(exams\/session|exam-attempt|reading-exam-session)[^"']*["']/;
  for (const file of files)
    for (const statement of readFileSync(file, "utf8").match(/import[\s\S]*?from\s+["'][^"']+["'];?/g) ?? [])
      if (engine.test(statement)) assert.match(statement, /^import type\b/, `${file}: ${statement}`);
});

// ----- versioned state -----

test("version: new attempts of both kinds are stored with the current version", async () => {
  clockAt(T0);
  const competency = await exam({ setId: await listeningSet(), action: "start" });
  assert.equal(JSON.parse((await row(competency.sessionId)).metaJson!).stateVersion, SESSION_STATE_VERSION);
  const lessonId = await readingSet();
  const { sessionId } = await reading({ lessonId, action: "start" });
  assert.equal(JSON.parse((await row(sessionId)).metaJson!).stateVersion, SESSION_STATE_VERSION);
});

test("version: an old attempt moves to the current version at its next write, not by being read", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const metaJson = JSON.stringify({
    mode: "simulation",
    startedAt: T0,
    deadlineAt: T0 + 900 * SECOND,
    index: 0,
    phase: "ready",
    phaseDeadline: null,
    consumed: [],
    interrupted: false,
    flags: [],
    drafts: {},
    answers: { u1q1: 2 },
    turns: {},
    recordings: {},
  });
  const attempt = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: setId, questionsJson: "{}", metaJson },
  });
  await exam({ setId, sessionId: attempt.id, action: "sync" });
  assert.equal((await row(attempt.id)).metaJson, metaJson);
  await exam({ setId, sessionId: attempt.id, action: "save", answers: { u1q2: 1 } });
  const saved = JSON.parse((await row(attempt.id)).metaJson!);
  assert.equal(saved.stateVersion, SESSION_STATE_VERSION);
  assert.deepEqual(saved.answers, { u1q1: 2, u1q2: 1 });
});

test("version: an old reading attempt moves to the current version at its next write", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const metaJson = JSON.stringify({ mode: "practice", startedAt: T0, deadlineAt: null, flags: [], index: 0 });
  const attempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, questionsJson: "{}", metaJson },
  });
  await reading({ lessonId, sessionId: attempt.id, action: "start" });
  assert.equal((await row(attempt.id)).metaJson, metaJson);
  await reading({ lessonId, sessionId: attempt.id, action: "save", index: 1 });
  assert.equal(JSON.parse((await row(attempt.id)).metaJson!).stateVersion, SESSION_STATE_VERSION);
});

test("version: an attempt with collections it never had gets empty ones", () => {
  const state = readAttemptState(JSON.stringify({ mode: "practice", startedAt: 1, deadlineAt: null, index: 0, phase: "ready", phaseDeadline: null }));
  assert.deepEqual(
    [state.consumed, state.flags, state.drafts, state.answers, state.turns, state.recordings, state.interrupted],
    [[], [], {}, {}, {}, {}, false],
  );
  const stored = readAttemptState(JSON.stringify({ flags: ["a"], answers: { a: 1 } }));
  assert.deepEqual(stored.flags, ["a"]);
  assert.deepEqual(stored.answers, { a: 1 });
  const meta = readAttemptMeta(JSON.stringify({ mode: "practice", startedAt: 1, deadlineAt: null }));
  assert.deepEqual([meta.flags, meta.index], [[], 0]);
  assert.deepEqual(readAttemptMeta(JSON.stringify({ flags: ["a"], index: 3 })).flags, ["a"]);
  assert.equal(readAttemptMeta(JSON.stringify({ flags: ["a"], index: 3 })).index, 3);
});

test("version: a newer attempt is refused, and left as it is", async () => {
  clockAt(T0);
  const metaJson = JSON.stringify({ stateVersion: SESSION_STATE_VERSION + 1, newField: "kept", mode: "simulation", startedAt: T0, deadlineAt: T0 - 1 });
  const setId = await listeningSet();
  const competency = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: setId, questionsJson: "{}", metaJson },
  });
  const refused = await call(examPOST, { setId, sessionId: competency.id, action: "finish" });
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /version plus récente/);
  assert.equal((await row(competency.id)).metaJson, metaJson);
  assert.equal((await row(competency.id)).status, "in_progress");
  const lessonId = await readingSet();
  const readingAttempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, questionsJson: "{}", metaJson },
  });
  const readingRefused = await call(readingPOST, { lessonId, sessionId: readingAttempt.id, action: "finish" });
  assert.match(readingRefused.body.error, /version plus récente/);
  assert.equal((await row(readingAttempt.id)).status, "in_progress");
});

test("version: an unreadable attempt says so instead of crashing or being overwritten", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  for (const metaJson of [null, "not json", "[]", "3", JSON.stringify({ stateVersion: "one" }), JSON.stringify({ stateVersion: 0 })]) {
    const attempt = await db.practiceSession.create({
      data: { kind: "competency_exam_attempt", reference: setId, questionsJson: "{}", metaJson },
    });
    const reply = await call(examPOST, { setId, sessionId: attempt.id, action: "sync" });
    assert.equal(reply.status, 400, String(metaJson));
    assert.match(reply.body.error, /illisible/, String(metaJson));
    assert.equal((await row(attempt.id)).metaJson, metaJson);
    await db.practiceSession.delete({ where: { id: attempt.id } });
  }
  const lessonId = await readingSet();
  const attempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, questionsJson: "not json", metaJson: "{}" },
  });
  const reply = await call(readingPOST, { lessonId, sessionId: attempt.id, action: "start" });
  assert.match(reply.body.error, /illisible/);
});

// ----- two windows -----

/** Lets the row change between the engine's read and its write, as a second window would. */
async function withWriteFromAnotherWindow<T>(id: string, work: () => Promise<T>) {
  const sessions = db.practiceSession as unknown as { updateMany: (args: unknown) => Promise<{ count: number }> };
  const original = sessions.updateMany;
  sessions.updateMany = async (args: unknown) => {
    sessions.updateMany = original;
    const current = await row(id);
    await db.$executeRaw`UPDATE PracticeSession SET metaJson = ${current.metaJson + " "} WHERE id = ${id}`;
    return original.call(db.practiceSession, args);
  };
  try {
    return await work();
  } finally {
    sessions.updateMany = original;
  }
}

test("two windows: a competency write that lost the race is refused and changes nothing", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const { sessionId } = await exam({ setId, action: "start" });
  const reply = await withWriteFromAnotherWindow(sessionId, () =>
    call(examPOST, { setId, sessionId, action: "save", answers: { u1q1: 2 } }),
  );
  assert.equal(reply.status, 400);
  assert.match(reply.body.error, /a changé dans une autre fenêtre/);
  assert.deepEqual(JSON.parse((await row(sessionId)).metaJson!).answers, {});
});

test("two windows: a reading save that lost to a change of flags is refused", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const { sessionId } = await reading({ lessonId, action: "start" });
  const sessions = db.practiceSession as unknown as { findFirst: (args: unknown) => Promise<unknown> };
  const original = sessions.findFirst;
  let held = false;
  let otherWindow = "";
  sessions.findFirst = async (args: unknown) => {
    const found = await original.call(db.practiceSession, args);
    if (!held && (found as { id?: string } | null)?.id === sessionId) {
      held = true;
      const meta = JSON.parse((await row(sessionId)).metaJson!);
      otherWindow = JSON.stringify({ ...meta, flags: ["u2q1"] });
      await db.practiceSession.update({ where: { id: sessionId }, data: { metaJson: otherWindow } });
    }
    return found;
  };
  try {
    const reply = await call(readingPOST, { lessonId, sessionId, action: "save", answers: { u1q1: "B" } });
    assert.equal(reply.status, 400);
    assert.match(reply.body.error, /a changé dans une autre fenêtre/);
  } finally {
    sessions.findFirst = original;
  }
  assert.equal((await row(sessionId)).metaJson, otherWindow);
});

test("two windows: a reading finish that lost the race leaves no quiz attempt", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const { sessionId } = await reading({ lessonId, action: "start" });
  const stale = await row(sessionId);
  // The transaction's own client can't be wrapped, so the other window writes just after the engine reads its row.
  const sessions = db.practiceSession as unknown as { findFirst: (args: unknown) => Promise<unknown> };
  const original = sessions.findFirst;
  let held = false;
  sessions.findFirst = async (args: unknown) => {
    const found = await original.call(db.practiceSession, args);
    if (!held && (found as { id?: string } | null)?.id === sessionId) {
      held = true;
      await db.practiceSession.update({ where: { id: sessionId }, data: { questionsJson: JSON.stringify({ u1q1: "A" }) } });
    }
    return found;
  };
  try {
    const reply = await call(readingPOST, { lessonId, sessionId, action: "finish", answers: { u1q1: "B" } });
    assert.equal(reply.status, 400);
    assert.match(reply.body.error, /a changé dans une autre fenêtre/);
  } finally {
    sessions.findFirst = original;
  }
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 0);
  const after = await row(sessionId);
  assert.equal(after.status, "in_progress");
  assert.equal(after.metaJson, stale.metaJson);
  assert.deepEqual(JSON.parse(after.questionsJson), { u1q1: "A" });
});

// ----- server restart -----

/** One request in its own process, killed once the reply is out. */
function inOwnProcess(track: "exam" | "reading", now: number, body: unknown) {
  const run = spawnSync(
    process.execPath,
    ["--import", "tsx", "tests/fixtures/exam-session-step.ts", track, String(now), JSON.stringify(body)],
    { encoding: "utf8", env: process.env, maxBuffer: 10 * 1024 * 1024 },
  );
  assert.ok(run.stdout, run.stderr);
  const reply = JSON.parse(run.stdout);
  assert.equal(reply.status, 200, run.stdout);
  return reply.body;
}

test("restart: a listening simulation carries on across killed servers, nothing lost", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const { sessionId, state } = inOwnProcess("exam", T0, { setId, action: "start" });
  inOwnProcess("exam", T0 + SECOND, { setId, sessionId, action: "save", answers: { u1q1: 2 }, flags: ["u1q2"] });
  inOwnProcess("exam", T0 + 2 * SECOND, { setId, sessionId, action: "listen" });
  // The server was down while the preview ran out; the clock is the attempt's, not the process's.
  const resumed = inOwnProcess("exam", T0 + 12 * SECOND, { setId, action: "start" });
  assert.equal(resumed.sessionId, sessionId);
  assert.equal(resumed.state.phase, "audio");
  assert.deepEqual(resumed.state.answers, { u1q1: 2 });
  assert.deepEqual(resumed.state.flags, ["u1q2"]);
  assert.deepEqual(resumed.state.consumed, ["u1"]);
  assert.equal(resumed.state.startedAt, T0);
  assert.equal(resumed.state.deadlineAt, state.deadlineAt);
  assertNoKeys(resumed, "resume after a restart");
  // And the deadline passes during another outage.
  const closed = inOwnProcess("exam", state.deadlineAt + 60 * SECOND, { setId, sessionId, action: "sync" });
  assert.equal(closed.state.phase, "finished");
  assert.equal(closed.state.result.score, 1);
  assert.equal(closed.state.completedDurationSeconds, (state.deadlineAt - T0) / SECOND);
  assert.equal((await row(sessionId)).status, "completed");
});

test("restart: a writing attempt keeps its drafts and place", async () => {
  clockAt(T0);
  const config = competencyConfig({ exam: "tcf", skill: "writing" });
  const set = await createCompetencySet(db, config, expressionUnits(config));
  const { sessionId } = inOwnProcess("exam", T0, { setId: set.id, action: "start" });
  inOwnProcess("exam", T0 + SECOND, { setId: set.id, sessionId, action: "navigate", target: 1, draft: "Première tâche" });
  inOwnProcess("exam", T0 + 2 * SECOND, { setId: set.id, sessionId, action: "save", draft: "Deuxième tâche" });
  const resumed = await exam({ setId: set.id, action: "start" });
  assert.equal(resumed.state.index, 1);
  assert.deepEqual(resumed.state.drafts, { u1: "Première tâche", u2: "Deuxième tâche" });
});

test("restart: a reading attempt keeps its answers and finishes once", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const { sessionId, meta } = inOwnProcess("reading", T0, { lessonId, action: "start", mode: "simulation" });
  inOwnProcess("reading", T0 + SECOND, { lessonId, sessionId, action: "save", answers: { u1q1: "B", u2q1: "A" }, flags: ["u2q1"], index: 5 });
  const resumed = inOwnProcess("reading", T0 + 2 * SECOND, { lessonId, action: "start" });
  assert.equal(resumed.sessionId, sessionId);
  assert.deepEqual(resumed.answers, { u1q1: "B", u2q1: "A" });
  assert.equal(resumed.meta.index, 5);
  assert.deepEqual(resumed.meta.flags, ["u2q1"]);
  assert.equal(resumed.meta.deadlineAt, meta.deadlineAt);
  const closed = inOwnProcess("reading", meta.deadlineAt + SECOND, { lessonId, sessionId, action: "start" });
  assert.equal(closed.result.score, 1);
  assert.ok(closed.meta.quizAttemptId);
  inOwnProcess("reading", meta.deadlineAt + 2 * SECOND, { lessonId, sessionId, action: "finish" });
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
});

test("restart: the process really is gone between steps", () => {
  // Guards the helper: a kill that didn't happen would make the tests above prove nothing.
  const run = spawnSync(
    process.execPath,
    ["--import", "tsx", "tests/fixtures/exam-session-step.ts", "exam", String(T0), JSON.stringify({ setId: "missing", action: "start" })],
    { encoding: "utf8", env: process.env },
  );
  assert.notEqual(run.status, 0);
  assert.match(run.stdout, /Examen introuvable/);
});
