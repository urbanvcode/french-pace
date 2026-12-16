// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { onDemandSchema, onDemandActivity } from "../src/lib/schedule/on-demand";
import { activityGenerationPrompt, validateActivityExercise } from "../src/lib/schedule/activity-content";
import { supportsScheduledPractice } from "../src/lib/schedule/activity-launch";
import { activityWritingTask, writingTaskSpec } from "../src/lib/schedule/writing-task";
import { composeWritingInstructions, splitWritingDocuments } from "../src/lib/writing/documents";
import type { Activity } from "../src/lib/schedule/planner";

const input = {
  requestId: "6b0f4c1e-1c43-4b8e-9d1e-0f3a2b7c9d10",
  dateKey: "2026-10-29",
  skill: "writing",
  format: "writing",
  writingExam: "tcf",
  writingTask: "task3",
  level: "B1",
  topic: "logement",
  minutes: 30,
};

test("an on-demand écrit activity keeps its exam format and opens in Activités", () => {
  const activity = onDemandActivity(onDemandSchema.parse(input));
  assert.deepEqual(activity.writingTask, { exam: "tcf", task: "task3" });
  assert.equal(activity.requestedFormat, "writing");
  assert.ok(supportsScheduledPractice(activity));
  const prompt = activityGenerationPrompt(activity, [], input.requestId);
  assert.match(prompt, /TCF Canada · Tâche 3/);
  assert.match(prompt, /exactement 2 documents/);
  assert.match(prompt, /120 à 180 mots/);
  for (const invalid of [{ writingTask: "sectionA" }, { format: "interactive" }])
    assert.equal(onDemandSchema.safeParse({ ...input, ...invalid }).success, false);
});

test("planned writing activities derive their task and stay out of exam simulations", () => {
  const planned: Activity = {
    id: "a1",
    skill: "writing",
    category: "writing",
    title: "Écriture · Logement",
    minutes: 20,
    lessonDraft: { skill: "writing", theme: "logement", level: "B1", exam: "tef", task: "sectionB" },
  };
  assert.deepEqual(activityWritingTask(planned), { exam: "tef", task: "sectionB" });
  assert.ok(supportsScheduledPractice(planned));
  assert.equal(supportsScheduledPractice({ ...planned, category: "simulation" }), false);
  assert.equal(writingTaskSpec({ exam: "tef", task: "sectionB" }).documents, 1);
});

test("task documents are shown apart from the consigne, also for older tasks", () => {
  const legacy =
    "Vous écrivez à un collègue. Lisez les deux documents.\n\nDocument 1 — La colocation\n« Nous partageons le loyer et les factures, ce qui réduit les dépenses. »\n\nDocument 2 — Vivre seul\n« Je loue un petit studio et j’apprécie le calme, mais je paie seul le loyer. »";
  const split = splitWritingDocuments(legacy);
  assert.equal(split.instructions, "Vous écrivez à un collègue. Lisez les deux documents.");
  assert.deepEqual(
    split.documents.map((document) => document.title),
    ["La colocation", "Vivre seul"],
  );
  assert.doesNotMatch(split.documents[0].text, /[«»]/);
  assert.deepEqual(
    splitWritingDocuments(composeWritingInstructions(split.instructions, split.documents)),
    split,
  );
  assert.deepEqual(splitWritingDocuments("Écrivez un courriel à votre voisin.").documents, []);
});

test("a writing exercise without documents still validates", () => {
  const exercise = validateActivityExercise({
    format: "writing",
    title: "Un message",
    instructions: "Écrivez un message de 60 à 120 mots à votre voisin.",
    suggestedWords: 90,
  });
  assert.equal(exercise.format, "writing");
  assert.deepEqual(exercise.format === "writing" ? exercise.documents : null, []);
});

test("an écrit repair asks for a writing task, never a quiz", async () => {
  const { activityRepairPrompt } = await import("../src/lib/schedule/activity-generation");
  const planned: Activity = {
    id: "a2",
    skill: "writing",
    category: "writing",
    title: "Conseiller un collègue sur son logement",
    minutes: 30,
    lessonDraft: { skill: "writing", theme: "logement", level: "B1", exam: "tcf", task: "task3" },
  };
  const repair = activityRepairPrompt(planned, "Format non pris en charge pour cette mission.", "{}", "prompt");
  assert.match(repair, /FORMAT RACINE : writing\./);
  assert.match(repair, /"format":"writing" \(TCF Canada · Tâche 3/);
  assert.match(repair, /exactement 2, chacun \{title, text\}/);
  assert.doesNotMatch(repair, /writing ou interactive/);
});
