// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { engineState, planSession, seedHistory } from "../schedule/engine";
import { wordKey } from "../schedule/day-story";

import { addDays, activitiesFor, localDate } from "../schedule/planner";

import { weekday } from "../schedule/planner";

export interface DayActivity {
  id: string;

  skill:
    | "grammar"
    | "reading"
    | "writing"
    | "listening"
    | "speaking"
    | "vocabulary"
    | "immersion";

  title: string;

  guidance: string;

  steps?: string[];

  deliverable?: string;

  focusItems?: string[];

  vocabularyDraft?: import("@/lib/schedule/vocabulary-draft").VocabularyDraft;

  minutes: number;

  cefrLevel: string;

  category: string;

  appLink: string | null;

  appLinkLabel?: string | null;

  checked?: boolean;

  grammarTopicId?: string;

  objective?: string;

  conceptId?: string;

  learningStage?: import("../schedule/engine").LearningStage;

  practiceFormat?: "focused" | "recall" | "timed";

  reviewSourceId?: string;

  reviewInterval?: number;

  lessonDraft?: import("../schedule/daily-blocks").LessonDraft;
}

export interface GeneratedScheduleDay {
  dateKey: string;

  weekNumber: number;

  dayLabel: string;

  totalMinutes: number;

  activitiesJson: string;

  themeLabel: string | null;

  isRestDay: boolean;
}

export { sustainableActivities } from "../schedule/daily-blocks";

export type CurriculumConfig = import("../schedule/engine").EngineConfig & {
  hoursPerDay: number;
  startDate: string;
  totalDays: number;
  weeklyRhythm?: number;

  selectedWeekdays?: number[];
  sessionMinutes?: Record<string, number>;

  aiDays?: any[];
  aiCurriculum?: import("../schedule/daily-blocks").CurriculumWeek[];

  lockedDates?: string[];
  preservedDays?: import("../schedule/planner").PlannerDay[];
  /** What was finished in earlier programmes, oldest first: learning goes on from there. */
  earlier?: { dateKey: string; activities: import("../schedule/planner").Activity[] }[];
  /** Words the learner has saved: never taught as new. */
  knownWords?: string[];
  /** Minutes validated before this programme, so its level doesn't start again at the bottom. */
  creditedMinutes?: number;
};

export function generateFullCurriculum(
  params: CurriculumConfig,
): GeneratedScheduleDay[] {
  const state = engineState();
  for (const day of params.earlier ?? []) seedHistory(state, day.dateKey, day.activities);
  for (const word of params.knownWords ?? []) state.words.add(wordKey(word));
  const credited = params.creditedMinutes ?? 0, config = { earlierSessions: params.earlier?.length ?? 0, ...params };

  const sessions = Array.from({ length: params.totalDays }, (_, i) =>
    addDays(params.startDate, i),
  ).filter((date) =>
    params.sessionMinutes
      ? !!params.sessionMinutes[date]
      : (
          params.selectedWeekdays ||
          Array.from({ length: params.weeklyRhythm || 6 }, (_, i) => i + 1)
        ).includes(weekday(date)),
  );

  const total = sessions.reduce(
    (n, date) =>
      n +
      (params.sessionMinutes?.[date] ??
        Math.min(210, Math.round(params.hoursPerDay * 60))),
    0,
  );

  let used = 0,
    session = 0;

  return Array.from({ length: params.totalDays }, (_, i) => {
    const dateKey = addDays(params.startDate, i);

    const preserved = params.preservedDays?.find((d) => d.dateKey === dateKey);

    const budget = sessions.includes(dateKey)
      ? Math.min(
          210,
          params.sessionMinutes?.[dateKey] ??
            Math.round(params.hoursPerDay * 60),
        )
      : 0;

    const kept = preserved
      ? activitiesFor(preserved).filter(
          (a) =>
            a.checked ||
            dateKey < localDate() ||
            params.lockedDates?.includes(dateKey),
        )
      : [];

    if (kept.length) seedHistory(state, dateKey, kept, session);

    const remaining =
      preserved &&
      (dateKey < localDate() || params.lockedDates?.includes(dateKey))
        ? 0
        : Math.max(0, budget - kept.reduce((n, a) => n + a.minutes, 0));

    const fresh = remaining
      ? planSession(
          config,
          state,
          dateKey,
          remaining,
          (credited + used) / Math.max(1, credited + total),
          session,
          kept.length,
        )
      : [];

    const activities = [...kept, ...fresh];

    if (budget) {
      used += budget;
      session++;
    }

    return {
      dateKey,
      weekNumber: Math.floor(i / 7) + 1,
      dayLabel: `Jour ${i + 1}`,
      totalMinutes: activities.reduce((n, a) => n + a.minutes, 0),
      activitiesJson: JSON.stringify(activities),
      themeLabel: `${params.track === "exam" ? "Préparation " + (params.examType || "tcf").toUpperCase() : "Pratique progressive"} · ${activities.find((a) => a.lessonDraft)?.lessonDraft?.theme || "Langue en contexte"}`,
      isRestDay: !activities.length,
    };
  });
}
