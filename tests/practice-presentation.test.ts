// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { quizPresentation } from "../src/lib/practice-presentation";
import {
  validateInteractiveQuestion,
  publicInteractiveFields,
} from "../src/lib/interactive-practice";

test("quiz presentation separates explicit and legacy tasks from sources and names the response", () => {
  const explicit = {
    question: "Legacy compatibility text",
    responseType: "text" as const,
    practiceFormat: "transform" as const,
    instruction: "Reprenez les pommes avec EN en conservant leur nombre.",
    sourceText: "J’achète trois pommes.",
    answerMode: "sentence" as const,
    options: [],
    expectedAnswer: "J’en achète trois.",
  };
  assert.equal(quizPresentation(explicit).sourceText, "J’achète trois pommes.");
  assert.equal(quizPresentation(explicit).hint, "Écrivez la phrase complète.");
  assert.equal(
    publicInteractiveFields(explicit).instruction,
    explicit.instruction,
  );
  const old = quizPresentation({
    question:
      "Réécrivez la phrase en corrigeant sa construction. : Oui, y vais.",
    responseType: "text",
    options: [],
  });
  assert.equal(old.sourceText, "Oui, y vais.");
  assert.match(old.instruction, /^Réécrivez/);
  const ordering = quizPresentation({
    question: "Utilisez tous les éléments pour former une phrase.",
    responseType: "tiles",
    options: [],
  });
  assert.equal(ordering.sourceText, "");
  assert.match(ordering.hint, /Touchez les éléments/);
});

test("declared quiz tasks reject missing gaps, unchanged corrections and revealed ordering answers", () => {
  const gap = {
    question: "Complétez",
    responseType: "text" as const,
    practiceFormat: "typed_gap" as const,
    options: [],
    expectedAnswer: "y",
    sourceText: "J’___ vais.",
    answerMode: "word" as const,
  };
  assert.equal(validateInteractiveQuestion(gap), true);
  assert.equal(
    validateInteractiveQuestion({ ...gap, sourceText: "Je vais au marché." }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({ ...gap, answerMode: "sentence" }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({
      question: "Corrigez",
      responseType: "text",
      practiceFormat: "repair",
      sourceText: "J’y vais.",
      expectedAnswer: "J’y vais.",
      options: [],
    }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({
      question: "Construisez",
      responseType: "tiles",
      sourceText: "J’en achète trois.",
      expectedAnswer: "J’en achète trois.",
      tokens: ["trois.", "achète", "J’en"],
      options: [],
    }),
    false,
  );
});
import {
  splitPracticePrompt,
  matchingPromptLabel,
  questionTaskInstruction,
  practiceModelAudio,
  assertNovelExerciseSentences,
  acceptedGapAnswers,
  gapModel,
  diagnosePracticeAnswer,
  correctedPracticeSentence,
  repairExplicitTransformation,
  repairConversationDuplicates,
  englishPracticeMeaning,
} from "../src/lib/practice-presentation";
import { assessWrittenAnswer } from "../src/lib/interactive-practice";

test("conversation corrections restore gaps without duplicated connectors", () => {
  const q = repairConversationDuplicates({
    responseType: "conversation" as const,
    question: "Complétez la conversation",
    options: [],
    turns: [
      {
        speaker: "A",
        french: "Nous devons donc {{g1}} rattraper ce retard.",
        english: "We must make up for this delay.",
      },
    ],
    gaps: [{ id: "g1", options: ["alors", "donc"], correctIndex: 1 }],
  });
  assert.equal(
    correctedPracticeSentence(q),
    "A: Nous devons donc rattraper ce retard.",
  );
});

test("instructions are distinct from source sentences", () => {
  assert.deepEqual(
    splitPracticePrompt(
      "Complétez la phrase : Il a raté son train ___ il dort.",
    ),
    {
      instruction: "Complétez la phrase",
      sentence: "Il a raté son train ___ il dort.",
    },
  );
  assert.deepEqual(
    splitPracticePrompt(
      "Un chef demande à son employé de travailler tard. Complétez la réplique : 'Je veux que tu ____ ce dossier ce soir.'",
    ),
    {
      instruction:
        "Un chef demande à son employé de travailler tard. Complétez la réplique",
      sentence: "Je veux que tu ____ ce dossier ce soir.",
    },
  );
});

test("typed gap corrections extract a single answer from malformed full-sentence models", () => {
  const question = {
    responseType: "text" as const,
    question:
      "Un chef demande à son employé de travailler tard. Complétez la réplique : 'Je veux que tu ____ ce dossier ce soir.'",
    expectedAnswer: "Je veux que tu finisses ce dossier ce soir.",
    acceptedAnswers: [
      "finisses",
      "Je veux que tu finisses ce dossier ce soir.",
    ],
    correctedSentence:
      "Je veux que tu Je veux que tu finisses ce dossier ce soir. ce dossier ce soir.",
    options: [],
  };
  assert.equal(gapModel(question), "finisses");
  assert.equal(
    correctedPracticeSentence(question),
    "Je veux que tu finisses ce dossier ce soir.",
  );
  assert.deepEqual(acceptedGapAnswers(question), ["finisses", "finisses"]);
  assert.equal(
    assessWrittenAnswer(
      "finisses",
      gapModel(question),
      acceptedGapAnswers(question),
    ).verdict,
    "correct",
  );
  assert.equal(
    assessWrittenAnswer(
      "Je veux que tu finisses ce dossier ce soir.",
      gapModel(question),
      acceptedGapAnswers(question),
    ).verdict,
    "incorrect",
  );
  const conjugation = {
    responseType: "text" as const,
    question: "Il faut que nous ____ (prendre) le train de 8h.",
    expectedAnswer: "Il faut que nous prenions le train de 8h.",
    options: [],
  };
  assert.equal(gapModel(conjugation), "prenions");
  assert.equal(
    correctedPracticeSentence(conjugation),
    "Il faut que nous prenions le train de 8h.",
  );
});

test("matching subject prompts hide infinitive hints without changing other labels", () => {
  assert.equal(matchingPromptLabel("Que je (finir)"), "Que je");
  assert.equal(matchingPromptLabel("Que nous (prendre)"), "Que nous");
  assert.equal(matchingPromptLabel("Qu’ils (être)"), "Qu’ils");
  assert.equal(matchingPromptLabel("un chat (animal)"), "un chat (animal)");
});

test("typed gap prompts receive a task direction when the prompt omits one", () => {
  assert.equal(
    questionTaskInstruction({
      responseType: "text",
      question: "Il faut que nous ____ (prendre) le train de 8h.",
    }),
    "Conjuguez le verbe entre parenthèses.",
  );
  assert.equal(
    questionTaskInstruction({
      responseType: "text",
      question: "Il faut que nous ____ le train de 8h.",
    }),
    "Complétez la phrase.",
  );
  assert.equal(
    questionTaskInstruction({
      responseType: "text",
      question: "Complétez : Il faut que nous ____ le train.",
    }),
    undefined,
  );
});
test("English listening cues show only the translated sentence", () => {
  assert.equal(
    englishPracticeMeaning(
      "Reorder the words while listening to the audio: 'It is necessary that you be punctual.'",
    ),
    "It is necessary that you be punctual.",
  );
  assert.equal(
    englishPracticeMeaning("It is necessary that you be punctual."),
    "It is necessary that you be punctual.",
  );
});
test("minor connector spelling slips receive credit without accepting changed grammar", () => {
  assert.equal(
    assessWrittenAnswer("parse que", "parce que").verdict,
    "partial",
  );
  assert.equal(
    assessWrittenAnswer("Elle est allé", "Elle est allée").verdict,
    "incorrect",
  );
});
test("corrections complete blanks and reconstruct an explicit connector repair", () => {
  assert.equal(
    correctedPracticeSentence({
      question: "Complétez : Il reste ___ il pleut.",
      responseType: "text",
      expectedAnswer: "parce que",
      options: [],
    }),
    "Il reste parce qu’il pleut.",
  );
  assert.equal(
    correctedPracticeSentence({
      question:
        "Identifiez l'erreur : Je ne peux pas sortir parce que de la pluie.",
      responseType: "text",
      expectedAnswer: "à cause de",
      options: [],
    }),
    "Je ne peux pas sortir à cause de la pluie.",
  );
});
test("an explicit si bien que transformation cannot retain a model for si…que", () => {
  const result = repairExplicitTransformation({
    question:
      "Transformez cette phrase en utilisant 'si bien que' : Il fait très froid, alors le lac est gelé.",
    expectedAnswer: "Il fait si froid que le lac est gelé.",
  });
  assert.equal(
    result.expectedAnswer,
    "Il fait très froid, si bien que le lac est gelé.",
  );
  assert.equal(
    assessWrittenAnswer(
      "Il fait tres froid si bien que le lac est gele",
      result.expectedAnswer!,
    ).verdict,
    "partial",
  );
});

test("feedback diagnoses missing elision and the student's actual distractor", () => {
  const q = {
    id: "q",
    responseType: "text" as const,
    question: "Complétez : Il reste ___ il pleut.",
    options: [],
    correctIndex: 0,
    expectedAnswer: "parce que",
    explanation: "A generic cause rule",
  };
  assert.equal(gapModel(q), "parce qu’");
  assert.match(
    diagnosePracticeAnswer(q, undefined, "parce que", "partial").explanation,
    /apostrophe/,
  );
  assert.equal(
    diagnosePracticeAnswer(q, undefined, "puisque", "incorrect").explanation,
    q.explanation,
  );
  const choice = {
    ...q,
    responseType: "choice" as const,
    options: ["grâce à", "donc"],
    feedbackRules: [
      {
        answer: "donc",
        explanation: "This is a cause, not a consequence.",
        explanationEnglish: "Cause vs consequence",
      },
    ],
  };
  assert.equal(
    diagnosePracticeAnswer(choice, 1, undefined, "incorrect").explanation,
    "This is a cause, not a consequence.",
  );
});

test("missing elision identifies the student's exact phrase while small typos remain lenient", () => {
  const q = {
    id: "elision",
    responseType: "text" as const,
    question: "Transformez : Il a travaillé énormément. Il est très fatigué.",
    options: [],
    correctIndex: 0,
    expectedAnswer: "Il a travaillé énormément si bien qu'il est très fatigué.",
    explanation: "Generic consequence rule",
  };
  const answer = "Il a travaille enormement si bien que il est tres fatigue.";
  assert.equal(
    assessWrittenAnswer(answer, q.expectedAnswer).verdict,
    "incorrect",
  );
  const diagnosis = diagnosePracticeAnswer(q, undefined, answer, "incorrect");
  assert.equal("mistakeText" in diagnosis && diagnosis.mistakeText, "que il");
  assert.match(diagnosis.explanation, /élision est obligatoire/);
  const typo = assessWrittenAnswer(
    "Il a traviallé énormément si bien qu'il est très fatigué.",
    q.expectedAnswer,
  );
  assert.equal(typo.verdict, "partial");
  assert.ok(typo.correctionWords?.includes("travaillé"));
  assert.match(typo.correctionNote || "", /Orthographe/);
});

test("fresh quiz validation rejects lesson and recent sentence copies", () => {
  const q = {
    question: "Transformez : Le voyageur a manqué le dernier train.",
    options: [],
    responseType: "text" as const,
  };
  assert.throws(
    () =>
      assertNovelExerciseSentences(
        [q],
        ["Le voyageur a manqué le dernier train."],
      ),
    /inédites/,
  );
  assert.throws(
    () => assertNovelExerciseSentences([q, q], []),
    /deux questions/,
  );
  assert.doesNotThrow(() =>
    assertNovelExerciseSentences([q], ["La voisine arrive avant midi."]),
  );
});

test("full sentence corrections tolerate screenshot spelling and name the missing accent", () => {
  const q = {
    question:
      "Identifiez l’erreur : Je ne peux pas sortir parce que de la pluie.",
    responseType: "text" as const,
    options: [],
    expectedAnswer: "à cause de",
  };
  const model = correctedPracticeSentence(q);
  const result = assessWrittenAnswer(
    "je ne peux paas sortier a cause de la pluie.",
    q.expectedAnswer,
    [model],
  );
  assert.equal(result.verdict, "partial");
  assert.equal(
    assessWrittenAnswer("Elle est allée", "Elle est allé").verdict,
    "incorrect",
  );
  assert.match(result.correctionNote!, /« a » → « à »/);
  assert.match(result.correctionNote!, /« paas » → « pas »/);
  assert.match(result.correctionNote!, /« sortier » → « sortir »/);
  assert.equal(
    assessWrittenAnswer(
      "Je peux sortir à cause de la pluie",
      q.expectedAnswer,
      [model],
    ).verdict,
    "incorrect",
  );
});

test("accents earn credit with highlight words while missing elision stays wrong", () => {
  const expected = "Il a travaillé énormément si bien qu’il est très fatigué.";
  const accents = assessWrittenAnswer(
    "Il a travaille enormement si bien qu'il est tres fatigue",
    expected,
  );
  assert.equal(accents.verdict, "partial");
  assert.deepEqual(accents.correctionWords, [
    "travaillé",
    "énormément",
    "très",
    "fatigué",
  ]);
  assert.equal(
    assessWrittenAnswer(
      "Il a travaille enormement si bien que il est tres fatigue",
      expected,
    ).verdict,
    "incorrect",
  );
});

test("blank and conversation audio contains correct answers before any selection", () => {
  assert.equal(
    practiceModelAudio({
      question: "Remplissez : Il reste ___ il pleut.",
      responseType: "text",
      options: [],
      expectedAnswer: "parce que",
    }).promptAudioText,
    "Il reste parce qu’il pleut.",
  );
  const audio = practiceModelAudio({
    question: "Complétez la conversation",
    responseType: "conversation",
    options: [],
    turns: [
      {
        speaker: "B",
        french: "Il est fermé {{g1}} la tempête.",
        english: "Closed due to the storm.",
      },
    ],
    gaps: [{ id: "g1", options: ["grâce à", "à cause de"], correctIndex: 1 }],
  });
  assert.deepEqual(audio.turnAudioTexts, [
    "Il est fermé à cause de la tempête.",
  ]);
});
