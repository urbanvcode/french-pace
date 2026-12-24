// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { activityIsAnswered, type ActivityQuizAnswer } from "../src/components/flashcards/activity-quiz";
import {
  answerForRoute,
  choiceTypes,
  exerciseSection,
  historyCounts,
  isClickExercise,
  toExerciseQuestion,
  type Correction,
  type Exercise,
} from "../src/components/vocabulary/exercise-quiz";
import { exerciseAsStored, exerciseOutcome } from "../src/lib/server/exercise-outcome";

const base: Exercise = {
  type: "blank",
  title: "Choisir le mot",
  question: "Nous habitons à la ___ depuis dix ans.",
  questionEnglish: "We have lived in the ___ for ten years.",
  choices: [
    { french: "campagne", english: "countryside" },
    { french: "montagne", english: "mountain" },
    { french: "plage", english: "beach" },
    { french: "forêt", english: "forest" },
  ],
  answer: "campagne",
  answerEnglish: "countryside",
  explanation: "On habite à la campagne, pas dans la montagne.",
  explanationEnglish: "One lives in the countryside.",
  targetWord: "campagne",
  hint: "",
  audioText: "",
};
const tiles: Exercise = {
  ...base,
  type: "order",
  title: "Construire la phrase",
  question: "Remettez les mots dans l’ordre.",
  choices: ["Nous", "aimons", "la", "campagne"].map((french) => ({ french, english: "" })),
  answer: "Nous aimons la campagne",
  hint: "Le sujet commence la phrase.",
};
const matching: Exercise = {
  ...base,
  type: "matching",
  title: "Associer les paires",
  question: "Associez les synonymes.",
  choices: [],
  pairs: [
    { left: "une maison", right: "un logement" },
    { left: "vite", right: "rapidement" },
    { left: "grand", right: "immense" },
  ],
  answer: "une maison → un logement",
};
const gaps: Exercise = {
  ...base,
  type: "conversation_gaps",
  title: "Construire la conversation",
  question: "Deux amis parlent de leur logement.",
  choices: [],
  turns: [
    { speaker: "A", french: "Tu habites en {{g1}} ?", english: "Do you live in the {{g1}}?" },
    { speaker: "B", french: "Oui, c’est {{g2}}.", english: "Yes, it is {{g2}}." },
    { speaker: "A", french: "Alors à bientôt.", english: "See you soon." },
  ],
  gaps: [
    { id: "g1", options: ["ville", "mer"], correctIndex: 0 },
    { id: "g2", options: ["calme", "bruit"], correctIndex: 0 },
  ],
};
const repeat: Exercise = {
  ...base,
  type: "listen_repeat",
  title: "Écouter et répéter",
  question: "Écoutez la phrase et répétez-la.",
  choices: [],
  audioText: "À mon avis, c’est une excuse.",
  answer: "À mon avis, c’est une excuse.",
};
const verdict = (value: Correction["verdict"], explanation = "Voici pourquoi."): Correction => ({
  verdict: value,
  corrected: "campagne",
  correctedEnglish: "countryside",
  explanation,
  explanationEnglish: "Here is why.",
  mistakes: [],
  naturalAlternative: "",
  naturalAlternativeEnglish: "",
});

test("the question the shell is given holds no answer, no explanation and no key, for every click format", () => {
  for (const exercise of [base, tiles, matching, gaps, repeat]) {
    const question = toExerciseQuestion(exercise);
    const text = JSON.stringify(question);
    assert.notEqual(question.kind, "legacyTyped", exercise.type);
    assert.ok(!/correctIndex|expectedAnswer|"answer"/u.test(text), `${exercise.type}: ${text}`);
    assert.ok(!text.includes(exercise.explanation), exercise.type);
    if (exercise.type === "blank") assert.ok(!text.includes("On habite"), "no explanation");
  }
  const choice = toExerciseQuestion(base);
  assert.equal(choice.kind, "choice");
  assert.deepEqual((choice as { options: string[] }).options, ["campagne", "montagne", "plage", "forêt"]);
  assert.equal(JSON.stringify(toExerciseQuestion(gaps)).includes("correctIndex"), false);
});

test("each format becomes the shell's question for it, and the mix of a match is the one it always had", () => {
  assert.equal(toExerciseQuestion(tiles).kind, "build");
  assert.equal(toExerciseQuestion(gaps).kind, "gapText");
  assert.equal(toExerciseQuestion(repeat).kind, "repeat");
  const match = toExerciseQuestion(matching) as { kind: string; lefts: string[]; rights: string[] };
  assert.equal(match.kind, "match");
  assert.deepEqual(match.lefts, ["une maison", "vite", "grand"]);
  // One along from their clues: none sits beside its own.
  assert.deepEqual(match.rights, ["rapidement", "immense", "un logement"]);
  const build = toExerciseQuestion(tiles) as { tokens: string[]; prompt: { instruction?: string } };
  assert.deepEqual(build.tokens, ["Nous", "aimons", "la", "campagne"]);
  assert.equal(build.prompt.instruction, "Indice : Le sujet commence la phrase.");
  assert.equal((toExerciseQuestion(repeat) as { audioText: string }).audioText, "À mon avis, c’est une excuse.");
});

test("a choice question keeps its hint for the hint button, and the line above names the kind and the word", () => {
  const choice = toExerciseQuestion({ ...base, hint: "Pense à la nature." }) as { hint?: string; prompt: { section?: string; instruction?: string } };
  assert.equal(choice.hint, "Pense à la nature.");
  assert.equal(choice.prompt.instruction, undefined);
  assert.equal(exerciseSection({ ...base, title: "Puisque", targetWord: "puisque" }), "Puisque", "same as the word: said once");
  assert.equal(exerciseSection({ ...base, title: "Association naturelle", targetWord: "puisque" }), "Association naturelle · puisque");
  assert.equal(choice.prompt.section, "Choisir le mot · campagne");
});

test("an old typed exercise, or a type that no longer exists, can only be read", () => {
  for (const type of ["typed", "dialogue", "repair", "sentence", "listen", "translation", "transform", "listening_gaps", "unknown"]) {
    assert.equal(isClickExercise({ type }), false, type);
    const question = toExerciseQuestion({ ...base, type, choices: [] });
    assert.equal(question.kind, "legacyTyped", type);
    assert.equal(question.prompt.text, base.question);
  }
  for (const type of [...choiceTypes, "order", "listen_order", "matching", "conversation_gaps", "listen_repeat"]) assert.ok(isClickExercise({ type }), type);
});

test("the answer goes to the route in the form it always took", () => {
  const choice = toExerciseQuestion(base);
  assert.equal(answerForRoute(choice, 0), "campagne");
  assert.equal(answerForRoute(choice, 2), "plage");
  const build = toExerciseQuestion(tiles);
  assert.equal(answerForRoute(build, [0, 1, 2, 3]), "Nous aimons la campagne");
  assert.equal(answerForRoute(build, [3, 2]), "campagne la");
  const match = toExerciseQuestion(matching);
  assert.deepEqual(JSON.parse(answerForRoute(match, { "une maison": "un logement", vite: "rapidement" })), [
    { left: "une maison", right: "un logement" },
    { left: "vite", right: "rapidement" },
  ]);
  const gap = toExerciseQuestion(gaps);
  assert.deepEqual(JSON.parse(answerForRoute(gap, { g1: 0, g2: 1 })), [
    { id: "g1", answer: "ville" },
    { id: "g2", answer: "bruit" },
  ]);
  assert.equal(answerForRoute(toExerciseQuestion(repeat), true), "repeated");
});

test("an answer is complete when the format says so", () => {
  const build = toExerciseQuestion(tiles);
  assert.equal(activityIsAnswered(build, [0, 1]), false);
  assert.equal(activityIsAnswered(build, [0, 1, 2, 3]), true);
  assert.equal(activityIsAnswered(toExerciseQuestion(base), undefined), false);
  assert.equal(activityIsAnswered(toExerciseQuestion(base), 0), true);
  assert.equal(activityIsAnswered(toExerciseQuestion(gaps), { g1: 0 }), false);
  assert.equal(activityIsAnswered(toExerciseQuestion(repeat), true), true);
});

test("a correction becomes a grade with the key of its format, and a review line, only once it has come back", () => {
  const choice = toExerciseQuestion(base);
  const right = exerciseOutcome(base, answerForRoute(choice, 0), verdict("correct"));
  assert.equal(right.grade.verdict, "correct");
  assert.equal((right.grade as { correctIndex?: number }).correctIndex, 0);
  assert.equal((right.grade as { why?: string }).why, "Voici pourquoi.", "the correction speaks first");
  assert.equal((right.grade as { whyEnglish?: string }).whyEnglish, "Here is why.");
  assert.equal(right.review?.verdict, "correct");
  const wrong = exerciseOutcome(base, answerForRoute(choice, 2), verdict("incorrect"));
  assert.equal(wrong.grade.verdict, "incorrect");
  assert.equal((wrong.grade as { correctIndex?: number }).correctIndex, 0);
  assert.equal(wrong.review?.verdict, "incorrect");
  assert.equal(wrong.review?.body.kind, "choice");

  const build = toOutcomeKey(tiles, [3, 2, 1, 0], "incorrect");
  assert.equal((build.grade as { answer?: string }).answer, "Nous aimons la campagne");
  assert.equal(build.review?.verdict, "incorrect");

  const match = toOutcomeKey(matching, { "une maison": "un logement", vite: "immense", grand: "rapidement" }, "incorrect");
  assert.deepEqual((match.grade as { pairs?: unknown }).pairs, matching.pairs);

  const gap = toOutcomeKey(gaps, { g1: 0, g2: 1 }, "partial");
  assert.deepEqual((gap.grade as { correct?: unknown }).correct, { g1: 0, g2: 0 });
  assert.equal(gap.review?.verdict, "partial");

  const spoken = toOutcomeKey(repeat, true, "correct");
  assert.equal(spoken.grade.verdict, "correct");
  assert.equal(spoken.review?.verdict, "correct");
});

function toOutcomeKey(exercise: Exercise, answer: ActivityQuizAnswer, kind: Correction["verdict"]) {
  return exerciseOutcome(exercise, answerForRoute(toExerciseQuestion(exercise), answer), verdict(kind));
}

test("an exercise the analysis can't read gives a grade without a key and no review line, and never throws", () => {
  const odd: Exercise = { ...matching, pairs: [{ left: "une maison", right: "un logement" }] };
  const question = toExerciseQuestion(odd);
  const outcome = exerciseOutcome(odd, answerForRoute(question, { "une maison": "un logement" }), verdict("correct"));
  assert.equal(outcome.grade.verdict, "correct");
  assert.equal(outcome.review, null);
  assert.equal(exerciseAsStored(odd), null);
});

test("the line above the screen counts as before", () => {
  const counts = historyCounts([
    { targetWord: "a", question: "q", type: "blank", verdict: "correct" },
    { targetWord: "a", question: "q", type: "order", verdict: "partial" },
    { targetWord: "a", question: "q", type: "matching", verdict: "incorrect" },
    { targetWord: "a", question: "q", type: "typed", verdict: "correct" },
    { targetWord: "a", question: "q", type: "translation", verdict: "incorrect" },
    { targetWord: "a", question: "q", verdict: "correct" },
  ]);
  assert.deepEqual(counts, { analysed: 6, recognised: 2, produced: 1, toWork: 2 });
});

test("the old question, answer and result screens of the studio are gone, with their styles", () => {
  const studio = fs.readFileSync("src/components/vocabulary/words/ExercisePanel.tsx", "utf8");
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  for (const old of ["InteractivePracticeAnswer", "exercise-card", "exercise-feedback", "exercise-option", "textarea", "highlightedAnswer", "ManualExchange", "Corriger avec l'IA"])
    assert.ok(!studio.includes(old), `${old} left in the studio`);
  assert.ok(!/<button/u.test(studio), "no raw button");
  for (const old of [".exercise-card", ".exercise-feedback", ".exercise-option", ".exercise-mistake", ".exercise-inline-mistake", ".exercise-summary", ".exercise-toolbar"])
    assert.ok(!css.includes(old), `${old} left in the styles`);
  assert.ok(css.includes(".exercise-studio"), "the studio's own margin stays");
});
