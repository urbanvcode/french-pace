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
  assert.equal(frenchEnding("viennent", "indicatif présent · 3e personne du pluriel"), undefined);
  assert.equal(frenchEnding("sommes", "indicatif présent · 1re personne du pluriel"), undefined);
  assert.equal(frenchEnding("fut", "indicatif passé simple · 3e personne du singulier"), undefined);
  assert.equal(frenchEnding("rentrant", "gérondif présent"), undefined);
  assert.equal(frenchPersonPronoun("conditionnel présent · 3e personne du singulier"), "il / elle / on");
});
