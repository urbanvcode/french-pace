// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { frenchHoverParts } from "../src/lib/french-elision";
import { frenchFunctionGloss } from "../src/lib/french-function-gloss";

test("elided pronouns and following verbs have separate canonical lookup targets", () => {
  for (const apostrophe of ["'", "’", "‘"]) {
    const text = `J${apostrophe}avais`;
    const parts = frenchHoverParts(text);
    assert.deepEqual(
      parts.map((p) => p.lookup || p.text),
      ["je", "avais"],
    );
    assert.equal(parts.map((p) => p.text).join(""), text);
    assert.equal(parts[0].elided, true);
  }
});
test("standard elisions include clitics, articles, prepositions and conjunctions", () => {
  for (const [text, canonical, rest] of [
    ["c’est", "ce", "est"],
    ["n’avait", "ne", "avait"],
    ["s’était", "se", "était"],
    ["m’appelle", "me", "appelle"],
    ["t’écoute", "te", "écoute"],
    ["l’ami", "l'", "ami"],
    ["d’abordage", "de", "abordage"],
    ["qu’elle", "que", "elle"],
    ["lorsqu’il", "lorsque", "il"],
    ["puisqu’on", "puisque", "on"],
    ["jusqu’ici", "jusque", "ici"],
    ["quoiqu’il", "quoique", "il"],
  ]) {
    assert.deepEqual(
      frenchHoverParts(text).map((p) => p.lookup || p.text),
      [canonical, rest],
    );
  }
  assert.deepEqual(frenchHoverParts("s’il").map((p) => p.lookup || p.text), ["si", "il"]);
  assert.deepEqual(frenchHoverParts("S’ils").map((p) => p.lookup || p.text), ["si", "ils"]);
  assert.match(frenchFunctionGloss("l'")!.label, /le ou la/);
});
test("lexical apostrophes, hyphens and recognized phrases stay intact", () => {
  for (const text of [
    "aujourd’hui",
    "quelqu’un",
    "presqu’île",
    "prud’homme",
    "d’accord",
    "d’abord",
    "tout à l’heure",
    "arc-en-ciel",
    "J’avais prévu",
  ])
    assert.deepEqual(frenchHoverParts(text), [{ text }]);
});
