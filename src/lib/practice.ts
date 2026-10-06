import {
  correctedPracticeSentence,
  practiceModelAudio,
  diagnosePracticeAnswer,
  gapModel,
  acceptedGapAnswers,
  splitPracticePrompt,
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
  publicInteractiveFields,
} from "@/lib/interactive-practice";
import { db } from "./db";
import type { PracticeQuestion } from "./grammar";
import {
  generatedGrammarSchema,
  grammarExerciseSetSchema,
} from "./generated-content";
import { wordDetailsSchema } from "./vocabulary";
export function publicQuestion(q: PracticeQuestion) {
  q = repairTypedGap(q);
  return {
    ...publicInteractiveFields(q),
    ...practiceModelAudio(q),
    id: q.id,
    questionType: q.questionType,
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
  });
  return {
    id: session.id,
    questions: (JSON.parse(session.questionsJson) as PracticeQuestion[])
      .map(repairExplicitTransformation)
      .map(repairConversationDuplicates)
      .map(publicQuestion),
  };
}
export async function createPractice(
  kind: "vocabulary" | "grammar",
  reference?: string,
  exerciseSetId?: string,
) {
  let questions: PracticeQuestion[] = [];
  if (kind === "grammar") {
    if (!reference) throw new Error("Choisissez une leçon de grammaire.");
    const lesson = await db.grammarLesson.findUnique({
      where: { id: reference },
    });
    if (!lesson) throw new Error("Leçon de grammaire introuvable.");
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
      if (details?.success)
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
    const hasTypedGap = /_{2,}/u.test(splitPracticePrompt(q.question).sentence);
    let assessment = assessInteractiveAnswer(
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
        : q,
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
    await tx.practiceSession.update({
      where: { id: sessionId },
      data: {
        questionCount: questions.length,
        score: answers.filter((a) => a.correct).length,
        status:
          answers.length === questions.length ? "completed" : "in_progress",
        completedAt: answers.length === questions.length ? new Date() : null,
      },
    });
    return {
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
      mistakeText: "mistakeText" in diagnosis ? diagnosis.mistakeText : undefined,
      explanationEnglish: diagnosis.explanationEnglish,
      answered: answers.length,
      total: questions.length,
      score: answers.filter((a) => a.correct).length,
    };
  });
}
