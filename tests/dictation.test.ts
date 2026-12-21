// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { markDictation, nextWord, soundKey } from "../src/lib/dictation";

const show = (said: string, typed: string) =>
  markDictation(said, typed).marks.map((mark) => (mark.kind === "same" ? mark.text : `[${mark.kind[0]}:${mark.typed}>${mark.text}]`)).join("");

test("words that sound the same share a key, others don't", () => {
  for (const [a, b] of [["a", "à"], ["ses", "ces"], ["ces", "c'est"], ["terminé", "terminer"], ["regardait", "regardaient"], ["regarde", "regardent"], ["signé", "signer"], ["encore", "encor"]])
    assert.equal(soundKey(a), soundKey(b), `${a} / ${b}`);
  for (const [a, b] of [["dessus", "dessous"], ["poisson", "poison"], ["mars", "mois"], ["rien", "bien"], ["vent", "vend"]].slice(0, 4))
    assert.notEqual(soundKey(a), soundKey(b), `${a} / ${b}`);
});

test("capitals and punctuation can't be heard, so they never count", () => {
  const result = markDictation("En réalité, elle n’avait encore rien signé.", "en réalité elle n'avait encore rien signé");
  assert.deepEqual([result.words, result.heard, result.spelling, result.missed], [7, 7, 0, 0]);
  assert.equal(result.marks.map((mark) => mark.text).join(""), "En réalité, elle n’avait encore rien signé.");
});

test("a misspelt word was heard; another word, or none, was not", () => {
  const said = "Elle voulait d’abord terminer une formation en menuiserie.";
  assert.equal(show(said, "Elle voulait d'abord terminé une formation en menuisrie"), "Elle voulait d’abord [s:terminé>terminer] une formation en [s:menuisrie>menuiserie].");
  assert.equal(show(said, "Elle voulait terminer une information en menuiserie"), "Elle voulait [m:>d’abord] terminer une [m:information>formation] en menuiserie.");
  assert.equal(show("Jusqu’en mars.", "jusque en mars"), "[s:jusque en>Jusqu’en] mars.");
  assert.equal(show("Elle a accepté.", "Elle a très accepté"), "Elle a[e:très>] accepté.");
  const empty = markDictation(said, "");
  assert.equal(empty.heard, 0);
  assert.equal(empty.missed, empty.words);
});

test("the hint is the next word said", () => {
  assert.equal(nextWord("Elle a accepté, mais seulement jusqu’en mars.", "elle a"), "accepté");
  assert.equal(nextWord("Elle a.", "elle a"), "");
});
