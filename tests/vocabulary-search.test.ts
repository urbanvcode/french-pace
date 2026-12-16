// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  searchLexicalMatches,
  searchVocabulary,
} from "../src/lib/vocabulary-search";

const etre = {
  french: "être",
  partOfSpeech: "verbe",
  detailsJson: JSON.stringify({
    inflections: [{ form: "étaient" }, { form: "été" }, { form: "seraient" }],
    conjugationReference: [
      { forms: [{ form: "ils étaient" }, { form: "auront été" }] },
    ],
  }),
};
const clothes = {
  french: "un vêtement",
  partOfSpeech: "nom",
  detailsJson: JSON.stringify({
    plural: "les vêtements",
    inflections: [{ form: "vêtement" }, { form: "vêtements" }],
  }),
};
const adjective = {
  french: "heureux",
  partOfSpeech: "adjectif",
  detailsJson: JSON.stringify({
    inflections: [{ form: "heureuse" }, { form: "heureuses" }],
  }),
};
const words = [etre, clothes, adjective];

test("search resolves missing accents, conjugations and every recorded form", () => {
  for (const query of [
    "etaient",
    "ÉTAIENT",
    "ils etaient",
    "ete",
    "seraient",
    "auront ete",
  ])
    assert.deepEqual(searchVocabulary(query, words), [etre]);
  for (const query of [
    "vetement",
    "vêtements",
    "les vetements",
    "des vêtements",
    "un vetement",
  ])
    assert.deepEqual(searchVocabulary(query, words), [clothes]);
  for (const query of ["heureuse", "heureuses"])
    assert.deepEqual(searchVocabulary(query, words), [adjective]);
});
test("typos are compared with inflections and do not change exact matches", () => {
  assert.deepEqual(searchVocabulary("etaietn", words), [etre]);
  assert.deepEqual(searchVocabulary("les vetemetns", words), [clothes]);
  const other = { french: "était", partOfSpeech: "nom" };
  assert.deepEqual(searchLexicalMatches("était", [etre, other]), [other]);
  assert.deepEqual(
    searchVocabulary("mais", [{ french: "mai", partOfSpeech: "nom" }]),
    [],
  );
  assert.deepEqual(searchVocabulary("xyzfoobar", words), []);
});
test("expressions remain separate and ambiguity is retained", () => {
  const noun = {
    french: "grâce",
    partOfSpeech: "nom",
    detailsJson: JSON.stringify({ lookupForms: ["grâce à"] }),
  };
  const expression = { french: "grâce à", partOfSpeech: "locution" };
  assert.deepEqual(searchLexicalMatches("grace a", [noun, expression]), [
    expression,
  ]);
  assert.deepEqual(
    searchLexicalMatches("cote", [{ french: "côte" }, { french: "côté" }])
      .length,
    2,
  );
  assert.deepEqual(searchLexicalMatches("etaient", words, "nom"), []);
});
test("partial and English searches continue to filter the collection", () => {
  assert.deepEqual(searchVocabulary("vête", words), [clothes]);
  assert.deepEqual(
    searchVocabulary("clothing", [{ ...clothes, english: "clothing" }]).length,
    1,
  );
  assert.deepEqual(
    searchVocabulary("vetement", [{ ...clothes, detailsJson: "broken JSON" }]),
    [{ ...clothes, detailsJson: "broken JSON" }],
  );
});
