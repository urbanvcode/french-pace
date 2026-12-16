// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { skillIdOf } from "../src/lib/schedule/week-blocks";

// 12.13c: the path's week blocks are gone with « Le parcours »; what stays is how a stored skill
// becomes a competence colour, used by the day's bar, the week chart, the tiles and the month.
test("a known competence keeps its id, anything else gets no colour", () => {
  for (const id of ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"]) assert.equal(skillIdOf(id), id);
  assert.equal(skillIdOf("pratique"), null);
  assert.equal(skillIdOf("toString"), null);
  assert.equal(skillIdOf(""), null);
});
