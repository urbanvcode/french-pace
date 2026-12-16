// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { resetGranularData } from "../src/lib/server/granular-data-reset";
import {
  granularResetIds,
  localResetMatches,
} from "../src/lib/data-reset-catalog";

test("local resets include learning records and keep connection settings", () => {
  for (const key of ["frenchprep:ai-provider", "frenchprep:api-key"])
    assert.equal(localResetMatches("all", key), false);
  for (const key of [
    "reading-exam-attempt:lesson",
    "frenchprep:tutor-history-v1",
    "frenchprep-exercise-library",
    "frenchprep:writing-recovery:x",
  ])
    assert.equal(localResetMatches("all", key), true);
  assert.equal(
    localResetMatches("exam-attempts", "reading-exam-attempt:x"),
    true,
  );
  assert.equal(
    localResetMatches("tutor", "frenchprep:speaking-sessions"),
    false,
  );
  assert.equal(
    localResetMatches("writing-results", "frenchprep:writing-recovery:x"),
    false,
  );
});
test("reset boundaries and all scopes work in an isolated database", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-reset-test-"));
  const schemaPath = path.join(dir, "schema.prisma");
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schemaPath,
    readFileSync("prisma/schema.prisma", "utf8").replace(
      "file:./dev.db",
      "file:./isolated.db",
    ),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schemaPath,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  const db = new PrismaClient({
    datasources: {
      db: {
        url: `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`,
      },
    },
  });
  try {
    const word = await db.vocabularyItem.create({
      data: {
        french: "puisque",
        english: "since",
        status: "mastered",
        repetitions: 5,
        favorite: true,
      },
    });
    await db.vocabularyList.create({
      data: { name: "Keep my list", words: { create: { wordId: word.id } } },
    });
    await db.$transaction((tx) => resetGranularData(tx, "vocabulary-progress"));
    const reset = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: word.id },
    });
    assert.equal(reset.status, "to_learn");
    assert.equal(reset.repetitions, 0);
    assert.equal(reset.favorite, true);
    assert.equal(await db.vocabularyList.count(), 1);
    const plan = await db.studySchedule.create({
      data: {
        title: "Keep this programme",
        track: "learning",
        currentLevel: "A2",
        targetLevel: "B1",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: "2026-10-05",
        endDate: "2026-10-06",
        profileJson: "{}",
        summaryJson: "{}",
        days: {
          create: {
            dateKey: "2026-10-05",
            weekNumber: 1,
            dayLabel: "Lundi",
            totalMinutes: 20,
            completed: true,
            notesJson: '{"text":"Keep this note"}',
            activitiesJson:
              '[{"id":"a","title":"Keep this topic","minutes":20,"checked":true}]',
          },
        },
      },
    });
    await db.$transaction((tx) => resetGranularData(tx, "planner-progress"));
    const day = await db.scheduleDay.findFirstOrThrow();
    assert.equal(day.completed, false);
    assert.match(day.notesJson, /Keep this note/);
    assert.equal(JSON.parse(day.activitiesJson)[0].checked, false);
    await db.scheduleDay.update({
      where: { id: day.id },
      data: { activitiesJson: "invalid", completed: true },
    });
    await assert.rejects(
      db.$transaction((tx) => resetGranularData(tx, "planner-progress")),
    );
    assert.equal(
      (await db.scheduleDay.findUniqueOrThrow({ where: { id: day.id } }))
        .completed,
      true,
    );
    await db.studySchedule.delete({ where: { id: plan.id } });
    const set = await db.practiceSession.create({
      data: { kind: "competency_exam_set", questionsJson: "[]" },
    });
    await db.practiceSession.create({
      data: {
        kind: "competency_exam_attempt",
        reference: set.id,
        questionsJson: "[]",
        answers: { create: { questionId: "q", answer: 0, correct: true } },
      },
    });
    await db.$transaction((tx) => resetGranularData(tx, "exam-attempts"));
    assert.equal(await db.practiceSession.count(), 1);
    assert.equal(await db.practiceAnswer.count(), 0);
    for (const scope of granularResetIds)
      await db.$transaction((tx) => resetGranularData(tx, scope));
    assert.equal(await db.vocabularyItem.count(), 0);
    assert.equal(await db.vocabularyList.count(), 0);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
