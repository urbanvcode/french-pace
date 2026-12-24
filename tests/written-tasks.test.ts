// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";
import { checkExerciseFitsActivity } from "../src/lib/server/activity-attempt-save";
import { RECOMMENDED } from "../src/lib/spoken-script/choice";
import { modelTextPrompt, readModelText, writeWrittenTask, writtenTaskFaults, writtenTaskPrompt, type WrittenTask, type WrittenTaskRequest } from "../src/lib/spoken-script/writing";

const request: WrittenTaskRequest = {
  level: "B1", task: { label: "TCF Canada, Tâche 1", genre: "Message.", documents: 0 }, bounds: { min: 60, max: 120, suggested: 90 },
  day: { theme: "Le travail" }, context: "", words: ["négocier"], avoid: [],
};
const two: WrittenTaskRequest = { ...request, task: { label: "TCF Canada, Tâche 3", genre: "Deux documents.", documents: 2 }, bounds: { min: 120, max: 180, suggested: 150 } };
const task = (more: Partial<WrittenTask> = {}): WrittenTask => ({
  title: "Un entretien", activityMission: "Vous répondez à Léa sur votre entretien.", instructions: "Répondez à Léa et racontez votre entretien. Écrivez de 60 à 120 mots.",
  instructionsEnglish: "Answer Léa and tell her about your interview, in 60 to 120 words.",
  received: { from: "Léa", text: "Salut ! J’ai un entretien jeudi et j’ai déjà mal au ventre. Et le tien, il s’est passé comment ?" }, documents: [], hints: ["Répondez à sa question."], ...more,
});

test("a short brief, with the day's words offered and never forced", () => {
  const prompt = writtenTaskPrompt(request);
  assert.ok(prompt.length < 4500, String(prompt.length));
  assert.match(prompt, /s’ils conviennent/u);
  assert.match(writtenTaskPrompt(two), /exactement 2 textes/u);
});

test("asked for twice at most, then left to the earlier way", async () => {
  let calls = 0;
  assert.equal((await writeWrittenTask(request, async () => JSON.stringify(++calls === 1 ? task({ instructions: "Répondez à Léa et racontez votre entretien." }) : task())))?.title, "Un entretien");
  assert.equal(calls, 2, "the length was missing the first time");
  calls = 0;
  assert.equal(await writeWrittenTask(request, async () => { calls++; return "rien"; }), null);
  assert.equal(calls, 2);
});

test("whoever wrote the message is the person the consigne speaks of", () => {
  assert.deepEqual(writtenTaskFaults(task(), request), []);
  assert.match(writtenTaskFaults(task({ received: { from: "Flavie", text: task().received!.text } }), request).join(), /Flavie/u);
});

test("two documents must be there, long enough, and different", () => {
  const text = "Je tiens le café de la rue des Pins et je voudrais sortir trois tables. ".repeat(4), instructions = "Présentez les deux avis en 120 à 180 mots.";
  assert.match(writtenTaskFaults(task(), two).join(), /0 documents/u);
  assert.match(writtenTaskFaults(task({ instructions, documents: [{ title: "A", text }, { title: "B", text }] }), two).join(), /la même chose/u);
});

test("a message to answer is allowed where the exam gives no document, an ordinary one still isn't", () => {
  const activity = { skill: "writing", writingTask: { exam: "tcf", task: "task1" }, objective: "Écrire", title: "Écrire", minutes: 30 } as unknown as Activity;
  const exercise = (received?: boolean) => validateActivityExercise({ format: "writing", ...task(), documents: [{ title: "Message de Léa", text: task().received!.text, ...(received ? { received } : {}) }], suggestedWords: 90 });
  assert.doesNotThrow(() => checkExerciseFitsActivity(activity, exercise(true)));
  assert.throws(() => checkExerciseFitsActivity(activity, exercise()), /aucun document/u);
});

test("the model answer is read alone, and Luna stays our setting for writing", () => {
  assert.equal(readModelText("pas de JSON"), null);
  assert.equal(readModelText(JSON.stringify({ text: "Salut Léa, je suis contente pour toi !" })), "Salut Léa, je suis contente pour toi !");
  assert.match(modelTextPrompt({ level: "B1", instructions: "Répondez.", length: "60 à 120 mots", refinement: "plus simple" }), /plus simple/u);
  assert.equal(RECOMMENDED.writing, "luna");
});
