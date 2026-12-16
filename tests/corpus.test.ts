// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { FRENCH_CORPUS, filterCorpus } from "../src/lib/corpus";

test("FRENCH_CORPUS contains essential grammar categories", () => {
  const parts = new Set(FRENCH_CORPUS.map((i) => i.partOfSpeech));
  assert.ok(parts.has("verbe"), "Corpus should include verbes");
  assert.ok(parts.has("adjectif"), "Corpus should include adjectifs");
  assert.ok(parts.has("adverbe"), "Corpus should include adverbes");
  assert.ok(parts.has("connecteur"), "Corpus should include connecteurs");
  assert.ok(parts.has("nom"), "Corpus should include noms");
});

test("Corpus includes logical connectors with functional categories", () => {
  const connectors = FRENCH_CORPUS.filter((i) => i.partOfSpeech === "connecteur");
  assert.ok(connectors.length >= 5);
  const categories = new Set(connectors.map((c) => c.category));
  assert.ok(categories.has("opposition"));
  assert.ok(categories.has("concession"));
  assert.ok(categories.has("cause"));
});

test("filterCorpus filters accurately by category and search query", () => {
  const verbs = filterCorpus(FRENCH_CORPUS, { partOfSpeech: "verbe" });
  assert.ok(verbs.every((v) => v.partOfSpeech === "verbe"));

  const queryMatch = filterCorpus(FRENCH_CORPUS, { query: "revanche" });
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].french, "en revanche");
});
