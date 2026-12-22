// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { hiddenWords, readCopy, restOfCopy, tokensOf } from "../src/lib/writing/copy-practice";

const TEXT = "Bonjour Alban,\n\nLe mois dernier, j’ai fait une randonnée. Pourriez-vous me conseiller une sortie adaptée à mon niveau ?";
const rest = (typed: string, live = true) => restOfCopy(TEXT, readCopy(TEXT, typed, live), typed, new Set()).map((part) => part.text).join("");
const mistakes = (typed: string) => readCopy(TEXT, typed, true).mistakes;

test("the model goes on from the letter being typed", () => {
  assert.equal(rest(""), TEXT);
  assert.ok(rest("Bon").startsWith("jour Alban,"));
  assert.ok(rest("Bonjour").startsWith(" Alban"));
  assert.ok(rest("Bonjour ").startsWith("Alban"));
  assert.ok(rest("Bonjour Alban,\n\n").startsWith("Le mois"));
  assert.ok(rest("Bonjour Alban, Le mois dernier, j'").startsWith("ai fait"));
});
test("typing habits are not mistakes: straight apostrophe, no space before a question mark, one line break", () => {
  const done = readCopy(TEXT, TEXT.replace(/’/gu, "'").replace(" ?", "?").replace("\n\n", "\n"), true);
  assert.deepEqual([done.done, done.mistakes], [true, []]);
  assert.equal(readCopy(TEXT, TEXT.replace(" ?", ""), true).done, true);
});
test("a wrong, forgotten or added word is named, and the rest still follows", () => {
  assert.deepEqual(mistakes("Bonjour Alban, Le mois dernier, j'ai fait une randonnee."), [{ typed: "randonnee", wanted: "randonnée" }]);
  assert.deepEqual(mistakes("Bonjour Alban, Le dernier, j'ai fait une "), [{ typed: "", wanted: "mois" }]);
  assert.deepEqual(mistakes("Bonjour cher Alban, Le mois "), [{ typed: "cher", wanted: "" }]);
  assert.ok(rest("Bonjour Alban, Le dernier, j'ai fait une ").startsWith("randonnée"));
});
test("a wrong letter shows at once over the model, and only after the word when words are hidden", () => {
  assert.equal(readCopy(TEXT, "Bonjour Alban, Le moz", true).mistakes.length, 1);
  assert.equal(readCopy(TEXT, "Bonjour Alban, Le moz", false).mistakes.length, 0);
  assert.equal(readCopy(TEXT, "Bonjour Alban, Le moz ", false).mistakes.length, 1);
  assert.equal(readCopy(TEXT, "Bonjour Alban, Le moz", false).next, readCopy(TEXT, "Bonjour Alban, Le ", false).next);
});
test("names and sentence openings are never hidden; memory keeps nothing else", () => {
  const words = tokensOf(TEXT);
  const left = (mode: "gaps" | "memory") => words.filter((token, index) => token.word && !hiddenWords(TEXT, mode).has(index)).map((token) => token.text);
  assert.deepEqual(left("memory"), ["Bonjour", "Alban", "Le", "Pourriez", "vous"]);
  assert.ok(hiddenWords(TEXT, "gaps").size >= 4 && hiddenWords(TEXT, "gaps").size < hiddenWords(TEXT, "memory").size / 2);
  assert.equal(hiddenWords(TEXT, "full").size, 0);
  // « week-end » hides whole.
  assert.deepEqual([...hiddenWords("Je pars le week-end.", "gaps")], [1]);
  assert.deepEqual([...hiddenWords("Il aime le week-end, dit-il.", "memory")], [1, 2, 3, 5, 7, 9]);
});
