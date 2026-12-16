// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { FREQUENCY_WORDS, frequencyRank, frequencyLabel } from "../src/lib/frequency";

test("frequency repertoire is complete, unique, and ranked", () => {
  assert.equal(FREQUENCY_WORDS.length, 5000);
  assert.equal(new Set(FREQUENCY_WORDS.map(w => w.french)).size, 5000);
  for (let index = 0; index < FREQUENCY_WORDS.length; index++) {
    assert.equal(FREQUENCY_WORDS[index].rank, index + 1);
    assert.ok(FREQUENCY_WORDS[index].english.trim());
  }
});

test("word cards can look up a lemma regardless of noun article or accents", () => {
  assert.equal(frequencyRank("le temps"), frequencyRank("temps"));
  assert.ok(frequencyRank("temps"));
  assert.equal(frequencyRank("DÉJÀ"), frequencyRank("deja"));
  assert.ok(frequencyRank("déjà"));
  assert.equal(frequencyLabel(undefined), "Non classé");
  assert.equal(frequencyLabel(1), "Très fréquent");
  assert.equal(frequencyLabel(501), "Fréquent");
  assert.equal(frequencyLabel(1501), "Courant");
  assert.equal(frequencyLabel(3001), "Peu fréquent");
});
