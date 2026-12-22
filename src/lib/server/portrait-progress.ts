// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { activitiesFor, localDate } from "@/lib/schedule/planner";
import { loadStreak } from "@/lib/server/streak-data";

/** What opens a profile picture: days studied, the best run of days, and hours of listening validated. */
export async function portraitProgress(today = localDate()) {
  const [streak, days] = await Promise.all([loadStreak(today), db.scheduleDay.findMany({ where: { dateKey: { lte: today } } })]);
  const minutes = days.flatMap((day) => activitiesFor(day)).filter((activity) => activity.checked && activity.skill === "listening").reduce((sum, activity) => sum + activity.minutes, 0);
  return { days: streak.totalDaysStudied, streak: streak.longestStreak, hours: Math.floor(minutes / 60) };
}
