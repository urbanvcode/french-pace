// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  correctedPracticeSentence,
  practiceModelAudio,
  diagnosePracticeAnswer,
  gapModel,
  acceptedGapAnswers,
  practicePrompt,
  repairExplicitTransformation,
  repairConversationDuplicates,
  correctionPrompt,
  repairTypedGap,
  noOpCorrectionAnswer,
  scrambleSentenceTiles,
} from "./practice-presentation";
import {
  assessInteractiveAnswer,
  interactiveExpectedAnswer,
  practiceIsTypedOnly,
  publicInteractiveFields,
} from "@/lib/interactive-practice";
import { db } from "./db";
import type { PracticeQuestion } from "./grammar";
import {
  generatedGrammarSchema,
  grammarExerciseSetSchema,
} from "./generated-content";
import { wordDetailsSchema } from "./vocabulary";
import {
  appendQuizAttempt,
  repeatedAttempt,
  quizRevision,
  QUIZ_GRADING_VERSION,
  readQuizMeta,
  type QuizAttemptEvent,
} from "./quiz-attempts";
export function publicQuestion(q: PracticeQuestion) {
  q = repairTypedGap(q);
  return {
    ...publicInteractiveFields(q),
    ...practiceModelAudio(q),
    id: q.id,
    questionType: q.questionType,
    section: (q as { section?: string }).section,
    question: correctionPrompt(q).question,
    questionEnglish: q.questionEnglish,
    errorSpan:
      correctionPrompt(q).errorSpan ||
      (/^identifiez/iu.test(q.question) && q.question.includes("parce que de")
        ? "parce que de"
        : undefined),
    options: q.options,
    optionsEnglish: q.optionsEnglish,
  };
}
export async function resumePracticeAudio(sessionId: string) {
  const session = await db.practiceSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { answers: true },
  });
  const fullQuestions = (
    JSON.parse(session.questionsJson) as PracticeQuestion[]
  )
    .map(repairExplicitTransformation)
    .map(repairConversationDuplicates);
  const events = readQuizMeta(session.metaJson).quizAttempts;
  const recorded = Object.fromEntries(
    session.answers.flatMap((answer) => {
      const q = fullQuestions.find((q) => q.id === answer.questionId);
      if (!q) return [];
      const attempts = events.filter((e) => e.questionId === q.id),
        last = attempts.at(-1);
      const verdict =
        last?.verdict || (answer.correct ? "correct" : "incorrect");
      const diagnosis = diagnosePracticeAnswer(
        q,
        answer.answer >= 0 ? answer.answer : undefined,
        answer.responseText || undefined,
        verdict,
      );
      return [
        [
          q.id,
          {
            choice: answer.answer,
            responseText: answer.responseText || "",
            feedback: {
              correct: answer.correct,
              verdict,
              correctIndex: q.correctIndex,
              expectedAnswer:
                q.responseType === "text"
                  ? gapModel(q)
                  : interactiveExpectedAnswer(q),
              correctedSentence: correctedPracticeSentence(q),
              correctedQuestion: {
                ...publicQuestion(q),
                expectedAnswer: q.expectedAnswer,
                blanks: q.blanks,
                gaps: q.gaps,
                pairs: q.pairs,
              },
              explanation: diagnosis.explanation,
              explanationEnglish: diagnosis.explanationEnglish,
              score: session.score,
              answered: session.answers.length,
              total: fullQuestions.length,
              attemptId: last?.id,
              questionRevision: last?.questionRevision,
              attemptNumber: attempts.length || 1,
              firstAttemptCorrect: attempts[0]?.correct ?? answer.correct,
            },
          },
        ],
      ];
    }),
  );
  return {
    id: session.id,
    questions: fullQuestions.map(publicQuestion),
    recorded,
  };
}
export async function createPractice(
  kind: "vocabulary" | "grammar",
  reference?: string,
  exerciseSetId?: string,
) {
  let questions: PracticeQuestion[] = [];
  let lessonContext: { lessonJson: string; level: string } | undefined;
  if (kind === "grammar") {
    if (!reference) throw new Error("Choisissez une leçon de grammaire.");
    const lesson = await db.grammarLesson.findUnique({
      where: { id: reference },
    });
    if (!lesson) throw new Error("Leçon de grammaire introuvable.");
    lessonContext = { lessonJson: lesson.lessonJson, level: lesson.level };
    if (exerciseSetId) {
      const exerciseSet = await db.grammarExerciseSet.findUnique({
        where: { id: exerciseSetId },
      });
      if (!exerciseSet || exerciseSet.lessonId !== lesson.id)
        throw new Error("Cette série ne correspond pas à la leçon.");
      questions = grammarExerciseSetSchema.parse({
        titleFrench: exerciseSet.titleFrench,
        instructionsFrench: exerciseSet.instructionsFrench,
        questions: JSON.parse(exerciseSet.questionsJson),
      }).questions;
    } else {
      questions = generatedGrammarSchema.parse(
        JSON.parse(lesson.lessonJson),
      ).questions;
    }
  } else {
    let ids: string[] | undefined;
    if (reference && reference !== "all" && reference !== "due") {
      const set = await db.dailyWordSet.findUnique({
        where: { id: reference },
        select: { wordIdsJson: true },
      });
      const pack = set
        ? null
        : await db.vocabularyPack.findUnique({
            where: { id: reference },
            select: { wordIdsJson: true },
          });
      const wordIdsJson = set?.wordIdsJson ?? pack?.wordIdsJson;
      if (!wordIdsJson) throw new Error("Série de vocabulaire introuvable.");
      try {
        const parsed: unknown = JSON.parse(wordIdsJson);
        if (
          !Array.isArray(parsed) ||
          parsed.some((id) => typeof id !== "string")
        )
          throw new Error();
        ids = parsed;
      } catch {
        throw new Error("Cette série contient une liste de mots invalide.");
      }
    }
    const words = await db.vocabularyItem.findMany({
      where: {
        saved: true,
        ...(ids ? { id: { in: ids } } : {}),
        ...(reference === "due" ? { nextReviewDate: { lte: new Date() } } : {}),
      },
      orderBy: { nextReviewDate: "asc" },
    });
    const pool = await db.vocabularyItem.findMany({
      where: { saved: true },
      orderBy: { createdAt: "asc" },
      take: 500,
    });
    // Shuffle questions each session. Stored snapshots keep grading stable if the collection changes.
    const shuffled = [...words];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const w of shuffled.slice(0, 10)) {
      let details;
      try {
        details = wordDetailsSchema.safeParse(
          JSON.parse(w.detailsJson || "null"),
        );
      } catch {
        details = null;
      }
      if (details?.success && details.data.exercise)
        questions.push({ id: w.id, wordId: w.id, ...details.data.exercise });
      else {
        const distractors = [
          ...new Set(
            pool
              .filter((p) => p.id !== w.id && p.english !== w.english)
              .map((p) => p.english),
          ),
        ].slice(0, 3);
        if (distractors.length < 3) continue;
        const correctIndex = Math.floor(Math.random() * 4);
        const options = [...distractors];
        options.splice(correctIndex, 0, w.english);
        questions.push({
          id: w.id,
          wordId: w.id,
          question: `Dans ce contexte, que signifie « ${w.french} » ?\n${w.contextSentence || ""}`,
          options,
          correctIndex,
          explanation: `« ${w.french} » signifie ici « ${w.english} ». ${w.definitionFrench || w.notes || "Relisez la phrase et repérez les mots qui imposent ce sens."}`,
        });
      }
    }
    if (!questions.length)
      throw new Error(
        reference === "due"
          ? "Aucun mot à réviser ne possède encore de quiz. Essayez toute la collection."
          : "Générez une série ou enregistrez au moins quatre expressions différentes depuis vos leçons.",
      );
  }
  const sessionQuestions = questions
    .map(repairExplicitTransformation)
    .map(repairConversationDuplicates)
    .map((question) => scrambleSentenceTiles(question));
  const session = await db.practiceSession.create({
    data: {
      kind,
      reference,
      ...(exerciseSetId ? { grammarExerciseSetId: exerciseSetId } : {}),
      questionsJson: JSON.stringify(sessionQuestions),
      ...(lessonContext
        ? { metaJson: JSON.stringify({ quizContext: lessonContext }) }
        : {}),
    },
  });
  return {
    id: session.id,
    questions: sessionQuestions.map(publicQuestion),
  };
}
export async function answerPractice(
  sessionId: string,
  questionId: string,
  answer: number | undefined,
  responseText?: string,
  /**
   * How many tries of this question the learner's screen had before this one, as the quiz shell
   * counts them. With the question it names the try, so the same answer sent twice (a double press,
   * a retry after a lost reply) is one try. Left out by old callers, which add a try each time.
   */
  attempt?: number,
) {
  return db.$transaction(async (tx) => {
    const session = await tx.practiceSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    const questions = JSON.parse(session.questionsJson) as PracticeQuestion[];
    const savedQuestion = questions.find((q) => q.id === questionId);
    const q = savedQuestion
      ? repairConversationDuplicates(
          repairExplicitTransformation(savedQuestion),
        )
      : undefined;
    if (!q) throw new Error("Cette question n’appartient pas à cette séance.");
    const model = gapModel(q);
    const hasTypedGap = /_{2,}/u.test(practicePrompt(q).sentence);
    const assessedQuestion =
      q.responseType === "text"
        ? {
            ...q,
            expectedAnswer: model,
            acceptedAnswers: hasTypedGap
              ? acceptedGapAnswers(q)
              : [
                  ...(q.acceptedAnswers || []),
                  correctedPracticeSentence(q),
                  noOpCorrectionAnswer(q),
                ].filter((value): value is string => typeof value === "string"),
          }
        : q;
    let assessment = assessInteractiveAnswer(
      {
        ...assessedQuestion,
        ...(session.kind === "grammar"
          ? { gradingPolicy: "grammar_strict" as const }
          : {}),
      },
      answer,
      responseText,
    );
    const diagnosis = diagnosePracticeAnswer(
      q,
      answer,
      responseText,
      assessment.verdict,
    );
    const correct = assessment.verdict !== "incorrect";
    const questionRevision = await quizRevision(q);
    const repeated = repeatedAttempt(
      session.metaJson,
      questionId,
      attempt,
      answer,
      responseText,
      questionRevision,
    );
    if (repeated) {
      // The log already holds this try: nothing is written, and the score, the saved answer and the
      // count of tries stay as they were. The reply is the stored try's own.
      const answers = await tx.practiceAnswer.findMany({
        where: { sessionId },
      });
      return practiceReply({
        q,
        model,
        diagnosis,
        assessment: {
          ...assessment,
          verdict: repeated.event.verdict,
        },
        correct: repeated.event.correct,
        attemptId: repeated.event.id,
        questionRevision: repeated.event.questionRevision,
        attemptNumber: repeated.attemptNumber,
        firstAttemptCorrect: repeated.firstAttemptCorrect,
        answered: answers.length,
        total: questions.length,
        score: answers.filter((a) => a.correct).length,
      });
    }
    const attemptId = crypto.randomUUID();
    const prior = await tx.practiceAnswer.findUnique({
      where: { sessionId_questionId: { sessionId, questionId } },
    });
    const event: QuizAttemptEvent = {
      id: attemptId,
      questionId,
      questionRevision,
      createdAt: new Date().toISOString(),
      answer,
      responseText,
      correct,
      verdict: assessment.verdict,
      gradingVersion:
        session.kind === "grammar"
          ? QUIZ_GRADING_VERSION
          : "spelling-tolerant-v1",
      questionSnapshot: q,
    };
    const legacy: QuizAttemptEvent | undefined =
      prior &&
      !readQuizMeta(session.metaJson).quizAttempts.some(
        (e) => e.questionId === questionId,
      )
        ? {
            ...event,
            id: `legacy-${prior.id}`,
            createdAt: prior.createdAt.toISOString(),
            answer: prior.answer >= 0 ? prior.answer : undefined,
            responseText: prior.responseText || undefined,
            correct: prior.correct,
            verdict: prior.correct ? "correct" : "incorrect",
            gradingVersion: "legacy",
            legacy: true,
          }
        : undefined;
    const attemptLog = appendQuizAttempt(session.metaJson, event, legacy);
    await tx.practiceAnswer.upsert({
      where: { sessionId_questionId: { sessionId, questionId } },
      create: {
        sessionId,
        questionId,
        answer: answer ?? -1,
        responseText,
        correct,
      },
      update: { answer: answer ?? -1, responseText, correct },
    });
    const answers = await tx.practiceAnswer.findMany({ where: { sessionId } });
    // An old typed question left unanswered can only be read: it doesn't count, and nothing waits for it.
    const counted = questions.filter(
      (item) =>
        !practiceIsTypedOnly(item) ||
        answers.some((entry) => entry.questionId === item.id),
    ).length;
    await tx.practiceSession.update({
      where: { id: sessionId },
      data: {
        metaJson: attemptLog.metaJson,
        questionCount: counted,
        score: answers.filter((a) => a.correct).length,
        status: answers.length === counted ? "completed" : "in_progress",
        completedAt: answers.length === counted ? new Date() : null,
      },
    });
    return practiceReply({
      q,
      model,
      diagnosis,
      assessment,
      correct,
      attemptId,
      questionRevision,
      attemptNumber: attemptLog.attemptNumber,
      firstAttemptCorrect: attemptLog.firstAttemptCorrect,
      answered: answers.length,
      total: questions.length,
      score: answers.filter((a) => a.correct).length,
    });
  });
}

/** What an answer to a question returns, whether it was just stored or was already stored. */
function practiceReply({
  q,
  model,
  diagnosis,
  assessment,
  correct,
  attemptId,
  questionRevision,
  attemptNumber,
  firstAttemptCorrect,
  answered,
  total,
  score,
}: {
  q: PracticeQuestion;
  model: ReturnType<typeof gapModel>;
  diagnosis: ReturnType<typeof diagnosePracticeAnswer>;
  assessment: ReturnType<typeof assessInteractiveAnswer>;
  correct: boolean;
  attemptId: string;
  questionRevision: string;
  attemptNumber: number;
  firstAttemptCorrect: boolean;
  answered: number;
  total: number;
  score: number;
}) {
  return {
    attemptId,
    questionRevision,
    attemptNumber,
    firstAttemptCorrect,
    ...assessment,
    correct,
    expectedAnswer:
      q.responseType === "text" ? model : interactiveExpectedAnswer(q),
    correctedSentence: correctedPracticeSentence(q),
    correctedQuestion: {
      ...publicQuestion(q),
      expectedAnswer: q.expectedAnswer,
      blanks: q.blanks,
      gaps: q.gaps,
      pairs: q.pairs,
    },
    correctIndex: q.correctIndex,
    explanation: diagnosis.explanation,
    mistakeText:
      "mistakeText" in diagnosis ? diagnosis.mistakeText : undefined,
    explanationEnglish: diagnosis.explanationEnglish,
    answered,
    total,
    score,
  };
}
