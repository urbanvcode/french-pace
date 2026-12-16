// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { activitiesFor } from "@/lib/schedule/planner";
import {
  examSessionKinds,
  metric,
  type DataStatistics,
} from "@/lib/data-statistics";

export async function readDataStatistics(): Promise<DataStatistics> {
  const [
    lessons,
    words,
    lists,
    packs,
    dailySets,
    grammar,
    exercises,
    daily,
    dailyAttempts,
    writing,
    writingResults,
    writingDrafts,
    assistance,
    speaking,
    speakingResults,
    tutorConversations,
    tutorNotes,
    sessions,
    reviews,
    essentials,
    plans,
    days,
    stories,
    newsDone,
    newsPacks,
    digests,
    editions,
    quizAttempts,
  ] = await Promise.all([
    db.lesson.findMany({
      select: {
        id: true,
        primarySkill: true,
        _count: { select: { sentences: true } },
      },
    }),
    db.vocabularyItem.groupBy({ by: ["status"], _count: true }),
    db.vocabularyList.count(),
    db.vocabularyPack.count(),
    db.dailyWordSet.count(),
    db.grammarLesson.count(),
    db.grammarExerciseSet.count(),
    db.dailyConversation.count(),
    db.dailyConversationAttempt.findMany({ select: { completedAt: true } }),
    db.writingPrompt.count(),
    db.writingSubmission.count(),
    db.writingDraft.count(),
    db.writingAssistVersion.count(),
    db.speakingPrompt.count(),
    db.speakingSubmission.count(),
    db.tutorConversation.count(),
    db.tutorNote.count(),
    db.practiceSession.findMany({
      select: {
        kind: true,
        status: true,
        questionCount: true,
        _count: { select: { answers: true } },
      },
    }),
    db.reviewLog.count(),
    db.vocabularyEssentialProgress.count(),
    db.studySchedule.count(),
    db.scheduleDay.findMany(),
    db.newsStory.count(),
    db.newsProgress.count({ where: { completedAt: { not: null } } }),
    db.newsStudyPack.count(),
    db.newsDailyDigest.count(),
    db.newsEdition.count(),
    db.quizAttempt.findMany({ select: { lessonId: true } }),
  ]);
  const wordTotal = words.reduce((sum, row) => sum + row._count, 0);
  const mastered = words.find((row) => row.status === "mastered")?._count || 0;
  const revision = sessions.filter(
    (row) => !examSessionKinds.includes(row.kind),
  );
  const grammarSessions = sessions.filter((row) => row.kind === "grammar");
  const examSets = sessions.filter((row) =>
    ["reading_exam_set", "competency_exam_set"].includes(row.kind),
  );
  const examDrafts = sessions.filter((row) =>
    ["reading_exam_draft", "competency_exam_draft"].includes(row.kind),
  );
  const examAttempts = sessions.filter((row) =>
    ["reading_exam_attempt", "competency_exam_attempt"].includes(row.kind),
  );
  const activities = days
    .filter((day) => !day.isRestDay)
    .flatMap(activitiesFor);
  const done = activities.filter((activity) => activity.checked).length;
  const stats: DataStatistics = {
    "text-analysis": {
      metrics: [metric("analyses", "analyses", await db.textAnalysis.count()), metric("sections enregistrées", "saved sections", await db.textAnalysisChunk.count({ where: { resultJson: { not: null } } }))],
    },
    lessons: {
      metrics: [
        metric("leçons", "lessons", lessons.length),
        metric(
          "phrases analysées",
          "analysed sentences",
          lessons.reduce((sum, row) => sum + row._count.sentences, 0),
        ),
        metric("quiz enregistrés", "saved quizzes", quizAttempts.length),
      ],
    },
    vocabulary: {
      metrics: [
        metric("mots", "words", wordTotal),
        metric("listes", "lists", lists),
        metric("packs et séries", "packs and daily sets", packs + dailySets),
        metric(
          "thèmes essentiels ouverts",
          "opened Essentials topics",
          essentials,
        ),
      ],
      progress: {
        fr: "Mots marqués maîtrisés",
        en: "Words marked mastered",
        value: mastered,
        total: wordTotal,
      },
    },
    grammar: {
      metrics: [
        metric("notions", "topics", grammar),
        metric("séries d’exercices", "exercise sets", exercises),
        metric("séances", "sessions", grammarSessions.length),
      ],
      progress: {
        fr: "Séances terminées",
        en: "Completed sessions",
        value: grammarSessions.filter((row) => row.status === "completed")
          .length,
        total: grammarSessions.length,
      },
    },
    daily: {
      metrics: [
        metric("conversations", "conversations", daily),
        metric("tentatives", "attempts", dailyAttempts.length),
      ],
      progress: {
        fr: "Tentatives terminées",
        en: "Completed attempts",
        value: dailyAttempts.filter((row) => row.completedAt).length,
        total: dailyAttempts.length,
      },
    },
    writing: {
      metrics: [
        metric("sujets", "prompts", writing),
        metric("brouillons", "drafts", writingDrafts),
        metric("évaluations", "evaluations", writingResults),
        metric("versions assistées", "assisted versions", assistance),
      ],
    },
    tutor: {
      metrics: [
        metric("conversations", "conversations", tutorConversations),
        metric("notes", "notes", tutorNotes),
      ],
    },
    speaking: {
      metrics: [
        metric("sujets", "prompts", speaking),
        metric("résultats évalués", "evaluated results", speakingResults),
      ],
    },
    exams: {
      metrics: [
        metric("séries d’examen", "exam sets", examSets.length),
        metric("générations en cours", "generation drafts", examDrafts.length),
        metric("tentatives", "attempts", examAttempts.length),
      ],
      progress: {
        fr: "Tentatives terminées",
        en: "Completed attempts",
        value: examAttempts.filter((row) => row.status === "completed").length,
        total: examAttempts.length,
      },
    },
    revision: {
      metrics: [
        metric("séances hors examens", "non-exam sessions", revision.length),
        metric(
          "réponses",
          "answers",
          revision.reduce((sum, row) => sum + row._count.answers, 0),
        ),
        metric("révisions de mots", "word reviews", reviews),
      ],
      progress: {
        fr: "Séances terminées",
        en: "Completed sessions",
        value: revision.filter((row) => row.status === "completed").length,
        total: revision.length,
      },
    },
    planner: {
      metrics: [
        metric("programmes", "programmes", plans),
        metric(
          "jours d’étude",
          "study days",
          days.filter((day) => !day.isRestDay).length,
        ),
        metric(
          "activités restantes",
          "remaining activities",
          activities.length - done,
        ),
      ],
      progress: {
        fr: "Activités validées",
        en: "Validated activities",
        value: done,
        total: activities.length,
      },
    },
    news: {
      metrics: [
        metric("articles", "articles", stories),
        metric("éditions", "editions", editions),
        metric("fiches d’étude", "study packs", newsPacks),
        metric("résumés du jour", "daily digests", digests),
      ],
      progress: {
        fr: "Articles terminés",
        en: "Completed articles",
        value: newsDone,
        total: stories,
      },
    },
  };
  for (const skill of ["reading", "listening"]) {
    const content = lessons.filter((row) => row.primarySkill === skill);
    const ids = new Set(content.map((row) => row.id));
    stats[skill] = {
      metrics: [
        metric("leçons", "lessons", content.length),
        metric(
          "phrases",
          "sentences",
          content.reduce((sum, row) => sum + row._count.sentences, 0),
        ),
        metric(
          "quiz enregistrés",
          "saved quizzes",
          quizAttempts.filter((row) => ids.has(row.lessonId)).length,
        ),
      ],
    };
  }
  return stats;
}
