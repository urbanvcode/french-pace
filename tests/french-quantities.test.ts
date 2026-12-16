// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  frenchQuantity,
  splitFrenchQuantities,
} from "../src/lib/french-quantities";

test("numbers and units have French readings without saved dictionary entries", () => {
  for (const [text, expected] of [
    ["19", "dix-neuf"],
    ["19 h", "dix-neuf heures"],
    ["19h30", "dix-neuf heures trente"],
    ["1 h", "une heure"],
    ["8 euros", "huit euros"],
    ["8,50 €", "huit euros et cinquante centimes"],
    ["€8", "huit euros"],
    ["25 %", "vingt-cinq pour cent"],
    ["5 km", "cinq kilomètres"],
    ["30 min", "trente minutes"],
    ["1 min", "une minute"],
    ["2 kg", "deux kilogrammes"],
    ["20 °C", "vingt degrés Celsius"],
    ["8 CAD", "huit dollars canadiens"],
    ["8 USD", "huit dollars américains"],
    ["£1", "une livre sterling"],
    ["125 euros", "cent vingt-cinq euros"],
  ])
    assert.equal(frenchQuantity(text)?.spoken, expected, text);
  assert.match(frenchQuantity("8 $")!.label, /non précisé/);
});
test("unit detection preserves the original sentence and avoids matching inside words", () => {
  const text =
    "Le musée ferme à 19 h et coûte 8 euros, ou 6 euros pour 10 personnes.";
  const parts = splitFrenchQuantities(text);
  assert.equal(parts.map((part) => part.text).join(""), text);
  assert.deepEqual(
    parts.filter((part) => part.quantity).map((part) => part.text),
    ["19 h", "8 euros", "6 euros", "10 personnes"],
  );
  assert.equal(
    splitFrenchQuantities("B2 et A1").filter((part) => part.quantity).length,
    0,
  );
  assert.equal(frenchQuantity("19h78"), null);
});
