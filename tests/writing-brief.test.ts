// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { readBrief, uses } from "../src/lib/writing/brief";

test("a consigne in one paragraph gives its reader, its points and the words to reuse", () => {
  const brief = readBrief("Votre amie Fanny cherche du travail et vous demande de lui raconter un entretien d’embauche. Écrivez-lui un message de 120 à 150 mots : expliquez comment l’entretien s’est déroulé, racontez une difficulté, puis dites ce que vous en avez appris et donnez votre avis. Réemployez deux ou trois de ces mots : recruter, négocier, les horaires.");
  assert.equal(brief.to, "Fanny");
  assert.equal(brief.points.length, 4);
  assert.match(brief.points[0], /^Expliquez comment/);
  assert.deepEqual(brief.words, ["recruter", "négocier", "les horaires"]);
});

test("a consigne that lists its points keeps them as they stand, and a title goes with its name", () => {
  const brief = readBrief("Écrivez un courriel à Mme Nadia Laurent, responsable du service.\n- Décrivez les objections\n- Demandez une solution");
  assert.equal(brief.to, "Mme Laurent");
  assert.deepEqual(brief.points, ["Décrivez les objections", "Demandez une solution"]);
});

test("a word is found in any of its forms", () => {
  assert.equal(uses("Ils m’ont recruté hier.", "recruter"), true);
  assert.equal(uses("J’ai parlé de mon horaire.", "les horaires"), true);
  assert.equal(uses("Rien de tout cela.", "négocier"), false);
});
