// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readExercise } from "../src/lib/schedule/read-exercise";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";

const writing = { format: "writing", title: "Un message", instructions: "Écrivez un message à votre voisin pour organiser une fête.", suggestedWords: 80 };

test("legacy writing rows receive safe defaults without changing stored content", () => {
  const row = { generatedJson: JSON.stringify(writing) };
  const before = row.generatedJson;
  const result = readExercise(row);
  assert.equal(result.status, "readable");
  if (result.status === "readable" && result.exercise.format === "writing") {
    assert.deepEqual(result.exercise.documents, []);
    assert.deepEqual(result.exercise.hints, []);
  }
  assert.equal(row.generatedJson, before);
});

test("malformed and future saved rows return typed unreadable results", () => {
  for (const generatedJson of ["", "{", "null", "[]", "{}", JSON.stringify({ ...writing, suggestedWords: "80" })])
    assert.equal(readExercise({ generatedJson }).status, "unreadable");
  assert.deepEqual(readExercise({ generatedJson: JSON.stringify(writing), schemaVersion: 99 }), { status: "unreadable", reason: "version" });
});

test("saved structural content bypasses draft quality rules while new drafts stay strict", () => {
  const question = { id: "q", question: "Choisissez la bonne réponse.", responseType: "choice", practiceFormat: "choice", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "La première réponse convient." };
  const exercise = { format: "interactive", title: "Ancienne activité", instructions: "Choisissez la bonne réponse.", questions: [question, question, question] };
  assert.equal(readExercise({ generatedJson: JSON.stringify(exercise), schemaVersion: 0 }).status, "readable");
  assert.throws(() => validateActivityExercise(exercise), /dupliqués/);
});
