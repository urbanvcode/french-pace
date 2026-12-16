// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { correctionPrompt, conjugationPrompt, splitPracticePrompt, repairTypedGap, noOpCorrectionAnswer, scrambleSentenceTiles } from "../src/lib/practice-presentation";
import type { PracticeQuestion } from "../src/lib/grammar";

const question: PracticeQuestion = {
  id: "q1", questionType: "sentence_correction", responseType: "text",
  question: "Corrigez l’erreur dans la phrase : Il faut que vous allez au bureau demain.",
  expectedAnswer: "Il faut que vous alliez au bureau demain.",
  explanation: "Après il faut que, utilisez le subjonctif présent.",
  options: [], correctIndex: 0,
};

test("typed pronoun gaps render as blanks and recover the saved conjugated verb", () => {
  const result = repairTypedGap({ ...question, question: "Complétez avec le pronom sujet approprié : Je veux que {{b1}} (partir) maintenant.", expectedAnswer: "tu", correctedSentence: "Je veux que tu partes maintenant." });
  assert.equal(result.question, "Complétez avec le pronom sujet approprié : Je veux que ____ partes maintenant.");
  assert.equal(result.expectedAnswer, "tu");
});

test("multi-gap listening templates keep their markers", () => {
  const q = { ...question, responseType: "listening_gaps" as const, question: "Écoutez {{b1}} et {{b2}}" };
  assert.equal(repairTypedGap(q).question, q.question);
});

test("removes whole sentence quotation marks without removing French apostrophes", () => {
  assert.equal(splitPracticePrompt("Corrigez : 'Il faut qu’il parte.'").sentence, "Il faut qu’il parte.");
  assert.equal(splitPracticePrompt("Corrigez : « Il faut qu'il parte. »").sentence, "Il faut qu'il parte.");
  assert.equal(splitPracticePrompt("Corrigez : Il faut qu’il parte.").sentence, "Il faut qu’il parte.");
});

test("conjugation layout separates instruction and identifies the source verb", () => {
  const prompt = conjugationPrompt("Accordez le verbe entre parenthèses : Il faut que les enfants (apprendre) leurs leçons.");
  assert.equal(prompt.instruction, "Accordez le verbe entre parenthèses");
  assert.equal(prompt.sentence, "Il faut que les enfants (apprendre) leurs leçons.");
  assert.equal(prompt.verb, "apprendre");
  assert.equal(conjugationPrompt("Transformez cette phrase : Il apprend.").verb, undefined);
});

test("saved corrections identify the wrong verb and name the required tense", () => {
  const prompt = correctionPrompt(question);
  assert.equal(prompt.errorSpan, "allez");
  assert.match(prompt.question, /subjonctif présent/);
  assert.match(prompt.question, /phrase complète/);
  assert.ok(!prompt.question.includes("alliez"));
});

test("no-op correction questions accept the highlighted form for existing attempts", () => {
  assert.equal(noOpCorrectionAnswer({
    ...question,
    practiceFormat: "repair",
    question: "Corrigez la forme : Il faut que le jardinier arrose les fleurs avant la pluie.",
    expectedAnswer: "Il faut que le jardinier arrose les fleurs avant la pluie.",
    correctedSentence: "Il faut que le jardinier arrose les fleurs avant la pluie.",
    errorSpan: "arrose",
  }), "arrose");
  assert.equal(noOpCorrectionAnswer({
    ...question,
    practiceFormat: "repair",
    question: "Corrigez la forme : Je veux qu’il vient.",
    expectedAnswer: "Je veux qu’il vienne.",
    correctedSentence: "Je veux qu’il vienne.",
    errorSpan: "vient",
  }), undefined);
});

test("sentence tiles are shuffled and never start in the answer order", () => {
  const tokens = ["Je", "veux", "que", "vous", "parliez", "plus", "lentement", "."];
  const scrambled = scrambleSentenceTiles({
    ...question,
    responseType: "tiles",
    expectedAnswer: "Je veux que vous parliez plus lentement.",
    tokens,
  }, () => 0);
  assert.notEqual(scrambled.tokens?.join(" "), tokens.join(" "));
  assert.notEqual(
    scrambled.tokens?.join(" ").replace(/[.!?,;:]/g, "").toLocaleLowerCase("fr"),
    "je veux que vous parliez plus lentement",
  );
  assert.deepEqual([...scrambled.tokens!].sort(), [...tokens].sort());
});

test("unrelated question formats retain their instructions", () => {
  const q = { ...question, questionType: "transformation", question: "Transformez la phrase : Vous allez au bureau." };
  assert.equal(correctionPrompt(q).question, q.question);
});
