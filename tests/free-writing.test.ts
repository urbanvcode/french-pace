// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  freeWritingPrompt,
  validateFreeWriting,
} from "../src/lib/writing/free-writing";
const text = "Je suis aller au marché.";
const result = {
  estimatedCefr: "A2",
  estimatedNclc: 4,
  scoreGrammar: 65,
  scoreVocabulary: 75,
  scoreCoherence: 80,
  taskAchievement: "Le message est clair.",
  summary: "Le sens est clair, revoyez le participe passé.",
  connectorAudit: "Aucun connecteur nécessaire.",
  nextSteps: ["Accordez le participe avec être."],
  rewrite: "Je suis allé au marché.",
  levelEvidence: "Cette phrase courte ne permet qu’une estimation provisoire.",
  corrections: [
    {
      original: "suis aller",
      corrected: "suis allé",
      explanation: "Être demande ici le participe passé.",
      kind: "error",
    },
  ],
};
test("free writing accepts a short sample and distinguishes optional suggestions", () => {
  assert.equal(validateFreeWriting(result, text).corrections[0].kind, "error");
  assert.equal(
    validateFreeWriting(
      {
        ...result,
        corrections: [{ ...result.corrections[0], kind: "suggestion" }],
      },
      text,
    ).corrections[0].kind,
    "suggestion",
  );
});
test("free writing rejects invented correction quotes, invalid scores and missing level evidence", () => {
  assert.throws(
    () =>
      validateFreeWriting(
        {
          ...result,
          corrections: [{ ...result.corrections[0], original: "inventé" }],
        },
        text,
      ),
    /absent/,
  );
  assert.throws(() =>
    validateFreeWriting({ ...result, scoreGrammar: 101 }, text),
  );
  assert.throws(() =>
    validateFreeWriting({ ...result, levelEvidence: "" }, text),
  );
});
test("free writing prompt assesses the text without imposing an exam assignment", () => {
  const prompt = freeWritingPrompt(text);
  assert.ok(prompt.includes("sans sujet imposé"));
  assert.ok(prompt.includes("Ne pénalisez pas"));
  assert.ok(prompt.includes("extrait exact contigu"));
  assert.ok(prompt.includes(JSON.stringify(text)));
});
