import test from "node:test";
import assert from "node:assert/strict";
import { quizQuestionParts, quizQuestionLines } from "../src/lib/quiz-question-text";

test("an instruction colon starts the example on a new line without splitting quoted punctuation", () => {
  assert.deepEqual(quizQuestionLines("Complétez la phrase : « Pensez à ____ votre place. »"), ["Complétez la phrase :", "« Pensez à ____ votre place. »"]);
  assert.deepEqual(quizQuestionLines("Complétez : Pensez à ____ votre place."), ["Complétez :", "Pensez à ____ votre place."]);
  const inline = "Dans « Il dit : bonjour », quel est le verbe ?";
  assert.deepEqual(quizQuestionLines(inline), [inline]);
});

test("quiz quotes become emphasis without losing sentence punctuation or spacing", () => {
  const parts = quizQuestionParts("Dans « Il faut réserver une place », quelle est la fonction de « réserver » ?");
  assert.equal(parts.map((part) => part.text).join(""), "Dans Il faut réserver une place, quelle est la fonction de réserver ?");
  assert.deepEqual(parts.filter((part) => part.emphasis).map((part) => part.text), ["Il faut réserver une place", "réserver"]);
});
test("question formatting preserves blanks, apostrophes and unquoted text", () => {
  assert.deepEqual(quizQuestionParts("Complétez : «\u00a0Pensez à ____ votre place.\u00a0»"), [{ text: "Complétez : ", emphasis: false }, { text: "Pensez à ____ votre place.", emphasis: true }]);
  const plain = "Qu’est-ce qu’un billet ?";
  assert.deepEqual(quizQuestionParts(plain), [{ text: plain, emphasis: false }]);
});
