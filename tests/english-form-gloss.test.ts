// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { englishFormGloss } from "../src/lib/english-form-gloss";

test("conjugated forms get the English meaning of that form", () => {
  const third = "3e personne du singulier";
  assert.equal(englishFormGloss("to be", `conditionnel présent · ${third}`), "would be");
  assert.equal(englishFormGloss("to choose", `indicatif futur simple · ${third}`), "will choose");
  assert.equal(englishFormGloss("to be", `indicatif présent · ${third}`), "is");
  assert.equal(englishFormGloss("to be", "indicatif présent · 1re personne du singulier"), "am");
  assert.equal(englishFormGloss("to look for", `indicatif présent · ${third}`), "looks for");
  assert.equal(englishFormGloss("to hold", "indicatif présent · 1re personne du pluriel"), "hold");
  assert.equal(englishFormGloss("to go", `indicatif passé simple · ${third}`), "went");
  assert.equal(englishFormGloss("to choose", "participe passé · masculin singulier"), "chosen");
  assert.equal(englishFormGloss("to stop", "participe passé"), "stopped");
  assert.equal(englishFormGloss("to return", "gérondif présent"), "returning");
  assert.equal(englishFormGloss("to share / to split", `conditionnel présent · ${third}`), "would share / would split");
});

test("ambiguous tenses and non-verbs keep the dictionary meaning", () => {
  assert.equal(englishFormGloss("to eat", "indicatif imparfait · 3e personne du singulier"), undefined);
  assert.equal(englishFormGloss("to be", "subjonctif présent · 3e personne du singulier"), undefined);
  assert.equal(englishFormGloss("to be", "infinitif"), undefined);
  assert.equal(englishFormGloss("trip / journey", "forme attestée · masculin singulier"), undefined);
  assert.equal(englishFormGloss("to be", "indicatif présent"), undefined);
});
