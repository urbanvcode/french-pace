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

test("missed work from earlier weeks slides from today; this week's waits for the slot", () => {
  const today = "2026-12-02"; // Wednesday
  assert.equal(weekStart(today), "2026-11-30");
  const days = [
    day("2026-11-23", [activity("old")]),
    day("2026-11-30", [activity("this-week")]),
    day("2026-12-01", [activity("done", 20, true)], { completed: true }),
    day("2026-12-02", [activity("today")]),
    day("2026-12-03", [activity("tomorrow")]),
  ];
  const base = { today, startDate: "2026-11-23", endDate: "2026-12-03", hoursPerDay: 1, selectedWeekdays: [1, 2, 3, 4, 5] };
  const held = slideMissed(days, { ...base, catchUpWeekday: 5 })!;
  assert.equal(held.slid, 1);
  const byDate = new Map(held.days.map((d) => [d.dateKey, activitiesFor({ ...d, completed: false }).map((a) => a.id)]));
  assert.deepEqual(byDate.get("2026-11-23"), []);
  assert.deepEqual(byDate.get("2026-11-30"), ["this-week"]);
  assert.deepEqual(byDate.get("2026-12-01"), ["done"]);
  assert.deepEqual(byDate.get("2026-12-02"), ["old", "today", "tomorrow"]);
  // Nothing is lost: every unfinished activity is still planned exactly once.
  const all = held.days.flatMap((d) => activitiesFor({ ...d, completed: false }).map((a) => a.id)).sort();
  assert.deepEqual(all, ["done", "old", "this-week", "today", "tomorrow"]);
  assert.equal(missedActivities(held.days, "2026-11-30").length, 0);

  const all_ = slideMissed(days, base)!;
  assert.equal(all_.slid, 2);
  const today_ = all_.days.find((d) => d.dateKey === today)!;
  assert.deepEqual(activitiesFor({ ...today_, completed: false }).map((a) => a.id), ["old", "this-week", "today"]);
  assert.equal(slideMissed(all_.days, base), null);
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
