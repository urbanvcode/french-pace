// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import { localDate, type Activity } from "../src/lib/schedule/planner";
import { supportsScheduledPractice } from "../src/lib/schedule/activity-launch";

test("background preparation targets the current study day only and hides its failures", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-prepare-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "prepare.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "prepare.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { activitiesToPrepare, prepareUpcomingActivities } = await import("../src/lib/server/prepare-ahead");
  const { listScheduledActivities } = await import("../src/lib/server/scheduled-activities");
  try {
    const today = localDate();
    const days = generateFullCurriculum({
      track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
      hoursPerDay: 3.5, startDate: today, totalDays: 5, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
    });
    const schedule = await db.studySchedule.create({
      data: {
        title: "P", track: "exam", currentLevel: "B1", targetLevel: "B2", planMode: "pace",
        hoursPerDay: 3.5, startDate: today, endDate: days.at(-1)!.dateKey, profileJson: "{}", summaryJson: "{}",
        days: { create: days.map((d) => ({ dateKey: d.dateKey, weekNumber: d.weekNumber, dayLabel: d.dayLabel, totalMinutes: d.totalMinutes, activitiesJson: d.activitiesJson, themeLabel: d.themeLabel, isRestDay: d.isRestDay })) },
      },
    });
    const expected = days
      .slice(0, 1)
      .flatMap((d) => (JSON.parse(d.activitiesJson) as Activity[]).filter(supportsScheduledPractice))
      .map((a) => a.id);
    const planned = await activitiesToPrepare(today);
    assert.equal(planned.scheduleId, schedule.id);
    assert.deepEqual(planned.activityIds, expected);
    assert.ok(expected.length >= 3);

    // Every generation fails: nothing is shown to the learner as a failed attempt.
    const failing = async () => "{ not json";
    const first = await prepareUpcomingActivities("codex-cli", failing);
    assert.equal(first.failed.length, expected.length);
    const tasks = await listScheduledActivities(schedule.id);
    assert.ok(tasks.filter((t) => expected.includes(t.activity.id)).every((t) => !t.resumeAttemptId));

    // One more quiet retry, then the activity is left to the learner's own request.
    assert.deepEqual((await activitiesToPrepare(today)).activityIds, expected);
    await prepareUpcomingActivities("codex-cli", failing);
    assert.deepEqual((await activitiesToPrepare(today)).activityIds, []);

    // Prepared content opens directly but is not "started" until the learner answers.
    const activity = (JSON.parse(days[0].activitiesJson) as Activity[]).filter(supportsScheduledPractice)[0];
    const prepared = await db.scheduledActivityAttempt.create({
      data: { requestId: "prep-ready", scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity), provider: "codex-cli", status: "in_progress", generatedJson: "{}" },
    });
    const ready = (await listScheduledActivities(schedule.id)).find((t) => t.activity.id === activity.id)!;
    assert.equal(ready.preparedAttemptId, prepared.id);
    assert.equal(ready.resumeAttemptId, null);
    await db.scheduledActivityAttempt.update({ where: { id: prepared.id }, data: { revision: 1 } });
    const started = (await listScheduledActivities(schedule.id)).find((t) => t.activity.id === activity.id)!;
    assert.equal(started.resumeAttemptId, prepared.id);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
  }
});

test("a generation whose lease ran out is abandoned, a live one is not", async () => {
  const { isAbandonedAttempt } = await import("../src/lib/server/scheduled-activities");
  const past = new Date(Date.now() - 60_000), future = new Date(Date.now() + 60_000);
  assert.equal(isAbandonedAttempt({ status: "generating", leaseUntil: past }), true);
  assert.equal(isAbandonedAttempt({ status: "evaluating", leaseUntil: null }), true);
  assert.equal(isAbandonedAttempt({ status: "generating", leaseUntil: future }), false);
  assert.equal(isAbandonedAttempt({ status: "in_progress", leaseUntil: past }), false);
});
