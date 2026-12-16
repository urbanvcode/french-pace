// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import {
  auxiliaryErrors,
  elisionErrors,
  explanationContradictions,
  fillBlank,
  repeatedParticiples,
  sentenceErrors,
} from "../src/lib/schedule/french-checks";
import { answerKeyErrors } from "../src/lib/schedule/grammar-sections";
import { gapTally, tallyVerdict } from "../src/lib/interactive-practice";

test("avoir with a verb that takes être is refused", () => {
  for (const wrong of ["Nadia aura devenue responsable.", "Ils ont arrivés en retard.", "Elle a déjà partie.", "Il n’avait pas encore venu.", "Nous avons resté chez nous.", "A-t-elle née ici ?"])
    assert.equal(auxiliaryErrors(wrong).length, 1, wrong);
  for (const right of ["Elle sera devenue responsable.", "Il a été malade.", "Il y a un mort.", "Elle a passé la nuit ici.", "J’ai prévenu Léa.", "Il a convenu d’une date.", "Elle a resté".slice(0, 6), "Nous avons monté les caisses."])
    assert.deepEqual(auxiliaryErrors(right), [], right);
});

test("a participle already beside its gap is refused, set phrases are not", () => {
  assert.equal(repeatedParticiples("Nous aurons testé déjà testé le trajet.").length, 1);
  assert.equal(repeatedParticiples("Elle sera partie déjà partie.").length, 1);
  for (const right of ["Petit à petit, il a fini.", "Il a vu et revu ce film.", "Nous avons testé puis noté le trajet.", "Elle a choisi ou choisi ?"])
    assert.deepEqual(repeatedParticiples(right), [], right);
});

test("a missing elision is refused, an inversion is not", () => {
  assert.equal(elisionErrors(fillBlank("Hier, je ___ le bus.", "ai raté")).length, 1);
  assert.equal(elisionErrors("Il faut que il parte.").length, 1);
  for (const right of ["Où puis-je aller ?", "Il dit que oui.", "J’ai raté le bus.", "Elle ne part pas."]) assert.deepEqual(elisionErrors(right), [], right);
  assert.equal(fillBlank("J’ ___ le bus.", "ai raté"), "J’ai raté le bus.");
});

test("a phrase said twice in a row is refused", () => {
  assert.equal(sentenceErrors("Il utilise son savoir-faire pour ajuster les planches pour ajuster les planches.").length, 1);
  assert.deepEqual(sentenceErrors("Il range les outils et il range les planches."), []);
});

test("an explanation that undoes its key is refused", () => {
  assert.ok(explanationContradictions("Cette phrase ne contient aucune erreur.").length);
  assert.ok(explanationContradictions("Les deux formes sont possibles ici.").length);
  assert.ok(explanationContradictions("Le passé composé est aussi possible.").length);
  assert.deepEqual(explanationContradictions("L’imparfait pose le décor ; le passé composé fait avancer l’histoire."), []);
});

const question = {
  id: "s2-q3", question: "Choisissez la forme.", responseType: "conversation", options: [], correctIndex: 0, explanation: "L’action sera achevée.", explanationEnglish: "",
  turns: [{ speaker: "A", french: "Nous aurons {{g1}} déjà testé le trajet.", english: "x" }, { speaker: "B", french: "Elle {{g2}} responsable.", english: "x" }],
  gaps: [{ id: "g1", options: ["testé", "tester"], correctIndex: 0 }, { id: "g2", options: ["aura devenue", "devient"], correctIndex: 0 }],
};
test("the faults of the « Nadia » quiz are caught in its key", () => {
  const found = answerKeyErrors([question] as never).join(" ");
  assert.match(found, /testé déjà testé/u);
  assert.match(found, /aura devenue/u);
});

test("each gap counts on its own", () => {
  const answer = (a: string, b: string) => JSON.stringify([{ id: "g1", answer: a }, { id: "g2", answer: b }]);
  assert.equal(tallyVerdict(gapTally(question as never, answer("testé", "devient"))!), "partial");
  assert.equal(tallyVerdict(gapTally(question as never, answer("testé", "aura devenue"))!), "correct");
  assert.equal(tallyVerdict(gapTally(question as never, answer("tester", "devient"))!), "incorrect");
  assert.deepEqual(gapTally(question as never, ""), { right: 0, total: 2 });
});
