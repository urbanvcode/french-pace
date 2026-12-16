// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { vocabularyProgressPercent } from "../src/lib/vocabulary-progress";

test("series progress counts prepared words before family completion", () => {
  assert.equal(vocabularyProgressPercent(0, 15, 12), 40);
  assert.equal(vocabularyProgressPercent(0, 15, 15), 50);
  assert.equal(vocabularyProgressPercent(6, 15, 15), 70);
  assert.equal(vocabularyProgressPercent(15, 15, 15), 100);
});
test("card-only progress remains compatible and clamps invalid counters", () => {
  assert.equal(vocabularyProgressPercent(3, 6), 50);
  assert.equal(vocabularyProgressPercent(10, 6, 99), 100);
  assert.equal(vocabularyProgressPercent(-1, 6, -1), 0);
  assert.equal(vocabularyProgressPercent(0, 0, 0), undefined);
});
