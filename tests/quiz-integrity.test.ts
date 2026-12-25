// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import type { PracticeQuestion } from "../src/lib/grammar";
import {
  assessInteractiveAnswer,
  validateInteractiveQuestion,
} from "../src/lib/interactive-practice";
import {
  appendQuizAttempt,
  readQuizMeta,
  quizRevision,
  type QuizAttemptEvent,
} from "../src/lib/quiz-attempts";
import { assertFreshQuizIntegrity } from "../src/lib/quiz-integrity";
import { validateQuizDiagnosis } from "../src/lib/quiz-diagnosis";
import { reviewAndRepairQuiz } from "../src/lib/server/quiz-review";
import { grammarExerciseSetSchema } from "../src/lib/generated-content";

const question: PracticeQuestion = {
  id: "q1",
  question: "Complétez la forme.",
  instruction: "Complétez uniquement le verbe au présent.",
  sourceText: "Je ___ français.",
  answerMode: "word",
  practiceFormat: "typed_gap",
  responseType: "text",
  expectedAnswer: "parle",
  acceptedAnswers: ["parle"],
  options: [],
  correctIndex: 0,
  explanation: "Avec je, parler prend la terminaison e au présent.",
  learningObjective: "Former le présent avec je",
  grammarTargets: ["présent", "terminaison e"],
  gradingPolicy: "grammar_strict",
};

test("grammar preserves meaningful accents and endings; accepted alternatives remain valid", () => {
  assert.equal(
    assessInteractiveAnswer(question, undefined, "parle").verdict,
    "correct",
  );
  for (const text of ["parlé", "parles", "parlais"])
    assert.equal(
      assessInteractiveAnswer(question, undefined, text).verdict,
      "incorrect",
    );
  assert.equal(
    assessInteractiveAnswer(
      { ...question, expectedAnswer: "sûr" },
      undefined,
      "sur",
    ).verdict,
    "incorrect",
  );
  assert.equal(
    assessInteractiveAnswer(
      {
        ...question,
        expectedAnswer: "Je suis allé.",
        acceptedAnswers: ["Je suis allée."],
      },
      undefined,
      "Je suis allée.",
    ).verdict,
    "correct",
  );
});

test("fresh questions require explicit task, target and every choice diagnostic", () => {
  assert.doesNotThrow(() => assertFreshQuizIntegrity([question]));
  assert.throws(() =>
    assertFreshQuizIntegrity([{ ...question, instruction: undefined }]),
  );
  assert.throws(() => assertFreshQuizIntegrity([question, question]));
  for (const options of [
    ["parle", "parles"],
    ["parle", "parles", "parlons"],
  ]) {
    const choice: PracticeQuestion = {
      ...question,
      practiceFormat: "choice",
      responseType: "choice",
      answerMode: "selection",
      options,
      feedbackRules: options.map((answer) => ({
        answer,
        explanation: "Vérifiez la personne du sujet dans cette phrase.",
        explanationEnglish: "Check the subject.",
      })),
    };
    assert.equal(validateInteractiveQuestion(choice), true);
    assert.doesNotThrow(() => assertFreshQuizIntegrity([choice]));
    assert.throws(() =>
      assertFreshQuizIntegrity([{ ...choice, feedbackRules: [] }]),
    );
  }
  assert.throws(() =>
    assertFreshQuizIntegrity([
      {
        ...question,
        practiceFormat: "repair",
        answerMode: "sentence",
        sourceText: "parle",
        correctedSentence: "parle",
      },
    ]),
  );
});

test("retry events preserve previous outcomes, original snapshots and unrelated metadata", async () => {
  const revision = await quizRevision(question);
  assert.equal(revision, await quizRevision(question));
  assert.notEqual(
    revision,
    await quizRevision({ ...question, expectedAnswer: "parles" }),
  );
  const event: QuizAttemptEvent = {
    id: "first",
    questionId: question.id,
    questionRevision: revision,
    createdAt: new Date().toISOString(),
    responseText: "parlé",
    correct: false,
    verdict: "incorrect",
    gradingVersion: "test",
    questionSnapshot: question,
  };
  const first = appendQuizAttempt(
    JSON.stringify({ quizContext: { level: "A1" } }),
    event,
  );
  const second = appendQuizAttempt(first.metaJson, {
    ...event,
    id: "second",
    correct: true,
    verdict: "correct",
    responseText: "parle",
  });
  assert.equal(second.firstAttemptCorrect, false);
  assert.equal(second.attemptNumber, 2);
  assert.equal(
    readQuizMeta(second.metaJson).quizAttempts[0].responseText,
    "parlé",
  );
  assert.deepEqual(readQuizMeta(second.metaJson).quizContext, { level: "A1" });
});

test("AI diagnosis must quote actual answer; ambiguity does not become a forced correction", () => {
  const context = {
    question,
    responseText: "parlé",
    correct: false,
    lessonContext: "Présent",
    level: "A1",
  };
  const diagnosis = {
    status: "explained",
    diagnosis: "Vous avez utilisé un participe passé.",
    rule: "Au présent, je parle prend e.",
    evidence: ["Le sujet est je."],
    minimalChange: {
      before: "parlé",
      after: "parle",
      reason: "Remplacez le participe par le présent.",
    },
    nextStep: "Repérez le sujet avant la terminaison.",
  };
  assert.doesNotThrow(() => validateQuizDiagnosis(diagnosis, context));
  assert.throws(() =>
    validateQuizDiagnosis(
      {
        ...diagnosis,
        minimalChange: { ...diagnosis.minimalChange, before: "parlais" },
      },
      context,
    ),
  );
  assert.equal(
    validateQuizDiagnosis(
      { ...diagnosis, status: "question_needs_review", minimalChange: null },
      context,
    ).status,
    "question_needs_review",
  );
});

test("independent review repairs once, rejects malformed reviews and never saves unapproved drafts", async () => {
  const draft = grammarExerciseSetSchema.parse({
    titleFrench: "Présent",
    instructionsFrench: "Complétez.",
    questions: Array.from({ length: 4 }, (_, index) => ({
      ...question,
      id: `q${index + 1}`,
      explanationEnglish: "Use the present ending with je.",
    })),
  });
  let reviews = 0,
    repairs = 0;
  const result = await reviewAndRepairQuiz(
    draft,
    {},
    async () =>
      JSON.stringify(
        ++reviews === 1
          ? {
              approved: false,
              issues: [
                { questionId: "q1", reason: "Précisez le contexte temporel." },
              ],
            }
          : { approved: true, issues: [] },
      ),
    async () => {
      repairs++;
      return draft;
    },
  );
  assert.equal(repairs, 1);
  assert.equal(result.metadata.passes, 2);
  let invalidCalls = 0;
  await assert.rejects(() =>
    reviewAndRepairQuiz(
      draft,
      {},
      async () => {
        invalidCalls++;
        return '{"approved":true,"issues":[{"questionId":"unknown","reason":"Question ambiguë."}]}';
      },
      async () => draft,
    ),
  );
  assert.equal(invalidCalls, 2);
  // One question still in dispute at the end leaves; when most of them are, nothing is saved.
  const disputing = (...ids: string[]) => reviewAndRepairQuiz(draft, {}, async () => JSON.stringify({ approved: false, issues: ids.map((questionId) => ({ questionId, reason: "Le problème demeure dans la question." })) }), async () => draft);
  assert.deepEqual((await disputing("q1")).set.questions.map((one) => one.id), ["q2", "q3", "q4"]);
  await assert.rejects(() => disputing("q1", "q2"));
});

test("dialogue gap label drift resolves only when requested formats permit gap fills", async () => {
  const { normalizeGeneratedQuizForSelection } =
    await import("../src/lib/ai/normalize-quiz");
  const { gapModel } = await import("../src/lib/practice-presentation");
  const gap: PracticeQuestion = {
    ...question,
    id: "q5",
    practiceFormat: "dialogue",
    question: "Complète la réponse avec les mots manquants.",
    instruction:
      "Complète avec le futur proche de passer ; écris uniquement les mots manquants.",
    sourceText:
      "A : Vous avez réservé l’hôtel ? B : Oui, nous ____ deux nuits à Nantes.",
    expectedAnswer: "allons passer",
    acceptedAnswers: ["allons passer"],
    learningObjective: "Former le futur proche dans un projet décidé",
    grammarTargets: ["futur proche"],
  };
  const normalize = (q: PracticeQuestion, format: string) =>
    (
      normalizeGeneratedQuizForSelection({ questions: [q] }, format) as {
        questions: PracticeQuestion[];
      }
    ).questions[0];
  for (const format of ["mixed", "typed_gap", "choice,typed_gap"]) {
    const normalized = normalize(gap, format);
    assert.equal(normalized.practiceFormat, "typed_gap");
    assert.equal(normalized.sourceText, gap.sourceText);
    assert.equal(normalized.expectedAnswer, gap.expectedAnswer);
    assert.equal(normalized.instruction, gap.instruction);
    assert.doesNotThrow(() => assertFreshQuizIntegrity([normalized]));
    assert.equal(gapModel(normalized), "allons passer");
    assert.equal(
      assessInteractiveAnswer(normalized, undefined, "allons passer").verdict,
      "correct",
    );
    assert.equal(
      assessInteractiveAnswer(normalized, undefined, "allions passer").verdict,
      "incorrect",
    );
  }
  assert.equal(gap.practiceFormat, "dialogue");
  for (const format of ["dialogue", "choice,dialogue"]) {
    const normalized = normalize(gap, format);
    assert.equal(normalized.practiceFormat, "dialogue");
    assert.throws(
      () => assertFreshQuizIntegrity([normalized]),
      /phrase complète/,
    );
  }
  for (const sourceText of [
    "Nous ____ deux nuits et nous ____ demain.",
    "Nous passons deux nuits.",
  ]) {
    assert.equal(
      normalize({ ...gap, sourceText }, "mixed").practiceFormat,
      "dialogue",
    );
  }
  const reply = {
    ...gap,
    answerMode: "sentence" as const,
    sourceText: "A : Quel est votre projet ?",
    expectedAnswer: "Nous allons passer deux nuits à Nantes.",
  };
  assert.equal(normalize(reply, "mixed").practiceFormat, "dialogue");
  assert.equal(
    normalize(
      { ...gap, expectedAnswer: undefined, acceptedAnswers: [] },
      "mixed",
    ).practiceFormat,
    "dialogue",
  );
});

test("quiz integrity reports defects across questions in one repair request", () => {
  const badChoice: PracticeQuestion = {
    ...question,
    id: "bad-choice",
    practiceFormat: "choice",
    responseType: "choice",
    answerMode: "selection",
    options: ["parle", "parles"],
    feedbackRules: [],
  };
  const badReply: PracticeQuestion = {
    ...question,
    id: "bad-reply",
    practiceFormat: "dialogue",
    sourceText: "Que proposes-tu ?",
    expectedAnswer: "Nous partirons demain.",
  };
  assert.throws(
    () => assertFreshQuizIntegrity([badChoice, badReply]),
    (error: Error) =>
      error.message.includes("bad-choice") &&
      error.message.includes("bad-reply"),
  );
});

test("missing option diagnostics repair independently without rewriting questions", async () => {
  const { completeQuizChoiceFeedback } =
    await import("../src/lib/server/quiz-feedback-repair");
  const choice: PracticeQuestion = {
    ...question,
    practiceFormat: "choice",
    responseType: "choice",
    answerMode: "selection",
    options: ["parle", "parles"],
    feedbackRules: [],
  };
  const set = grammarExerciseSetSchema.parse({
    titleFrench: "Série ciblée",
    instructionsFrench: "Choisissez les formes adaptées.",
    questions: [
      choice,
      ...[2, 3, 4].map((id) => ({ ...question, id: `q${id}` })),
    ],
  });
  let calls = 0;
  const repaired = await completeQuizChoiceFeedback(set, {}, async (prompt) => {
    calls++;
    assert.ok(prompt.includes("parles"));
    return JSON.stringify({
      questions: [
        {
          id: "q1",
          sourceText: "Do not replace",
          correctIndex: 1,
          feedbackRules: choice.options.map((answer) => ({
            answer,
            explanation: "Le sujet je exige la terminaison e.",
            explanationEnglish: "Check the subject ending.",
          })),
        },
      ],
    });
  });
  assert.equal(calls, 1);
  assert.deepEqual(
    { ...repaired.questions[0], feedbackRules: [] },
    set.questions[0],
  );
  assert.deepEqual(repaired.questions.slice(1), set.questions.slice(1));
  assert.deepEqual(set.questions[0].feedbackRules, []);
  assert.doesNotThrow(() => assertFreshQuizIntegrity(repaired.questions));
  assert.equal(
    await completeQuizChoiceFeedback(repaired, {}, async () => {
      throw new Error("No repair expected");
    }),
    repaired,
  );
  await assert.rejects(
    () =>
      completeQuizChoiceFeedback(set, {}, async () =>
        JSON.stringify({
          questions: [
            {
              id: "q1",
              feedbackRules: ["invented", "invented"].map((answer) => ({
                answer,
                explanation: "Wrong option references remain invalid.",
                explanationEnglish: "Wrong references.",
              })),
            },
          ],
        }),
      ),
    /copiez chaque option/,
  );
});

test("mixed Studio quizzes request a balanced grammar-only selection while preserving explicit formats", async () => {
  const { studioQuizAuthoringFormats } =
    await import("../src/lib/grammar-lab/studio-quiz-formats");
  for (const count of [4, 6, 8, 10]) {
    const formats = studioQuizAuthoringFormats("mixed", count).split(",");
    assert.equal(formats.length, 3);
    assert.ok(formats.includes("choice"));
    for (const typed of ["typed_gap", "repair", "transform"]) assert.equal(formats.includes(typed), false);
    assert.equal(formats.includes("conversation_gaps"), false);
    assert.equal(formats.includes("listening_gaps"), false);
  }
  assert.equal(
    studioQuizAuthoringFormats("conversation_gaps", 6),
    "conversation_gaps",
  );
  assert.equal(
    studioQuizAuthoringFormats("dialogue,listen_repeat", 4),
    "dialogue,listen_repeat",
  );
});

test("unchanged correction sources report their real defect instead of a missing answer", async () => {
  const { grammarQuestionSchema } =
    await import("../src/lib/generated-content");
  const q = {
    ...question,
    practiceFormat: "repair",
    answerMode: "sentence",
    sourceText: "Mes collègues prendront le bus.",
    expectedAnswer: "Mes collègues prendront le bus.",
    question: "Corrigez le radical du futur.",
  };
  const result = grammarQuestionSchema.safeParse(q);
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(
      result.error.issues.some(
        (issue) =>
          issue.path.includes("sourceText") &&
          issue.message.includes("véritable faute"),
      ),
    );
    assert.equal(
      result.error.issues.some((issue) =>
        issue.message.includes("expectedAnswer est obligatoire"),
      ),
      false,
    );
  }
});

test("reviewer repairs preserve uncited questions and reject format drift or unknown IDs", async () => {
  const { repairQuizQuestions } =
    await import("../src/lib/server/quiz-question-repair");
  const set = grammarExerciseSetSchema.parse({
    titleFrench: "Série ciblée",
    instructionsFrench: "Complétez les formes adaptées.",
    questions: [1, 2, 3, 4].map((id) => ({ ...question, id: `q${id}` })),
  });
  const issues = JSON.stringify([
    { questionId: "q2", reason: "Clarifier l’explication de cette forme." },
  ]);
  const replacement = {
    ...set.questions[1],
    explanation: "Le sujet je exige la terminaison e au présent.",
  };
  const validate = (v: unknown) => {
    const result = grammarExerciseSetSchema.parse(v);
    assertFreshQuizIntegrity(result.questions);
    return result;
  };
  const repaired = await repairQuizQuestions(
    set,
    issues,
    {},
    async () =>
      JSON.stringify({
        questions: [replacement],
        gapSentences: [
          { id: "q2", sentence: "Je parle français.", answerOccurrence: 0 },
        ],
        titleFrench: "Ignore this metadata change",
      }),
    validate,
  );
  assert.equal(repaired.titleFrench, set.titleFrench);
  assert.deepEqual(repaired.questions[0], set.questions[0]);
  assert.deepEqual(repaired.questions.slice(2), set.questions.slice(2));
  assert.equal(repaired.questions[1].explanation, replacement.explanation);
  assert.notEqual(set.questions[1].explanation, replacement.explanation);
  await assert.rejects(
    () =>
      repairQuizQuestions(
        set,
        issues,
        {},
        async () =>
          JSON.stringify({
            questions: [{ ...replacement, practiceFormat: "dialogue" }],
          }),
        validate,
      ),
    /Conservez practiceFormat/,
  );
  await assert.rejects(
    () =>
      repairQuizQuestions(
        set,
        issues,
        {},
        async () =>
          JSON.stringify({ questions: [{ ...replacement, id: "invented" }] }),
        validate,
      ),
    /identifiant ciblé/,
  );
});

test("independent quiz review gives successive pedagogical findings two bounded targeted repairs", async () => {
  const draft = grammarExerciseSetSchema.parse({
    titleFrench: "Série ciblée",
    instructionsFrench: "Complétez les formes adaptées.",
    questions: [1, 2, 3, 4].map((id) => ({ ...question, id: `q${id}` })),
  });
  let reviews = 0,
    repairs = 0;
  const result = await reviewAndRepairQuiz(
    draft,
    {},
    async () => {
      reviews++;
      return JSON.stringify(
        reviews < 3
          ? {
              approved: false,
              issues: [
                {
                  questionId: `q${reviews}`,
                  reason: "Préciser le contexte de cette question.",
                },
              ],
            }
          : { approved: true, issues: [] },
      );
    },
    async (_issues, current) => {
      assert.equal(
        current.titleFrench,
        repairs === 0 ? draft.titleFrench : "Réparation 1",
      );
      repairs++;
      return { ...current, titleFrench: `Réparation ${repairs}` };
    },
  );
  assert.equal(repairs, 2);
  assert.equal(reviews, 3);
  assert.equal(result.metadata.passes, 3);
  assert.equal(result.set.titleFrench, "Réparation 2");
});

test("repaired gaps are constructed from the full correct sentence and exact answer occurrence", async () => {
  const { quizGapSource, repairQuizQuestions } =
    await import("../src/lib/server/quiz-question-repair");
  const sentence =
    "Après la réunion, Samir veut y réfléchir avant de répondre.";
  assert.equal(
    quizGapSource(sentence, "y", 0),
    "Après la réunion, Samir veut ____ réfléchir avant de répondre.",
  );
  assert.equal(
    quizGapSource("Il y pense, puis y retourne.", "y", 1),
    "Il y pense, puis ____ retourne.",
  );
  assert.throws(() => quizGapSource(sentence, "absent", 0));
  assert.throws(() => quizGapSource(sentence, "y", -1));
  assert.throws(() => quizGapSource("Samir veut ____ réfléchir.", "y", 0));
  const gap = {
    ...question,
    id: "gap",
    question: "Ancienne phrase incorrecte",
    sourceText: "Samir veut réfléchir ____ la proposition.",
    expectedAnswer: "y",
    acceptedAnswers: ["y"],
  };
  const set = grammarExerciseSetSchema.parse({
    titleFrench: "Les pronoms",
    instructionsFrench: "Complétez les phrases.",
    questions: [gap, ...[2, 3, 4].map((id) => ({ ...question, id: `q${id}` }))],
  });
  const result = await repairQuizQuestions(
    set,
    JSON.stringify([
      {
        questionId: "gap",
        reason: "La réponse produit réfléchir y la proposition.",
      },
    ]),
    {},
    async () =>
      JSON.stringify({
        questions: [
          {
            ...set.questions[0],
            instruction:
              "Écrivez uniquement le pronom qui reprend à la proposition.",
            sourceText: "Ne pas conserver cette source invalide.",
          },
        ],
        gapSentences: [{ id: "gap", sentence, answerOccurrence: 0 }],
      }),
    grammarExerciseSetSchema.parse,
  );
  assert.equal(
    result.questions[0].sourceText,
    "Après la réunion, Samir veut ____ réfléchir avant de répondre.",
  );
  assert.equal(result.questions[0].correctedSentence, sentence);
  assert.equal(
    result.questions[0].question,
    `${result.questions[0].instruction} : ${result.questions[0].sourceText}`,
  );
  assert.doesNotThrow(() => assertFreshQuizIntegrity(result.questions));
  assert.deepEqual(result.questions.slice(1), set.questions.slice(1));
});

test("ambiguity repairs cannot retain both choices and vague prompts while changing only feedback", async () => {
  const { repairQuizQuestions } =
    await import("../src/lib/server/quiz-question-repair");
  const choice = {
    ...question,
    id: "ambiguous",
    practiceFormat: "choice",
    responseType: "choice",
    answerMode: "selection",
    instruction: "Quelle phrase reprend le lieu ?",
    question: "Quelle phrase indique la consultation au même endroit ?",
    options: [
      "Elle va y consulter le dossier.",
      "Elle y va consulter le dossier.",
    ],
    feedbackRules: [],
  };
  const set = grammarExerciseSetSchema.parse({
    titleFrench: "Les pronoms",
    instructionsFrench: "Choisissez la phrase adaptée.",
    questions: [
      choice,
      ...[2, 3, 4].map((id) => ({ ...question, id: `q${id}` })),
    ],
  });
  const issues = JSON.stringify([
    {
      questionId: "ambiguous",
      reason: "Deux choix peuvent répondre à la question.",
    },
  ]);
  const patch = {
    ...set.questions[0],
    sourceText: "Un nouveau lieu sans changer la tâche.",
  };
  await assert.rejects(
    () =>
      repairQuizQuestions(
        set,
        issues,
        {},
        async () => JSON.stringify({ questions: [patch] }),
        grammarExerciseSetSchema.parse,
      ),
    /instruction ET question/,
  );
  const narrowed = {
    ...patch,
    instruction:
      "Choisissez la phrase où y est placé immédiatement devant consulter.",
    question:
      "Quelle phrase place y immédiatement devant l’infinitif consulter ?",
  };
  const repaired = await repairQuizQuestions(
    set,
    issues,
    {},
    async () => JSON.stringify({ questions: [narrowed] }),
    grammarExerciseSetSchema.parse,
  );
  assert.equal(repaired.questions[0].instruction, narrowed.instruction);
  assert.deepEqual(repaired.questions.slice(1), set.questions.slice(1));
});
