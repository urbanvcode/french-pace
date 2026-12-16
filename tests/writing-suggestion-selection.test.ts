// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  selectWritingSuggestions,
  suggestionCategory,
} from "../src/lib/writing/suggestion-selection";
import type { WritingSuggestion } from "../src/lib/writing/suggestions";
const candidate = (
  text: string,
  kind: WritingSuggestion["kind"],
  score: number,
  category?: WritingSuggestion["category"],
  family?: string,
): WritingSuggestion => ({
  text,
  kind,
  score,
  category,
  family,
  deleteBefore: 2,
  deleteAfter: 0,
});
test("saved vocabulary and repeated verb variants cannot fill every slot", () => {
  const items = selectWritingSuggestions([
    candidate(
      "accueillons à bras ouverts",
      "saved",
      140,
      "construction",
      "accueillir",
    ),
    candidate(
      "accueillons chaleureusement",
      "saved",
      139,
      "construction",
      "accueillir",
    ),
    candidate(
      "accueillons des réfugiés",
      "saved",
      138,
      "construction",
      "accueillir",
    ),
    candidate("autre", "word", 125, "word", "autre"),
    candidate("au premier abord", "phrase", 120, "expression"),
    candidate("aurions", "word", 117, "word", "avoir"),
  ]);
  assert.ok(items.filter((item) => item.kind === "saved").length <= 2);
  assert.equal(items.filter((item) => item.family === "accueillir").length, 1);
  assert.ok(items.some((item) => suggestionCategory(item) === "word"));
  assert.ok(items.some((item) => suggestionCategory(item) === "expression"));
});
test("a relevant personal construction beats a weaker generic variant without excluding manual words", () => {
  const result = selectWritingSuggestions([
    candidate("transmettions", "word", 126, "word", "transmettre"),
    candidate(
      "transmettions un dossier",
      "saved",
      129,
      "construction",
      "transmettre",
    ),
    candidate(
      "transmettions un message",
      "phrase",
      125,
      "construction",
      "transmettre",
    ),
  ]);
  assert.ok(result.some((item) => item.text === "transmettions un dossier"));
  assert.ok(!result.some((item) => item.text === "transmettions un message"));
  assert.equal(
    selectWritingSuggestions([candidate("microforêt", "saved", 70, "word")])[0]
      .text,
    "microforêt",
  );
});
