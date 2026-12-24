// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAIN_LANGUAGE_QUESTIONS, PLAIN_QUESTIONS, heavyWording } from "../src/lib/quiz/plain-questions";
import { languageQuizGuidance, quizQualityGuidance } from "../src/lib/quiz-quality";
import { textFaults } from "../src/lib/reading-set/write";
import { atelierIssues } from "../src/lib/atelier/check";
import type { Atelier } from "../src/lib/atelier/schema";
import { gameById } from "../src/lib/atelier/games";
import { atelierPrompt, revanchePrompt } from "../src/lib/atelier/prompt";
import { analysisPrompt } from "../src/lib/ai/prompts";
import { readingGenerationPrompt } from "../src/lib/generated-content";
import { practicePrompt } from "../src/lib/generation/recipes/practice-questions";
import { questionsPrompt as examQuestionsPrompt } from "../src/lib/generation/recipes/exam-comprehension";
import { questionsPrompt } from "../src/lib/quiz/question-prompt";
import { batchPrompt } from "../src/lib/reading-exam";
import { textQuestionsPrompt, type SetRequest } from "../src/lib/reading-set/prompt";
import { activityGenerationPrompt } from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";

const elite = "Quelle affirmation distingue correctement l’avis exprimé par Lou au sujet de la représentation de celui du narrateur ?";

test("a heavy question or answer is named, a plain one passes", () => {
  assert.equal(heavyWording("Que pense Gilles du marché ?", ["Il le trouve trop cher.", "Il veut y retourner."]), null);
  assert.match(heavyWording(elite, ["Oui", "Non"]) ?? "", /la question fait \d+ mots/u);
  assert.match(heavyWording("Que fait Lou ?", ["Il a surtout aimé l’adaptation de la troupe, tandis que le narrateur retient surtout l’entraide des acteurs."]) ?? "", /une réponse fait \d+ mots/u);
});

const atelierOf = (skill: "grammar" | "vocabulary", game: string) =>
  atelierPrompt({ skill, game: gameById(game)!, level: "B1", title: "t", guidance: "", theme: "", topic: "Le passé", words: { theme: ["un bail"], saved: [], pick: 0, invent: 0 }, size: { discover: 3, play: 5, use: 6 }, recall: false, weak: [], used: [], cast: "" });

function questionPrompts(): Record<string, string> {
  const activity = (skill: string) => ({ id: "a", skill, cefrLevel: "B1", minutes: 20, title: "t", objective: "o", focusItems: [], steps: [] }) as unknown as Activity;
  const reading: SetRequest = { level: "B1", mission: "m", context: "", words: [], avoid: [], cast: "" };
  const texts = Array.from({ length: 7 }, () => ({ genre: "Message", title: "t", text: "Un texte." }));
  const config = { exam: "tef", scope: "targeted", theme: "", instructions: "" };
  return {
    grammarAtelier: atelierOf("grammar", "deux-sens"),
    mistakes: revanchePrompt([], 3, "B1", []),
    longReading: textQuestionsPrompt(reading, texts.map((text, index) => ({ n: index + 1, text }))),
    grammarActivity: activityGenerationPrompt(activity("grammar"), [], "x"),
    vocabularyActivity: activityGenerationPrompt(activity("vocabulary"), [], "x"),
    readingActivity: activityGenerationPrompt(activity("reading"), [], "x"),
    recipe: questionsPrompt({ document: { kind: "reading", title: "T", passages: [{ title: "T", text: "Un texte." }] }, level: "B2" }),
    revision: practicePrompt({ flavor: "revision", level: "B1", count: 5, avoid: [], targets: [{ id: "w", kind: "word", title: "un bail", reference: "un bail" }] } as unknown as Parameters<typeof practicePrompt>[0], null),
    createdLesson: readingGenerationPrompt({ level: "B2", theme: "random", exam: "tcf", length: "standard" }),
    analysedLesson: analysisPrompt("Un texte.", "B1", "reading"),
    exam: examQuestionsPrompt({ config, plan: [] } as unknown as Parameters<typeof examQuestionsPrompt>[0], [], []),
    olderExam: batchPrompt(config as unknown as Parameters<typeof batchPrompt>[0], [], []),
  };
}

test("a vocabulary atelier keeps its own wording, which was already plain", () => {
  assert.ok(!atelierOf("vocabulary", "ensemble").includes(PLAIN_LANGUAGE_QUESTIONS));
  assert.ok(atelierOf("grammar", "deux-sens").includes(PLAIN_LANGUAGE_QUESTIONS));
});

test("every prompt that writes questions carries the plain rule once, and none asks for polished or hard questions", () => {
  assert.ok(quizQualityGuidance.startsWith(PLAIN_QUESTIONS));
  assert.ok(languageQuizGuidance.startsWith(PLAIN_LANGUAGE_QUESTIONS));
  for (const [name, prompt] of Object.entries(questionPrompts())) {
    const said = [PLAIN_QUESTIONS, PLAIN_LANGUAGE_QUESTIONS].reduce((sum, rule) => sum + prompt.split(rule).length - 1, 0);
    assert.equal(said, 1, name);
    assert.doesNotMatch(prompt, /français soigné|QCM difficiles|bonne option REFORMULE|FORMULATION AU NIVEAU|Dans quelle phrase/u, name);
  }
});

test("a long reading sends back a question heavier than its text", () => {
  const question = (text: string) => ({ question: text, english: "", options: ["Il part.", "Il reste.", "Il attend.", "Il revient."], correct: 0, why: ["a", "b", "c", "d"], proof: "Karim part demain matin", kind: "deduction" as const });
  const faults = (text: string) => textFaults({ genre: "Message", title: "Un départ", text: "Karim part demain matin.", english: "Karim leaves tomorrow morning.", questions: [question(text)] }, 1, "B1").questions.get(0) ?? [];
  assert.ok(faults(elite).some((fault) => /la question fait/u.test(fault)));
  assert.ok(!faults("Que va faire Karim ?").some((fault) => /la question fait/u.test(fault)));
});

test("a plain grammar question never repeats the form that only one of the two sentences shows", () => {
  const issues = (ask: string) => atelierIssues({ skill: "grammar", game: "pourquoi", points: [{ id: "a", label: "x", rule: "x", example: "x" }], discover: { steps: [{ id: "d1", point: "a", text: "Les collègues parlaient quand Lucien est entré.\nLes collègues ont parlé quand Lucien est entré.", result: "Les collègues parlaient quand Lucien est entré.", moves: [{ kind: "choice", ask, options: ["La phrase 1", "La phrase 2", "Les deux"], correct: 0, why: "Une raison." }] }] }, play: { steps: [] }, use: { steps: [] } } as unknown as Atelier, { discover: 0, play: 0, use: 0 }).issues.filter((issue) => /ask reprend/u.test(issue));
  assert.equal(issues("Quelle phrase dit qu’ils parlaient à son arrivée ?").length, 1);
  assert.equal(issues("Quelle phrase dit que Lucien les a interrompus ?").length, 0);
});
