// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What the two exam session routes do, through their public surface. These tests were written and
// passed against the routes as they stood before 13.2 moved them onto src/lib/exams/session, and
// stayed unchanged through the move, apart from the changes named in private/docs/overhaul/PROGRESS.md.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as examPOST } from "../src/app/api/exams/session/route";
import { POST as readingPOST } from "../src/app/api/reading/exam/session/route";
import { duration, type Config, type Unit } from "../src/lib/competency-exam";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  listeningUnits,
  readingConfig,
  readingUnits,
} from "./fixtures/exam-session";

const realNow = Date.now;
afterEach(() => {
  Date.now = realNow;
});
/** Holds the clock the routes read at a fixed time. */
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
const examRefused = async (body: unknown, message: RegExp) => {
  const reply = await call(examPOST, body);
  assert.equal(reply.status, 400);
  assert.match(reply.body.error, message);
};
const readingRefused = async (body: unknown, message: RegExp) => {
  const reply = await call(readingPOST, body);
  assert.equal(reply.status, 400);
  assert.match(reply.body.error, message);
};
const row = (id: string) => db.practiceSession.findUniqueOrThrow({ where: { id } });

const listeningConfig = competencyConfig({ exam: "tcf", skill: "listening" });
async function listeningSet() {
  return (await createCompetencySet(db, listeningConfig, listeningUnits())).id;
}
async function expressionSet(config: Config) {
  return (await createCompetencySet(db, config, expressionUnits(config))).id;
}
/** Starts a listening attempt at T0 and returns what a request needs to name it. */
async function startListening(mode: "practice" | "simulation" = "simulation") {
  clockAt(T0);
  const setId = await listeningSet();
  const started = await exam({ setId, action: "start", mode });
  return { setId, sessionId: started.sessionId as string, started };
}
/** Plays u1 through preview and audio, leaving it at the response phase, at T0 + 30 s. */
async function toResponse(setId: string, sessionId: string) {
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  const audio = await exam({ setId, sessionId, action: "sync" });
  assert.equal(audio.state.phase, "audio");
  clockAt(T0 + 30 * SECOND);
  return exam({ setId, sessionId, action: "audio-ended" });
}

// ----- competency: start -----

test("start: a simulation gets the whole exam's deadline and opens at the first unit", async () => {
  const { started, sessionId } = await startListening();
  assert.equal(started.serverNow, T0);
  assert.equal(started.state.mode, "simulation");
  assert.equal(started.state.startedAt, T0);
  assert.equal(started.state.deadlineAt, T0 + duration(listeningConfig) * SECOND);
  assert.equal(started.state.index, 0);
  assert.equal(started.state.phase, "ready");
  assert.equal(started.state.phaseDeadline, null);
  assert.deepEqual(started.state.consumed, []);
  assert.equal(started.state.interrupted, false);
  assert.deepEqual(started.state.answers, {});
  const saved = await row(sessionId);
  assert.equal(saved.kind, "competency_exam_attempt");
  assert.equal(saved.status, "in_progress");
  assert.equal(saved.questionCount, 3);
  assert.equal(saved.questionsJson, "{}");
  assert.deepEqual(JSON.parse(saved.searchText), { title: "Épreuve de test", config: listeningConfig });
});

test("start: practice has no deadline, and the mode defaults to simulation", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const practice = await exam({ setId, action: "start", mode: "practice" });
  assert.equal(practice.state.mode, "practice");
  assert.equal(practice.state.deadlineAt, null);
  const other = await listeningSet();
  assert.equal((await exam({ setId: other, action: "start" })).state.mode, "simulation");
});

test("start: an extract uses the set's own time, or 15 minutes if it has none", async () => {
  clockAt(T0);
  const config = competencyConfig({ exam: "tcf", skill: "listening", scope: "source" });
  const timed = await createCompetencySet(db, config, listeningUnits(), 300);
  assert.equal((await exam({ setId: timed.id, action: "start" })).state.deadlineAt, T0 + 300 * SECOND);
  const untimed = await createCompetencySet(db, config, listeningUnits());
  assert.equal((await exam({ setId: untimed.id, action: "start" })).state.deadlineAt, T0 + 900 * SECOND);
});

test("start: picks up the attempt in progress, whatever mode is asked, unless fresh", async () => {
  const { setId, sessionId } = await startListening();
  const again = await exam({ setId, action: "start", mode: "practice" });
  assert.equal(again.sessionId, sessionId);
  assert.equal(again.state.mode, "simulation");
  const fresh = await exam({ setId, action: "start", fresh: true, mode: "practice" });
  assert.notEqual(fresh.sessionId, sessionId);
  assert.equal(fresh.state.mode, "practice");
  // The newest in-progress attempt is the one resumed.
  assert.equal((await exam({ setId, action: "start" })).sessionId, fresh.sessionId);
});

test("start: names the attempts it can't find", async () => {
  await examRefused({ setId: "missing", action: "start" }, /Examen introuvable/);
  const setId = await listeningSet();
  await examRefused({ setId, action: "start", sessionId: "missing" }, /Tentative introuvable/);
  await examRefused({ setId, action: "sync" }, /Commencez une tentative/);
  // An attempt belongs to its own set.
  const { sessionId } = await startListening();
  await examRefused({ setId, action: "sync", sessionId }, /Tentative introuvable/);
  await examRefused({ setId, action: "dance" }, /action/);
});

// ----- competency: sync and practice time -----

test("sync: with nothing to do, writes nothing", async () => {
  const { setId, sessionId } = await startListening();
  const before = await row(sessionId);
  clockAt(T0 + 5 * SECOND);
  const reply = await exam({ setId, sessionId, action: "sync", answers: { u1q1: 2 }, draft: "x" });
  assert.equal(reply.serverNow, T0 + 5 * SECOND);
  // A sync never saves what it carries.
  assert.deepEqual(reply.state.answers, {});
  assert.equal((await row(sessionId)).metaJson, before.metaJson);
});

// 13.3: practice time is the server's. Before, the browser sent its own count with every request.
test("practice time: kept by the server; a count the browser sends is ignored in either mode", async () => {
  const practice = await startListening("practice");
  assert.deepEqual(practice.started.state.timer, { activeMs: 0, runningSince: T0 });
  clockAt(T0 + 5 * SECOND);
  const saved = await exam({ setId: practice.setId, sessionId: practice.sessionId, action: "save", activePracticeSeconds: 42 });
  assert.deepEqual(saved.state.timer, { activeMs: 0, runningSince: T0 });
  assert.equal(saved.state.activePracticeSeconds, undefined);
  const simulation = await startListening();
  assert.equal(simulation.started.state.timer, undefined);
  const ignored = await exam({ setId: simulation.setId, sessionId: simulation.sessionId, action: "save", activePracticeSeconds: 42 });
  assert.equal(ignored.state.activePracticeSeconds, undefined);
  assert.equal(ignored.state.timer, undefined);
});

// ----- competency: save -----

test("save: answers merge within the active task and flags replace", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "save", answers: { u1q1: 1 } });
  const saved = await exam({ setId, sessionId, action: "save", answers: { u1q2: 3 }, flags: ["u1q1", "u2q1"] });
  assert.deepEqual(saved.state.answers, { u1q1: 1, u1q2: 3 });
  assert.deepEqual(saved.state.flags, ["u1q1", "u2q1"]);
  assert.deepEqual(JSON.parse((await row(sessionId)).metaJson!).answers, { u1q1: 1, u1q2: 3 });
  // An old flag list stays until a new one comes.
  assert.deepEqual((await exam({ setId, sessionId, action: "save" })).state.flags, ["u1q1", "u2q1"]);
});

test("save: refuses other tasks' answers, unknown flags and a stale index", async () => {
  const { setId, sessionId } = await startListening();
  await examRefused({ setId, sessionId, action: "save", answers: { u2q1: 1 } }, /hors de la tâche active/);
  await examRefused({ setId, sessionId, action: "save", answers: { other: 1 } }, /hors de la tâche active/);
  await examRefused({ setId, sessionId, action: "save", flags: ["other"] }, /Signalement invalide/);
  await examRefused({ setId, sessionId, action: "save", index: 1, answers: { u1q1: 1 } }, /Cette tâche a changé/);
  await examRefused({ setId, sessionId, action: "save", answers: { u1q1: 9 } }, /answers/);
  assert.deepEqual((await exam({ setId, sessionId, action: "sync" })).state.answers, {});
});

test("save: a draft is kept for writing only", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "writing" }));
  const { sessionId, state } = await exam({ setId, action: "start" });
  assert.equal(state.phase, "writing");
  const saved = await exam({ setId, sessionId, action: "save", draft: "Mon texte" });
  assert.equal(saved.state.drafts.u1, "Mon texte");
  const listening = await startListening();
  const ignored = await exam({ setId: listening.setId, sessionId: listening.sessionId, action: "save", draft: "x" });
  assert.deepEqual(ignored.state.drafts, {});
});

test("save: after a task's own time is up, what it carries is dropped and the task closes", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tef", skill: "writing" }));
  const { sessionId, state } = await exam({ setId, action: "start" });
  assert.equal(state.phaseDeadline, T0 + 1500 * SECOND);
  await exam({ setId, sessionId, action: "save", draft: "Accepté" });
  clockAt(T0 + 1500 * SECOND);
  const late = await exam({ setId, sessionId, action: "save", draft: "Trop tard" });
  assert.equal(late.state.drafts.u1, "Accepté");
  assert.equal(late.state.index, 1);
  assert.equal(late.state.phaseDeadline, T0 + (1500 + 2100) * SECOND);
});

// ----- competency: navigate -----

test("navigate: TCF writing moves freely between tasks", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "writing" }));
  const { sessionId } = await exam({ setId, action: "start" });
  const moved = await exam({ setId, sessionId, action: "navigate", target: 2, draft: "Tâche 1" });
  assert.equal(moved.state.index, 2);
  assert.equal(moved.state.phase, "writing");
  // The draft carried by the request belongs to the task being left.
  assert.equal(moved.state.drafts.u1, "Tâche 1");
  assert.equal((await exam({ setId, sessionId, action: "navigate", target: 0 })).state.index, 0);
  await examRefused({ setId, sessionId, action: "navigate", target: 3 }, /Navigation indisponible/);
  await examRefused({ setId, sessionId, action: "navigate" }, /Navigation indisponible/);
});

test("navigate: unavailable in every other exam", async () => {
  clockAt(T0);
  const tef = await expressionSet(competencyConfig({ exam: "tef", skill: "writing" }));
  const attempt = await exam({ setId: tef, action: "start" });
  await examRefused({ setId: tef, sessionId: attempt.sessionId, action: "navigate", target: 1 }, /Navigation indisponible/);
  const listening = await startListening();
  await examRefused({ setId: listening.setId, sessionId: listening.sessionId, action: "navigate", target: 1 }, /Navigation indisponible/);
});

// ----- competency: listen, the audio clock and audio-ended -----

test("listen: a preview comes first, then the audio is spent by the clock", async () => {
  const { setId, sessionId } = await startListening();
  const preview = await exam({ setId, sessionId, action: "listen" });
  assert.equal(preview.state.phase, "preview");
  assert.equal(preview.state.phaseDeadline, T0 + 10 * SECOND);
  assert.deepEqual(preview.state.consumed, []);
  clockAt(T0 + 10 * SECOND);
  const audio = await exam({ setId, sessionId, action: "sync" });
  assert.equal(audio.state.phase, "audio");
  assert.equal(audio.state.phaseDeadline, T0 + 30 * SECOND);
  assert.deepEqual(audio.state.consumed, ["u1"]);
});

test("listen: with no preview the audio starts and is spent at once", async () => {
  clockAt(T0);
  const units = listeningUnits();
  units[0].plan.preview = 0;
  const set = await createCompetencySet(db, listeningConfig, units);
  const { sessionId } = await exam({ setId: set.id, action: "start" });
  const audio = await exam({ setId: set.id, sessionId, action: "listen" });
  assert.equal(audio.state.phase, "audio");
  assert.equal(audio.state.phaseDeadline, T0 + 20 * SECOND);
  assert.deepEqual(audio.state.consumed, ["u1"]);
});

test("finish: closes where it stands, even with the phase's time up", async () => {
  const { setId, sessionId } = await startListening();
  const ended = await toResponse(setId, sessionId);
  clockAt(ended.state.phaseDeadline);
  const done = await exam({ setId, sessionId, action: "finish" });
  assert.equal(done.state.phase, "finished");
  assert.equal(done.state.index, 0);
  assert.deepEqual(done.state.consumed, ["u1"]);
});

test("listen: does nothing outside the ready phase", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 2 * SECOND);
  const again = await exam({ setId, sessionId, action: "listen" });
  assert.equal(again.state.phase, "preview");
  assert.equal(again.state.phaseDeadline, T0 + 10 * SECOND);
});

test("listen: has no meaning for writing", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "writing" }));
  const { sessionId } = await exam({ setId, action: "start" });
  assert.equal((await exam({ setId, sessionId, action: "listen" })).state.phase, "writing");
});

test("listen: a used audio can't be played again in a simulation", async () => {
  const { setId, sessionId } = await startListening();
  const meta = JSON.parse((await row(sessionId)).metaJson!);
  await db.practiceSession.update({
    where: { id: sessionId },
    data: { metaJson: JSON.stringify({ ...meta, consumed: ["u1"] }) },
  });
  await examRefused({ setId, sessionId, action: "listen" }, /déjà été joué/);
});

test("listen: practice can play a used audio again", async () => {
  const { setId, sessionId } = await startListening("practice");
  const meta = JSON.parse((await row(sessionId)).metaJson!);
  await db.practiceSession.update({
    where: { id: sessionId },
    data: { metaJson: JSON.stringify({ ...meta, consumed: ["u1"] }) },
  });
  assert.equal((await exam({ setId, sessionId, action: "listen" })).state.phase, "preview");
});

test("audio-ended: refused early, allowed 1.5 s before the measured end", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "sync" });
  clockAt(T0 + 30 * SECOND - 1501);
  await examRefused({ setId, sessionId, action: "audio-ended" }, /pas encore terminé/);
  clockAt(T0 + 30 * SECOND - 1500);
  const ended = await exam({ setId, sessionId, action: "audio-ended" });
  assert.equal(ended.state.phase, "response");
  assert.equal(ended.state.phaseDeadline, T0 + 30 * SECOND - 1500 + 15 * SECOND);
});

test("audio-ended: practice has no response limit", async () => {
  const { setId, sessionId } = await startListening("practice");
  const ended = await toResponse(setId, sessionId);
  assert.equal(ended.state.phase, "response");
  assert.equal(ended.state.phaseDeadline, null);
});

test("audio-ended: outside the audio phase it changes nothing", async () => {
  const { setId, sessionId } = await startListening();
  assert.equal((await exam({ setId, sessionId, action: "audio-ended" })).state.phase, "ready");
});

test("audio-ended: more than 10 s late ends the attempt as interrupted", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "sync" });
  clockAt(T0 + 40 * SECOND + 1);
  const late = await exam({ setId, sessionId, action: "audio-ended" });
  assert.equal(late.state.phase, "finished");
  assert.equal(late.state.interrupted, true);
  assert.equal((await row(sessionId)).status, "completed");
});

test("clock: audio waits for its confirmation for 10 s, then interrupts the attempt", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "sync" });
  clockAt(T0 + 40 * SECOND);
  const grace = await exam({ setId, sessionId, action: "sync" });
  assert.equal(grace.state.phase, "audio");
  assert.equal(grace.state.interrupted, false);
  clockAt(T0 + 40 * SECOND + 1);
  const lost = await exam({ setId, sessionId, action: "sync" });
  assert.equal(lost.state.phase, "finished");
  assert.equal(lost.state.interrupted, true);
  assert.ok(lost.state.result);
});

test("clock: only one step passes per request, however long the wait", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "listen" });
  clockAt(T0 + 500 * SECOND);
  const reply = await exam({ setId, sessionId, action: "sync" });
  assert.equal(reply.state.phase, "audio");
  assert.equal(reply.state.phaseDeadline, T0 + 520 * SECOND);
});

test("clock: a response's time running out moves to the next unit, straight into its audio", async () => {
  const { setId, sessionId } = await startListening();
  const ended = await toResponse(setId, sessionId);
  clockAt(ended.state.phaseDeadline);
  const next = await exam({ setId, sessionId, action: "sync" });
  assert.equal(next.state.index, 1);
  assert.equal(next.state.phase, "audio");
  assert.equal(next.state.phaseDeadline, ended.state.phaseDeadline + 30 * SECOND);
  assert.deepEqual(next.state.consumed, ["u1", "u2"]);
});

test("clock: a response's time running out on the last unit finishes", async () => {
  const { setId, sessionId } = await startListening();
  const ended = await toResponse(setId, sessionId);
  clockAt(ended.state.phaseDeadline);
  await exam({ setId, sessionId, action: "sync" });
  clockAt(ended.state.phaseDeadline + 30 * SECOND);
  const last = await exam({ setId, sessionId, action: "audio-ended" });
  assert.equal(last.state.phase, "response");
  clockAt(last.state.phaseDeadline);
  const done = await exam({ setId, sessionId, action: "sync" });
  assert.equal(done.state.phase, "finished");
  assert.equal((await row(sessionId)).status, "completed");
});

// ----- competency: advance -----

test("advance: listening stays put until the response phase", async () => {
  const { setId, sessionId } = await startListening();
  await examRefused({ setId, sessionId, action: "advance" }, /Écoutez l'audio/);
  await toResponse(setId, sessionId);
  const next = await exam({ setId, sessionId, action: "advance" });
  assert.equal(next.state.index, 1);
  assert.equal(next.state.phase, "audio");
});

test("advance: speaking goes from preparing to speaking to the next task", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "speaking" }));
  const { sessionId, state } = await exam({ setId, action: "start" });
  assert.equal(state.phase, "speaking");
  assert.equal(state.phaseDeadline, T0 + 120 * SECOND);
  const prep = await exam({ setId, sessionId, action: "advance" });
  assert.equal(prep.state.index, 1);
  assert.equal(prep.state.phase, "prep");
  assert.equal(prep.state.phaseDeadline, T0 + 120 * SECOND);
  clockAt(T0 + 5 * SECOND);
  const speaking = await exam({ setId, sessionId, action: "advance" });
  assert.equal(speaking.state.index, 1);
  assert.equal(speaking.state.phase, "speaking");
  assert.equal(speaking.state.phaseDeadline, T0 + (5 + 210) * SECOND);
});

test("advance: practice speaking has no limits, and the last task finishes", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "speaking" }));
  const { sessionId, state } = await exam({ setId, action: "start", mode: "practice" });
  assert.equal(state.phaseDeadline, null);
  const prep = await exam({ setId, sessionId, action: "advance" });
  assert.equal(prep.state.phase, "prep");
  assert.equal(prep.state.phaseDeadline, null);
  const speaking = await exam({ setId, sessionId, action: "advance" });
  assert.equal(speaking.state.phase, "speaking");
  assert.equal(speaking.state.phaseDeadline, null);
  await exam({ setId, sessionId, action: "advance" });
  const done = await exam({ setId, sessionId, action: "advance" });
  assert.equal(done.state.phase, "finished");
  assert.equal((await row(sessionId)).score, 0);
});

test("clock: preparation time running out starts speaking", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "speaking" }));
  const { sessionId } = await exam({ setId, action: "start" });
  await exam({ setId, sessionId, action: "advance" });
  clockAt(T0 + 120 * SECOND);
  const speaking = await exam({ setId, sessionId, action: "sync" });
  assert.equal(speaking.state.phase, "speaking");
  assert.equal(speaking.state.phaseDeadline, T0 + (120 + 210) * SECOND);
});

test("clock: speaking time running out moves on, after it writes nothing else", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "speaking" }));
  const { sessionId } = await exam({ setId, action: "start" });
  clockAt(T0 + 120 * SECOND);
  const next = await exam({ setId, sessionId, action: "sync" });
  assert.equal(next.state.index, 1);
  assert.equal(next.state.phase, "prep");
});

// ----- competency: interrupt and finish -----

test("interrupt: finishes, marked as interrupted, keeping what the request carried", async () => {
  const { setId, sessionId } = await startListening();
  clockAt(T0 + 7 * SECOND);
  const reply = await exam({ setId, sessionId, action: "interrupt", answers: { u1q1: 2 } });
  assert.equal(reply.state.interrupted, true);
  assert.equal(reply.state.phase, "finished");
  assert.equal(reply.state.result.score, 1);
  assert.equal(reply.state.completedDurationSeconds, 7);
});

test("finish: listening is marked at once and stored with the attempt", async () => {
  const { setId, sessionId } = await startListening();
  clockAt(T0 + 9 * SECOND);
  const done = await exam({ setId, sessionId, action: "finish", answers: { u1q1: 2, u1q2: 3 } });
  assert.equal(done.state.phase, "finished");
  assert.equal(done.state.phaseDeadline, null);
  assert.equal(done.state.result.score, 1);
  assert.equal(done.state.result.total, 3);
  assert.equal(done.state.result.unanswered, 1);
  assert.deepEqual(done.state.result.breakdown, {
    dialogue: { correct: 1, total: 2 },
    spoken: { correct: 0, total: 1 },
  });
  assert.equal(done.state.result.estimate.status, "insufficient");
  assert.equal(done.state.result.corrections.length, 3);
  assert.equal(done.state.completedDurationSeconds, 9);
  // The full units come back with the session over, for the review.
  assert.equal(done.review.length, 2);
  assert.equal(done.review[0].questions[0].prompt, "Question u1q1");
  assert.ok(done.review[1].questions[0].options.length, "spoken options shown in review");
  assert.ok(done.review[0].turns.length, "transcript shown in review");
  const saved = await row(sessionId);
  assert.equal(saved.status, "completed");
  assert.equal(saved.score, 1);
  assert.equal(saved.durationSeconds, 9);
  assert.equal(saved.completedAt?.getTime(), T0 + 9 * SECOND);
  assert.deepEqual(JSON.parse(saved.metaJson!).result, done.state.result);
});

test("finish: practice time, without its pauses, wins over the wall clock", async () => {
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "pause", pauseReason: "manual" });
  clockAt(T0 + 77 * SECOND);
  await exam({ setId, sessionId, action: "resume", pauseReason: "manual" });
  clockAt(T0 + 100 * SECOND);
  const done = await exam({ setId, sessionId, action: "finish", activePracticeSeconds: 5 });
  assert.equal(done.state.completedDurationSeconds, 33);
  assert.equal((await row(sessionId)).durationSeconds, 33);
  assert.deepEqual(done.state.timer, { activeMs: 33 * SECOND, runningSince: null });
});

test("finish: writing has no marks until it is evaluated, and no review needs keys", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "writing" }));
  const { sessionId } = await exam({ setId, action: "start" });
  const done = await exam({ setId, sessionId, action: "finish", draft: "Mon texte" });
  assert.equal(done.state.phase, "finished");
  assert.equal(done.state.result, undefined);
  assert.equal(done.state.drafts.u1, "Mon texte");
  assert.equal((await row(sessionId)).score, 0);
});

test("a finished attempt can't change, and asking again rewrites nothing", async () => {
  const { setId, sessionId } = await startListening();
  await exam({ setId, sessionId, action: "finish", answers: { u1q1: 2 } });
  const before = await row(sessionId);
  clockAt(T0 + 1000 * SECOND);
  for (const action of ["start", "sync", "save", "finish", "interrupt", "advance", "listen", "audio-ended"]) {
    const reply = await exam({ setId, sessionId, action, answers: { u1q1: 0 }, activePracticeSeconds: 5, index: 99 });
    assert.equal(reply.state.answers.u1q1, 2, action);
    assert.equal(reply.state.phase, "finished", action);
    assert.ok(reply.review, action);
  }
  assert.deepEqual(await row(sessionId), before);
});

// ----- competency: expired deadlines -----

test("expired: any request closes the attempt at its deadline, keeping only accepted answers", async () => {
  const { setId, sessionId, started } = await startListening();
  await exam({ setId, sessionId, action: "save", answers: { u1q1: 2 } });
  clockAt(started.state.deadlineAt + 500 * SECOND);
  const done = await exam({ setId, sessionId, action: "save", answers: { u1q2: 0 }, flags: ["u1q2"], index: 99 });
  assert.equal(done.state.phase, "finished");
  assert.deepEqual(done.state.answers, { u1q1: 2 });
  assert.deepEqual(done.state.flags, []);
  assert.equal(done.state.completedDurationSeconds, duration(listeningConfig));
  assert.equal(done.state.result.score, 1);
  const saved = await row(sessionId);
  assert.equal(saved.status, "completed");
  assert.equal(saved.durationSeconds, duration(listeningConfig));
  assert.equal(saved.completedAt?.getTime(), started.state.deadlineAt + 500 * SECOND);
});

test("expired: the exact deadline counts, a start closes it too, and one moment before doesn't", async () => {
  const { setId, sessionId, started } = await startListening();
  clockAt(started.state.deadlineAt - 1);
  assert.equal((await exam({ setId, sessionId, action: "sync" })).state.phase, "ready");
  clockAt(started.state.deadlineAt);
  assert.equal((await exam({ setId, sessionId, action: "start" })).state.phase, "finished");
  // The closed attempt isn't resumed; a new start makes a new attempt.
  const again = await exam({ setId, action: "start" });
  assert.notEqual(again.sessionId, sessionId);
});

test("expired: resuming by set alone closes the attempt it finds", async () => {
  const { setId, sessionId, started } = await startListening();
  clockAt(started.state.deadlineAt + 1);
  const reply = await exam({ setId, action: "start" });
  assert.equal(reply.sessionId, sessionId);
  assert.equal(reply.state.phase, "finished");
});

// ----- competency: practice corrections -----

test("practice corrections: only answered questions of tasks already played", async () => {
  const { setId, sessionId } = await startListening("practice");
  const before = await exam({ setId, sessionId, action: "save", answers: { u1q1: 2 } });
  assert.deepEqual(before.practiceCorrections, []);
  const responding = await toResponse(setId, sessionId);
  assert.deepEqual(
    responding.practiceCorrections.map((c: { id: string }) => c.id),
    ["u1q1"],
  );
  assert.equal(responding.practiceCorrections[0].answer, 2);
  const next = await exam({ setId, sessionId, action: "advance" });
  assert.deepEqual(next.practiceCorrections.map((c: { id: string }) => c.id), ["u1q1"]);
});

test("practice corrections: not for a finished attempt, writing or a simulation", async () => {
  const practice = await startListening("practice");
  const finished = await exam({ setId: practice.setId, sessionId: practice.sessionId, action: "finish" });
  assert.equal(finished.practiceCorrections, undefined);
  const simulation = await startListening();
  const responding = await toResponse(simulation.setId, simulation.sessionId);
  assert.equal(responding.practiceCorrections, undefined);
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tcf", skill: "writing" }));
  assert.equal((await exam({ setId, action: "start", mode: "practice" })).practiceCorrections, undefined);
});

// ----- reading: start -----

const shortReading = readingConfig();
async function readingSet(config = shortReading) {
  return createReadingSet(db, config, readingUnits(config));
}
async function startReading(mode?: "practice" | "simulation") {
  clockAt(T0);
  const lessonId = await readingSet();
  const started = await reading({ lessonId, action: "start", mode });
  return { lessonId, sessionId: started.sessionId as string, started };
}

test("reading start: practice by default, and a simulation gets 90 s a question", async () => {
  const practice = await startReading();
  assert.equal(practice.started.meta.mode, "practice");
  assert.equal(practice.started.meta.deadlineAt, null);
  assert.equal(practice.started.meta.startedAt, T0);
  assert.equal(practice.started.meta.index, 0);
  assert.deepEqual(practice.started.answers, {});
  assert.equal(practice.started.result, null);
  assert.equal(practice.started.serverNow, T0);
  const simulation = await startReading("simulation");
  assert.equal(simulation.started.meta.deadlineAt, T0 + 12 * 90 * SECOND);
  const saved = await row(simulation.sessionId);
  assert.equal(saved.kind, "reading_exam_attempt");
  assert.equal(saved.reference, simulation.lessonId);
  assert.equal(saved.questionCount, 12);
  assert.equal(saved.questionsJson, "{}");
});

test("reading start: a full exam has an hour", async () => {
  clockAt(T0);
  const config = readingConfig({ scope: "full" });
  const lessonId = await readingSet(config);
  const { meta } = await reading({ lessonId, action: "start", mode: "simulation" });
  assert.equal(meta.deadlineAt, T0 + 3600 * SECOND);
});

test("reading start: resumes the attempt in progress unless fresh, and writes nothing", async () => {
  const { lessonId, sessionId } = await startReading();
  const before = await row(sessionId);
  clockAt(T0 + 10 * SECOND);
  const again = await reading({ lessonId, action: "start", mode: "simulation", answers: { u1q1: "A" } });
  assert.equal(again.sessionId, sessionId);
  assert.equal(again.meta.mode, "practice");
  assert.deepEqual(again.answers, {});
  assert.deepEqual(await row(sessionId), before);
  const fresh = await reading({ lessonId, action: "start", fresh: true });
  assert.notEqual(fresh.sessionId, sessionId);
});

test("reading start: names what it can't find", async () => {
  await readingRefused({ lessonId: "missing", action: "start" }, /n'existe pas/);
  const lessonId = await readingSet();
  await readingRefused({ lessonId, action: "start", sessionId: "missing" }, /Session introuvable/);
  await readingRefused({ lessonId, action: "save" }, /Démarrez une session/);
  await readingRefused({ lessonId, action: "listen" }, /action/);
  const other = await startReading();
  await readingRefused({ lessonId, action: "save", sessionId: other.sessionId }, /Session introuvable/);
});

// ----- reading: save -----

test("reading save: answers replace the saved set, flags and place are kept", async () => {
  const { lessonId, sessionId } = await startReading();
  await reading({ lessonId, sessionId, action: "save", answers: { u1q1: "A", u2q1: "B" } });
  const saved = await reading({ lessonId, sessionId, action: "save", answers: { u3q1: "C" }, flags: ["u2q1"], index: 4 });
  assert.deepEqual(saved.answers, { u3q1: "C" });
  assert.deepEqual(saved.meta.flags, ["u2q1"]);
  assert.equal(saved.meta.index, 4);
  const stored = await row(sessionId);
  assert.deepEqual(JSON.parse(stored.questionsJson), { u3q1: "C" });
  assert.equal(JSON.parse(stored.metaJson!).index, 4);
  // A save with nothing in it leaves everything in place.
  const empty = await reading({ lessonId, sessionId, action: "save" });
  assert.deepEqual(empty.answers, { u3q1: "C" });
  assert.deepEqual(empty.meta.flags, ["u2q1"]);
  assert.equal(empty.meta.index, 4);
});

test("reading save: the place is held within the exam, and bad ids are refused", async () => {
  const { lessonId, sessionId } = await startReading();
  assert.equal((await reading({ lessonId, sessionId, action: "save", index: 500 })).meta.index, 11);
  await readingRefused({ lessonId, sessionId, action: "save", answers: { other: "A" } }, /ne correspond pas/);
  await readingRefused({ lessonId, sessionId, action: "save", flags: ["other"] }, /signalée invalide/);
  await readingRefused({ lessonId, sessionId, action: "save", answers: { u1q1: "Z" } }, /answers/);
});

test("reading save: practice time is the server's, in practice only", async () => {
  const practice = await startReading();
  assert.deepEqual(practice.started.meta.timer, { activeMs: 0, runningSince: T0 });
  const saved = await reading({ lessonId: practice.lessonId, sessionId: practice.sessionId, action: "save", activePracticeSeconds: 12 });
  assert.equal(saved.meta.activePracticeSeconds, undefined);
  assert.deepEqual(saved.meta.timer, { activeMs: 0, runningSince: T0 });
  const simulation = await startReading("simulation");
  const ignored = await reading({ lessonId: simulation.lessonId, sessionId: simulation.sessionId, action: "save", activePracticeSeconds: 12 });
  assert.equal(ignored.meta.activePracticeSeconds, undefined);
  assert.equal(ignored.meta.timer, undefined);
});

// ----- reading: finish -----

test("reading finish: graded with its corrections, with one quiz attempt", async () => {
  const { lessonId, sessionId } = await startReading();
  clockAt(T0 + 61 * SECOND);
  const done = await reading({
    lessonId,
    sessionId,
    action: "finish",
    answers: { u1q1: "B", u2q1: "A" },
  });
  assert.equal(done.result.score, 1);
  assert.equal(done.result.total, 12);
  assert.equal(done.result.unanswered, 10);
  assert.equal(done.result.corrections.length, 12);
  assert.equal(done.result.corrections[0].correctOption, "B");
  assert.equal(done.result.estimate.status, "insufficient");
  assert.equal(done.meta.completedDurationSeconds, 61);
  const attempts = await db.quizAttempt.findMany({ where: { lessonId } });
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].score, 1);
  assert.equal(attempts[0].total, 12);
  assert.deepEqual(JSON.parse(attempts[0].answersJson), { u1q1: "B", u2q1: "A" });
  assert.equal(done.meta.quizAttemptId, attempts[0].id);
  const saved = await row(sessionId);
  assert.equal(saved.status, "completed");
  assert.equal(saved.score, 1);
  assert.equal(saved.durationSeconds, 61);
  assert.ok(saved.completedAt);
  assert.equal(JSON.parse(saved.metaJson!).quizAttemptId, attempts[0].id);
  assert.deepEqual(JSON.parse(saved.metaJson!).result, done.result);
});

test("reading finish: without practice time the wall clock counts", async () => {
  const { lessonId, sessionId } = await startReading("simulation");
  clockAt(T0 + 61 * SECOND);
  const done = await reading({ lessonId, sessionId, action: "finish" });
  assert.equal(done.meta.completedDurationSeconds, 61);
});

test("reading finished: can't change, and no second quiz attempt", async () => {
  const { lessonId, sessionId } = await startReading();
  await reading({ lessonId, sessionId, action: "finish", answers: { u1q1: "B" } });
  const before = await row(sessionId);
  for (const action of ["start", "save", "finish", "correct"]) {
    const reply = await reading({ lessonId, sessionId, action, answers: { u1q1: "A" }, questionId: "u1q1" });
    assert.deepEqual(reply.answers, { u1q1: "B" }, action);
    assert.equal(reply.result.score, 1, action);
  }
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
  assert.deepEqual(await row(sessionId), before);
});

test("reading: a stale write from another window is refused", async () => {
  const { lessonId, sessionId } = await startReading();
  const saves = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      call(readingPOST, { lessonId, sessionId, action: "save", index: i + 1 }),
    ),
  );
  // Each write either lands or is told, in words, that it lost; none is lost in silence.
  for (const save of saves)
    if (save.status !== 200) assert.match(save.body.error, /a changé dans une autre fenêtre/);
  const landed = saves.filter((s) => s.status === 200).map((s) => s.body.meta.index);
  assert.ok(landed.includes(JSON.parse((await row(sessionId)).metaJson!).index));
});

// ----- reading: expired deadlines -----

test("reading expired: any request closes it at the deadline, with accepted answers only", async () => {
  const { lessonId, sessionId, started } = await startReading("simulation");
  await reading({ lessonId, sessionId, action: "save", answers: { u1q1: "B" } });
  clockAt(started.meta.deadlineAt + 50 * SECOND);
  const done = await reading({ lessonId, sessionId, action: "save", answers: { u1q1: "A", u2q1: "B" } });
  assert.deepEqual(done.answers, { u1q1: "B" });
  assert.equal(done.result.score, 1);
  assert.equal(done.meta.completedDurationSeconds, 12 * 90);
  assert.equal((await row(sessionId)).status, "completed");
  assert.equal(await db.quizAttempt.count({ where: { lessonId } }), 1);
});

test("reading expired: a start closes it too, and one moment before doesn't", async () => {
  const { lessonId, sessionId, started } = await startReading("simulation");
  clockAt(started.meta.deadlineAt - 1);
  assert.equal((await reading({ lessonId, sessionId, action: "start" })).result, null);
  clockAt(started.meta.deadlineAt);
  assert.ok((await reading({ lessonId, action: "start" })).result);
  assert.equal((await row(sessionId)).status, "completed");
});

// ----- reading: corrections -----

test("reading correct: practice answers for the question asked, saving what the request carried", async () => {
  const { lessonId, sessionId } = await startReading();
  const reply = await reading({ lessonId, sessionId, action: "correct", questionId: "u2q1", answers: { u2q1: "A" } });
  assert.equal(reply.correction.id, "u2q1");
  assert.equal(reply.correction.correctOption, "B");
  assert.ok(reply.correction.explanation);
  assert.ok(reply.correction.distractorNotes);
  assert.ok(reply.correction.evidence);
  assert.deepEqual(reply.answers, { u2q1: "A" });
  assert.deepEqual(JSON.parse((await row(sessionId)).questionsJson), { u2q1: "A" });
  assert.equal(reply.result, null);
});

test("reading correct: a simulation gets nothing", async () => {
  const { lessonId, sessionId } = await startReading("simulation");
  const reply = await reading({ lessonId, sessionId, action: "correct", questionId: "u2q1", answers: { u2q1: "A" } });
  assert.equal(reply.correction, undefined);
});

// ----- reading: the older sets -----

test("reading: a set that has lost its levels gets them back from its plan, once", async () => {
  clockAt(T0);
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading, { withLevels: false }));
  const before = JSON.parse(
    (await db.practiceSession.findFirstOrThrow({ where: { kind: "reading_exam_set", reference: lessonId } })).questionsJson,
  );
  assert.equal(before[0].difficultyLevel, undefined);
  await reading({ lessonId, action: "start" });
  const after = JSON.parse(
    (await db.practiceSession.findFirstOrThrow({ where: { kind: "reading_exam_set", reference: lessonId } })).questionsJson,
  );
  assert.equal(after[0].difficultyLevel, "B1");
});

test("reading: a set off its plan keeps what it has", async () => {
  clockAt(T0);
  const units = readingUnits(shortReading, { withLevels: false }).slice(0, 3);
  const lessonId = await createReadingSet(db, shortReading, units);
  await reading({ lessonId, action: "start" });
  const stored = JSON.parse(
    (await db.practiceSession.findFirstOrThrow({ where: { kind: "reading_exam_set", reference: lessonId } })).questionsJson,
  );
  assert.equal(stored[0].difficultyLevel, undefined);
});

// Changed on purpose in 13.2: this used to re-grade and overwrite the stored result. Old attempts
// show their stored score unchanged (PLAN 13.4), so these rows are now only read.
for (const [label, estimate] of [
  ["a provisional v2 estimate", { status: "provisional", cefr: "B1", version: "practice-ability-v2" }],
  ["an insufficient v2 estimate", { status: "insufficient", cefr: "Estimation insuffisante", version: "practice-ability-v2" }],
  ["an estimate from another scoring version", { status: "provisional", cefr: "B2", version: "practice-ability-v0" }],
] as const)
  test(`reading finished: opening one with ${label} leaves it byte-identical`, async () => {
    clockAt(T0);
    const config = readingConfig({ scope: "full" });
    const lessonId = await readingSet(config);
    const answers = Object.fromEntries(readingUnits(config).flatMap((u) => u.questions.map((q) => [q.id, "B"])));
    const result = { score: 39, total: 39, unanswered: 0, breakdown: {}, corrections: [], estimate };
    const metaJson = JSON.stringify({ mode: "simulation", startedAt: T0 - 5000, deadlineAt: T0, flags: [], index: 0, result });
    const attempt = await db.practiceSession.create({
      data: {
        kind: "reading_exam_attempt",
        reference: lessonId,
        status: "completed",
        questionsJson: JSON.stringify(answers),
        metaJson,
        questionCount: 39,
        score: 39,
        durationSeconds: 3000,
      },
    });
    const before = await row(attempt.id);
    for (const action of ["start", "save", "finish", "correct"]) {
      const reply = await reading({ lessonId, sessionId: attempt.id, action, questionId: "u1q1" });
      assert.deepEqual(reply.result, result, action);
      assert.equal(reply.meta.completedDurationSeconds, 3000, action);
    }
    const after = await row(attempt.id);
    assert.equal(after.metaJson, metaJson);
    assert.deepEqual(after, before);
  });

test("reading finished: an estimate that can't be improved stays as stored", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const result = { score: 1, total: 12, unanswered: 0, breakdown: {}, corrections: [], estimate: { status: "insufficient", version: "old" } };
  const metaJson = JSON.stringify({ mode: "practice", startedAt: T0, deadlineAt: null, flags: [], index: 0, result });
  const attempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, status: "completed", questionsJson: "{}", metaJson, questionCount: 12 },
  });
  const reply = await reading({ lessonId, sessionId: attempt.id, action: "start" });
  assert.deepEqual(reply.result, result);
  assert.equal((await row(attempt.id)).metaJson, metaJson);
});

// ----- old attempts, as they were stored -----

test("old attempts: a finished listening attempt opens as stored, its duration taken from the row", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const state = {
    mode: "simulation",
    startedAt: T0 - 9000,
    deadlineAt: T0 - 1000,
    index: 1,
    phase: "finished",
    phaseDeadline: null,
    consumed: ["u1", "u2"],
    interrupted: false,
    flags: ["u1q1"],
    drafts: {},
    answers: { u1q1: 2 },
    turns: {},
    recordings: {},
    result: { score: 1, total: 3, unanswered: 2, breakdown: {}, corrections: [], estimate: { status: "insufficient" } },
  };
  const metaJson = JSON.stringify(state);
  const attempt = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: setId, status: "completed", questionsJson: "{}", metaJson, durationSeconds: 8, score: 1 },
  });
  const reply = await exam({ setId, sessionId: attempt.id, action: "start" });
  assert.deepEqual(reply.state.result, state.result);
  assert.equal(reply.state.completedDurationSeconds, 8);
  assert.deepEqual(reply.state.answers, state.answers);
  assert.ok(reply.review);
  assert.equal((await row(attempt.id)).metaJson, metaJson, "opening an old attempt doesn't rewrite it");
});

test("old attempts: an evaluated writing attempt keeps its evaluation", async () => {
  clockAt(T0);
  const setId = await expressionSet(competencyConfig({ exam: "tef", skill: "writing" }));
  const evaluation = { tasks: [], audioAssessed: false };
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: setId,
      status: "completed",
      questionsJson: "{}",
      metaJson: JSON.stringify({
        mode: "practice",
        startedAt: T0,
        deadlineAt: null,
        index: 1,
        phase: "finished",
        phaseDeadline: null,
        consumed: [],
        interrupted: false,
        flags: [],
        drafts: { u1: "Texte" },
        answers: {},
        turns: {},
        recordings: {},
        evaluation,
      }),
    },
  });
  const reply = await exam({ setId, sessionId: attempt.id, action: "sync" });
  assert.deepEqual(reply.state.evaluation, evaluation);
  assert.equal(reply.state.drafts.u1, "Texte");
});

test("old attempts: one in progress carries on from where it stopped", async () => {
  clockAt(T0);
  const setId = await listeningSet();
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: setId,
      questionsJson: "{}",
      metaJson: JSON.stringify({
        mode: "simulation",
        startedAt: T0 - 5000,
        deadlineAt: T0 + 500000,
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
      }),
    },
  });
  const resumed = await exam({ setId, action: "start" });
  assert.equal(resumed.sessionId, attempt.id);
  const saved = await exam({ setId, sessionId: attempt.id, action: "save", answers: { u1q2: 0 } });
  assert.deepEqual(saved.state.answers, { u1q1: 2, u1q2: 0 });
  const done = await exam({ setId, sessionId: attempt.id, action: "finish" });
  assert.equal(done.state.result.score, 2);
});

test("old attempts: a reading attempt in progress, with answers in their own column, carries on", async () => {
  clockAt(T0);
  const lessonId = await readingSet();
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      questionsJson: JSON.stringify({ u1q1: "B" }),
      metaJson: JSON.stringify({ mode: "practice", startedAt: T0 - 5000, deadlineAt: null, flags: ["u2q1"], index: 3 }),
      questionCount: 12,
    },
  });
  const resumed = await reading({ lessonId, action: "start" });
  assert.equal(resumed.sessionId, attempt.id);
  assert.deepEqual(resumed.answers, { u1q1: "B" });
  assert.equal(resumed.meta.index, 3);
  const done = await reading({ lessonId, sessionId: attempt.id, action: "finish" });
  assert.equal(done.result.score, 1);
});

test("old attempts: a finished reading attempt with no stored result is graded for the reply only", async () => {
  clockAt(T0);
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading).slice(0, 2));
  const metaJson = JSON.stringify({ mode: "practice", startedAt: T0, deadlineAt: null, flags: [], index: 0 });
  const attempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, status: "completed", questionsJson: JSON.stringify({ u1q1: "B" }), metaJson, durationSeconds: 70 },
  });
  const reply = await reading({ lessonId, sessionId: attempt.id, action: "start" });
  assert.equal(reply.result.score, 1);
  assert.equal(reply.result.total, 2);
  assert.equal(reply.meta.completedDurationSeconds, 70);
  assert.equal((await row(attempt.id)).metaJson, metaJson);
});

export type { Unit };
