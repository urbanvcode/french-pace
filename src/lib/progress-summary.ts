// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { getDashboardSummary, parseActivities, type DashboardSummary } from "@/lib/dashboard-summary";
import { NON_PRACTICE_SPEAKING_KINDS } from "@/lib/learning-evidence";
import { localDate } from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";

/** How far back « Mes progrès » looks for its rhythm and competence counts. */
export const PROGRESS_WEEKS = 8;

export type ProgressSkill = {
  id: SkillId;
  label: string;
  /** Sessions finished in the last PROGRESS_WEEKS weeks. */
  sessions: number;
  /** Minutes planned and validated in the active programme, when there is one. */
  planned: number;
  validated: number;
};

export type ProgressWeek = {
  /** Monday of the week, as a date key. */
  start: string;
  sessions: number;
  bySkill: Partial<Record<SkillId, number>>;
  /** Sessions per day, Monday first. */
  days: number[];
};

export type ProgressSummary = Pick<
  DashboardSummary,
  "savedWords" | "dueWords" | "grammarLessons" | "completedTotal" | "activityTotals" | "recent"
> & {
  skills: ProgressSkill[];
  weeks: ProgressWeek[];
  streak: { current: number; longest: number; totalDays: number } | null;
  programme: { title: string; currentLevel: string; targetLevel: string; endDate: string } | null;
  activeDays: number;
};

const skillOf = (value: unknown): SkillId | null =>
  typeof value === "string" && Object.hasOwn(skills, value) ? (value as SkillId) : null;

function revisionSkill(kind: string): SkillId | null {
  if (kind === "grammar") return "grammar";
  if (["vocabulary", "flashcards", "essentials", "mixed"].includes(kind)) return "vocabulary";
  return null;
}

function mondayOf(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return localDate(date);
}

/**
 * Everything « Mes progrès » shows, read once on the server: home's totals and recent sessions,
 * the last weeks of finished sessions by day and competence, the streak and the active programme's
 * minutes by competence.
 */
export async function getProgressSummary(now = new Date()): Promise<ProgressSummary> {
  const since = new Date(now);
  since.setDate(since.getDate() - PROGRESS_WEEKS * 7);
  const window = { gte: since, lte: now };
  const [dashboard, revisions, conversations, quizzes, writing, speaking, scheduled, streak, schedule] =
    await Promise.all([
      getDashboardSummary(now),
      db.practiceSession.findMany({
        where: { status: "completed", completedAt: window },
        select: { kind: true, completedAt: true, grammarExerciseSetId: true },
      }),
      db.dailyConversationAttempt.findMany({ where: { completedAt: window }, select: { completedAt: true } }),
      db.quizAttempt.findMany({ where: { createdAt: window }, select: { createdAt: true, lessonId: true } }),
      db.writingSubmission.findMany({ where: { submittedAt: window }, select: { submittedAt: true } }),
      db.speakingSubmission.findMany({
        where: { submittedAt: window, kind: { notIn: ["conversation", ...NON_PRACTICE_SPEAKING_KINDS] } },
        select: { submittedAt: true },
      }),
      db.scheduledActivityAttempt.findMany({
        where: { completedAt: window },
        select: { completedAt: true, activityJson: true },
      }),
      db.studyStreak.findFirst({ orderBy: { updatedAt: "desc" } }),
      db.studySchedule.findFirst({
        where: { active: true },
        orderBy: { createdAt: "desc" },
        select: {
          title: true,
          currentLevel: true,
          targetLevel: true,
          endDate: true,
          days: { select: { activitiesJson: true, completed: true, isRestDay: true } },
        },
      }),
    ]);
  const lessons = quizzes.length
    ? await db.lesson.findMany({
        where: { id: { in: [...new Set(quizzes.map((q) => q.lessonId))] } },
        select: { id: true, primarySkill: true },
      })
    : [];
  const lessonSkill = new Map(lessons.map((l) => [l.id, skillOf(l.primarySkill)]));

  const events: Array<{ at: Date; skill: SkillId | null }> = [
    ...revisions.map((r) => ({
      at: r.completedAt!,
      skill: r.grammarExerciseSetId ? ("grammar" as const) : revisionSkill(r.kind),
    })),
    ...conversations.map((c) => ({ at: c.completedAt!, skill: null })),
    ...quizzes.map((q) => ({ at: q.createdAt, skill: lessonSkill.get(q.lessonId) ?? null })),
    ...writing.map((w) => ({ at: w.submittedAt, skill: "writing" as const })),
    ...speaking.map((s) => ({ at: s.submittedAt, skill: "speaking" as const })),
    ...scheduled.map((a) => {
      let skill: SkillId | null = null;
      try {
        skill = skillOf((JSON.parse(a.activityJson) as { skill?: unknown }).skill);
      } catch {}
      return { at: a.completedAt!, skill };
    }),
  ];

  const firstMonday = mondayOf(localDate(since));
  const weeks: ProgressWeek[] = [];
  for (let i = 0; i <= PROGRESS_WEEKS; i++) {
    const d = new Date(`${firstMonday}T12:00:00`);
    d.setDate(d.getDate() + i * 7);
    const start = localDate(d);
    if (start > localDate(now)) break;
    weeks.push({ start, sessions: 0, bySkill: {}, days: [0, 0, 0, 0, 0, 0, 0] });
  }
  const weekAt = new Map(weeks.map((w) => [w.start, w]));
  const activeDays = new Set<string>();
  const sessionsBySkill: Partial<Record<SkillId, number>> = {};
  for (const event of events) {
    const key = localDate(event.at);
    const week = weekAt.get(mondayOf(key));
    if (!week) continue;
    activeDays.add(key);
    week.sessions += 1;
    week.days[(new Date(`${key}T12:00:00`).getDay() + 6) % 7] += 1;
    if (event.skill) {
      week.bySkill[event.skill] = (week.bySkill[event.skill] || 0) + 1;
      sessionsBySkill[event.skill] = (sessionsBySkill[event.skill] || 0) + 1;
    }
  }

  const minutes: Partial<Record<SkillId, { planned: number; validated: number }>> = {};
  for (const day of schedule?.days || []) {
    if (day.isRestDay) continue;
    for (const activity of parseActivities(day.activitiesJson)) {
      const id = skillOf(activity.skill);
      if (!id) continue;
      const entry = (minutes[id] ||= { planned: 0, validated: 0 });
      const value = typeof activity.minutes === "number" ? activity.minutes : 0;
      entry.planned += value;
      if (day.completed || activity.checked) entry.validated += value;
    }
  }

  return {
    savedWords: dashboard.savedWords,
    dueWords: dashboard.dueWords,
    grammarLessons: dashboard.grammarLessons,
    completedTotal: dashboard.completedTotal,
    activityTotals: dashboard.activityTotals,
    recent: dashboard.recent,
    skills: (Object.keys(skills) as SkillId[]).map((id) => ({
      id,
      label: skills[id].label,
      sessions: sessionsBySkill[id] || 0,
      planned: minutes[id]?.planned || 0,
      validated: minutes[id]?.validated || 0,
    })),
    weeks,
    streak: streak
      ? { current: streak.currentStreak, longest: streak.longestStreak, totalDays: streak.totalDaysStudied }
      : null,
    programme: schedule
      ? {
          title: schedule.title,
          currentLevel: schedule.currentLevel,
          targetLevel: schedule.targetLevel,
          endDate: schedule.endDate,
        }
      : null,
    activeDays: activeDays.size,
  };
}
