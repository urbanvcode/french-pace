// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  activityNeedsRecall,
  activityTopicKey,
  scheduledActivityLink,
} from "../src/lib/schedule/activity-launch";
import {
  activityGenerationPrompt,
  balanceChoiceAnswers,
  validateActivityExercise,
  validateNewReadingQuiz,
} from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";

const mission: Activity = {
  id: "grammar-recall",
  skill: "grammar",
  title: "Introduction au subjonctif présent",
  grammarTopicId: "subjonctif-present",
  minutes: 15,
  learningStage: "recall",
  cefrLevel: "B2",
  guidance:
    "Sans notes, écrivez un dialogue exprimant volonté et nécessité avec il faut que et vouloir que.",
  deliverable: "Un dialogue de préparation de sortie",
  focusItems: ["il faut que", "bien que"],
};
test("schedule launch carries identity, preserves other skills and detects recall", () => {
  const link = scheduledActivityLink(mission, "schedule-1")!;
  const params = new URL(link, "http://localhost").searchParams;
  assert.equal(params.get("activity"), mission.id);
  assert.equal(params.get("schedule"), "schedule-1");
  assert.equal(params.get("tab"), "activities");
  assert.equal(
    new URL(scheduledActivityLink({ ...mission, skill: "reading", category: "reading" }, "schedule-1")!, "http://localhost").searchParams.get("tab"),
    "activities",
  );
  assert.equal(scheduledActivityLink({ ...mission, skill: "reading", category: "input" }, "schedule-1"), null);
  assert.match(scheduledActivityLink({ ...mission, skill: "listening" }, "schedule-1")!, /tab=activities/);
  assert.match(scheduledActivityLink({ ...mission, skill: "speaking" }, "schedule-1")!, /tab=activities/);
  // Écrit tasks open in Activités; exam simulations stay in Examens.
  assert.match(scheduledActivityLink({ ...mission, skill: "writing", category: "writing" }, "schedule-1")!, /tab=activities/);
  assert.equal(scheduledActivityLink({ ...mission, skill: "writing", category: "simulation" }, "schedule-1"), null);
  assert.equal(activityNeedsRecall(mission), true);
  assert.equal(
    activityTopicKey(mission),
    activityTopicKey({ ...mission, id: "next", learningStage: "application" }),
  );
  const prompt = activityGenerationPrompt(
    mission,
    [{ title: "Ancien dialogue" }],
    "new-request",
  );
  assert.match(prompt, /Ancien dialogue/);
  assert.match(prompt, /new-request/);
  assert.match(prompt, /il faut que/);
  assert.match(prompt, /writing/);
});
test("reading missions require two passages and an answerable quiz", () => {
  const reading: Activity = {
    ...mission,
    id: "reading-facts",
    skill: "reading",
    title: "Distinguer faits et opinions",
    guidance: "Lisez deux avis et séparez les faits des opinions.",
  };
  const prompt = activityGenerationPrompt(reading, [], "reading-variant");
  assert.match(prompt, /format reading/);
  assert.match(prompt, /deux textes courts/);
  assert.match(prompt, /6 à 8 questions/);
  assert.match(prompt, /aucune question à réponse écrite/);
  const q = (id: string) => ({
    id,
    question: `D'après le texte, quelle affirmation est vérifiable ? ${id}`,
    practiceFormat: "choice",
    responseType: "choice",
    options: ["Une date", "Une préférence", "Un souhait", "Une impression"],
    correctIndex: 0,
    explanation: "Le texte indique une date vérifiable.",
  });
  const exercise = {
    format: "reading",
    title: "Deux avis sur le transport",
    instructions: "Lisez les deux textes puis répondez au quiz en vous appuyant sur les passages.",
    passages: [
      { title: "Texte A — Un trajet partagé", englishTranslation: "Residents discuss a shared journey.", text: "Les habitants discutent d'un trajet partagé. ".repeat(9) },
      { title: "Texte B — Un autre avis", englishTranslation: "An association presents another point of view.", text: "Une association présente un autre point de vue. ".repeat(9) },
    ],
    questions: [q("1"), q("2"), q("3"), q("4"), q("5"), q("6")],
  };
  assert.equal(validateActivityExercise(exercise).format, "reading");
  const legacy = { ...exercise, passages: exercise.passages.map(({ englishTranslation, ...passage }) => passage) };
  assert.equal(validateActivityExercise(legacy).format, "reading");
  assert.throws(() => validateNewReadingQuiz(validateActivityExercise(legacy)), /englishTranslation/);
  assert.equal(validateNewReadingQuiz(validateActivityExercise(exercise)).format, "reading");
  assert.throws(() => validateNewReadingQuiz(validateActivityExercise({ ...exercise, questions: exercise.questions.slice(0, 4) })), /six à huit QCM/);
  const eightQuestionQuiz = validateNewReadingQuiz(validateActivityExercise({ ...exercise, questions: [...exercise.questions, q("7"), q("8")] }));
  assert.equal(eightQuestionQuiz.format === "reading" && eightQuestionQuiz.questions.length, 8);
  assert.throws(() => validateNewReadingQuiz(validateActivityExercise({ ...exercise, questions: [
    ...exercise.questions.slice(0, 5),
    { ...q("6"), practiceFormat: "typed_gap", responseType: "text", options: [], expectedAnswer: "date" },
  ] })), /aucune réponse à saisir/);
  const balanced = balanceChoiceAnswers(validateActivityExercise(exercise), "attempt-123");
  assert.equal(balanced.format, "reading");
  if (balanced.format === "reading") {
    const positions = balanced.questions.map((question) => question.correctIndex);
    assert.equal(new Set(positions).size, 4);
    assert.deepEqual(
      balanced.questions.map((question) => question.options[question.correctIndex]),
      Array(6).fill("Une date"),
    );
    assert.deepEqual(balanceChoiceAnswers(validateActivityExercise(exercise), "attempt-123"), balanced);
  }
  const single = validateActivityExercise({ ...exercise, passages: exercise.passages.slice(0, 1) });
  assert.equal(validateNewReadingQuiz(single, 1).format, "reading");
  assert.throws(() => validateNewReadingQuiz(single, 2), /exactement 2/);
  const singlePrompt = activityGenerationPrompt({ ...reading, readingPassageCount: 1 }, [], "single");
  assert.match(singlePrompt, /exactement UN passage/);
  assert.ok(!singlePrompt.includes('"title":"Texte B'));

  assert.throws(() => validateActivityExercise({ ...exercise, questions: [q("1"), q("1"), q("3"), q("4")] }), /dupliqués/);
});
test("generated exercises reject duplicated questions and unsupported formats", () => {
  const q = {
    id: "1",
    question: "Complétez : Il faut que tu ___ prêt.",
    practiceFormat: "typed_gap",
    responseType: "text",
    expectedAnswer: "sois",
    options: [],
    correctIndex: 0,
    explanation: "Il faut que exige le subjonctif présent.",
  };
  assert.throws(
    () =>
      validateActivityExercise({
        format: "interactive",
        title: "Rappel du subjonctif",
        instructions: "Complétez sans notes.",
        questions: [q, q, q],
      }),
    /dupliqués/,
  );
  assert.equal(
    validateActivityExercise({
      format: "writing",
      title: "Préparer une sortie",
      instructions: "Écrivez un dialogue de cinq phrases au subjonctif.",
      suggestedWords: 60,
    }).format,
    "writing",
  );
  assert.equal(
    validateActivityExercise({
      format: "production-écrite",
      title: "Un plan de tri",
      instructions: "Rédigez un plan de tri détaillé pour votre quartier.",
      suggestedWords: 60,
    }).format,
    "writing",
  );
  assert.throws(() => validateActivityExercise({
    format: "unknown",
    title: "Exercice incomplet",
    instructions: "Complétez ce plan.",
  }));
});

test("listening and interactive MCQs spread correct answers but keep option-referencing choices fixed", () => {
  const choice = (id: string, options = ["Juste", "Faux 1", "Faux 2", "Faux 3"]) => ({
    id,
    question: `Question ${id} ?`,
    practiceFormat: "choice",
    responseType: "choice",
    options,
    correctIndex: 0,
    explanation: "Explication suffisante.",
  });
  const exercise = validateActivityExercise({
    format: "interactive",
    title: "Révision",
    instructions: "Choisissez la bonne réponse.",
    hints: [],
    questions: [choice("1"), choice("2"), choice("3"), choice("4"), choice("5", ["Juste", "Faux", "Autre", "A et B"])],
  });
  const balanced = balanceChoiceAnswers(exercise, "attempt-xyz");
  if (balanced.format === "writing" || balanced.format === "speaking" || balanced.format === "atelier") throw new Error("unexpected format");
  assert.equal(new Set(balanced.questions.slice(0, 4).map((q) => q.correctIndex)).size, 4);
  assert.ok(balanced.questions.slice(0, 4).every((q) => q.options[q.correctIndex] === "Juste"));
  assert.equal(balanced.questions[4].correctIndex, 0);
  assert.deepEqual(balanced.questions[4].options, ["Juste", "Faux", "Autre", "A et B"]);
});

test("interactive activities need enough questions for their planned time", async () => {
  const { interactiveQuestionFloor } = await import("../src/lib/schedule/activity-content");
  assert.equal(interactiveQuestionFloor(10), 3);
  assert.equal(interactiveQuestionFloor(24), 6);
  assert.equal(interactiveQuestionFloor(32), 8);
  assert.equal(interactiveQuestionFloor(60), 8);
});
