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

test("« Stop all » stops background preparation from starting the next activity", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-prepare-stop-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "prepare.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "prepare.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { prepareUpcomingActivities, activitiesToPrepare } = await import("../src/lib/server/prepare-ahead");
  const { changeAIQueue, setQueueConcurrency } = await import("../src/lib/ai/request-queue");
  try {
    const today = localDate();
    const days = generateFullCurriculum({
      track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
      hoursPerDay: 3.5, startDate: today, totalDays: 5, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
    });
    await db.studySchedule.create({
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
    assert.ok(expected.length >= 3, "the day has several activities to prepare");
    assert.deepEqual((await activitiesToPrepare(today)).activityIds, expected);

    // One at a time, so « Stop all » arrives while the others are still waiting.
    await setQueueConcurrency(1);
    const report = await prepareUpcomingActivities("codex-cli", async () => {
      await changeAIQueue("stop");
      return "{ not json";
    });
    assert.equal(report.failed.length + report.prepared.length, 1);
    assert.equal(report.skipped.length, expected.length - 1);
    assert.equal(
      await db.scheduledActivityAttempt.count({ where: { activityId: { in: expected } } }),
      1,
      "no new rows were created",
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
  }
});
