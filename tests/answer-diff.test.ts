// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { answerWordDiff, answerWordDiffHunks, markedCorrection } from "../src/lib/answer-diff";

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

test("a correction is marked inside the learner's own text, punctuation too, styles of apostrophe aside", () => {
  const show = (before: string, after: string) => markedCorrection(before, after)?.map(({ kind, text }) => (kind === "removed" ? `[-${text}-]` : kind === "added" ? `[+${text}+]` : text)).join("");
  assert.equal(
    show("Car j'ai une experience, une compétence, que j'utilise avant de confirme ma place.", "Car j’ai une expérience, une compétence que j’utilise avant de confirmer ma place."),
    "Car j’ai une [-experience-] [+expérience+], une compétence[-,-] que j’utilise avant de [-confirme-] [+confirmer+] ma place.",
  );
  assert.equal(show("Je vais a la gare demain matin", "Je vais à la gare demain matin."), "Je vais [-a-] [+à+] la gare demain matin[+.+]");
  // A space before « ? » or a new line is the keyboard's, never a mistake.
  assert.equal(show("Tu viens ?\nOui.", "Tu viens? Oui."), "Tu viens? Oui.");
  assert.equal(show("Je veux postuler.", "Je veux postuler."), "Je veux postuler.");
  // Rewritten through and through: marks would only hide the sentence.
  assert.equal(show("moi vouloir travail argent", "Je souhaite trouver un emploi bien payé."), undefined);
});
