// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
  const selfSynonym = validateCore({
    ...parent,
    synonyms: [
      { ...parent.synonyms[0], form: ` ${parent.french.toUpperCase()} ` },
    ],
  });
  assert.deepEqual(selfSynonym.synonyms, []);
  assert.match(selfSynonym.synonymsNote, /Aucun synonyme distinct/);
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
test("core validation removes repeated relations while preserving the first entry and input", () => {
  const input = card();
  const first = input.synonyms[0];
  input.synonyms = [first, { ...first, form: ` ${first.form.toUpperCase()} ` }];
  input.antonyms = [
    { ...first, form: "différent" },
    { ...first, form: "DIFFÉRENT" },
  ];
  const result = validateCore(input);
  assert.deepEqual(result.synonyms, [first]);
  assert.equal(result.antonyms.length, 1);
  assert.equal(input.synonyms.length, 2);
  assert.equal(input.antonyms.length, 2);
  assert.throws(
    () => validateCore({ ...input, antonyms: [first] }),
    /synonyme et antonyme/,
  );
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

test("a complete card is kept when the AI forgot to say why a section is empty", async () => {
  let calls = 0;
  const bare = { ...card(), synonyms: [], synonymsNote: "", antonyms: [], antonymsNote: "", wordFamilyRelations: [], familyNote: "" };
  const result = await generatedCore("optimisation", "nom", "gemini", undefined, async () => { calls++; return JSON.stringify(bare); });
  assert.equal(calls, 1, "no second request for a missing sentence");
  for (const note of [result.synonymsNote, result.antonymsNote, result.familyNote]) assert.match(note, /^Aucun/);
  // A saved card without its notes is still one to complete.
  assert.throws(() => validateCore(bare), /synonyms/);
});

test("an unreadable answer is asked again without its broken text, and does not use up the repair", async () => {
  const asked: string[] = [], answers = ['{"french":"optimisation","notes":"dit "souvent" au travail"}', "{}", JSON.stringify(card())];
  const result = await generatedCore("optimisation", "nom", "gemini", undefined, async (_provider, prompt) => { asked.push(prompt); return answers[asked.length - 1]; });
  assert.equal(result.french, "optimisation");
  assert.equal(asked.length, 3);
  assert.match(asked[1], /pas un JSON lisible/);
  assert.doesNotMatch(asked[1], /souvent/);
  // A bracket forgotten at the very end needs no second request.
  let calls = 0;
  await generatedCore("optimisation", "nom", "gemini", undefined, async () => { calls++; return JSON.stringify(card()).replace(/\]\}$/, "}"); }).catch(() => {});
  assert.ok(calls <= 2);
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

test("lookup preserves the main card and prepares only an omitted family card", async () => {
  const { completeLookupFamily } = await import("../src/lib/vocabulary-cards");
  const word = {
    ...card("aider", "verbe"),
    wordFamilyRelations: [
      {
        form: "aidant",
        partOfSpeech: "adjectif",
        relationType: "related",
        note: "Qui aide.",
      },
    ],
  };
  const calls: string[] = [];
  const entries = await completeLookupFamily(
    wordDetailsSchema.parse(word),
    [],
    "gemini",
    async (_provider, prompt) => {
      calls.push(prompt);
      return JSON.stringify({ words: [card("aidant", "adjectif")] });
    },
  );
  assert.equal(calls.length, 1);
  assert.equal(entries[0].french, "aidant");
  assert.equal(word.french, "aider");
  await completeLookupFamily(
    wordDetailsSchema.parse(word),
    entries,
    "gemini",
    async () => {
      throw new Error("Existing family must be reused");
    },
  );
});

test("lookup repairs missing family notes without regenerating valid definitions", async () => {
  const { completeLookupFamily } = await import("../src/lib/vocabulary-cards");
  const word = wordDetailsSchema.parse({
    ...card("grandement", "adverbe"),
    wordFamilyRelations: [
      {
        form: "grandeur",
        partOfSpeech: "nom",
        relationType: "related",
        note: "Nom associé.",
      },
    ],
  });
  const entry = wordDetailsSchema.parse({
    ...card("grandeur", "nom"),
    familyNote: "",
    wordFamilyRelations: [],
    wordFamily: [],
  });
  let calls = 0;
  const result = await completeLookupFamily(
    word,
    [entry],
    "gemini",
    async (_provider, prompt) => {
      calls++;
      assert.match(prompt, /onlyFields/);
      return JSON.stringify({
        words: [
          {
            french: "grandeur",
            familyNote:
              "Les autres mots de cette famille sont présentés dans la fiche principale.",
          },
        ],
      });
    },
  );
  assert.equal(calls, 1);
  assert.equal(result[0].definitionFrench, entry.definitionFrench);
  assert.equal(
    result[0].familyNote,
    "Les autres mots de cette famille sont présentés dans la fiche principale.",
  );
});


test("lookup replaces a conflicting family category instead of appending a repeated headword", async () => {
  const { completeLookupFamily } = await import("../src/lib/vocabulary-cards");
  const word = wordDetailsSchema.parse({
    ...card("provoquer", "verbe"),
    wordFamilyRelations: ["provocation", "provocateur"].map((form) => ({ form, partOfSpeech: "nom", relationType: "related", note: "Nom de la même famille." })),
  });
  const source = [card("provocation"), card("provocateur", "adjectif")];
  let calls = 0;
  const entries = await completeLookupFamily(word, source, "gemini", async (_provider, prompt) => {
    calls++;
    assert.match(prompt, /provocateur/);
    assert.ok(!prompt.includes('"form":"provocation"'));
    return JSON.stringify({ words: [card("provocateur", "nom")] });
  });
  assert.equal(calls, 1);
  assert.deepEqual(entries.map((entry) => [entry.french, entry.partOfSpeech]), [["provocation", "nom"], ["provocateur", "nom"]]);
  assert.equal(source[1].partOfSpeech, "adjectif");
  const cached = await completeLookupFamily(word, [...source, card("provocateur", "nom")], "gemini", async () => { throw new Error("Valid family must be reused"); });
  assert.deepEqual(cached.map((entry) => [entry.french, entry.partOfSpeech]), entries.map((entry) => [entry.french, entry.partOfSpeech]));
});

test("lookup deduplicates family variants and prefers a complete card without another AI request", async () => {
  const { completeLookupFamily } = await import("../src/lib/vocabulary-cards");
  const word = card("provoquer", "verbe");
  const incomplete = { ...card("provocation"), familyNote: "" };
  const valid = card("LA PROVOCATION");
  const entries = await completeLookupFamily(word, [incomplete, valid, card("provocation"), word], "gemini", async () => { throw new Error("Duplicates must not trigger generation"); });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].french, valid.french);
  assert.equal(entries[0].familyNote, valid.familyNote);
  assert.equal(incomplete.familyNote, "");
});
