// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { getDashboardSummary } from "../src/lib/dashboard-summary";

test("dashboard totals include old completions and count guided sessions only once", async () => {
  const now = new Date("2030-10-30T12:00:00Z");
  const old = new Date("2020-01-01T12:00:00Z");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Totals fixture",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2020-01-01",
      endDate: "2030-12-31",
      profileJson: "{}",
      summaryJson: "{}",
      active: false,
    },
  });
  const linked = await db.practiceSession.create({
    data: {
      kind: "grammar",
      reference: "revision",
      status: "completed",
      questionsJson: "[]",
      completedAt: old,
    },
  });
  await db.scheduledActivityAttempt.create({
    data: {
      requestId: "dashboard-total-guided",
      scheduleId: schedule.id,
      activityId: "old-guided",
      activityJson: "{}",
      provider: "manual",
      status: "completed",
      completedAt: old,
      practiceSessionId: linked.id,
    },
  });
  await db.practiceSession.createMany({
    data: [
      {
        kind: "vocabulary",
        reference: "revision",
        questionsJson: "[]",
        status: "completed",
        completedAt: old,
      },
      {
        kind: "grammar",
        reference: "revision",
        questionsJson: "[]",
        status: "completed",
        completedAt: now,
      },
      {
        kind: "grammar",
        reference: "revision",
        questionsJson: "[]",
        status: "completed",
        completedAt: new Date("2031-01-01"),
      },
      {
        kind: "grammar",
        reference: "revision",
        questionsJson: "[]",
        status: "in_progress",
        completedAt: null,
      },
    ],
  });
  const summary = await getDashboardSummary(now);
  assert.equal(summary.completedTotal, 3);
  assert.equal(
    summary.activityTotals.find((item) => item.kind === "activity")?.count,
    3,
  );
  assert.equal(
    summary.activityTotals.reduce((sum, item) => sum + item.count, 0),
    summary.completedTotal,
  );
});
