// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { addDays, dailyGoal, localDate, validatedMinutes } from "../schedule/planner";
import type { StreakDayInput, StreakSummary } from "../streak/engine";
import { freeMinutesByDate } from "./free-french";

/**
 * Each day's facts for the streak (30 Nov 2026), from the programmes and Français libre. Where the
 * active programme has begun, only its days count (a recalculated programme replaces the old one's
 * future); before that, any programme's days do. A date no programme covers is expected, so French
 * done outside any plan still keeps a streak going, and a day of nothing still breaks it.
 */
export async function streakInputs(today = localDate()): Promise<StreakDayInput[]> {
  const schedules = await db.studySchedule.findMany({
    where: { track: { not: "on_demand" } },
    include: { days: true },
  });
  const active = schedules.find((s) => s.active);
  const facts = new Map<string, StreakDayInput>();
  const planned = new Set<string>();
  for (const schedule of schedules) {
    for (const day of schedule.days) {
      if (day.dateKey > today) continue;
      if (active && schedule.id !== active.id && day.dateKey >= active.startDate) continue;
      planned.add(day.dateKey);
      const current = facts.get(day.dateKey) || { date: day.dateKey, expected: false, goalMet: false, minutes: 0 };
      current.expected ||= !day.isRestDay;
      current.goalMet ||= !day.isRestDay && dailyGoal(day).met;
      current.minutes += validatedMinutes(day);
      facts.set(day.dateKey, current);
    }
  }
  for (const [date, minutes] of await freeMinutesByDate()) {
    if (date > today) continue;
    const current = facts.get(date) || { date, expected: true, goalMet: false, minutes: 0 };
    current.minutes += minutes;
    facts.set(date, current);
  }
  // A finished Défi du jour counts its day on its own (8 Dec 2026).
  const { defiMinutesByDate } = await import("./defi");
  for (const [date, minutes] of await defiMinutesByDate()) {
    if (date > today) continue;
    const current = facts.get(date) || { date, expected: true, goalMet: false, minutes: 0 };
    current.minutes += minutes;
    current.goalMet = true;
    facts.set(date, current);
  }
  // Fill the dates in between: no programme there means the day is expected.
  const dates = [...facts.keys()].sort();
  if (dates.length) {
    for (let date = dates[0]; date <= today; date = addDays(date, 1)) {
      if (!facts.has(date)) facts.set(date, { date, expected: !planned.has(date), goalMet: false, minutes: 0 });
    }
  }
  return [...facts.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Today's streak with the learner's Boucliers (8 Dec 2026). */
export async function loadStreak(today = localDate()): Promise<StreakSummary> {
  const { streakWithShields } = await import("./streak-shields");
  return streakWithShields(today);
}
