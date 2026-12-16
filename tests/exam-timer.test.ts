// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// One timer (13.3): practice time kept by the server, pause rules per mode, expiry decided by the
// server, resume after a restart, and the one-time copy of the old browser clock.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as examPOST } from "../src/app/api/exams/session/route";
import { POST as readingPOST } from "../src/app/api/reading/exam/session/route";
import { duration } from "../src/lib/competency-exam";
import {
  closePractice,
  ensurePracticeTimer,
  pausePractice,
  practiceElapsedMs,
  resumePractice,
  SIMULATION_PAUSE_REFUSED,
  type TimedClock,
} from "../src/lib/exams/practice-timer";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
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
async function startListening(mode: "practice" | "simulation") {
  clockAt(T0);
  const setId = (await createCompetencySet(db, listeningConfig, listeningUnits())).id;
  const started = await exam({ setId, action: "start", mode });
  return { setId, sessionId: started.sessionId as string, started };
}
const shortReading = readingConfig();
async function startReading(mode: "practice" | "simulation") {
  clockAt(T0);
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const started = await reading({ lessonId, action: "start", mode });
  return { lessonId, sessionId: started.sessionId as string, started };
}
/** What the timer component shows: the server's state read at the server's time. */
const shownSeconds = (reply: { state?: TimedClock; meta?: TimedClock; serverNow: number }) =>
  Math.floor(practiceElapsedMs((reply.state ?? reply.meta)!.timer!, reply.serverNow) / 1000);

// ----- the rules, without a database -----

const practice = (): TimedClock => ({ mode: "practice", timer: { activeMs: 0, runningSince: 0 } });

test("rules: time runs from the server's clock, stops while paused, and never runs backwards", () => {
  const clock = practice();
  assert.equal(practiceElapsedMs(clock.timer!, 7000), 7000);
  pausePractice(clock, "manual", 7000);
  assert.equal(practiceElapsedMs(clock.timer!, 60_000), 7000);
  resumePractice(clock, "manual", 60_000);
  assert.equal(practiceElapsedMs(clock.timer!, 61_000), 8000);
  // A server clock set back can't take time away.
  assert.equal(practiceElapsedMs(clock.timer!, 50_000), 7000);
});

test("rules: a learner's pause outranks a hidden page, and coming back never lifts it", () => {
  const clock = practice();
  pausePractice(clock, "hidden", 1000);
  assert.equal(clock.timer!.pauseReason, "hidden");
  pausePractice(clock, "manual", 2000);
  assert.equal(clock.timer!.pauseReason, "manual");
  assert.equal(clock.timer!.activeMs, 1000, "a second pause adds nothing");
  resumePractice(clock, "hidden", 3000);
  assert.equal(clock.timer!.runningSince, null, "coming back leaves the learner's pause");
  // Hiding a paused page doesn't turn the learner's pause into a hidden one.
  pausePractice(clock, "hidden", 3500);
  assert.equal(clock.timer!.pauseReason, "manual");
  resumePractice(clock, "manual", 4000);
  assert.deepEqual(clock.timer, { activeMs: 1000, runningSince: 4000 });
  resumePractice(clock, "manual", 5000);
  assert.deepEqual(clock.timer, { activeMs: 1000, runningSince: 4000 }, "resuming twice changes nothing");
});

test("rules: a simulation refuses pause and resume", () => {
  const clock: TimedClock = { mode: "simulation" };
  assert.throws(() => pausePractice(clock, "manual", 1), { message: SIMULATION_PAUSE_REFUSED });
  assert.throws(() => pausePractice(clock, "hidden", 1), { message: SIMULATION_PAUSE_REFUSED });
  assert.throws(() => resumePractice(clock, "manual", 1), { message: SIMULATION_PAUSE_REFUSED });
  assert.equal(ensurePracticeTimer(clock, { elapsedMs: 5000, paused: true }, 1), false);
  assert.equal(clock.timer, undefined);
});

test("rules: the old count is copied once, the larger of the browser's and the server's", () => {
  const old: TimedClock = { mode: "practice", activePracticeSeconds: 40 };
  assert.equal(ensurePracticeTimer(old, { elapsedMs: 55_500, paused: false }, 9000), true);
  assert.deepEqual(old.timer, { activeMs: 55_500, runningSince: 9000 });
  assert.equal(ensurePracticeTimer(old, { elapsedMs: 999_000, paused: true }, 10_000), false);
  assert.deepEqual(old.timer, { activeMs: 55_500, runningSince: 9000 }, "never read again");
  const serverAhead: TimedClock = { mode: "practice", activePracticeSeconds: 40 };
  ensurePracticeTimer(serverAhead, { elapsedMs: 3000, paused: false }, 0);
  assert.equal(serverAhead.timer!.activeMs, 40_000);
  const pausedBefore: TimedClock = { mode: "practice" };
  ensurePracticeTimer(pausedBefore, { elapsedMs: 12_000, paused: true }, 0);
  assert.deepEqual(pausedBefore.timer, { activeMs: 12_000, runningSince: null, pauseReason: "manual" });
  const nothing: TimedClock = { mode: "practice" };
  ensurePracticeTimer(nothing, undefined, 5);
  assert.deepEqual(nothing.timer, { activeMs: 0, runningSince: 5 });
});

test("rules: closing freezes the clock at its whole seconds", () => {
  const clock = practice();
  assert.equal(closePractice(clock.timer!, 12_900), 12);
  assert.deepEqual(clock.timer, { activeMs: 12_900, runningSince: null });
});

// ----- through the routes -----

test("pause: practice pauses and resumes, and the pause isn't counted", async () => {
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 20 * SECOND);
  const paused = await exam({ setId, sessionId, action: "pause", pauseReason: "manual" });
  assert.deepEqual(paused.state.timer, { activeMs: 20 * SECOND, runningSince: null, pauseReason: "manual" });
  clockAt(T0 + 300 * SECOND);
  const still = await exam({ setId, sessionId, action: "sync" });
  assert.equal(shownSeconds(still), 20);
  const resumed = await exam({ setId, sessionId, action: "resume", pauseReason: "manual" });
  clockAt(T0 + 305 * SECOND);
  assert.equal(shownSeconds(await exam({ setId, sessionId, action: "sync" })), 25);
  assert.equal(resumed.state.phase, "ready", "a pause doesn't touch the exam's place");
});

test("pause: a simulation is refused in words, and the attempt is left as it was", async () => {
  const { setId, sessionId } = await startListening("simulation");
  const before = (await row(sessionId)).metaJson;
  clockAt(T0 + 20 * SECOND);
  for (const action of ["pause", "resume"]) {
    const reply = await call(examPOST, { setId, sessionId, action, pauseReason: "manual" });
    assert.equal(reply.status, 400);
    assert.equal(reply.body.error, SIMULATION_PAUSE_REFUSED);
  }
  const hidden = await call(examPOST, { setId, sessionId, action: "pause", pauseReason: "hidden" });
  assert.equal(hidden.status, 400);
  assert.equal((await row(sessionId)).metaJson, before);
  // Its deadline didn't move.
  const synced = await exam({ setId, sessionId, action: "sync" });
  assert.equal(synced.state.deadlineAt, T0 + duration(listeningConfig) * SECOND);
});

test("pause: a reading simulation is refused too; a reading practice pauses", async () => {
  const sim = await startReading("simulation");
  const refused = await call(readingPOST, { lessonId: sim.lessonId, sessionId: sim.sessionId, action: "pause" });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error, SIMULATION_PAUSE_REFUSED);
  const prac = await startReading("practice");
  await reading({ lessonId: prac.lessonId, sessionId: prac.sessionId, action: "save", answers: { u1q1: "B" } });
  clockAt(T0 + 30 * SECOND);
  const paused = await reading({ lessonId: prac.lessonId, sessionId: prac.sessionId, action: "pause", pauseReason: "manual" });
  assert.equal(shownSeconds(paused), 30);
  assert.deepEqual(paused.answers, { u1q1: "B" }, "a pause keeps the answers");
  clockAt(T0 + 90 * SECOND);
  const done = await reading({ lessonId: prac.lessonId, sessionId: prac.sessionId, action: "finish" });
  assert.equal(done.meta.completedDurationSeconds, 30);
});

test("hidden tab: practice stops while the page is hidden and starts again when it's back", async () => {
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "pause", pauseReason: "hidden" });
  clockAt(T0 + 610 * SECOND);
  const back = await exam({ setId, sessionId, action: "resume", pauseReason: "hidden" });
  assert.equal(shownSeconds(back), 10);
  clockAt(T0 + 615 * SECOND);
  assert.equal(shownSeconds(await exam({ setId, sessionId, action: "sync" })), 15);
});

test("hidden tab: coming back doesn't lift the learner's own pause", async () => {
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 10 * SECOND);
  await exam({ setId, sessionId, action: "pause", pauseReason: "manual" });
  await exam({ setId, sessionId, action: "pause", pauseReason: "hidden" });
  clockAt(T0 + 70 * SECOND);
  const back = await exam({ setId, sessionId, action: "resume", pauseReason: "hidden" });
  assert.equal(back.state.timer.runningSince, null);
  assert.equal(back.state.timer.pauseReason, "manual");
});

test("hidden tab: a simulation's time keeps running, and the server's deadline holds", async () => {
  const { setId, sessionId, started } = await startListening("simulation");
  const deadline = started.state.deadlineAt;
  clockAt(deadline - 1);
  const late = await exam({ setId, sessionId, action: "sync" });
  assert.notEqual(late.state.phase, "finished");
  clockAt(deadline);
  const over = await exam({ setId, sessionId, action: "sync" });
  assert.equal(over.state.phase, "finished");
  assert.equal(over.state.completedDurationSeconds, duration(listeningConfig));
});

test("reload: opening an attempt never writes it, and shows the same time from the stored state", async () => {
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 42 * SECOND);
  const before = (await row(sessionId)).metaJson;
  const opened = await exam({ setId, action: "start" });
  assert.equal(opened.sessionId, sessionId);
  assert.equal(shownSeconds(opened), 42);
  assert.equal((await row(sessionId)).metaJson, before);
});

test("expiry: decided by the server; a pause sent after the deadline closes the attempt instead", async () => {
  const { setId, sessionId, started } = await startListening("simulation");
  clockAt(started.state.deadlineAt + 5 * SECOND);
  const reply = await exam({ setId, sessionId, action: "pause", pauseReason: "hidden" });
  assert.equal(reply.state.phase, "finished");
  assert.equal(reply.state.completedDurationSeconds, duration(listeningConfig));
  assert.equal((await row(sessionId)).status, "completed");
  // A reading simulation the same way.
  const sim = await startReading("simulation");
  clockAt(sim.started.meta.deadlineAt + SECOND);
  const closed = await reading({ lessonId: sim.lessonId, sessionId: sim.sessionId, action: "pause" });
  assert.ok(closed.result);
});

test("restart: time lives in the stored attempt, so a new server process carries on", async () => {
  // Nothing about time is held in the process: each step reads the row. A "restart" is a request
  // with no shared state, much later, which is all a new process could do.
  const { setId, sessionId } = await startListening("practice");
  clockAt(T0 + 8 * SECOND);
  await exam({ setId, sessionId, action: "pause", pauseReason: "hidden" });
  const stored = JSON.parse((await row(sessionId)).metaJson!);
  assert.deepEqual(stored.timer, { activeMs: 8 * SECOND, runningSince: null, pauseReason: "hidden" });
  clockAt(T0 + 3600 * SECOND);
  const back = await exam({ setId, sessionId, action: "resume", pauseReason: "hidden" });
  clockAt(T0 + 3602 * SECOND);
  assert.equal(shownSeconds({ state: back.state, serverNow: T0 + 3602 * SECOND }), 10);
  // A running clock also survives: it's a start time, not a count.
  const running = JSON.parse((await row(sessionId)).metaJson!);
  assert.equal(running.timer.runningSince, T0 + 3600 * SECOND);
});

// ----- attempts stored before 13.3 -----

async function oldPracticeAttempt(fields: Record<string, unknown> = {}) {
  clockAt(T0);
  const setId = (await createCompetencySet(db, listeningConfig, listeningUnits())).id;
  const metaJson = JSON.stringify({
    stateVersion: 1, mode: "practice", startedAt: T0 - 3600 * SECOND, deadlineAt: null, index: 0,
    phase: "ready", phaseDeadline: null, consumed: [], interrupted: false, flags: [], drafts: {},
    answers: {}, turns: {}, recordings: {}, activePracticeSeconds: 40, ...fields,
  });
  const attempt = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: setId, questionsJson: "{}", metaJson },
  });
  return { setId, sessionId: attempt.id, metaJson };
}

test("old attempts: one in progress opens unchanged, then takes the browser's old count once", async () => {
  const { setId, sessionId, metaJson } = await oldPracticeAttempt();
  const opened = await exam({ setId, sessionId, action: "start", legacyClock: { elapsedMs: 55_000, paused: false } });
  assert.equal(opened.state.timer, undefined);
  assert.equal((await row(sessionId)).metaJson, metaJson, "opening writes nothing");
  clockAt(T0 + SECOND);
  const first = await exam({ setId, sessionId, action: "resume", pauseReason: "hidden", legacyClock: { elapsedMs: 55_000, paused: false } });
  assert.deepEqual(first.state.timer, { activeMs: 55_000, runningSince: T0 + SECOND });
  clockAt(T0 + 2 * SECOND);
  const again = await exam({ setId, sessionId, action: "save", legacyClock: { elapsedMs: 999_000, paused: true } });
  assert.deepEqual(again.state.timer, first.state.timer, "the copy is taken once");
  assert.equal(shownSeconds(again), 56);
});

test("old attempts: with no browser copy, the server's last count is kept; a paused old clock stays paused", async () => {
  const other = await oldPracticeAttempt();
  const kept = await exam({ setId: other.setId, sessionId: other.sessionId, action: "resume", pauseReason: "hidden" });
  assert.equal(kept.state.timer.activeMs, 40_000);
  const paused = await oldPracticeAttempt();
  const reply = await exam({ setId: paused.setId, sessionId: paused.sessionId, action: "resume", pauseReason: "hidden", legacyClock: { elapsedMs: 70_000, paused: true } });
  assert.deepEqual(reply.state.timer, { activeMs: 70_000, runningSince: null, pauseReason: "manual" });
});

test("old attempts: a page from before 13.3 finishing with its own count still gets its time", async () => {
  const { setId, sessionId } = await oldPracticeAttempt();
  clockAt(T0 + 10 * SECOND);
  const done = await exam({ setId, sessionId, action: "finish", activePracticeSeconds: 64 });
  assert.equal(done.state.completedDurationSeconds, 64);
  assert.equal((await row(sessionId)).durationSeconds, 64);
});

test("old attempts: a reading practice attempt in progress carries its time over", async () => {
  clockAt(T0);
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const metaJson = JSON.stringify({ mode: "practice", startedAt: T0 - 999 * SECOND, deadlineAt: null, flags: [], index: 2, activePracticeSeconds: 90 });
  const attempt = await db.practiceSession.create({
    data: { kind: "reading_exam_attempt", reference: lessonId, questionsJson: JSON.stringify({ u1q1: "B" }), metaJson },
  });
  const opened = await reading({ lessonId, sessionId: attempt.id, action: "start" });
  assert.equal(opened.meta.index, 2);
  assert.equal((await row(attempt.id)).metaJson, metaJson);
  clockAt(T0 + 5 * SECOND);
  const resumed = await reading({ lessonId, sessionId: attempt.id, action: "resume", pauseReason: "hidden", legacyClock: { elapsedMs: 100_000, paused: false } });
  assert.equal(shownSeconds(resumed), 100);
  assert.deepEqual(resumed.answers, { u1q1: "B" });
  clockAt(T0 + 25 * SECOND);
  const done = await reading({ lessonId, sessionId: attempt.id, action: "finish" });
  assert.equal(done.meta.completedDurationSeconds, 120);
});

test("old attempts: a simulation in progress opens and keeps its stored deadline", async () => {
  clockAt(T0);
  const setId = (await createCompetencySet(db, listeningConfig, listeningUnits())).id;
  const metaJson = JSON.stringify({
    mode: "simulation", startedAt: T0 - 60 * SECOND, deadlineAt: T0 + 60 * SECOND, index: 0,
    phase: "ready", phaseDeadline: null, consumed: [], interrupted: false, flags: [], drafts: {},
    answers: {}, turns: {}, recordings: {},
  });
  const attempt = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", reference: setId, questionsJson: "{}", metaJson },
  });
  const opened = await exam({ setId, sessionId: attempt.id, action: "start" });
  assert.equal(opened.state.deadlineAt, T0 + 60 * SECOND);
  assert.equal(opened.state.timer, undefined);
  clockAt(T0 + 60 * SECOND);
  assert.equal((await exam({ setId, sessionId: attempt.id, action: "sync" })).state.phase, "finished");
});
