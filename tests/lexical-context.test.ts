import test from "node:test";
import assert from "node:assert/strict";
import { contextualPartOfSpeech } from "../src/lib/lexical-context";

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
