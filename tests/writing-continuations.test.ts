// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { personalWritingContinuations } from "../src/lib/server/writing-continuations";
import { frenchWritingCandidates } from "../src/lib/french-morphology";
import type { PersonalWritingVocabulary } from "../src/lib/writing/personal-vocabulary";
const personal: PersonalWritingVocabulary[] = [
  { text: "transmettre", sourceId: "verb", partOfSpeech: "verbe" },
  {
    text: "transmettre un dossier",
    sourceId: "verb",
    partOfSpeech: "locution",
  },
];
test("saved collocations follow subjunctive, indicative and infinitive frames", async () => {
  for (const [before, prefix, expected] of [
    ["Il faut que nous transmett", "transmett", "transmettions un dossier"],
    ["Nous transmett", "transmett", "transmettons un dossier"],
    ["Nous pouvons transmett", "transmett", "transmettre un dossier"],
    ["J’ai besoin de transmett", "transmett", "transmettre un dossier"],
  ]) {
    const items = await personalWritingContinuations(
      before,
      "",
      personal,
      await frenchWritingCandidates(prefix),
      [],
    );
    const item = items.find((item) => item.text === expected);
    assert.ok(item, `${before}: ${items.map((item) => item.text).join(" | ")}`);
    assert.equal(item.kind, "saved");
    assert.ok(item.hint && !/[«»<>]/.test(item.hint));
    assert.equal(item.deleteBefore, prefix.length);
  }
});
test("clear frames also provide useful constructions without personal cards", async () => {
  const known = await personalWritingContinuations(
    "Nous pouvons pren",
    "",
    [],
    await frenchWritingCandidates("pren"),
    [],
  );
  assert.ok(
    known.some(
      (item) => item.text === "prendre une décision" && item.kind === "phrase",
    ),
  );
});
test("saved nouns can be reused through explicit or curated collocations", async () => {
  const items = await personalWritingContinuations(
    "Nous pouvons pré",
    "",
    [{ text: "la biodiversité", sourceId: "noun", partOfSpeech: "nom" }],
    await frenchWritingCandidates("pré"),
    [],
  );
  assert.ok(
    items.some(
      (item) =>
        item.text === "préserver la biodiversité" && item.kind === "saved",
    ),
  );
});
test("unattested and reflexive heads are not mechanically conjugated; completed sentences are not checked", async () => {
  const unknown = [
    { text: "inventoverber un dossier", partOfSpeech: "locution" },
  ];
  const items = await personalWritingContinuations(
    "Nous invento",
    "",
    unknown,
    [],
    [],
  );
  assert.equal(items.length, 0);
  assert.equal(
    (
      await personalWritingContinuations(
        "Ce texte est terminé.",
        "",
        personal,
        [],
        [],
      )
    ).length,
    0,
  );
  const reflexive = await personalWritingContinuations(
    "Nous s’oc",
    "",
    [{ text: "s’occuper du quartier", partOfSpeech: "locution" }],
    [],
    [],
  );
  assert.equal(reflexive.length, 0);
});
test("midword continuations replace only the current token and preserve capitalisation", async () => {
  const items = await personalWritingContinuations(
    "Nous TRANSMETT",
    "ons déjà.",
    personal,
    await frenchWritingCandidates("TRANSMETT"),
    [],
  );
  const item = items.find((item) => item.text === "TRANSMETTONS UN DOSSIER");
  assert.ok(item);
  assert.equal(item.deleteAfter, 3);
});

test("explicitly selected continuations include required je elision", async () => {
  const before = "Il faut que je acq";
  const items = await personalWritingContinuations(
    before,
    "",
    [],
    await frenchWritingCandidates("acq"),
    [],
  );
  const item = items.find(
    (item) => item.text === "j’acquière de nouvelles connaissances",
  );
  assert.ok(item, JSON.stringify(items));
  assert.equal(
    before.slice(0, before.length - item.deleteBefore) + item.text,
    "Il faut que j’acquière de nouvelles connaissances",
  );
});

test("an unfinished subject does not invent arbitrary personal scenarios", async () => {
  const items = await personalWritingContinuations(
    "Hier, une association a organisé une fête. Nous y ",
    "",
    [{ text: "accueillir des réfugiés", partOfSpeech: "locution" }],
    [],
    [],
  );
  assert.equal(items.length, 0);
});

test("activity tense guides verified continuations but local frames take precedence", async () => {
  for (const [before, target, expected] of [
    ["Nous transmett", "imparfait", "transmettions un dossier"],
    ["Nous transmett", "futur simple", "transmettrons un dossier"],
    ["Nous transmett", "conditionnel présent", "transmettrions un dossier"],
    ["Demain, nous transmett", "imparfait", "transmettrons un dossier"],
    ["Maintenant, nous transmett", "futur simple", "transmettons un dossier"],
    ["Il faut que nous transmett", "futur simple", "transmettions un dossier"],
    ["Nous pouvons transmett", "imparfait", "transmettre un dossier"],
    ["Nous transmett", "imparfait et passé composé", "transmettons un dossier"],
  ]) {
    const items = await personalWritingContinuations(
      before,
      "",
      personal,
      await frenchWritingCandidates("transmett"),
      [],
      { instructions: `Utilisez le ${target}.` },
    );
    assert.ok(
      items.some((item) => item.text === expected),
      `${before} / ${target}: ${items.map((item) => item.text).join(" | ")}`,
    );
  }
});

test("explicit activity phrases are completed using attested local verb forms", async () => {
  const items = await personalWritingContinuations(
    "Nous organis",
    "",
    [],
    await frenchWritingCandidates("organis"),
    [],
    {
      focusItems: ["organiser une exposition"],
      instructions: "Employez le futur simple.",
    },
  );
  assert.ok(items.some((item) => item.text === "organiserons une exposition"));
});
