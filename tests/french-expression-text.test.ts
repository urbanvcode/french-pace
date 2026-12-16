// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanLexicalText,
  tokenizeExpressionText,
  createExpressionTokenizer,
  isFrenchLookupToken,
} from "../src/lib/french-expression-text";
import { lexicalMatches } from "../src/lib/lexical-match";

test("copied formatting is removed while French accents and whole expressions remain", () => {
  assert.equal(cleanLexicalText("**Grâce à** &#x20;"), "Grâce à");
  assert.equal(cleanLexicalText("  À\u00a0cause de  "), "À cause de");
  assert.equal(cleanLexicalText("`d’ailleurs`"), "d'ailleurs");
  assert.equal(
    lexicalMatches("**Grâce à** &#x20;", [
      { french: "grâce", partOfSpeech: "nom" },
      { french: "grâce à", partOfSpeech: "locution" },
    ])[0]?.french,
    "grâce à",
  );
});

test("avoir beau stays together for vocabulary lookup", () => {
  const text = "On peut avoir beau essayer, cela ne suffit pas.";
  const tokens = tokenizeExpressionText(text);
  assert.ok(tokens.includes("avoir beau"));
  assert.equal(tokens.join(""), text);
});

test("tel que and its agreement forms stay together for vocabulary lookup", () => {
  for (const phrase of ["tel que", "telle que", "tels que", "telles que"]) {
    const text = `Un exemple ${phrase} dans la phrase.`;
    const tokens = tokenizeExpressionText(text);
    assert.ok(tokens.includes(phrase));
    assert.equal(tokens.join(""), text);
  }
  assert.ok(tokenizeExpressionText("Tels\u00a0que ceux-ci.").includes("Tels\u00a0que"));
  assert.equal(tokenizeExpressionText("tel quelquefois").includes("tel que"), false);
});

test("useful short grammar words are lookup tokens, numbers and punctuation are not", () => {
  for (const word of ["donc", "mais", "car", "plus", "à", "Grâce à"])
    assert.ok(isFrenchLookupToken(word));
  for (const word of ["42", "!", ""])
    assert.equal(isFrenchLookupToken(word), false);
});

test("reused phrase tokenizer preserves spacing and does not consume constituent words", () => {
  const tokenize = createExpressionTokenizer([
    "grâce à",
    "à cause de",
    "d'ailleurs",
  ]);
  for (let i = 0; i < 2; i++) {
    const text =
      "Grâce\u00a0à vous, la grâce demeure. À cause de cela, une cause. D’ailleurs !";
    const tokens = tokenize(text);
    assert.equal(tokens.join(""), text);
    assert.ok(tokens.includes("Grâce\u00a0à"));
    assert.ok(tokens.includes("À cause de"));
    assert.ok(tokens.includes("D’ailleurs"));
    assert.ok(tokens.includes("grâce"));
    assert.ok(tokens.includes("cause"));
  }
});

test("hover tokens recognize whole expressions, prefer longer phrases and retain source text", () => {
  for (const text of [
    "Grâce à lui, je réussis.",
    "À cause de cela, si bien que nous partons.",
    "Grâce à vous !",
  ]) {
    const tokens = tokenizeExpressionText(text);
    assert.equal(tokens.join(""), text);
    // Matching preserves accents and source spelling, including decomposed input.
    if (text.startsWith("Grâce")) assert.equal(tokens[0], "Grâce à");
    if (text.startsWith("Grâce")) assert.equal(tokens[0], "Grâce à");
  }
  assert.deepEqual(tokenizeExpressionText("à merveille !", ["à merveille"]), [
    "à merveille",
    " !",
  ]);
  assert.equal(
    tokenizeExpressionText("prendre en compte", [
      "prendre en",
      "prendre en compte",
    ])[0],
    "prendre en compte",
  );
  assert.equal(
    tokenizeExpressionText("grâce ailleurs").includes("grâce à"),
    false,
  );
  assert.equal(
    tokenizeExpressionText("parce que", ["parce que"])[0],
    "parce que",
  );
});
