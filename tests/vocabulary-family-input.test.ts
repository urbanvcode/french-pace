// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { wordDetailsSchema } from "../src/lib/vocabulary";
import { card } from "./fixtures/vocabulary-card";

test("AI family entries accept relation label variants without losing their forms", () => {
  const base = card();
  const relations = [
    { form: "fourniture", relationType: "nominalization", partOfSpeech: "nom", note: "Nom lié au verbe." },
    { form: "fourni", relationType: "adjectif dérivé", partOfSpeech: "adjectif", note: "Adjectif." },
    { form: "fournisseur", relationType: "nom_agent", partOfSpeech: "nom", note: "Personne qui fournit." },
  ];
  const response = z.object({ familyEntries: z.array(wordDetailsSchema) }).parse({ familyEntries: [{ ...base, wordFamilyRelations: relations }] });
  const normalized = response.familyEntries[0].wordFamilyRelations;
  assert.deepEqual(normalized.map((item) => item.relationType), ["nominalisation", "adjectif_derive", "related"]);
  assert.deepEqual(normalized.map((item) => item.form), relations.map((item) => item.form));
  assert.deepEqual(normalized.map((item) => item.note), relations.map((item) => item.note));
  assert.equal(relations[1].relationType, "adjectif dérivé");
});

test("family normalization still rejects missing words and invalid grammatical categories", () => {
  const base = card();
  for (const relation of [
    { form: "", relationType: "nom_agent", partOfSpeech: "nom" },
    { form: "fournisseur", relationType: "nom_agent", partOfSpeech: "invalid" },
    { form: "fournisseur", relationType: null, partOfSpeech: "nom" },
  ]) assert.equal(wordDetailsSchema.safeParse({ ...base, wordFamilyRelations: [relation] }).success, false);
});
