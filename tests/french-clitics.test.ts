// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  cliticNote,
  resolveNousVous,
  splitFrenchClitics,
} from "../src/lib/french-clitics";
import { frenchNumberWords, frenchQuantity } from "../src/lib/french-quantities";

test("inverted subjects split from the verb, with the euphonic t noted", () => {
  assert.deepEqual(splitFrenchClitics("pense-t-elle"), {
    verb: "pense",
    pronouns: ["elle"],
    kind: "inversion",
    euphonicT: true,
  });
  assert.equal(splitFrenchClitics("dit-il")?.verb, "dit");
  assert.equal(splitFrenchClitics("a-t-on")?.euphonicT, true);
  const note = cliticNote(
    splitFrenchClitics("pense-t-elle")!,
    "pense-t-elle",
    "penser",
    "Pourquoi Nadia pense-t-elle que les jours varient ?",
  );
  assert.match(note, /« Elle pense », sous forme de question/);
  assert.match(note, /prononciation/);
  assert.match(
    cliticNote(splitFrenchClitics("dit-elle")!, "dit-elle", "dire", "« Je reviens », dit-elle."),
    /paroles rapportées/,
  );
});

test("imperative pronouns split, and nous/vous follow the sentence", () => {
  assert.deepEqual(splitFrenchClitics("dis-le-lui")?.pronouns, ["le", "lui"]);
  assert.deepEqual(splitFrenchClitics("va-t’en")?.pronouns, ["t'en"]);
  assert.equal(splitFrenchClitics("allez-y")?.kind, "imperative");
  const vous = splitFrenchClitics("pouvez-vous")!;
  assert.equal(resolveNousVous(vous, "pouvez-vous", "Pouvez-vous m’aider ?").kind, "inversion");
  const nous = splitFrenchClitics("donnez-nous")!;
  assert.equal(resolveNousVous(nous, "donnez-nous", "Donnez-nous votre avis.").kind, "imperative");
});

test("question markers get their own plain explanation", () => {
  assert.match(cliticNote(splitFrenchClitics("est-ce")!, "est-ce", "être", ""), /Est-ce que tu viens/);
  assert.match(cliticNote(splitFrenchClitics("Qu’est-ce")!, "Qu’est-ce", "être", ""), /Qu'est-ce que/);
  assert.match(cliticNote(splitFrenchClitics("n'est-ce")!, "n'est-ce", "être", ""), /confirmation/);
});

test("forms without attached pronouns are left alone", () => {
  for (const form of ["grand-mère", "Jean-Paul", "porte-monnaie", "là-bas"])
    assert.equal(splitFrenchClitics(form), null, form);
});

test("hyphenated number words give their value", () => {
  assert.equal(frenchNumberWords("vingt-trois"), 23);
  assert.equal(frenchNumberWords("trente-et-un"), 31);
  assert.equal(frenchNumberWords("soixante-dix"), 70);
  assert.equal(frenchNumberWords("quatre-vingt-dix-sept"), 97);
  assert.equal(frenchNumberWords("deux-cent-quatre-vingts"), 280);
  assert.equal(frenchNumberWords("vingt"), null);
  assert.equal(frenchNumberWords("grand-mère"), null);
  assert.deepEqual(frenchQuantity("vingt-trois"), {
    text: "vingt-trois",
    spoken: "23",
    label: "Nombre écrit en lettres",
  });
});
