// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { splitFormula, unwrapFormulaGroup } from "../src/lib/grammar-formula";

test("keeps parenthetical formation instructions with their component", () => {
  assert.deepEqual(
    splitFormula(
      "Infinitif (+ retrait du -e final) + terminaison (-ai, -as, -a, -ons, -ez, -ont)",
      "+",
    ),
    [
      "Infinitif (+ retrait du -e final)",
      "terminaison (-ai, -as, -a, -ons, -ez, -ont)",
    ],
  );
});

test("supports arbitrary nested groups and top-level alternatives", () => {
  assert.deepEqual(
    splitFormula(
      "Sujet + [verbe (radical + suffixe)] + {complément + précision}",
      "+",
    ),
    ["Sujet", "[verbe (radical + suffixe)]", "{complément + précision}"],
  );
  assert.deepEqual(
    splitFormula("Sujet + verbe (A | B) | Autre + forme\nTroisième", "|\n"),
    ["Sujet + verbe (A | B)", "Autre + forme", "Troisième"],
  );
});

test("preserves incomplete groups and unwraps only a whole square group", () => {
  assert.deepEqual(splitFormula("Sujet + verbe (note + détail", "+"), [
    "Sujet",
    "verbe (note + détail",
  ]);
  assert.equal(unwrapFormulaGroup("[Sujet] + [Verbe]"), "[Sujet] + [Verbe]");
  assert.equal(unwrapFormulaGroup("[Sujet + [Verbe]]"), "Sujet + [Verbe]");
  assert.equal(unwrapFormulaGroup("[Sujet"), "[Sujet");
});
