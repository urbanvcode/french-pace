// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import type { ActivityExercise } from "../src/lib/schedule/activity-content";
import { depthLadderGuidance } from "../src/lib/schedule/depth-ladder";
import type { Activity } from "../src/lib/schedule/planner";

const reading = { skill: "reading", minutes: 48 } as Activity;
const question = (id: string, text: string, correctIndex = 0) => ({
  id,
  question: text,
  questionEnglish: "Question.",
  practiceFormat: "choice",
  responseType: "choice",
  options: ["470 euros", "590 euros", "600 euros", "55 euros"],
  correctIndex,
  explanation: "La réponse se trouve dans le texte A.",
});
// The ladder only reads questions and verdicts; full passages are not needed.
const version = {
  format: "reading",
  title: "Choisir entre colocation et logement seul",
  instructions: "Lisez les deux textes, puis répondez aux questions.",
  passages: [
    { title: "Texte A — Maëlle en colocation", text: "Maëlle paie 470 euros par mois, charges comprises." },
    { title: "Texte B — Nadir dans son appartement", text: "Nadir paie 590 euros par mois, avec 55 euros de charges." },
  ],
  hints: [],
  questions: [
    question("q1", "Combien Maëlle paie-t-elle chaque mois ?"),
    question("q2", "Quel est le loyer de Nadir ?", 1),
    question("q3", "Quel montant a été versé comme caution ?", 2),
  ],
} as unknown as ActivityExercise;

test("a first version gets no depth guidance", () => {
  assert.equal(depthLadderGuidance(reading, []), "");
});

test("vocabulary and listening keep their own rules", () => {
  assert.equal(depthLadderGuidance({ ...reading, skill: "vocabulary" }, [{ exercise: version }]), "");
  assert.equal(depthLadderGuidance({ ...reading, skill: "listening" }, [{ exercise: version }]), "");
});

test("each new version climbs one rung and revisits misses with new evidence", () => {
  const second = depthLadderGuidance(reading, [{ exercise: version, verdicts: { q1: "correct", q2: "incorrect", q3: "partial" } }]);
  assert.match(second, /version 2/);
  assert.match(second, /APPROFONDIR/);
  assert.match(second, /deux tiers d’approfondissement/);
  assert.match(second, /Quel est le loyer de Nadir/);
  assert.match(second, /Quel montant a été versé/);
  assert.doesNotMatch(second, /Combien Maëlle paie/);

  assert.match(depthLadderGuidance(reading, [{ exercise: version }, { exercise: version }]), /ÉLARGIR/);
  const later = depthLadderGuidance(reading, Array(5).fill({ exercise: version }));
  assert.match(later, /TRANSFÉRER/);
  assert.doesNotMatch(later, /Points manqués/);
});
