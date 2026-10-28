import { db } from "@/lib/db";
import { localDate } from "@/lib/schedule/planner";
import {
  dailyFrenchSchema,
  dailyFrenchTurnCount,
  parseDailyFrenchAnswers,
} from "@/lib/daily-french";
import { NON_PRACTICE_SPEAKING_KINDS } from "@/lib/learning-evidence";

const revisionReference = "revision";

type PlannedActivity = {
  [key: string]: unknown;
  id?: string;
  skill?: string;
  title?: string;
  guidance?: string;
  minutes?: number;
  appLink?: string | null;
  appLinkLabel?: string | null;
  checked?: boolean;
};

export type HomeResumeItem = {
  id: string;
  kind: "revision" | "daily-french";
  title: string;
  description: string;
  href: string;
  updatedAt: string;
};

export type HomePlanPreview = {
  state: "none" | "rest" | "complete" | "next";
  title: string;
  description: string;
  href: string;
  scheduleId?: string;
  dateKey?: string;
  dayCompleted?: boolean;
  activities: Array<{
    id: string;
    title: string;
    description: string;
    source: PlannedActivity;
    minutes?: number;
    checked: boolean;
    href?: string;
    linkLabel?: string;
  }>;
  remainingActivities?: number;
};

export type HomeActivity = {
  id: string;
  kind: "revision" | "conversation" | "quiz" | "writing" | "speaking";
  label: string;
  title: string;
  detail: string;
  href: string;
  occurredAt: string;
};

export type DashboardSummary = {
  dueWords: number;
  savedWords: number;
  grammarLessons: number;
  completedThisWeek: number;
  weeklyActivityTypes: Array<{
    kind: "activity" | "conversation" | "writing" | "speaking";
    label: string;
    count: number;
  }>;
  resumable: HomeResumeItem[];
  plan: HomePlanPreview;
  recent: HomeActivity[];
};

function parseRevisionMeta(value: string | null) {
  try {
    return JSON.parse(value || "{}") as {
      topicTitles?: string[];
      wordTitles?: string[];
    };
  } catch {
    return {};
  }
}

function parseActivities(value: string): PlannedActivity[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is PlannedActivity =>
            !!item &&
            typeof item === "object" &&
            typeof item.title === "string",
        )
      : [];
  } catch {
    return [];
  }
}

function frenchKind(kind: string) {
  if (kind === "vocabulary") return "Vocabulaire";
  if (kind === "grammar") return "Grammaire";
  if (kind === "mixed") return "Vocabulaire et grammaire";
  if (kind === "flashcards") return "Cartes mémoire";
  if (kind === "essentials") return "Repères essentiels";
  return "Révision";
}

function activityDate(value: Date) {
  return value.toISOString();
}

export async function getDashboardSummary(
  now = new Date(),
): Promise<DashboardSummary> {
  // Align the plan preview with the date key used by Planifier.
  const todayKey = localDate(now);
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  // Conversation turns are grouped in their conversation or lesson history;
  // they should not appear as separate activities in the global dashboard feed.
  const speakingActivityWhere = {
    kind: { notIn: ["conversation", ...NON_PRACTICE_SPEAKING_KINDS] },
  };
  const scheduled = await db.scheduledActivityAttempt.findMany({
    where: { completedAt: { gte: since, lte: now } },
    select: { practiceSessionId: true, submissionId: true },
  });
  // A guided activity can also save a practice session or a production.
  // Count that completion once, in the guided category.
  const practiceIds = scheduled.flatMap((item) =>
    item.practiceSessionId ? [item.practiceSessionId] : [],
  );
  const submissionIds = scheduled.flatMap((item) =>
    item.submissionId ? [item.submissionId] : [],
  );

  const [
    dueWords,
    savedWords,
    grammarLessons,
    activeRevision,
    activeConversations,
    today,
    scheduleActivityCount,
    weekCounts,
    revisions,
    conversations,
    quizzes,
    writing,
    speaking,
  ] = await Promise.all([
    db.vocabularyItem.count({
      where: { saved: true, nextReviewDate: { lte: now } },
    }),
    db.vocabularyItem.count({ where: { saved: true } }),
    db.grammarLesson.count(),
    db.practiceSession.findFirst({
      where: { reference: revisionReference, status: "in_progress" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        kind: true,
        questionCount: true,
        metaJson: true,
        createdAt: true,
        answers: { select: { id: true } },
      },
    }),
    db.dailyConversationAttempt.findMany({
      where: { completedAt: null },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 3,
      include: {
        conversation: {
          select: { id: true, titleFrench: true, conversationJson: true },
        },
      },
    }),
    db.scheduleDay.findFirst({
      where: { dateKey: todayKey, schedule: { active: true } },
      orderBy: { schedule: { createdAt: "desc" } },
      select: {
        id: true,
        scheduleId: true,
        dateKey: true,
        isRestDay: true,
        completed: true,
        dayLabel: true,
        totalMinutes: true,
        activitiesJson: true,
      },
    }),
    db.scheduleDay.count({
      where: { dateKey: todayKey, schedule: { active: true } },
    }),
    Promise.all([
      db.practiceSession.count({
        where: {
          reference: revisionReference,
          status: "completed",
          completedAt: { gte: since, lte: now },
          id: { notIn: practiceIds },
        },
      }),
      db.dailyConversationAttempt.count({
        where: { completedAt: { gte: since, lte: now } },
      }),
      db.quizAttempt.count({ where: { createdAt: { gte: since, lte: now } } }),
      db.writingSubmission.count({
        where: {
          submittedAt: { gte: since, lte: now },
          id: { notIn: submissionIds },
        },
      }),
      db.speakingSubmission.count({
        where: {
          ...speakingActivityWhere,
          submittedAt: { gte: since, lte: now },
          id: { notIn: submissionIds },
        },
      }),
      Promise.resolve(scheduled.length),
      db.practiceSession.count({
        where: {
          grammarExerciseSetId: { not: null },
          OR: [{ reference: null }, { reference: { not: revisionReference } }],
          status: "completed",
          completedAt: { gte: since, lte: now },
          id: { notIn: practiceIds },
        },
      }),
    ]),
    db.practiceSession.findMany({
      where: {
        reference: revisionReference,
        status: "completed",
        completedAt: { not: null },
      },
      orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      take: 6,
      select: {
        id: true,
        kind: true,
        completedAt: true,
        score: true,
        questionCount: true,
        metaJson: true,
      },
    }),
    db.dailyConversationAttempt.findMany({
      where: { completedAt: { not: null } },
      orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      take: 6,
      include: {
        conversation: {
          select: { id: true, titleFrench: true, conversationJson: true },
        },
      },
    }),
    db.quizAttempt.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 6,
    }),
    db.writingSubmission.findMany({
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: 6,
      include: { prompt: { select: { id: true, title: true } } },
    }),
    db.speakingSubmission.findMany({
      where: speakingActivityWhere,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: 6,
      include: { prompt: { select: { id: true, title: true } } },
    }),
  ]);
  const quizLessons = quizzes.length
    ? await db.lesson.findMany({
        where: { id: { in: quizzes.map((item) => item.lessonId) } },
        select: { id: true, title: true, primarySkill: true },
      })
    : [];
  const lessonById = new Map(quizLessons.map((lesson) => [lesson.id, lesson]));

  const resumable: HomeResumeItem[] = [];
  if (activeRevision) {
    const meta = parseRevisionMeta(activeRevision.metaJson);
    const topic =
      meta.topicTitles?.filter(Boolean).join(" · ") ||
      meta.wordTitles?.filter(Boolean).slice(0, 3).join(" · ");
    resumable.push({
      id: activeRevision.id,
      kind: "revision",
      title: frenchKind(activeRevision.kind),
      description: `${activeRevision.answers.length} réponse${activeRevision.answers.length === 1 ? "" : "s"} sur ${activeRevision.questionCount || activeRevision.answers.length} · ${topic || "Séance en cours"}`,
      href: "/flashcards?tab=revision",
      updatedAt: activityDate(activeRevision.createdAt),
    });
  }
  for (const attempt of activeConversations) {
    const answers = parseDailyFrenchAnswers(attempt.answersJson);
    const total = dailyFrenchTurnCount(attempt.conversation.conversationJson);
    const answered = Object.keys(answers).length;
    resumable.push({
      id: attempt.id,
      kind: "daily-french",
      title: attempt.conversation.titleFrench,
      description: `${answered} réponse${answered === 1 ? "" : "s"} sur ${total} · Conversation guidée`,
      href: `/daily-french/${encodeURIComponent(attempt.conversation.id)}?attemptId=${encodeURIComponent(attempt.id)}`,
      updatedAt: activityDate(attempt.updatedAt),
    });
  }
  resumable.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  let plan: HomePlanPreview;
  if (!scheduleActivityCount || !today) {
    plan = {
      state: "none",
      title: "Aucun programme pour aujourd’hui",
      description:
        "Créez un parcours dans Planifier ou choisissez librement votre prochaine activité.",
      href: "/schedule",
      activities: [],
    };
  } else if (today.isRestDay) {
    plan = {
      state: "rest",
      title: "Jour de repos prévu",
      description:
        "Votre programme inclut une pause aujourd’hui. Vous pouvez tout de même explorer le français à votre rythme.",
      href: "/schedule",
      activities: [],
    };
  } else {
    const activities = parseActivities(today.activitiesJson);
    const unchecked = activities.find((activity) => !activity.checked);
    if (!unchecked || today.completed) {
      plan = {
        state: "complete",
        title: "Votre programme du jour est terminé",
        description: `${activities.length} activité${activities.length === 1 ? "" : "s"} · ${today.totalMinutes} min prévues`,
        href: "/schedule",
        scheduleId: today.scheduleId,
        dateKey: today.dateKey,
        dayCompleted: today.completed,
        activities: activities.map((activity, index) => ({
          id: activity.id || `activity-${index}`,
          title: activity.title || "Activité",
          description: activity.guidance || "",
          source: activity,
          ...(typeof activity.minutes === "number"
            ? { minutes: activity.minutes }
            : {}),
          checked: !!activity.checked,
          ...(activity.appLink
            ? {
                href: activity.appLink,
                linkLabel: activity.appLinkLabel || "Ouvrir",
              }
            : {}),
        })),
      };
    } else {
      const remainingActivities = activities.filter(
        (activity) => !activity.checked,
      ).length;
      plan = {
        state: "next",
        title: `${remainingActivities} activité${remainingActivities === 1 ? "" : "s"} à faire aujourd’hui`,
        description: `${activities.filter((activity) => activity.checked).length} terminée${activities.filter((activity) => activity.checked).length === 1 ? "" : "s"} · ${today.totalMinutes} min prévues au total`,
        href: "/schedule",
        scheduleId: today.scheduleId,
        dateKey: today.dateKey,
        dayCompleted: today.completed,
        activities: activities.map((activity, index) => ({
          id: activity.id || `activity-${index}`,
          title: activity.title || "Activité",
          description: activity.guidance || "",
          source: activity,
          ...(typeof activity.minutes === "number"
            ? { minutes: activity.minutes }
            : {}),
          checked: !!activity.checked,
          ...(activity.appLink
            ? {
                href: activity.appLink,
                linkLabel: activity.appLinkLabel || "Ouvrir",
              }
            : {}),
        })),
        remainingActivities,
      };
    }
  }

  const recent: HomeActivity[] = [
    ...revisions.flatMap((item): HomeActivity[] =>
      item.completedAt
        ? [
            {
              id: `revision-${item.id}`,
              kind: "revision",
              label: frenchKind(item.kind),
              title:
                parseRevisionMeta(item.metaJson)
                  .topicTitles?.filter(Boolean)
                  .join(" · ") ||
                parseRevisionMeta(item.metaJson)
                  .wordTitles?.filter(Boolean)
                  .slice(0, 3)
                  .join(" · ") ||
                "Séance de révision",
              detail: `${item.score}/${item.questionCount} bonnes réponses`,
              href: "/flashcards?tab=revision",
              occurredAt: activityDate(item.completedAt),
            },
          ]
        : [],
    ),
    ...conversations.flatMap((item): HomeActivity[] =>
      item.completedAt
        ? [
            {
              id: `conversation-${item.id}`,
              kind: "conversation",
              label: "Daily French",
              title: item.conversation.titleFrench,
              detail: (() => {
                let rawContent: unknown;
                try {
                  rawContent = JSON.parse(item.conversation.conversationJson);
                } catch {
                  rawContent = null;
                }
                const content = dailyFrenchSchema.safeParse(rawContent);
                const answers = parseDailyFrenchAnswers(item.answersJson);
                if (!content.success)
                  return `${Object.keys(answers).length} réponses enregistrées`;
                const correct = content.data.turns.reduce(
                  (score, turn, index) =>
                    score +
                    (answers[String(index)] === turn.correctIndex ? 1 : 0),
                  0,
                );
                return `${correct}/${content.data.turns.length} bonnes réponses`;
              })(),
              href: `/daily-french/${encodeURIComponent(item.conversation.id)}?attemptId=${encodeURIComponent(item.id)}`,
              occurredAt: activityDate(item.completedAt),
            },
          ]
        : [],
    ),
    ...quizzes.flatMap((item): HomeActivity[] => {
      const lesson = lessonById.get(item.lessonId);
      if (!lesson) return [];
      return [
        {
          id: `quiz-${item.id}`,
          kind: "quiz",
          label:
            lesson.primarySkill === "listening"
              ? "Compréhension orale"
              : lesson.primarySkill === "reading"
                ? "Compréhension écrite"
                : lesson.primarySkill === "writing"
                  ? "Expression écrite"
                  : lesson.primarySkill,
          title: lesson.title,
          detail: `${item.score}/${item.total} bonnes réponses`,
          href: `/study/${encodeURIComponent(lesson.id)}?mode=${encodeURIComponent(lesson.primarySkill)}`,
          occurredAt: activityDate(item.createdAt),
        },
      ];
    }),
    ...writing.map((item): HomeActivity => ({
      id: `writing-${item.id}`,
      kind: "writing",
      label: "Expression écrite",
      title: item.prompt.title,
      detail: `Grammaire ${item.scoreGrammar}/100 · vocabulaire ${item.scoreVocabulary}/100 · cohérence ${item.scoreCoherence}/100`,
      href: `/writing?prompt=${encodeURIComponent(item.prompt.id)}`,
      occurredAt: activityDate(item.submittedAt),
    })),
    ...speaking.map((item): HomeActivity => ({
      id: `speaking-${item.id}`,
      kind: "speaking",
      label: "Expression orale",
      title: item.prompt?.title || "Entraînement oral",
      // Speaking score scales vary between prompt types. Keep the recorded activity, not a misleading normalized score.
      detail: "Réponse enregistrée",
      href: item.prompt
        ? `/speaking?mode=lesson&promptId=${encodeURIComponent(item.prompt.id)}`
        : "/speaking",
      occurredAt: activityDate(item.submittedAt),
    })),
  ]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5);

  return {
    dueWords,
    savedWords,
    grammarLessons,
    completedThisWeek: weekCounts.reduce((sum, count) => sum + count, 0),
    weeklyActivityTypes: [
      {
        kind: "activity",
        label: "Activités & révisions",
        count: weekCounts[0] + weekCounts[2] + weekCounts[5] + weekCounts[6],
      },
      { kind: "conversation", label: "Conversations", count: weekCounts[1] },
      { kind: "writing", label: "Écrits", count: weekCounts[3] },
      { kind: "speaking", label: "Oral", count: weekCounts[4] },
    ],
    resumable: resumable.slice(0, 4),
    plan,
    recent,
  };
}
