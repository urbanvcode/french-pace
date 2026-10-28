import test from "node:test";
import assert from "node:assert/strict";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { vocabularyDayHistory, vocabularyLadderGuidance } from "../src/lib/schedule/vocabulary-ladder";

const words = ["un bail", "un loyer", "les charges"];
const matching = validateActivityExercise({
  format: "interactive",
  title: "Découverte",
  instructions: "Associez chaque terme à son sens.",
  hints: [],
  questions: [
    {
      id: "m1",
      question: "Associez chaque terme à la définition qui convient.",
      practiceFormat: "matching",
      responseType: "matching",
      pairs: [
        { left: "un bail", right: "Le contrat de location." },
        { left: "un loyer", right: "La somme payée chaque mois." },
        { left: "les charges", right: "Les frais en plus du loyer." },
      ],
      options: [],
      correctIndex: 0,
      explanation: "Chaque terme correspond à sa définition.",
    },
    {
      id: "c1",
      question: "Karim paie 75 euros pour l’eau et l’entretien. Ce sont…",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["les charges", "le loyer", "le bail", "la caution"],
      correctIndex: 0,
      explanation: "Les charges s’ajoutent au loyer.",
    },
    {
      id: "c2",
      question: "Que signe-t-on avant d’emménager ?",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["un bail", "un loyer", "une charge", "un reçu"],
      correctIndex: 0,
      explanation: "On signe le bail.",
    },
  ],
});

test("the day's history records each word's formats and mistakes", () => {
  const history = vocabularyDayHistory(words, [{ exercise: matching, verdicts: { c1: "incorrect" } }]);
  assert.deepEqual([...history.get("un bail")!.steps].sort(), ["choice", "matching"]);
  assert.deepEqual([...history.get("un loyer")!.steps], ["matching"]);
  assert.equal(history.get("les charges")!.mistakes, 1);
  assert.equal(history.get("un bail")!.mistakes, 0);
});

test("ladder guidance keeps the words, moves past done steps, starts with mistakes and asks for a story", () => {
  const guidance = vocabularyLadderGuidance(words, [{ exercise: matching, verdicts: { c1: "incorrect" } }], {
    previousStory: true,
  });
  assert.match(guidance, /ne les retire jamais/);
  assert.match(guidance, /- un bail : déjà travaillé aujourd’hui en matching, choice ; prochaines étapes : story, sentence_builder, listen_build/);
  assert.match(guidance, /- un loyer : déjà travaillé aujourd’hui en matching ; prochaines étapes : story, choice, sentence_builder, listen_build/);
  assert.match(guidance, /Commence par les charges/);
  assert.match(guidance, /RÉCIT : fournis story/);
  assert.match(guidance, /nouveau chapitre/);
  assert.doesNotMatch(vocabularyLadderGuidance(words, [], { retrieve: true }), /RÉCIT : fournis story/);
});

test("interactive exercises accept a story and listen_build questions", () => {
  const exercise = validateActivityExercise({
    ...matching,
    story: { title: "Le nouvel appartement", text: "Karim a signé le bail en juin. Le loyer est de 690 euros, et les charges sont de 75 euros." },
    questions: [
      ...matching.format === "interactive" ? matching.questions : [],
      {
        id: "l1",
        question: "Écoutez la phrase, puis reconstituez-la.",
        practiceFormat: "listen_build",
        responseType: "tiles",
        expectedAnswer: "Karim paie le loyer chaque mois",
        options: [],
        correctIndex: 0,
        explanation: "La phrase entendue.",
      },
    ],
  });
  assert.equal(exercise.format, "interactive");
  if (exercise.format !== "interactive") return;
  assert.equal(exercise.story?.title, "Le nouvel appartement");
  const listen = exercise.questions.find((question) => question.id === "l1")!;
  assert.equal(listen.audioText, "Karim paie le loyer chaque mois");
  assert.deepEqual([...(listen.tokens || [])].sort(), "Karim paie le loyer chaque mois".split(" ").sort());
});
