// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  dailyWordsSchema,
  pronouns,
  wordDetailsSchema,
} from "../src/lib/vocabulary";
import { card } from "./fixtures/vocabulary-card";

test("series accept complete conjugation maps without weakening verb validation", () => {
  const verb = card("optimiser", "verbe");
  const mapped = {
    ...verb,
    conjugations: verb.conjugations.map((table) => ({
      ...table,
      forms: Object.fromEntries(
        table.forms.map(({ pronoun, form }) => [pronoun, form]),
      ),
    })),
  };
  const parsed = dailyWordsSchema.parse({ words: [mapped] });
  assert.deepEqual(parsed.words[0].conjugations, verb.conjugations);
  assert.equal(
    wordDetailsSchema.safeParse({
      ...mapped,
      conjugations: mapped.conjugations.map((table) => ({
        ...table,
        forms: { je: "optimise" },
      })),
    }).success,
    false,
  );
  assert.equal(parsed.words[0].conjugations[0].forms.length, pronouns.length);
});

test("expressions discard irrelevant conjugation objects", () => {
  const expression = card("tout à fait", "locution");
  assert.deepEqual(
    dailyWordsSchema.parse({
      words: [
        {
          ...expression,
          conjugations: [{ tense: "présent", forms: { je: "suis" } }],
        },
      ],
    }).words[0].conjugations,
    [],
  );
});
