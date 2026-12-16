// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { listeningActivity } from "./fixtures/listening-activity";
import { clickMissionTask } from "../src/lib/schedule/format-contract";

// The drafting prompt used to embed the saved activity unchanged, so a plan saved with the old
// click text ("répondre aux questions en le citant") or with the day's written task still showed
// it to the drafting model. It is now cleaned at the one place the prompt is built.
const testPath = path.join(mkdtempSync(path.join(tmpdir(), "frenchprep-clicktext-")), "test.db");
process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${testPath.replaceAll("\\", "/")}`;
const source = new DatabaseSync(process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE!, { readOnly: true });
const target = new DatabaseSync(testPath);
for (const row of source
  .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END")
  .all() as Array<{ sql: string }>)
  target.exec(row.sql);
source.close();
target.close();

const OLD_TASK =
  "Comprendre le document et répondre aux questions en le citant ; la production de fin de journée vient plus tard, dans un autre exercice.";
const WRITTEN_TASK = "Rédigez une note de synthèse de cinq phrases pour votre responsable.";

for (const [label, savedTask] of [["the old click text", OLD_TASK], ["the day's written task", WRITTEN_TASK]] as const)
  test(`a plan saved with ${label} gives the drafting model the click text`, async () => {
    const { db } = await import("../src/lib/db");
    const service = await import("../src/lib/server/scheduled-activities");
    const activity = {
      ...listeningActivity,
      id: `old-${label.length}`,
      brief: {
        version: "brief-v1",
        threadId: "2026-10-22",
        dayRole: "input",
        theme: "Vie pratique",
        mission: { purpose: "inform", topic: "Deux sorties", input: "un dialogue", situation: "Deux amis choisissent une sortie.", task: savedTask },
        targets: { words: ["budget"], grammarTitle: undefined },
        operation: "recognize",
        sourceActivityIds: [],
        successEvidence: "Les réponses sont justes.",
      },
    };
    const schedule = await db.studySchedule.create({
      data: {
        title: "Écoute",
        track: "learning",
        currentLevel: "B1",
        targetLevel: "B2",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: "2026-10-22",
        endDate: "2026-10-22",
        profileJson: "{}",
        summaryJson: "{}",
        days: {
          create: {
            dateKey: "2026-10-22",
            weekNumber: 1,
            dayLabel: "Jeudi",
            totalMinutes: 33,
            activitiesJson: JSON.stringify([activity]),
          },
        },
      },
    });
    let firstPrompt = "";
    await assert.rejects(
      service.generateActivityAttempt(
        { scheduleId: schedule.id, activityId: activity.id, requestId: crypto.randomUUID(), provider: "gemini" as const },
        async (prompt) => {
          firstPrompt ||= prompt;
          throw new Error("stop after the first prompt");
        },
      ),
    );
    assert.ok(firstPrompt.includes("MISSION :"), "the drafting prompt was captured");
    assert.ok(firstPrompt.includes(clickMissionTask("listening", "input")), "the click text is in the prompt");
    assert.doesNotMatch(firstPrompt, /en le citant/u);
    assert.doesNotMatch(firstPrompt, /note de synthèse de cinq phrases/u);
  });
