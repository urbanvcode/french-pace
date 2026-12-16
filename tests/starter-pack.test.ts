// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { dataPath } from "../src/lib/runtime-paths";
import { requireExercise } from "../src/lib/schedule/read-exercise";
import {
  installStarterPack,
  removeStarterPack,
  STARTER_SCHEDULE_ID,
  starterPackState,
} from "../src/lib/server/starter-pack";
import ids from "../src/lib/starter-pack-ids.json";

const root = path.join(__dirname, "..");
const pack = JSON.parse(readFileSync(path.join(root, "starter", "pack.json"), "utf8"));

test("the starter pack is finished, fresh and marked « Démo »", () => {
  assert.equal(pack.format, "frenchpace-starter-v1");
  assert.ok(pack.activities.length >= 17, `${pack.activities.length} activities`);
  for (const activity of pack.activities) assert.equal(activity.demo, true, activity.title);
  const attempts = pack.tables.ScheduledActivityAttempt;
  assert.equal(attempts.length, pack.activities.length);
  for (const attempt of attempts) {
    assert.equal(attempt.scheduleId, STARTER_SCHEDULE_ID);
    assert.equal(attempt.status, "in_progress");
    assert.equal(attempt.responseJson, "{}");
    assert.ok(attempt.generatedJson.length > 100, attempt.id);
    assert.ok(pack.activities.some((activity: { id: string }) => activity.id === attempt.activityId));
  }
  for (const session of pack.tables.PracticeSession)
    if (session.kind === "scheduled_activity") assert.equal(session.score, 0);
  // Every premium recording ships with the pack; nothing personal does.
  assert.ok(pack.activities.filter((activity: { premiumVoice?: boolean }) => activity.premiumVoice).length >= 6);
  for (const file of pack.files) assert.ok(existsSync(path.join(root, "starter", "audio", file)), file);
  assert.doesNotMatch(JSON.stringify(pack), /aamir|ddsaamir|@gmail|@outlook|@hotmail/i);
  assert.deepEqual(ids.grammarLessons, pack.tables.GrammarLabLesson.map((row: { id: string }) => row.id));
  assert.deepEqual(ids.dailyConversations, pack.tables.DailyConversation.map((row: { id: string }) => row.id));
});

after(() => db.$disconnect());

test("installing twice adds the pack once, and removing it keeps the learner's own work", async () => {
  const own = await db.lesson.create({
    data: { title: "Ma leçon", rawText: "Bonjour.", sourceType: "text" },
  });
  await installStarterPack();
  await installStarterPack();
  const state = await starterPackState();
  assert.equal(state.installed, true);
  assert.equal(state.activities, pack.activities.length);
  const attempts = await db.scheduledActivityAttempt.findMany({ where: { scheduleId: STARTER_SCHEDULE_ID } });
  assert.equal(attempts.length, pack.activities.length);
  for (const attempt of attempts) assert.ok(requireExercise(attempt), attempt.id);
  assert.equal((await db.scheduleDay.findMany({ where: { scheduleId: STARTER_SCHEDULE_ID } })).length, 1);
  assert.equal(await db.grammarLabLesson.count({ where: { id: { in: ids.grammarLessons } } }), ids.grammarLessons.length);
  assert.ok(await db.lesson.findUnique({ where: { id: "sample-city" } }));
  for (const file of pack.files) assert.ok(existsSync(dataPath(...file.split("/"))), file);

  await removeStarterPack();
  assert.equal((await starterPackState()).installed, false);
  assert.equal(await db.scheduledActivityAttempt.count({ where: { scheduleId: STARTER_SCHEDULE_ID } }), 0);
  assert.equal(await db.grammarLabLesson.count({ where: { id: { in: ids.grammarLessons } } }), 0);
  for (const file of pack.files) assert.equal(existsSync(dataPath(...file.split("/"))), false, file);
  assert.ok(await db.lesson.findUnique({ where: { id: own.id } }));
});
