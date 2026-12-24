// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { EXPLAIN_MODES, explainInputSchema, explainPrompt } from "../src/lib/quiz/explain-answer";

const asked = { text: "Aucune pénalité ne sera appliquée.", question: "Que se passe-t-il ?", options: ["Rien.", "Une amende.", "Un appel."], chosen: 1, correct: 0, mode: "detail" as const };
test("a detailed explanation sends its own text, the question, the options and the two answers, and nothing else", () => {
  assert.equal(explainInputSchema.safeParse(asked).success, true);
  assert.equal(explainInputSchema.safeParse({ ...asked, texts: ["un autre"] }).success, false);
  assert.equal(explainInputSchema.safeParse({ ...asked, chosen: 5 }).success, false);
  for (const mode of EXPLAIN_MODES) {
    const prompt = explainPrompt({ ...asked, mode });
    for (const part of [asked.text, asked.question, ...asked.options]) assert.ok(prompt.includes(part));
    assert.match(prompt, /exactement 3 notes/u);
  }
  assert.match(explainPrompt({ ...asked, mode: "english" }), /natural ENGLISH/u);
  assert.match(explainPrompt({ ...asked, chosen: null }), /n’a pas répondu/u);
});
