import { addDays, dateOrdinal, weekStart } from "../schedule/planner";

/** Minutes of any French (planned or free) that make a day count. */
export const STREAK_MINUTES = 20;
/** A joker is earned at every 7 days of a run, and at most this many are held. */
export const JOKER_EVERY = 7;
export const JOKER_MAX = 2;
/** The streak's milestones: each is celebrated; the flame's look changes at 7, 30 and 100. */
export const MILESTONES = [3, 7, 14, 30, 50, 100];

export type StreakDayInput = {
  date: string;
  /** A planned study day, or any day when no programme covers it. Rest days are not expected. */
  expected: boolean;
  /** « Objectif du jour » met. */
  goalMet: boolean;
  /** Validated plan minutes plus Français libre minutes. */
  minutes: number;
};
export type StreakDayState = "done" | "today-done" | "today" | "missed" | "rest" | "joker" | "later";
export type StreakSummary = {
  currentStreak: number;
  longestStreak: number;
  totalDaysStudied: number;
  lastActiveDate: string | null;
  jokers: number;
  jokersUsed: number;
  todayCounted: boolean;
  /** Days saved by a joker, oldest first. */
  jokerDates: string[];
  /** The streak before today, for the count to turn from. */
  streakBeforeToday: number;
  /** Monday to Sunday of today's week. */
  week: StreakDayState[];
  /** Whole days since the last day that counted, before today (0 when yesterday counted). */
  daysAway: number;
};

export const dayCounts = (day: Pick<StreakDayInput, "goalMet" | "minutes">) =>
  day.goalMet || day.minutes >= STREAK_MINUTES;

/**
 * The streak (30 Nov 2026): a day counts when its daily goal is met or 20 minutes of any French were
 * done. A missed expected day breaks the run unless a joker saves it; rest days and days not
 * expected never break it. Today is still in progress: it adds when it counts and never breaks.
 * Jokers come from the run itself (one each 7 days, 2 at most), so nothing extra is stored.
 */
export function computeStreak(input: StreakDayInput[], today: string): StreakSummary {
  const byDate = new Map(input.map((d) => [d.date, d]));
  const dates = input.map((d) => d.date).filter((d) => d <= today).sort();
  const first = dates.find((d) => dayCounts(byDate.get(d)!));
  let run = 0;
  let longest = 0;
  let jokers = 0;
  let jokersUsed = 0;
  let total = 0;
  let lastActive: string | null = null;
  let beforeToday = 0;
  const jokerDates: string[] = [];
  const states = new Map<string, StreakDayState>();
  const earn = () => {
    if (run > 0 && run % JOKER_EVERY === 0 && jokers < JOKER_MAX) jokers++;
  };
  if (first) {
    for (let date = first; date <= today; date = addDays(date, 1)) {
      const day = byDate.get(date);
      const counted = !!day && dayCounts(day);
      if (date === today) {
        beforeToday = run;
        if (counted) {
          run++;
          total++;
          lastActive = date;
          earn();
        }
        states.set(date, counted ? "today-done" : "today");
        break;
      }
      if (counted) {
        run++;
        total++;
        lastActive = date;
        earn();
        states.set(date, "done");
      } else if (!day?.expected) {
        states.set(date, "rest");
      } else if (jokers > 0) {
        jokers--;
        jokersUsed++;
        jokerDates.push(date);
        states.set(date, "joker");
      } else {
        run = 0;
        states.set(date, "missed");
      }
      longest = Math.max(longest, run);
    }
  }
  longest = Math.max(longest, run);
  const monday = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i): StreakDayState => {
    const date = addDays(monday, i);
    if (date > today) return "later";
    if (states.has(date)) return states.get(date)!;
    const day = byDate.get(date);
    return date === today ? "today" : day && !day.expected ? "rest" : "missed";
  });
  const lastBeforeToday = [...states.entries()].filter(([d, s]) => d < today && s === "done").map(([d]) => d).at(-1);
  return {
    currentStreak: run,
    longestStreak: longest,
    totalDaysStudied: total,
    lastActiveDate: lastActive,
    jokers,
    jokersUsed,
    todayCounted: states.get(today) === "today-done",
    jokerDates,
    streakBeforeToday: beforeToday,
    week,
    daysAway: lastBeforeToday ? Math.max(0, dateOrdinal(today) - dateOrdinal(lastBeforeToday) - 1) : 0,
  };
}
