import test from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../src/lib/schedule/planner";
import { computeStreak, dayCounts, type StreakDayInput } from "../src/lib/streak/engine";

// 2026-11-02 is a Monday.
const study = (date: string, minutes = 0, goalMet = false): StreakDayInput => ({ date, expected: true, goalMet, minutes });
const rest = (date: string): StreakDayInput => ({ date, expected: false, goalMet: false, minutes: 0 });
const run = (from: string, n: number, f: (d: string, i: number) => StreakDayInput) =>
  Array.from({ length: n }, (_, i) => f(addDays(from, i), i));

test("a day counts by its goal or by 20 minutes of any French", () => {
  assert.equal(dayCounts({ goalMet: true, minutes: 0 }), true);
  assert.equal(dayCounts({ goalMet: false, minutes: 20 }), true);
  assert.equal(dayCounts({ goalMet: false, minutes: 19 }), false);
});

test("rest days never break the run, a missed study day does", () => {
  const days = [study("2026-11-02", 30), study("2026-11-03", 30), rest("2026-11-04"), study("2026-11-05", 30)];
  const s = computeStreak(days, "2026-11-06");
  assert.equal(s.currentStreak, 3);
  const broken = computeStreak([...days, study("2026-11-06", 5), study("2026-11-07", 25)], "2026-11-08");
  assert.equal(broken.currentStreak, 1);
  assert.equal(broken.longestStreak, 3);
});

test("today is in progress: it adds when it counts and never breaks", () => {
  const days = [study("2026-11-02", 30), study("2026-11-03", 0)];
  const pending = computeStreak(days, "2026-11-03");
  assert.equal(pending.currentStreak, 1);
  assert.equal(pending.todayCounted, false);
  assert.equal(pending.streakBeforeToday, 1);
  const done = computeStreak([study("2026-11-02", 30), study("2026-11-03", 0, true)], "2026-11-03");
  assert.equal(done.currentStreak, 2);
  assert.equal(done.todayCounted, true);
});

test("jokers are earned every 7 days, held up to 2, and save a missed day", () => {
  const seven = run("2026-11-02", 7, (d) => study(d, 25));
  const s7 = computeStreak(seven, addDays("2026-11-02", 7));
  assert.equal(s7.jokers, 1);
  const saved = computeStreak([...seven, study("2026-11-09", 0), study("2026-11-10", 25)], "2026-11-11");
  assert.equal(saved.currentStreak, 8);
  assert.deepEqual(saved.jokerDates, ["2026-11-09"]);
  assert.equal(saved.jokers, 0);
  const long = computeStreak(run("2026-11-02", 28, (d) => study(d, 25)), "2026-11-30");
  assert.equal(long.jokers, 2);
  // Two misses in a row with one joker: the second breaks the run.
  const twice = computeStreak([...seven, study("2026-11-09"), study("2026-11-10"), study("2026-11-11", 25)], "2026-11-12");
  assert.equal(twice.currentStreak, 1);
});

test("the week reads Monday to Sunday and days away count back to the last day that counted", () => {
  const days = [study("2026-11-23", 30), study("2026-11-24", 0, true), study("2026-11-25"), rest("2026-11-26"), study("2026-11-27"), study("2026-11-28")];
  const s = computeStreak(days, "2026-11-28");
  assert.deepEqual(s.week, ["done", "done", "missed", "rest", "missed", "today", "later"]);
  assert.equal(s.daysAway, 3);
  assert.equal(s.lastActiveDate, "2026-11-24");
});
