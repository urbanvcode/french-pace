// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { wordDetailsSchema } from "../src/lib/vocabulary";
import { validateComplete, cardPrompt } from "../src/lib/vocabulary-cards";
import { vocabularyHeadword } from "../src/lib/vocabulary-headword";
import { card } from "./fixtures/vocabulary-card";

test("legacy activity-title tags do not discard family, pronunciation or frequency", () => {
  const derivative = card("un émetteur");
  const source = {
    ...card("une émission"),
    usageFrequency: "common",
    tags: [
      "médias",
      "radio",
      "rappel espacé · culture et loisirs : un trajet, les émissions",
    ],
    familyNote: "",
    wordFamilyRelations: [
      {
        form: derivative.french,
        partOfSpeech: "nom",
        relationType: "related",
        note: "Même famille lexicale.",
      },
    ],
    familyCards: [
      { french: "une émission", partOfSpeech: "nom" },
      { french: derivative.french, partOfSpeech: "nom" },
    ],
    familyPreviews: [
      { french: derivative.french, partOfSpeech: "nom", details: derivative },
    ],
  };
  const parsed = wordDetailsSchema.parse(source);
  assert.equal(validateComplete(parsed).familyPreviews.length, 1);
  assert.deepEqual(parsed.tags, source.tags);
  assert.equal(parsed.usageFrequency, "common");
  assert.equal(parsed.pronunciationSimple, source.pronunciationSimple);
  assert.equal(parsed.familyPreviews[0].details.french, "un émetteur");
  assert.deepEqual(
    source.tags,
    [
      "médias",
      "radio",
      "rappel espacé · culture et loisirs : un trajet, les émissions",
    ],
    "reading must not mutate stored source data",
  );
});

test("unusable tag entries cannot blank an otherwise complete card", () => {
  const source = {
    ...card(),
    tags: [" travail ", null, 12, "travail", "", "x".repeat(200)],
  };
  const parsed = wordDetailsSchema.parse(source);
  assert.equal(parsed.tags[0], "travail");
  assert.equal(parsed.tags.length, 2);
  assert.equal(parsed.tags[1].length, 150);
  assert.equal(parsed.definitionFrench, source.definitionFrench);
});

test("card headings use noun articles without stripping expression prepositions", () => {
  assert.equal(vocabularyHeadword("trajet", "nom", "masculin"), "un trajet");
  assert.equal(
    vocabularyHeadword("émission", "nom", "féminin"),
    "une émission",
  );
  for (const noun of ["une émission", "le gaspillage", "les émissions"])
    assert.equal(vocabularyHeadword(noun, "nom", "féminin"), noun);
  for (const phrase of ["de préférence", "en soirée", "aux heures creuses"])
    assert.equal(vocabularyHeadword(phrase, "locution"), phrase);
  assert.equal(
    vocabularyHeadword(
      "retrouvailles",
      "nom",
      "féminin",
      "Nom féminin pluriel.",
    ),
    "des retrouvailles",
  );
  assert.equal(vocabularyHeadword("aller", "verbe"), "aller");
  assert.equal(vocabularyHeadword("durable", "adjectif"), "durable");
  assert.match(cardPrompt("émission"), /un ou une/);
  assert.match(
    cardPrompt("de préférence"),
    /Conserve intégralement les prépositions/,
  );
});
