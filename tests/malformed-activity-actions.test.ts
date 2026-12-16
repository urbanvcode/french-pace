// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import {
  activityGenerationProgress,
  saveActivityResponses,
  evaluateActivityAttempt,
} from "../src/lib/server/scheduled-activities";
import { unreadableExerciseMessage } from "../src/lib/schedule/read-exercise";
import { localDate } from "../src/lib/schedule/planner";
import {
  activitiesToPrepare,
  prepareUpcomingActivities,
} from "../src/lib/server/prepare-ahead";
import * as writing from "../src/app/api/writing/route";
import * as assist from "../src/app/api/writing/assist/route";
import * as audio from "../src/app/api/scheduled-activities/audio/route";
import * as versions from "../src/app/api/scheduled-activities/audio/versions/route";
import * as notes from "../src/app/api/scheduled-activities/speaking-notes/route";

let scheduleId: string;
const activity = {
  id: "broken",
  skill: "grammar",
  title: "Exprimer un souhait",
  minutes: 15,
  cefrLevel: "B1",
  guidance: "Utilisez le subjonctif.",
};
before(async () => {
  const today = localDate();
  const schedule = await db.studySchedule.create({
    data: {
      title: "Malformed-row regression",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: today,
      endDate: today,
      profileJson: "{}",
      summaryJson: "{}",
      days: {
        create: {
          dateKey: today,
          weekNumber: 1,
          dayLabel: "Aujourd’hui",
          totalMinutes: 15,
          activitiesJson: JSON.stringify([activity]),
        },
      },
    },
  });
  scheduleId = schedule.id;
});
after(async () => {
  await db.studySchedule.delete({ where: { id: scheduleId } });
  await db.$disconnect();
});

async function broken(generatedJson: string, schemaVersion = 1) {
  const prompt = await db.writingPrompt.create({
    data: {
      promptType: "scheduled_activity",
      title: "Saved writing",
      instructions: "Écrivez un souhait.",
      targetCefr: "B1",
      minWords: 20,
      maxWords: 100,
    },
  });
  return db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId,
      activityId: activity.id,
      activityJson: JSON.stringify(activity),
      status: "in_progress",
      generatedJson,
      schemaVersion,
      provider: "manual",
      writingPromptId: prompt.id,
    },
  });
}
function post(url: string, data: object, accept?: string) {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(accept ? { accept } : {}),
    },
    body: JSON.stringify(data),
  });
}
async function rejectsRow(response: Response) {
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: unreadableExerciseMessage });
}

for (const [label, json, version] of [
  ["invalid JSON", "{ broken", 1],
  ["JSON null", "null", 1],
  ["invalid shape", "{}", 1],
  ["empty content", "", 1],
  [
    "future version",
    '{"format":"writing","title":"Saved","instructions":"Écrivez.","suggestedWords":80,"hints":[]}',
    99,
  ],
] as const) {
  test(`${label}: response saving and evaluation reject unreadable content without mutation`, async () => {
    const row = await broken(json, version);
    await assert.rejects(saveActivityResponses(row.id, {}, 0), {
      message: unreadableExerciseMessage,
    });
    let calls = 0;
    await assert.rejects(
      evaluateActivityAttempt(row.id, "gemini", undefined, async () => {
        calls++;
        return "{}";
      }),
      { message: unreadableExerciseMessage },
    );
    assert.equal(calls, 0);
    assert.deepEqual(
      await db.scheduledActivityAttempt.findUnique({ where: { id: row.id } }),
      row,
    );
  });
  test(`${label}: writing correction and assistance return Recréer before AI or saving`, async () => {
    const row = await broken(json, version);
    await rejectsRow(
      await writing.POST(
        post("/api/writing", {
          promptId: row.writingPromptId,
          userText: "Il faut que nous soyons prêts pour demain.",
          provider: "manual",
        }),
      ),
    );
    await rejectsRow(
      await assist.POST(
        post("/api/writing/assist", {
          promptId: row.writingPromptId,
          action: "ideas",
          provider: "manual",
        }),
      ),
    );
    assert.equal(
      await db.writingSubmission.count({
        where: { promptId: row.writingPromptId! },
      }),
      0,
    );
    assert.equal(
      await db.writingAssistVersion.count({
        where: { promptId: row.writingPromptId! },
      }),
      0,
    );
  });
  test(`${label}: audio and speaking-notes routes reject unreadable content`, async () => {
    const row = await broken(json, version);
    for (const accept of [undefined, "application/x-ndjson"])
      await rejectsRow(
        await audio.POST(
          post(
            "/api/scheduled-activities/audio",
            { attemptId: row.id },
            accept,
          ),
        ),
      );
    await rejectsRow(
      await versions.GET(
        new Request(
          `http://localhost/api/scheduled-activities/audio/versions?attemptId=${row.id}`,
        ),
      ),
    );
    for (const action of [
      "quote",
      "generate",
      "delete",
      "choice-questions",
      "record-lines",
    ])
      await rejectsRow(
        await versions.POST(
          post("/api/scheduled-activities/audio/versions", {
            attemptId: row.id,
            action,
            aiProvider: "gemini",
          }),
        ),
      );
    await rejectsRow(
      await notes.GET(
        new Request(
          `http://localhost/api/scheduled-activities/speaking-notes?attemptId=${row.id}`,
        ),
      ),
    );
    await rejectsRow(
      await notes.POST(
        post("/api/scheduled-activities/speaking-notes", {
          attemptId: row.id,
          provider: "gemini",
        }),
      ),
    );
    assert.deepEqual(
      await db.scheduledActivityAttempt.findUnique({ where: { id: row.id } }),
      row,
    );
  });
}

test("restart polling keeps same-ID unreadable regeneration in progress while pending, generating or leased", async () => {
  const row = await broken("{ broken");
  assert.equal(
    (await activityGenerationProgress(row.requestId)).stage,
    "failed",
  );
  for (const [status, leaseToken] of [
    ["pending", null],
    ["generating", null],
    ["in_progress", "persisted-lease"],
  ] as const) {
    await db.scheduledActivityAttempt.update({
      where: { id: row.id },
      data: { status, leaseToken },
    });
    assert.equal(
      (await activityGenerationProgress(row.requestId)).stage,
      "content",
    );
  }
  await db.scheduledActivityAttempt.update({
    where: { id: row.id },
    data: { status: "failed", error: "Real failure" },
  });
  assert.equal(
    (await activityGenerationProgress(row.requestId)).stage,
    "failed",
  );
});

test("prepare-ahead intentionally regenerates unreadable rows without a learner action", async () => {
  await db.scheduledActivityAttempt.deleteMany({ where: { scheduleId } });
  await db.scheduleDay.updateMany({
    where: { scheduleId },
    data: {
      activitiesJson: JSON.stringify([{ ...activity, skill: "vocabulary" }]),
    },
  });
  const row = await broken("{ broken");
  assert.deepEqual((await activitiesToPrepare()).activityIds, [activity.id]);
  let calls = 0;
  const report = await prepareUpcomingActivities("gemini", async (prompt) => {
    calls++;
    return JSON.stringify(
      prompt.startsWith("REVUE RÉDACTIONNELLE INDÉPENDANTE")
        ? { approved: true, issues: [] }
        : {
            format: "writing",
            title: "Un souhait pour demain",
            instructions:
              "Écrivez un souhait avec il faut que et le subjonctif.",
            suggestedWords: 80,
            hints: ["Pensez au subjonctif."],
          },
    );
  });
  assert.deepEqual(report.failed, []);
  assert.deepEqual(report.prepared, [activity.id]);
  assert.ok(calls > 0);
  assert.equal(
    (
      await db.scheduledActivityAttempt.findUniqueOrThrow({
        where: { id: row.id },
      })
    ).generatedJson,
    row.generatedJson,
  );
  assert.deepEqual((await activitiesToPrepare()).activityIds, []);
});
