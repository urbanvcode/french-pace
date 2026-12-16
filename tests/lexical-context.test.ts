// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { contextualPartOfSpeech } from "../src/lib/lexical-context";

test("compound tenses select participles across auxiliaries, negation and adverbs", async () => {
  for (const sentence of [
    "Les locataires n’avaient pas encore rendu les badges.",
    "Les locataires ont rendu les badges.",
    "Ils n’auraient jamais vraiment rendu les badges.",
    "Ils auront déjà rendu les badges.",
    "Il faut qu’ils aient rendu les badges.",
    "Après avoir rendu les badges, ils partent.",
    "Les badges ont été rendus.",
  ]) {
    const word = sentence.includes("rendus") ? "rendus" : "rendu";
    assert.equal(
      await contextualPartOfSpeech(word, sentence),
      "verbe",
      sentence,
    );
  }
  for (const sentence of [
    "Il a un rendu précis.",
    "Il avait déjà un beau rendu.",
    "Le rendu est précis.",
  ])
    assert.equal(
      await contextualPartOfSpeech("rendu", sentence),
      "nom",
      sentence,
    );
  assert.equal(
    await contextualPartOfSpeech("rendu", "Ils avaient terminé. Rendu."),
    undefined,
  );
  assert.equal(
    await contextualPartOfSpeech(
      "rendu",
      "Le rendu plaît, ils ont rendu les badges.",
    ),
    undefined,
  );
});

test("local determiners and adjective phrases select nouns", async () => {
  for (const sentence of [
    "Pour éviter des dépenses trop importantes, Marc propose de partager la salle.",
    "Les dépenses augmentent.",
    "Il regarde les dépenses.",
    "Nous limitons nos dépenses.",
    "De grandes dépenses sont prévues.",
    "Les grandes dépenses sont rares.",
  ])
    assert.equal(
      await contextualPartOfSpeech("dépenses", sentence),
      "nom",
      sentence,
    );
  assert.equal(
    await contextualPartOfSpeech("dîner", "Le dîner est prêt."),
    "nom",
  );
});

test("subject and object pronouns select verbs instead of noun homographs", async () => {
  for (const sentence of [
    "Tu dépenses trop.",
    "Tu les dépenses rapidement.",
    "Tu ne les dépenses pas.",
    "Tu en dépenses beaucoup.",
  ])
    assert.equal(
      await contextualPartOfSpeech("dépenses", sentence),
      "verbe",
      sentence,
    );
  assert.equal(
    await contextualPartOfSpeech("ajoute", "Elle ajoute une idée."),
    "verbe",
  );
  assert.equal(
    await contextualPartOfSpeech("aie", "Il faut que j’aie le temps."),
    "verbe",
  );
});

test("uncertain and conflicting occurrences keep the meaning choice", async () => {
  for (const sentence of [
    "Dépenses",
    "À propos : dépenses.",
    "Les dépenses que tu dépenses.",
    "Tu dépenses. Dépenses.",
  ])
    assert.equal(
      await contextualPartOfSpeech("dépenses", sentence),
      undefined,
      sentence,
    );
  assert.equal(
    await contextualPartOfSpeech("dîner", "Avant de dîner."),
    undefined,
  );
});
