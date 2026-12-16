// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { answerWordDiff, answerWordDiffHunks } from "../src/lib/answer-diff";

test("marks only wrong words and their replacements", () => {
  const diff = answerWordDiff("je veus que tu dormisses tôt ce soir", "Je veux que tu dormes tôt ce soir.");
  assert.deepEqual(diff.submitted.map(word => word.text), ["veus", "dormisses"]);
  assert.deepEqual(diff.corrected.map(word => word.text), ["veux", "dormes"]);
});

test("identifies obligatory elision on both sides", () => {
  const diff = answerWordDiff("si bien que il est fatigué", "si bien qu’il est fatigué");
  assert.deepEqual(diff.submitted.map(word => word.text), ["que", "il"]);
  assert.deepEqual(diff.corrected.map(word => word.text), ["qu’il"]);
});

test("preserves accent differences for reminders but ignores case and punctuation", () => {
  const diff = answerWordDiff("il est tres fatigue", "Il est très fatigué.");
  assert.deepEqual(diff.corrected.map(word => word.text), ["très", "fatigué"]);
  assert.deepEqual(answerWordDiff("J’aime ça!", "j'aime ça."), { submitted: [], corrected: [] });
});

test("keeps replacement words beside the relevant wrong words in long answers", () => {
  const hunks = answerWordDiffHunks(
    "Il faut necessaire que ce étudiants arrivent tard.",
    "Il faut que les étudiants arrivent tôt.",
  );
  assert.deepEqual(
    hunks.map((hunk) => ({
      submitted: hunk.submitted.map((word) => word.text),
      corrected: hunk.corrected.map((word) => word.text),
    })),
    [
      { submitted: ["necessaire"], corrected: [] },
      { submitted: ["ce"], corrected: ["les"] },
      { submitted: ["tard"], corrected: ["tôt"] },
    ],
  );
  assert.deepEqual(answerWordDiff(
    "Il faut necessaire que ce étudiants arrivent tard.",
    "Il faut que les étudiants arrivent tôt.",
  ).submitted.map((word) => word.text), ["necessaire", "ce", "tard"]);
  const pairedHunk = answerWordDiffHunks("Tu parles vite.", "Tu parlez lentement.")[0];
  assert.deepEqual(pairedHunk.submitted.map((word) => word.text), ["parles", "vite"]);
  assert.deepEqual(pairedHunk.corrected.map((word) => word.text), ["parlez", "lentement"]);
});
