// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  activitiesFor,
  catchUpWeekday,
  isCatchUpDay,
  missedActivities,
  missedWeeks,
  plannerPreview,
  realRhythm,
  pullToToday,
  rescheduleRemaining,
  slideMissed,
  weekStart,
  weekday,
  type PlannerDay,
} from "../src/lib/schedule/planner";

// 2026-10-01 is a Thursday; A2 → B1 is a 160 h benchmark.
const config = { currentLevel: "A2", targetLevel: "B1", planMode: "pace" as const, hoursPerDay: 1, startDate: "2026-10-01", selectedWeekdays: [1, 2, 3, 4, 5] };
const activity = (id: string, minutes = 20, checked = false) => ({ id, skill: "grammar", title: id, minutes, checked });
const day = (dateKey: string, acts = [activity(dateKey)], extra: Partial<PlannerDay> = {}): PlannerDay => ({
  dateKey,
  activitiesJson: JSON.stringify(acts),
  totalMinutes: acts.reduce((n, a) => n + a.minutes, 0),
  completed: false,
  isRestDay: false,
  notesJson: "{}",
  weekNumber: 1,
  ...extra,
});

test("validated hours are credited against the benchmark, never below a tenth of it", () => {
  const credited = plannerPreview({ ...config, creditedMinutes: 60 * 60 });
  assert.equal(credited.benchmarkHours, 160);
  assert.equal(credited.totalHours, 100);
  assert.equal(credited.creditedMinutes, 3600);
  assert.equal(credited.scheduledMinutes, 100 * 60);
  const floor = plannerPreview({ ...config, creditedMinutes: 1000 * 60 });
  assert.equal(floor.totalHours, 16);
});

test("the catch-up slot is the week's last study day and keeps half its session free", () => {
  assert.equal(catchUpWeekday([1, 2, 3, 4, 5]), 5);
  assert.equal(catchUpWeekday([3]), null);
  assert.equal(catchUpWeekday([1, 3], false), null);
  const plan = plannerPreview({ ...config, catchUp: true });
  assert.equal(plan.catchUpWeekday, 5);
  const fridays = plan.sessions.filter((s) => weekday(s.dateKey) === 5);
  assert.ok(fridays.length > 0 && fridays.slice(0, -1).every((s) => s.minutes === 30 && s.catchUp));
  assert.ok(plan.sessions.filter((s) => weekday(s.dateKey) !== 5).slice(0, -1).every((s) => s.minutes === 60));
  assert.equal(plan.scheduledMinutes, 160 * 60);
  // Goal plans count the slot as half a session when they work out the time per day.
  const goal = plannerPreview({ ...config, planMode: "goal", endDate: "2026-10-15", catchUp: true });
  const plain = plannerPreview({ ...config, planMode: "goal", endDate: "2026-10-15" });
  assert.ok(goal.requiredHoursPerDay > plain.requiredHoursPerDay);
  assert.ok(isCatchUpDay({ dateKey: "2026-10-02", isRestDay: false }, 5));
  assert.ok(!isCatchUpDay({ dateKey: "2026-10-02", isRestDay: true }, 5));
});

test("open-ended plans cover four weeks at the chosen pace and ignore the credit", () => {
  const open = plannerPreview({ ...config, planMode: "open", creditedMinutes: 6000 });
  assert.equal(open.totalHours, 20);
  assert.equal(open.creditedMinutes, 0);
  assert.equal(open.sessions.length, 20);
  const withSlot = plannerPreview({ ...config, planMode: "open", catchUp: true });
  assert.equal(withSlot.totalHours, 18);
});

test("the catch-up pool: earlier weeks' leftovers go after the last session, planned days never move", () => {
  const today = "2026-12-02"; // Wednesday
  assert.equal(weekStart(today), "2026-11-30");
  const days = [
    day("2026-11-23", [activity("old")]),
    day("2026-11-30", [activity("this-week")]),
    day("2026-12-01", [activity("done", 20, true)], { completed: true }),
    day("2026-12-02", [activity("today")]),
    day("2026-12-03", [activity("tomorrow")]),
    day("2026-12-04", [], { isRestDay: true }),
  ];
  const base = { today, startDate: "2026-11-23", endDate: "2026-12-03", hoursPerDay: 1, selectedWeekdays: [1, 2, 3, 4] };
  const slide = slideMissed(days, base)!;
  assert.equal(slide.slid, 1);
  const byDate = new Map(slide.days.map((d) => [d.dateKey, activitiesFor({ ...d, completed: false }).map((a) => a.id)]));
  // Only the old day and the new session change; this week's miss stays in the pool.
  assert.deepEqual([...byDate.keys()], ["2026-11-23", "2026-12-07"]);
  assert.deepEqual(byDate.get("2026-11-23"), []);
  assert.deepEqual(byDate.get("2026-12-07"), ["old"]);
  assert.equal(slide.endDate, "2026-12-07");
  const merged = days.map((d) => slide.days.find((c) => c.dateKey === d.dateKey) || d).concat(slide.days.filter((c) => !days.some((d) => d.dateKey === c.dateKey)));
  assert.equal(slideMissed(merged, base), null);
  assert.equal(missedActivities(merged, today).map((e) => e.activity.id).join(), "this-week");
});

test("« Ajouter à aujourd’hui » moves one missed activity into today, even on a rest day", () => {
  const from = day("2026-11-30", [activity("a"), activity("b")]);
  const rest = day("2026-12-06", [], { isRestDay: true });
  const moved = pullToToday(from, rest, "a");
  assert.deepEqual(JSON.parse(moved.from.activitiesJson).map((a: { id: string }) => a.id), ["b"]);
  assert.equal(moved.from.totalMinutes, 20);
  assert.deepEqual(JSON.parse(moved.to.activitiesJson).map((a: { id: string }) => a.id), ["a"]);
  assert.equal(moved.to.isRestDay, false);
  assert.throws(() => pullToToday(from, rest, "missing"));
});

test("a review not yet due never leaves study days empty when the plan is re-packed", () => {
  const today = "2026-12-07"; // Monday
  const lesson = { ...activity("lesson", 30, true) };
  const review = { ...activity("review", 10), reviewSourceId: "lesson", reviewInterval: 7 };
  const work = Array.from({ length: 20 }, (_, i) => activity(`w${i}`, 40));
  const days = [day(today, [lesson, review, ...work])];
  const plan = rescheduleRemaining(days, {
    today, startDate: today, endDate: "2026-12-20", hoursPerDay: 2, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
  });
  const ids = (key: string) => activitiesFor({ ...plan.days.find((d) => d.dateKey === key)!, completed: false }).map((a) => a.id);
  // Work fills the days in order; the review waits for its seventh day without blocking anything.
  assert.deepEqual(ids("2026-12-08"), ["w2", "w3", "w4"]);
  assert.ok(!ids("2026-12-11").length || ids("2026-12-11").every((id) => id.startsWith("w")));
  assert.ok(ids("2026-12-14").includes("review"));
  assert.ok(plan.days.filter((d) => d.dateKey > today && d.dateKey < "2026-12-14").every((d) => !d.isRestDay));
});

test("the real rhythm and missed weeks read only validated practice", () => {
  const today = "2026-12-02";
  const days = [
    day("2026-10-26", [activity("a", 30, true)]),
    day("2026-11-09", [activity("b", 40, true)]),
    day("2026-11-10", [activity("c", 20, true)]),
    day("2026-11-16", [activity("d", 30)]),
    day("2026-11-23", [activity("e", 30)]),
    day("2026-11-24", [activity("f", 30)], { isRestDay: true }),
    day("2026-12-01", [activity("g", 30)]),
  ];
  const rhythm = realRhythm(days, today, 5);
  assert.equal(rhythm.minutes, 60);
  assert.equal(rhythm.perWeek, 15);
  assert.equal(rhythm.perStudyDay, 3);
  assert.equal(rhythm.activeWeeks, 1);
  // Weeks of 16 and 23 Nov had nothing validated; this week is not counted yet.
  assert.equal(missedWeeks(days, today), 2);
});

test("a day fills a gap the next activity can't with a later one that fits", () => {
  const today = "2026-12-07";
  // 1 h 30: 40 + 40 leaves 10 min; the 35 can't go, so the 10 after it fills the gap.
  const acts = [40, 40, 35, 10, 40].map((m, i) => activity(`a${i}`, m));
  const plan = rescheduleRemaining([day(today, acts)], {
    today, startDate: today, endDate: "2026-12-20", hoursPerDay: 1.5, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
  });
  const ids = (key: string) => activitiesFor({ ...plan.days.find((d) => d.dateKey === key)!, completed: false }).map((a) => a.id);
  assert.deepEqual(ids(today), ["a0", "a1", "a3"]);
  assert.deepEqual(ids("2026-12-08"), ["a2", "a4"]);
  assert.equal(plan.unallocatedActivities.length, 0);
});
