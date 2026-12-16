// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Practice time, kept by the server (13.3). Pure: no database, no clock of its own, safe to import in
// the browser, which shows the same numbers from the same state.
//
// A simulation needs nothing here: its time is `startedAt` and `deadlineAt`, set by the server when
// the attempt starts, and it never pauses. A practice attempt counts active time:
//   elapsed = activeMs + (now - runningSince), or activeMs alone while paused.
// Pausing is for practice only, and the server refuses it in a simulation.
//
// Before 13.3 the browser counted practice time in localStorage and sent its own total as
// `activePracticeSeconds`. That value is taken once, when an attempt first gets its timer, and the
// browser forgets its copy once it sees the server's timer.

/** Why a practice clock is stopped: the learner pressed pause, or the page was hidden or closed. */
export type PauseReason = "manual" | "hidden";

export type PracticeTimer = {
  /** Active time counted before the current running span. */
  activeMs: number;
  /** Server time the current running span began, or null while paused. */
  runningSince: number | null;
  pauseReason?: PauseReason;
};

/** What the browser's old localStorage clock held, sent once so an attempt keeps its time. */
export type LegacyClock = { elapsedMs: number; paused: boolean };

/** The clock fields this module reads and writes on a stored attempt. */
export type TimedClock = {
  mode: "practice" | "simulation";
  activePracticeSeconds?: number;
  timer?: PracticeTimer;
};

export const SIMULATION_PAUSE_REFUSED = "Une simulation ne se met pas en pause.";

export function practiceElapsedMs(timer: PracticeTimer, now: number) {
  return (
    timer.activeMs +
    (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince))
  );
}

export const isPaused = (timer: PracticeTimer) => timer.runningSince === null;

/**
 * Gives a practice attempt its server timer if it has none yet: a new attempt starts at zero; one
 * stored before 13.3 starts from the larger of the browser's old count and the last count the
 * server was sent, paused if the old clock was paused. Returns true when the attempt changed.
 */
export function ensurePracticeTimer(
  clock: TimedClock,
  legacy: LegacyClock | undefined,
  now: number,
): boolean {
  if (clock.mode !== "practice" || clock.timer) return false;
  const stored = (clock.activePracticeSeconds ?? 0) * 1000;
  const fromBrowser =
    legacy && Number.isFinite(legacy.elapsedMs) && legacy.elapsedMs >= 0
      ? legacy.elapsedMs
      : 0;
  const paused = legacy?.paused === true;
  clock.timer = {
    activeMs: Math.floor(Math.max(stored, fromBrowser)),
    runningSince: paused ? null : now,
    ...(paused ? { pauseReason: "manual" as const } : {}),
  };
  return true;
}

/** Stops a practice clock. A manual pause outranks a hidden one; pausing twice changes nothing more. */
export function pausePractice(
  clock: TimedClock,
  reason: PauseReason,
  now: number,
) {
  if (clock.mode !== "practice") throw new Error(SIMULATION_PAUSE_REFUSED);
  const timer = clock.timer!;
  if (timer.runningSince === null) {
    if (reason === "manual") timer.pauseReason = "manual";
    return;
  }
  timer.activeMs = practiceElapsedMs(timer, now);
  timer.runningSince = null;
  timer.pauseReason = reason;
}

/** Starts a practice clock again. Coming back to the page never lifts the learner's own pause. */
export function resumePractice(
  clock: TimedClock,
  reason: PauseReason,
  now: number,
) {
  if (clock.mode !== "practice") throw new Error(SIMULATION_PAUSE_REFUSED);
  const timer = clock.timer!;
  if (timer.runningSince !== null) return;
  if (reason === "hidden" && timer.pauseReason === "manual") return;
  timer.runningSince = now;
  delete timer.pauseReason;
}

/** Freezes a practice clock as its attempt closes, and returns its whole seconds. */
export function closePractice(timer: PracticeTimer, now: number) {
  timer.activeMs = practiceElapsedMs(timer, now);
  timer.runningSince = null;
  delete timer.pauseReason;
  return Math.floor(timer.activeMs / 1000);
}
