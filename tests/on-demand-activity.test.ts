// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import {
  onDemandSchema,
  onDemandActivity,
} from "../src/lib/schedule/on-demand";
import { activityGenerationPrompt } from "../src/lib/schedule/activity-content";

const input = {
  requestId: "904a0afe-5279-46f6-86b1-b16e1c259b86",
  dateKey: "2026-10-15",
  skill: "grammar",
  format: "interactive",
  level: "B2",
  topic: "Opposition et concession",
  minutes: 15,
};

test("on-demand choices validate dates, reading format, level and topic", () => {
  const parsed = onDemandSchema.parse(input);
  const activity = onDemandActivity(parsed);
  assert.equal(activity.requestedFormat, "interactive");
  assert.match(
    activityGenerationPrompt(activity, [], input.requestId),
    /FORMAT CHOISI PAR L’APPRENANT : interactive/,
  );
  for (const invalid of [
    { dateKey: "2026-02-30" },
    { skill: "reading" },
    { minutes: 0 },
    { level: "X1" },
  ])
    assert.equal(
      onDemandSchema.safeParse({ ...input, ...invalid }).success,
      false,
    );
});

test("on-demand creation saves today's activities once and keeps the active study plan", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-on-demand-"));
  writeFileSync(path.join(dir, "isolated.db"), "");
  const schema = path.join(dir, "schema.prisma");
  writeFileSync(
    schema,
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
      schema,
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
  const shared = globalThis as typeof globalThis & { prismaV4?: PrismaClient };
  const original = shared.prismaV4;
  shared.prismaV4 = db;
  try {
    const { POST, DELETE } =
      await import("../src/app/api/scheduled-activities/on-demand/route");
    const { listScheduledActivities } =
      await import("../src/lib/server/scheduled-activities");
    const plan = await db.studySchedule.create({
      data: {
        title: "Mon programme",
        track: "learning",
        currentLevel: "B1",
        targetLevel: "B2",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: input.dateKey,
        endDate: input.dateKey,
        profileJson: "{}",
        summaryJson: "{}",
      },
    });
    const send = (body: unknown) =>
      POST(
        new Request("http://localhost/api/scheduled-activities/on-demand", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    const response = await send(input);
    assert.equal(response.status, 200);
    assert.deepEqual(await (await send(input)).json(), await response.json());
    assert.equal((await listScheduledActivities()).length, 1);
    assert.equal(
      (
        await send({
          ...input,
          requestId: "3bd8093b-3ae5-4f29-b191-52f1526fb4aa",
          skill: "reading",
          format: "reading",
          minutes: 20,
        })
      ).status,
      200,
    );
    const tasks = await listScheduledActivities();
    assert.equal(tasks.length, 2);
    assert.ok(tasks.every((task) => task.dateKey === input.dateKey));
    assert.equal((await db.scheduleDay.findFirstOrThrow()).totalMinutes, 35);
    assert.equal(
      (await db.studySchedule.findMany({ where: { active: true } }))[0].id,
      plan.id,
    );
    assert.equal((await send({ ...input, dateKey: "bad" })).status, 400);
    assert.equal((await db.scheduleDay.findMany()).length, 1);
    const remove = (scheduleId: string, activityId: string) =>
      DELETE(
        new Request("http://localhost/api/scheduled-activities/on-demand", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ scheduleId, activityId }),
        }),
      );
    assert.equal((await remove(plan.id, input.requestId)).status, 400);
    const scheduleId = tasks[0].scheduleId;
    const session = await db.practiceSession.create({
      data: { kind: "scheduled_activity", questionsJson: "[]" },
    });
    await db.scheduledActivityAttempt.create({
      data: {
        scheduleId,
        activityId: input.requestId,
        requestId: "delete-test-attempt",
        activityJson: "{}",
        provider: "manual",
        practiceSessionId: session.id,
      },
    });
    assert.equal((await remove(scheduleId, input.requestId)).status, 200);
    assert.equal(await db.practiceSession.count(), 0);
    assert.equal(await db.scheduledActivityAttempt.count(), 0);
    assert.equal((await listScheduledActivities()).length, 1);
    assert.equal((await db.scheduleDay.findFirstOrThrow()).totalMinutes, 20);
    const randomInput = {
      ...input,
      requestId: "c0924751-1cc0-430e-a4bc-40901fa04dc1",
      topic: "",
    };
    assert.equal((await send(randomInput)).status, 200);
    const randomTask = (await listScheduledActivities()).find(
      (task) => task.activity.id === randomInput.requestId,
    )!;
    assert.ok(randomTask.activity.objective?.trim());
    const chosenTopic = randomTask.activity.objective;
    await send(randomInput);
    assert.equal(
      (await listScheduledActivities()).find(
        (task) => task.activity.id === randomInput.requestId,
      )!.activity.objective,
      chosenTopic,
    );
  } finally {
    shared.prismaV4 = original;
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
