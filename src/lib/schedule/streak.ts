// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { localDate } from "./planner";
import { db } from "@/lib/db";

export type StudyStreakSummary = {
  currentStreak: number;
  longestStreak: number;
  totalDaysStudied: number;
  lastActiveDate: string | null;
};

const dateOrdinal = (dateKey: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return Math.floor(date.getTime() / 86_400_000);
};

const keyFromOrdinal = (ordinal: number) =>
  new Date(ordinal * 86_400_000).toISOString().slice(0, 10);

export function calculateStudyStreak({
  completedDateKeys,
  restDateKeys = [],
  plannedDateKeys = [],
  todayKey = localDate(),
}: {
  completedDateKeys: string[];
  restDateKeys?: string[];
  plannedDateKeys?: string[];
  todayKey?: string;
}): StudyStreakSummary {
  const todayOrdinal = dateOrdinal(todayKey);
  if (todayOrdinal === null)
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalDaysStudied: 0,
      lastActiveDate: null,
    };

  const restOrdinals = restDateKeys
    .map(dateOrdinal)
    .filter(
      (value): value is number => value !== null && value <= todayOrdinal,
    );
  const rests = new Set(restOrdinals);
  const completed = new Set(
    completedDateKeys
      .map(dateOrdinal)
      .filter(
        (value): value is number =>
          value !== null && value <= todayOrdinal && !rests.has(value),
      ),
  );
  const planned = new Set(
    plannedDateKeys
      .map(dateOrdinal)
      .filter(
        (value): value is number => value !== null && value <= todayOrdinal,
      ),
  );
  const days = [...new Set([...completed, ...planned])].sort((a, b) => a - b);
  const firstDay = days[0];
  const lastDay = days.at(-1);
  let longestStreak = 0;
  let run = 0;

  if (firstDay !== undefined && lastDay !== undefined) {
    for (let ordinal = firstDay; ordinal <= lastDay; ordinal += 1) {
      if (completed.has(ordinal)) {
        run += 1;
        longestStreak = Math.max(longestStreak, run);
      } else if (!rests.has(ordinal)) {
        run = 0;
      }
    }
  }

  const latest = [...completed].sort((a, b) => a - b).at(-1);
  let currentStreak = 0;
  if (latest !== undefined) {
    let stillCurrent = true;
    // Today is still in progress; only an uncompleted scheduled day before today breaks the streak.
    for (let ordinal = latest + 1; ordinal < todayOrdinal; ordinal += 1) {
      if (!completed.has(ordinal) && !rests.has(ordinal)) {
        stillCurrent = false;
        break;
      }
    }
    if (stillCurrent) {
      for (
        let ordinal = latest;
        firstDay !== undefined && ordinal >= firstDay;
        ordinal -= 1
      ) {
        if (completed.has(ordinal)) currentStreak += 1;
        else if (!rests.has(ordinal)) break;
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    totalDaysStudied: completed.size,
    lastActiveDate: latest === undefined ? null : keyFromOrdinal(latest),
  };
}

/**
 * Persist the streak for the app's other surfaces (30 Nov 2026: the new rule with jokers and
 * Français libre, from src/lib/streak/engine.ts). Returns the full summary.
 */
export async function refreshStudyStreak(todayKey = localDate()) {
  const { loadStreak } = await import("@/lib/server/streak-data");
  const summary = await loadStreak(todayKey);
  const existing = await db.studyStreak.findFirst();
  const data = {
    currentStreak: summary.currentStreak,
    longestStreak: summary.longestStreak,
    totalDaysStudied: summary.totalDaysStudied,
    lastActiveDate: summary.lastActiveDate,
    graceDaysUsed: summary.jokersUsed,
    streakHistory: JSON.stringify(summary.jokerDates.slice(-30).map((date) => ({ date, joker: true }))),
  };
  if (existing) await db.studyStreak.update({ where: { id: existing.id }, data });
  else await db.studyStreak.create({ data });
  return summary;
}
