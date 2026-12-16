// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "./helpers/server-only-stub";
import assert from "node:assert/strict";
import test from "node:test";
import type { ActivityTask } from "../src/components/flashcards/ActivityCard";
import { libraryKeyOf, shelfOf, shelfOrder } from "../src/lib/library-items";
import { libraryActivityItems } from "../src/lib/server/library-items";

test("each library item sits on the shelf of what it is, whatever its competence", () => {
  assert.equal(shelfOf({ entity: "scheduledActivity" }), "activities");
  assert.equal(shelfOf({ entity: "lesson" }), "lessons");
  assert.equal(shelfOf({ entity: "speakingPrompt" }), "lessons");
  assert.equal(shelfOf({ entity: "dailyWordSet" }), "series");
  assert.equal(shelfOf({ entity: "vocabularyPack" }), "series");
  assert.equal(shelfOf({ entity: "grammarLesson" }), "grammar");
  assert.equal(shelfOf({ entity: "writingPrompt" }), "writing");
  assert.equal(shelfOf({ entity: "dailyConversation" }), "conversations");
  assert.equal(shelfOf({ entity: "examSet" }), "exams");
  // A reading exam is stored as a lesson; its format puts it with the exams.
  assert.equal(shelfOf({ entity: "lesson", format: "exam" }), "exams");
  assert.equal(new Set(shelfOrder).size, 7);
  assert.equal(libraryKeyOf({ entity: "lesson", id: "a" }), "lesson:a");
});

const task = (
  id: string,
  extra: Partial<ActivityTask> = {},
  checked = false,
): ActivityTask => ({
  scheduleId: "plan",
  scheduleTitle: "Objectif TCF",
  dateKey: "2026-11-05",
  activity: {
    id,
    skill: "grammar",
    title: `Découverte · Grammaire · Le subjonctif ${id}`,
    minutes: 20,
    cefrLevel: "B1",
    guidance: "Une consigne.",
    checked,
  } as ActivityTask["activity"],
  ...extra,
});

test("the library keeps activities the learner made, started or had corrected, never untouched ones", () => {
  const items = libraryActivityItems([
    task("untouched"),
    task("ticked-only", {}, true),
    task("prepared-ahead", { lastAttemptedAt: "2026-11-11T08:00:00.000Z" }),
    task("started", {
      resumeAttemptId: "attempt-1",
      lastAttemptedAt: "2026-11-10T08:00:00.000Z",
    }),
    task(
      "corrected",
      {
        reportAttemptId: "attempt-2",
        lastAttemptedAt: "2026-11-09T08:00:00.000Z",
      },
      true,
    ),
    task("own", { custom: true, scheduleId: "on-demand" }),
  ]);
  assert.deepEqual(
    items.map((item) => item.id),
    ["plan:started", "plan:corrected", "on-demand:own"],
  );
  const [started, corrected, own] = items;
  assert.equal(started.entity, "scheduledActivity");
  assert.equal(started.kind, "grammar");
  assert.equal(started.activity, "En cours");
  assert.equal(corrected.activity, "Validée");
  assert.equal(started.date, "2026-11-10T08:00:00.000Z");
  assert.match(
    started.href,
    /^\/flashcards\?tab=activities&schedule=plan&activity=started$/,
  );
  assert.equal(own.typeLabel, "Activité à la demande");
  // An item carries its task, so it opens and deletes where the activity lives.
  assert.equal(own.task?.custom, true);
});
