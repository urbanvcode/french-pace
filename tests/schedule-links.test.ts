// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import type { Activity } from "../src/lib/schedule/planner";

test("a writing submission for a linked prompt completes its planner activity", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-links-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "links.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "links.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { linkPromptToActivity, recordLinkedSubmission } = await import("../src/lib/server/schedule-links");
  try {
    const [day] = generateFullCurriculum({
      track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
      hoursPerDay: 3.5, startDate: "2026-11-02", totalDays: 1, selectedWeekdays: [1],
    });
    const output = (JSON.parse(day.activitiesJson) as Activity[]).find((a) => a.brief?.dayRole === "output")!;
    const schedule = await db.studySchedule.create({
      data: {
        title: "P", track: "exam", currentLevel: "B1", targetLevel: "B2", planMode: "pace",
        hoursPerDay: 3.5, startDate: day.dateKey, endDate: day.dateKey, profileJson: "{}", summaryJson: "{}",
        days: { create: { dateKey: day.dateKey, weekNumber: 1, dayLabel: "Lundi", totalMinutes: day.totalMinutes, activitiesJson: day.activitiesJson } },
      },
    });
    assert.equal(await recordLinkedSubmission("writing", "prompt-1", "sub-0"), null);
    assert.equal(await linkPromptToActivity({ scheduleId: schedule.id, activityId: output.id, kind: "writing", promptId: "prompt-1" }), true);
    // A speaking submission with the same id never completes a writing link.
    assert.equal(await recordLinkedSubmission("speaking", "prompt-1", "sub-x"), null);
    const result = await recordLinkedSubmission("writing", "prompt-1", "sub-1");
    assert.equal(result?.activityId, output.id);
    const saved = await db.scheduleDay.findFirstOrThrow({ where: { scheduleId: schedule.id } });
    const after = (JSON.parse(saved.activitiesJson) as (Activity & { evidence?: { submissionId: string }[] })[]).find((a) => a.id === output.id)!;
    assert.equal(after.checked, true);
    assert.deepEqual(after.evidence?.map((e) => e.submissionId), ["sub-1"]);
    assert.equal(saved.completed, false);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
  }
});
