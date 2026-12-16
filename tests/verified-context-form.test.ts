// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { verifiedContextForm, contextHelpSchema } from "../src/lib/word-context-result";

const lexical = { form: "élevé", canonical: "élever", partOfSpeech: "verbe", label: "participe passé · masculin singulier", kind: "inflection" as const };
const help = { construction: "plus élevé", role: "Adjectif qualificatif élevé, au masculin singulier", meaning: "higher", explanation: "Le loyer est plus élevé." };

test("saved adjective verification replaces verb analysis without mutating it", () => {
  const result = verifiedContextForm(lexical, help, "élevé");
  assert.equal(result?.partOfSpeech, "adjectif");
  assert.equal(result?.canonical, "élevé");
  assert.equal(result?.label, "masculin singulier");
  assert.equal(lexical.partOfSpeech, "verbe");
});

test("structured verification takes precedence and survives schema parsing", () => {
  const checked = contextHelpSchema.parse({ ...help, grammar: { partOfSpeech: "adjectif", canonical: "élevé", label: "masculin singulier" } });
  assert.equal(verifiedContextForm(lexical, checked, "élevé")?.partOfSpeech, "adjectif");
  assert.equal(verifiedContextForm(null, checked, "élevé")?.partOfSpeech, "adjectif");
});

test("missing or inconclusive verification preserves lexical analysis", () => {
  assert.equal(verifiedContextForm(lexical, null, "élevé"), lexical);
  assert.equal(verifiedContextForm(lexical, { ...help, role: "Participe passé employé avec un auxiliaire" }, "élevé"), lexical);
});
