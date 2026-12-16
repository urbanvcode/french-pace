// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultSuggestionTypes,
  sanitizeSuggestionTypes,
  suggestionType,
} from "../src/lib/writing/suggestion-types";
import { rankWritingSuggestions } from "../src/lib/writing/suggestions";
import { frenchWritingCandidates } from "../src/lib/french-morphology";

test("type preferences accept only known booleans and preserve legacy defaults", () => {
  assert.deepEqual(
    { ...defaultSuggestionTypes, ...sanitizeSuggestionTypes(undefined) },
    defaultSuggestionTypes,
  );
  assert.deepEqual(
    sanitizeSuggestionTypes({
      word: false,
      expression: "false",
      construction: true,
      other: true,
    }),
    { word: false, construction: true },
  );
  assert.deepEqual(sanitizeSuggestionTypes(null), {});
});
test("conjugated words in a subject frame belong to grammar and conjugation", async () => {
  const items = rankWritingSuggestions(
    "Nous transmett",
    "",
    await frenchWritingCandidates("transmett"),
    [],
    {},
    [],
    30,
  );
  const conjugation = items.find((item) => item.text === "transmettons");
  assert.ok(conjugation);
  assert.equal(suggestionType(conjugation), "construction");
  const word = rankWritingSuggestions(
    "une mais",
    "",
    await frenchWritingCandidates("mais"),
    [],
    {},
    [],
    30,
  ).find((item) => item.text === "maison");
  assert.ok(word);
  assert.equal(suggestionType(word), "word");
});
