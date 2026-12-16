// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import { dailyGoal, missedActivities, type Activity, type PlannerDay } from "../src/lib/schedule/planner";

const [generated] = generateFullCurriculum({
  track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
  hoursPerDay: 3.5, startDate: "2026-11-02", totalDays: 1, selectedWeekdays: [1],
});
const dayWith = (checkRoles: string[]): PlannerDay => ({
  ...generated,
  id: "d1",
  completed: false,
  notesJson: "{}",
  activitiesJson: JSON.stringify(
    (JSON.parse(generated.activitiesJson) as Activity[]).map((a) => ({ ...a, checked: checkRoles.includes(a.brief!.dayRole) })),
  ),
}) as PlannerDay;

test("the daily goal is the mission's input, one language step and the output", () => {
  assert.equal(dailyGoal(dayWith([])).met, false);
  assert.equal(dailyGoal(dayWith(["input", "output"])).met, false);
  const goal = dailyGoal(dayWith(["input", "grammar", "output"]));
  assert.equal(goal.met, true);
  assert.equal(goal.done, goal.required);
  assert.ok(goal.mission?.topic);
  assert.equal(goal.words.length, 3);
});

test("the next step points to the mission before optional extras", () => {
  const goal = dailyGoal(dayWith(["input"]));
  assert.equal(goal.next?.brief?.dayRole, "vocabulary");
});

test("optional extras of a day whose goal was met never become catch-up backlog", () => {
  const met = missedActivities([dayWith(["input", "vocabulary", "output"])], "2026-12-01");
  assert.deepEqual(met.map((m) => m.activity.brief?.dayRole), ["grammar"]);
  const unmet = missedActivities([dayWith(["input"])], "2026-12-01");
  assert.ok(unmet.some((m) => m.activity.brief?.dayRole === "exit"));
});

test("days planned before briefs meet the goal at three quarters of their minutes", () => {
  const legacy = (checked: number[]): PlannerDay => ({
    id: "l", dateKey: "2026-10-20", weekNumber: 1, dayLabel: "Mardi", themeLabel: null, completed: false, isRestDay: false, totalMinutes: 100, notesJson: "{}",
    activitiesJson: JSON.stringify([40, 35, 25].map((minutes, i) => ({ id: `a${i}`, skill: "reading", title: `A${i}`, minutes, checked: checked.includes(i) }))),
  }) as PlannerDay;
  assert.equal(dailyGoal(legacy([0, 1])).met, true);
  assert.equal(dailyGoal(legacy([0])).met, false);
});
