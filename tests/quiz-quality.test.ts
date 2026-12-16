// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { validateQuizQuality } from "../src/lib/quiz-quality";
import { getFrenchInflections } from "../src/lib/french-morphology";
import { generateValidatedJson } from "../src/lib/ai/validated-json";

const weak = { id: "q5", question: "Laquelle de ces phrases emploie « découvrir » dans un contexte de loisirs ?", responseType: "choice", options: ["Nous découvrons un petit musée près du canal.", "Elle réserve deux billets pour le bus.", "Il a un billet dans sa poche.", "La visite est ouverte depuis mardi."], correctIndex: 0 };
const forms = async (word: string) => (await getFrenchInflections(word, "verbe")).map((entry) => entry.form);
test("rejects the saved word-spotting question using verified verb inflections", async () => {
  await assert.rejects(validateQuizQuality([weak], ["découvrir"], forms), /seule contenant le mot cible/);
});
test("accepts comparable options and does not treat definitions or gaps as sentence-use tasks", async () => {
  await validateQuizQuality([{ ...weak, options: ["Nous découvrons un musée.", "Elle découvre une erreur sur sa facture.", "Il découvre un problème de plomberie.", "On découvre une panne de moteur."] }], ["découvrir"], forms);
  await validateQuizQuality([{ ...weak, question: "Quel contexte convient au mot billet ?" }, { ...weak, id: "q6", question: "Complétez : Pensez à ___ votre place." }]);
});
test("rejects duplicate stems and punctuation-only option differences", async () => {
  await assert.rejects(validateQuizQuality([weak, { ...weak, id: "q6" }]), /énoncé répété/);
  await assert.rejects(validateQuizQuality([{ ...weak, options: ["Un billet", "un billet!", "Une visite", "Un programme"] }]), /options équivalentes/);
});
test("rejects multi-word presence shortcuts", async () => {
  await assert.rejects(validateQuizQuality([{ ...weak, question: "Quelle phrase défend une fontaine ? Elle doit inclure « réduire » et « durable ».", options: ["Une fontaine est durable et peut réduire les bouteilles.", "Nous voulons réduire les coûts.", "Une fontaine est durable.", "Nous comparons les coûts."] }], [], forms), /seule la bonne option contient tous/);
});
test("async pedagogical rejection repairs the generated quiz instead of bypassing retries", async () => {
  const prompts: string[] = [];
  const repaired = { ...weak, options: ["Nous découvrons un musée.", "Elle découvre une erreur sur sa facture.", "Il découvre un problème de plomberie.", "On découvre une panne de moteur."] };
  const result = await generateValidatedJson("Quiz", async (prompt) => { prompts.push(prompt); return JSON.stringify(prompts.length === 1 ? weak : repaired); }, async (value) => {
    const question = value as typeof weak;
    await validateQuizQuality([question], ["découvrir"], forms);
    return question;
  });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /seule contenant le mot cible/);
  assert.deepEqual(result.options, repaired.options);
});
