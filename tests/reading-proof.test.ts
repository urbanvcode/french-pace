// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { lengthGiveaway } from "../src/lib/quiz-quality";
import { TRUTH_OPTIONS, answerSign, isTruth } from "../src/lib/quiz/truth";
import { activityGenerationPrompt, rotateNumbered, validateActivityExercise, validateNewReadingQuiz } from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";

const text = "Le club prête des bâtons si vous en avez besoin. L’inscription est obligatoire au plus tard deux jours avant chaque sortie. ".repeat(3).trim();
const choice = (id: string, more: object = {}) => ({
  id, question: `Que faut-il faire avant la sortie ? ${id}`, practiceFormat: "choice", responseType: "choice",
  options: ["S’inscrire", "Payer", "Signer", "Attendre"], correctIndex: 0, explanation: "Le texte le dit.", ...more,
});
const reading = (first: object, second: object) => ({
  format: "reading", title: "Les sorties du club", instructions: "Lisez le texte, puis répondez aux questions.",
  passages: [{ title: "Les sorties", text, englishTranslation: "The club lends poles." }],
  questions: [choice("1", first), choice("2", second), choice("3"), choice("4"), choice("5"), choice("6")],
});
const saved = (first: object, second: object = {}) => {
  const exercise = validateNewReadingQuiz(validateActivityExercise(reading(first, second)), 1);
  assert.equal(exercise.format, "reading");
  return exercise.format === "reading" ? exercise.questions : [];
};

test("a reading keeps the words that prove an answer, as the text has them", () => {
  const quote = "L’inscription est obligatoire au plus tard deux jours avant chaque sortie";
  const [exact, reworded] = saved({ evidence: quote }, { evidence: "Cette inscription est obligatoire au plus tard deux jours avant chaque sortie" });
  assert.equal(exact.evidence, quote);
  assert.ok(reworded.evidence && text.includes(reworded.evidence));
});
test("a proof the text doesn't hold is left out, and the reading is still good", () => {
  assert.equal(saved({ evidence: "Le club offre un repas à tous les participants du dimanche" })[0].evidence, undefined);
});
test("a reading may ask for true, false or not said, and what isn't said has no proof", () => {
  const [first] = saved({ options: [...TRUTH_OPTIONS], correctIndex: 2, evidence: "Le club prête des bâtons si vous en avez besoin" });
  assert.equal(first.options.length, 3);
  assert.equal(first.evidence, undefined);
  assert.throws(() => saved({ options: ["Oui", "Non", "Peut-être"] }), /quatre choix/);
  assert.equal(lengthGiveaway({ options: [...TRUTH_OPTIONS], correctIndex: 2 }), null);
  assert.deepEqual([0, 1, 2].map((index) => answerSign(TRUTH_OPTIONS, index)), ["V", "F", "?"]);
  assert.equal(isTruth(["Vrai", "Faux"]), false);
});
test("the reading prompt asks for the proof and the statements", () => {
  const activity = { id: "r", skill: "reading", title: "Lire une annonce", guidance: "Lisez.", minutes: 30, checked: false, readingPassageCount: 1 } as unknown as Activity;
  const prompt = activityGenerationPrompt(activity, [], "v");
  assert.match(prompt, /evidence : la phrase/);
  assert.match(prompt, /Le texte ne le dit pas/);
});
test("an explanation numbered answer by answer follows its answers", () => {
  const rotate = (items: string[]) => [...items.slice(1), items[0]];
  assert.equal(rotateNumbered("1. a\n2. b\n3. c\n4. d", rotate), "1. b\n2. c\n3. d\n4. a");
  assert.equal(rotateNumbered("Une seule phrase.", rotate), "Une seule phrase.");
});
