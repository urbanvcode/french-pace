// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readingParagraphs } from "../src/lib/reading-paragraphs";

test("story breaks keep closing guillemets with the quoted sentence", () => {
  const text = "Léo hésite. Samira dit : « Tu paieras moins. » Elle ajoute : « Tu auras du calme. » Léo répond : « Je choisirais le studio. » Puis il précise son budget.";
  assert.deepEqual(readingParagraphs(text), [
    "Léo hésite. Samira dit : « Tu paieras moins. »",
    "Elle ajoute : « Tu auras du calme. » Léo répond : « Je choisirais le studio. »",
    "Puis il précise son budget.",
  ]);
});

test("multi-sentence and double-angle quotations stay complete", () => {
  for (const [open, close] of [["«", "»"], ["<<", ">>"]]) {
    const quote = `${open} Première phrase. Deuxième phrase ! Troisième phrase ? ${close}`;
    assert.deepEqual(readingParagraphs(`Introduction. Elle dit : ${quote} La suite.`), [
      `Introduction. Elle dit : ${quote}`, "La suite.",
    ]);
  }
});

test("authored paragraphs, unpunctuated endings and units are preserved", () => {
  assert.deepEqual(readingParagraphs("À 8 h. Il arrive. Fin"), ["À 8 h. Il arrive.", "Fin"]);
  assert.deepEqual(readingParagraphs("Un paragraphe.\n\nUn autre."), ["Un paragraphe.", "Un autre."]);
});
