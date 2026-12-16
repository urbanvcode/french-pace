// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  nearWritingPrefix,
  rankWritingSuggestions,
  suggestionKey,
} from "../src/lib/writing/suggestions";
import { frenchWritingCandidates } from "../src/lib/french-morphology";

test("phrase completion keeps completed words and handles accents and apostrophes", () => {
  const items = rankWritingSuggestions("j'ai bes", "", []);
  assert.ok(
    items.some((item) => item.text === "besoin de" && item.deleteBefore === 3),
  );
  assert.ok(
    rankWritingSuggestions("en ce qui ", "", []).some(
      (item) => item.text === "concerne" && item.deleteBefore === 0,
    ),
  );
  assert.ok(rankWritingSuggestions("Je m'interesse a", "", []).length > 0);
  assert.ok(
    rankWritingSuggestions("etud", "", [
      { form: "étudier", analyses: [] },
    ]).some((item) => item.text === "étudier"),
  );
  assert.ok(rankWritingSuggestions("", "", []).length === 0);
});
test("local dictionary ranking prefers pronoun and noun agreement", async () => {
  const words = await frenchWritingCandidates("som");
  const result = rankWritingSuggestions("nous som", "", words);
  assert.equal(result[0].text, "sommes");
  const genders = [
    {
      form: "petit",
      analyses: [{ part: "adjectif", features: ["masculin", "singulier"] }],
    },
    {
      form: "petite",
      analyses: [{ part: "adjectif", features: ["féminin", "singulier"] }],
    },
  ];
  assert.equal(
    rankWritingSuggestions("une pet", "", genders)[0].text,
    "petite",
  );
  assert.equal(rankWritingSuggestions("un pet", "", genders)[0].text, "petit");
});
test("completion replaces the token tail at midword and preserves uppercase", () => {
  const result = rankWritingSuggestions("ÉTUD", "ier encore", [
    { form: "étudier", analyses: [] },
  ]);
  assert.equal(result[0].text, "ÉTUDIER");
  assert.equal(result[0].deleteAfter, 3);
});
test("saved expressions and bounded local preferences influence ranking", () => {
  const items = rankWritingSuggestions(
    "une prise de ",
    "",
    [],
    ["une prise de rendez-vous"],
  );
  assert.equal(items[0].text, "rendez-vous");
  assert.equal(items[0].kind, "saved");
  const learned = {
    [suggestionKey("besoin d’aide")]: 15,
    [suggestionKey("besoin de")]: -15,
  };
  assert.equal(
    rankWritingSuggestions("j’ai bes", "", [], [], learned)[0].text,
    "besoin d’aide",
  );
  assert.ok(rankWritingSuggestions("je ", "", []).length <= 5);
});

test("bounded typo recovery stays optional and prefix lookup retains common words", async () => {
  assert.ok(nearWritingPrefix("bonjor", "bonjour"));
  assert.ok(!nearWritingPrefix("bonjor", "travail"));
  const candidates = await frenchWritingCandidates("co");
  assert.ok(candidates.some((word) => word.form === "comprendre"));
  const result = rankWritingSuggestions("bonjor", "", [
    { form: "bonjour", approximate: true, analyses: [] },
  ]);
  assert.equal(result[0].text, "bonjour");
  assert.ok(result[0].hint?.includes("Orthographe proche"));
});

test("multiple spaces and decomposed accents preserve the typed context", () => {
  const result = rankWritingSuggestions("j’ai   bes", "", []);
  assert.ok(
    result.some((item) => item.text === "besoin de" && item.deleteBefore === 3),
  );
  const saved = rankWritingSuggestions(
    "une ide",
    "",
    [],
    ["une ide\u0301e originale"],
  );
  assert.ok(
    saved.some(
      (item) => item.text === "idée originale" && item.deleteBefore === 3,
    ),
  );
});

test("representative writing benchmark ranks useful continuations first", async () => {
  const { writingSuggestionBenchmark } =
    await import("./fixtures/writing-suggestion-benchmark");
  const { analyzeFrenchForm } = await import("../src/lib/french-morphology");
  for (const sample of writingSuggestionBenchmark) {
    const prefix = sample.before.match(/[\p{L}\p{M}-]+$/u)?.[0] || "";
    const tokens =
      (
        sample.before
          .slice(0, sample.before.length - prefix.length)
          .split(/[.!?;\n]/)
          .pop() || ""
      )
        .match(/[\p{L}\p{M}-]+/gu)
        ?.slice(-6) || [];
    const context = await Promise.all(
      tokens.map(async (text) => ({
        text,
        analyses: (await analyzeFrenchForm(text)).map((a) => ({
          part: a.partOfSpeech,
          features: a.features,
          lemma: a.lemma,
        })),
      })),
    );
    const result = rankWritingSuggestions(
      sample.before,
      "",
      await frenchWritingCandidates(prefix),
      [],
      {},
      context,
    );
    assert.ok(
      (sample.expected as readonly string[]).includes(result[0]?.text),
      `${sample.name}: ${result.map((item) => item.text).join(" | ")}`,
    );
  }
});

test("manually added vocabulary, collocations and inflected verbs stay personal", async () => {
  const { personalVocabularyEntries } =
    await import("../src/lib/writing/personal-vocabulary");
  const personal = personalVocabularyEntries([
    {
      id: "manual",
      french: "la thermorégulation",
      partOfSpeech: "nom",
      detailsJson: null,
      favorite: true,
      status: "learning",
    },
    {
      id: "verb",
      french: "transmettre",
      partOfSpeech: "verbe",
      detailsJson: JSON.stringify({
        tags: ["travail"],
        collocations: ["transmettre un dossier"],
      }),
      favorite: false,
      status: "to_learn",
    },
  ]);
  const noun = rankWritingSuggestions("la thermoré", "", [], personal);
  assert.equal(noun[0]?.text, "thermorégulation");
  assert.equal(noun[0]?.kind, "saved");
  const verb = rankWritingSuggestions(
    "nous transmett",
    "",
    await frenchWritingCandidates("transmett"),
    personal,
  );
  assert.equal(verb[0]?.text, "transmettons");
  assert.equal(verb[0]?.kind, "saved");
  assert.ok(
    rankWritingSuggestions("transmettre un dos", "", [], personal).some(
      (item) => item.text === "dossier" && item.kind === "saved",
    ),
  );
});

test("personal topic tags help relevant vocabulary without bypassing agreement", () => {
  const personal = [
    {
      text: "pollution",
      partOfSpeech: "nom",
      features: ["féminin", "singulier"],
      topics: ["environment" as const],
    },
    {
      text: "politesse",
      partOfSpeech: "nom",
      features: ["féminin", "singulier"],
    },
  ];
  const result = rankWritingSuggestions(
    "L’environnement est fragile. Réduire la po",
    "",
    [],
    personal,
  );
  assert.equal(result[0]?.text, "pollution");
});

test("grammar cues stop at sentence boundaries and personal metadata remains optional", async () => {
  const { personalVocabularyEntries } =
    await import("../src/lib/writing/personal-vocabulary");
  const words = await frenchWritingCandidates("som");
  assert.equal(
    rankWritingSuggestions("Il faut que je parte. Nous som", "", words)[0].text,
    "sommes",
  );
  const raw = personalVocabularyEntries([
    {
      id: "plain",
      french: "le technopartage",
      partOfSpeech: null,
      detailsJson: "{broken",
      favorite: false,
      status: "mastered",
    },
  ]);
  assert.ok(
    rankWritingSuggestions("le technop", "", [], raw).some(
      (item) => item.text === "technopartage" && item.kind === "saved",
    ),
  );
  const { writingTopics } =
    await import("../src/lib/writing/suggestion-context");
  assert.ok(writingTopics("studies").includes("education"));
});
