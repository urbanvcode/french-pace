// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mistakesDueCount } from "./server/mistakes";
import { db } from "@/lib/db";
import { localDate } from "@/lib/schedule/planner";
import { dailyFrenchTurnCount, parseDailyFrenchAnswers } from "@/lib/daily-french";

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

export type DashboardSummary = {
  /** Questions missed before that come back today. */
  dueMistakes: number;
  resumable: HomeResumeItem[];
  plan: HomePlanPreview;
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

export function parseActivities(value: string): PlannedActivity[] {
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
  const [dueMistakes, activeRevision, activeConversations, today] = await Promise.all([
    mistakesDueCount(todayKey),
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
  ]);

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
  if (!today) {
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

  return { dueMistakes, resumable: resumable.slice(0, 4), plan };
}
