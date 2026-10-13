import test from "node:test";
import assert from "node:assert/strict";
import { wordDetailsSchema, normalizeWord } from "../src/lib/vocabulary";
import {
  validateCore,
  validateComplete,
  generatedCore,
  cardPrompt,
  generatedFamilyBatch,
  coreUpgradePlan,
  upgradeCore,
} from "../src/lib/vocabulary-cards";
import { card } from "./fixtures/vocabulary-card";
import { rawWordDetailsSchema } from "../src/lib/vocabulary";
import { compactVocabularySchema } from "../src/lib/vocabulary-generation-schema";
import { z } from "zod";

test("complete cards require relation explanations and matching non-recursive family previews", () => {
  const parent = card();
  assert.doesNotThrow(() => validateComplete(parent));
  assert.throws(
    () => validateCore({ ...parent, antonymsNote: "" }),
    /antonyms/,
  );
  assert.throws(
    () =>
      validateCore({
        ...parent,
        synonyms: [{ ...parent.synonyms[0], form: parent.french }],
      }),
    /Relation répétée/,
  );
  const related = {
    ...parent,
    wordFamilyRelations: [
      {
        form: "optimiser",
        partOfSpeech: "verbe" as const,
        relationType: "related" as const,
        note: "Verbe de la même famille.",
      },
    ],
  };
  assert.throws(() => validateComplete(related), /manquante/);
  const complete = {
    ...related,
    familyPreviews: [
      {
        french: "optimiser",
        partOfSpeech: "verbe",
        details: card("optimiser", "verbe"),
      },
    ],
  };
  assert.doesNotThrow(() => validateComplete(complete));
  assert.equal(normalizeWord("L’optimisation"), normalizeWord("optimisation"));
});
test("automatic core generation retries once and manual validation never calls an AI", async () => {
  let calls = 0;
  const result = await generatedCore(
    "optimisation",
    "nom",
    "gemini",
    undefined,
    async () => {
      calls++;
      return calls === 1 ? "{}" : JSON.stringify(card());
    },
  );
  assert.equal(result.french, "optimisation");
  assert.equal(calls, 2);
  await assert.rejects(
    generatedCore("optimisation", "nom", "manual", "{}", async () => {
      throw new Error("must not run");
    }),
  );
});

test("all root categories support complete cards and explained empty relations", () => {
  for (const category of ["nom", "verbe", "adjectif", "locution"]) {
    assert.doesNotThrow(() => validateComplete(card("test", category)));
  }
  assert.doesNotThrow(() =>
    validateComplete({
      ...card(),
      synonyms: [],
      synonymsNote: "Aucun synonyme exact dans ce sens.",
    }),
  );
});

test("provider failures do not trigger an invalid-content retry", async () => {
  let calls = 0;
  await assert.rejects(
    generatedCore("optimisation", "nom", "gemini", undefined, async () => {
      calls++;
      throw new Error("Provider unavailable");
    }),
    /Provider unavailable/,
  );
  assert.equal(calls, 1);
});

test("refresh prompts carry only the sense reference, not the full saved record", () => {
  const record = {
    english: "optimization",
    definitionFrench: "Rendre plus efficace.",
    detailsJson: "UNRELATED_METADATA".repeat(1000),
    notes: "PERSONAL_NOTE",
    repetitions: 30,
  };
  const prompt = cardPrompt("optimisation", "nom", record);
  assert.ok(prompt.includes("Rendre plus efficace."));
  assert.ok(!prompt.includes("UNRELATED_METADATA"));
  assert.ok(!prompt.includes("PERSONAL_NOTE"));
});

test("compact generation schema excludes locally computed fields without relaxing storage validation", () => {
  const full = JSON.stringify(z.toJSONSchema(rawWordDetailsSchema));
  const compact = JSON.stringify(compactVocabularySchema(rawWordDetailsSchema));
  assert.ok(compact.length < full.length);
  assert.ok(!compact.includes('"conjugationReference"'));
  assert.ok(!compact.includes('"inflections"'));
  assert.ok(compact.includes('"conjugations"'));
  assert.ok(compact.includes('"synonyms"'));
  process.stdout.write(
    `Schema characters: ${full.length} -> ${compact.length}\n`,
  );
});

test("family batching retains valid cards and retries only the invalid remainder", async () => {
  let calls = 0;
  const accepted: string[] = [];
  await generatedFamilyBatch(
    [
      { form: "optimisation", partOfSpeech: "nom" },
      { form: "optimal", partOfSpeech: "adjectif" },
    ],
    "gemini",
    async (prompt) => {
      calls++;
      if (calls === 2) assert.ok(!prompt.includes('"form":"optimisation"'));
      return JSON.stringify({
        words:
          calls === 1
            ? [card(), { french: "optimal" }]
            : [card("optimal", "adjectif")],
      });
    },
    (details) => accepted.push(details.french),
  );
  assert.equal(calls, 2);
  assert.deepEqual(accepted, ["optimisation", "optimal"]);
});

test("older valid cards request only missing sections and preserve their existing core", async () => {
  const original = card();
  const legacy = {
    ...original,
    synonyms: [],
    synonymsNote: "",
    antonymsNote: "",
  };
  const plan = coreUpgradePlan(legacy)!;
  assert.ok(plan);
  assert.deepEqual(plan.fields, [
    "synonyms",
    "synonymsNote",
    "antonyms",
    "antonymsNote",
  ]);
  let calls = 0;
  const updated = await upgradeCore(
    plan,
    "gemini",
    undefined,
    async (prompt) => {
      calls++;
      assert.ok(
        prompt.length <
          cardPrompt(original.french, original.partOfSpeech).length,
      );
      return JSON.stringify({
        synonyms: original.synonyms,
        synonymsNote: "",
        antonyms: [],
        antonymsNote: original.antonymsNote,
        definitionFrench: "Do not overwrite",
        examples: [],
      });
    },
  );
  assert.equal(calls, 1);
  assert.equal(updated.definitionFrench, original.definitionFrench);
  assert.deepEqual(updated.examples, original.examples);
  assert.deepEqual(updated.exercise, original.exercise);
  assert.equal(coreUpgradePlan({ french: "broken" }), undefined);
});
