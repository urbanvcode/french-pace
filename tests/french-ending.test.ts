// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { frenchEnding, frenchPersonPronoun } from "../src/lib/french-ending";

test("regular tense endings are split from the stem", () => {
  const third = "3e personne du singulier";
  assert.deepEqual(frenchEnding("serait", `conditionnel présent · ${third}`), { stem: "ser", ending: "ait" });
  assert.deepEqual(frenchEnding("choisiront", "indicatif futur simple · 3e personne du pluriel"), { stem: "choisir", ending: "ont" });
  assert.deepEqual(frenchEnding("avons", "indicatif présent · 1re personne du pluriel"), { stem: "av", ending: "ons" });
});

test("irregular or unmarked forms are left whole", () => {
  assert.deepEqual(frenchEnding("viennent", "indicatif présent · 3e personne du pluriel"), { stem: "vienn", ending: "ent" });
  assert.equal(frenchEnding("sommes", "indicatif présent · 1re personne du pluriel"), undefined);
  assert.equal(frenchEnding("fut", "indicatif passé simple · 3e personne du singulier"), undefined);
  assert.equal(frenchEnding("rentrant", "gérondif présent"), undefined);
  assert.equal(frenchPersonPronoun("conditionnel présent · 3e personne du singulier"), "il / elle / on");
});


test("hover labels and other tense endings are supported", () => {
  assert.deepEqual(frenchEnding("avais", "Indicatif imparfait · 3e personne du singulier"), { stem: "av", ending: "ais" });
  assert.deepEqual(frenchEnding("avais", "Indicatif imparfait · 1re personne du singulier"), { stem: "av", ending: "ais" });
  assert.deepEqual(frenchEnding("choisis", "Indicatif présent · 3e personne du singulier", "choisir"), { stem: "chois", ending: "is" });
  assert.deepEqual(frenchEnding("choisis", "Indicatif présent · 2e personne du singulier", "choisir"), { stem: "chois", ending: "is" });
  assert.deepEqual(frenchEnding("parlent", "Subjonctif présent · 3e personne du pluriel", "parler"), { stem: "parl", ending: "ent" });
  assert.deepEqual(frenchEnding("parle", "Impératif présent · 2e personne du singulier", "parler"), { stem: "parl", ending: "e" });
  assert.deepEqual(frenchEnding("parlèrent", "Indicatif passé simple · 3e personne du pluriel", "parler"), { stem: "parl", ending: "èrent" });
});
