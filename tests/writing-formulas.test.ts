import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assistResultSchema,
  validateAssistResult,
  assistCopyText,
  formulaInstruction,
} from "../src/lib/writing/assistance";

const old = {
  title: "Un exemple",
  content: "Un exemple déjà enregistré reste disponible.",
};
const cards = {
  ...old,
  formulas: [
    {
      label: "Demander",
      template: "Je vous écris pour [objectif].",
      usage: "Message professionnel.",
      example: "Je vous écris pour demander un rendez-vous.",
      caution: "Adapter au destinataire.",
    },
  ],
  structures: [
    {
      title: "Une demande claire",
      mnemonic: "Contexte → demande",
      steps: ["Présenter le contexte.", "Exprimer la demande."],
    },
  ],
};
test("legacy saved aids remain readable and incomplete formula aids cannot be saved", () => {
  assert.deepEqual(assistResultSchema.parse(old).formulas, []);
  assert.throws(() => validateAssistResult("formulas", old), /incomplète/);
  assert.throws(
    () => validateAssistResult("formulas", { ...cards, structures: [] }),
    /incomplète/,
  );
  assert.throws(() =>
    validateAssistResult("formulas", {
      ...cards,
      formulas: [{ ...cards.formulas[0], template: "  " }],
    }),
  );
  assert.equal(validateAssistResult("formulas", cards).formulas.length, 1);
});
test("copying formulas includes reusable patterns, conditions and structure recipes", () => {
  const text = assistCopyText(validateAssistResult("formulas", cards));
  for (const value of [
    "[objectif]",
    "Message professionnel.",
    "Adapter au destinataire.",
    "Contexte → demande",
    "1. Présenter le contexte.",
  ])
    assert.ok(text.includes(value));
  assert.equal(assistCopyText(assistResultSchema.parse(old)), old.content);
});
test("generation guidance adapts to genre and avoids universal greeting requirements", () => {
  for (const rule of [
    "registre",
    "récit, opinion, synthèse ou article",
    "sans salutations artificielles",
    "universellement obligatoire",
    "exigences explicites",
    "N'invente pas d'exigences officielles",
  ])
    assert.ok(formulaInstruction.includes(rule));
});
