// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { missedActivities, type PlannerDay } from "../src/lib/schedule/planner";

test("catch-up includes only unchecked past study activities, oldest first", () => {
  const day = (
    dateKey: string,
    extra: Partial<PlannerDay> = {},
  ): PlannerDay => ({
    dateKey,
    weekNumber: 1,
    totalMinutes: 40,
    completed: false,
    isRestDay: false,
    activitiesJson: JSON.stringify([
      {
        id: "todo",
        title: "Cause et conséquence",
        skill: "grammar",
        minutes: 20,
      },
      {
        id: "done",
        title: "Lecture",
        skill: "reading",
        minutes: 20,
        checked: true,
      },
    ]),
    ...extra,
  });
  const result = missedActivities(
    [
      day("2026-10-05"),
      day("2026-10-06"),
      day("2026-10-07"),
      day("2026-10-01"),
      day("2026-10-02", { completed: true }),
      day("2026-10-03", { isRestDay: true }),
      day("2026-10-04", { activitiesJson: "invalid" }),
    ],
    "2026-10-06",
  );
  assert.deepEqual(
    result.map(({ day, activity }) => [day.dateKey, activity.id]),
    [
      ["2026-10-01", "todo"],
      ["2026-10-05", "todo"],
    ],
  );
});
