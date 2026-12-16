// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { frenchFunctionGloss } from "../src/lib/french-function-gloss";

test("common grammar words have help without saved cards or network dependencies", () => {
  for (const word of ["sa", "se", "ce", "ça", "ca", "c’est", "cést", "tiens", "te", "y", "en", "leur", "les", "ai", "es", "dont", "où"])
    assert.ok(frenchFunctionGloss(word)?.english, word);
  assert.match(frenchFunctionGloss("sa")!.label, /possessif/);
  assert.match(frenchFunctionGloss("se")!.label, /réfléchi/);
  assert.notEqual(frenchFunctionGloss("sa")!.canonical, frenchFunctionGloss("ça")!.canonical);
  assert.notEqual(frenchFunctionGloss("a")!.label, frenchFunctionGloss("à")!.label);
});
test("common forms retain ambiguity and contextual tenir meanings", () => {
  assert.match(frenchFunctionGloss("tiens", "Tu tiens à ce projet.")!.english, /care about/);
  assert.match(frenchFunctionGloss("tiens", "Tiens, voici ton billet.")!.label, /interjection/);
  assert.match(frenchFunctionGloss("le")!.label, /article.*pronom/);
  assert.equal(frenchFunctionGloss("achetant"), undefined);
});
