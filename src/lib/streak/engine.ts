// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { addDays, dateOrdinal, weekStart } from "../schedule/planner";

/** Minutes of any French (planned or free) that make a day count. */
export const STREAK_MINUTES = 20;
/** A joker is earned at every 7 days of a run, and at most this many are held. */
export const JOKER_EVERY = 7;
export const JOKER_MAX = 2;
/** The streak's milestones: each is celebrated; the flame's look changes at 7, 30 and 100. */
export const MILESTONES = [3, 7, 14, 30, 50, 100];
/** Free Boucliers: back up to this many on the 1st of each month (8 Dec 2026). */
export const FREE_SHIELDS = 5;
/** How far back a missed day can still be protected by hand. */
export const PROTECT_BACK_DAYS = 7;

/**
 * A Bouclier placed by hand (8 Dec 2026): « protect » saves a missed past day, « book » keeps a future
 * day ahead of time. Its source is the stock it came from. Boucliers used automatically are not
 * stored: the engine works them out from the run, as it always did for the earned ones.
 */
export type ShieldRecord = { date: string; source: "free" | "earned"; mode: "protect" | "book" };
export type ShieldUse = { date: string; source: "free" | "earned"; how: "auto" | "protect" | "book" };
export type StreakOptions = {
  shields?: ShieldRecord[];
  /** Missed days use a Bouclier on their own, earned ones first. Default on. */
  autoApply?: boolean;
  /** Free Boucliers each month; 0 leaves only the earned ones (the engine's first rule). */
  freePerMonth?: number;
  /** Free Boucliers apply only from this day on (the day the game began); none before it. */
  freeFrom?: string;
};

export type StreakDayInput = {
  date: string;
  /** A planned study day, or any day when no programme covers it. Rest days are not expected. */
  expected: boolean;
  /** « Objectif du jour » met. */
  goalMet: boolean;
  /** Validated plan minutes plus Français libre minutes. */
  minutes: number;
};
export type StreakDayState = "done" | "today-done" | "today" | "missed" | "rest" | "joker" | "later" | "booked";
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
  /** Free Boucliers left this month, and when they come back to FREE_SHIELDS. */
  freeShields: number;
  nextRefill: string;
  autoApply: boolean;
  /** Every Bouclier used or booked, oldest first. */
  shieldUses: ShieldUse[];
  /** Each day's state from the first counted day to today, then booked days ahead. */
  days: Record<string, StreakDayState>;
  /** Missed days still within reach of a Bouclier placed by hand. */
  protectable: string[];
};

export const dayCounts = (day: Pick<StreakDayInput, "goalMet" | "minutes">) =>
  day.goalMet || day.minutes >= STREAK_MINUTES;

/**
 * The streak (30 Nov 2026): a day counts when its daily goal is met or 20 minutes of any French were
 * done. A missed expected day breaks the run unless a joker saves it; rest days and days not
 * expected never break it. Today is still in progress: it adds when it counts and never breaks.
 * Jokers come from the run itself (one each 7 days, 2 at most), so nothing extra is stored.
 */
const monthOf = (date: string) => date.slice(0, 7);
export const nextMonthStart = (date: string) => {
  const [y, m] = date.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
};

/**
 * The streak (30 Nov 2026): a day counts when its daily goal is met or 20 minutes of any French were
 * done. A missed expected day breaks the run unless a Bouclier saves it; rest days and days not
 * expected never break it. Today is still in progress: it adds when it counts and never breaks.
 * Boucliers (8 Dec 2026): earned ones come from the run itself (one each 7 days, 2 at most); free
 * ones are FREE_SHIELDS a month. A day protected or booked by hand uses its stored Bouclier; any
 * other missed day uses one on its own when autoApply is on, earned first, while stock lasts.
 */
export function computeStreak(input: StreakDayInput[], today: string, options: StreakOptions = {}): StreakSummary {
  const freePerMonth = options.freePerMonth ?? 0;
  const autoApply = options.autoApply ?? true;
  const placed = new Map((options.shields || []).map((r) => [r.date, r]));
  /** Free Boucliers spent in each month, by the month of the day they cover. */
  const freeSpent = new Map<string, number>();
  const spendFree = (date: string) => freeSpent.set(monthOf(date), (freeSpent.get(monthOf(date)) || 0) + 1);
  const freeLeftIn = (date: string) => freePerMonth - (freeSpent.get(monthOf(date)) || 0) - bookedAhead(date);
  /** Free Boucliers already promised to booked days after this one in the same month. */
  const bookedAhead = (date: string) =>
    [...placed.values()].filter((r) => r.source === "free" && r.date > date && monthOf(r.date) === monthOf(date)).length;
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
  const uses: ShieldUse[] = [];
  const states = new Map<string, StreakDayState>();
  const earn = () => {
    if (run > 0 && run % JOKER_EVERY === 0 && jokers < JOKER_MAX) jokers++;
  };
  /** A Bouclier for a missed day, or null when none is placed or available. */
  const shieldFor = (date: string): ShieldUse | null => {
    const record = placed.get(date);
    if (record) {
      if (record.source === "earned") jokers = Math.max(0, jokers - 1);
      else spendFree(date);
      return { date, source: record.source, how: record.mode };
    }
    if (!autoApply) return null;
    if (jokers > 0) {
      jokers--;
      return { date, source: "earned", how: "auto" };
    }
    if (freeLeftIn(date) > 0 && (!options.freeFrom || date >= options.freeFrom)) {
      spendFree(date);
      return { date, source: "free", how: "auto" };
    }
    return null;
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
      } else {
        const shield = shieldFor(date);
        if (shield) {
          jokersUsed++;
          jokerDates.push(date);
          uses.push(shield);
          states.set(date, "joker");
        } else {
          run = 0;
          states.set(date, "missed");
        }
      }
      longest = Math.max(longest, run);
    }
  }
  longest = Math.max(longest, run);
  // Days booked ahead (today included while it doesn't count yet) hold their Bouclier.
  for (const record of [...placed.values()].sort((a, b) => a.date.localeCompare(b.date))) {
    if (record.date < today || (record.date === today && states.get(today) === "today-done")) continue;
    if (record.mode !== "book") continue;
    if (record.date > today) states.set(record.date, "booked");
    uses.push({ date: record.date, source: record.source, how: "book" });
  }
  const monday = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i): StreakDayState => {
    const date = addDays(monday, i);
    if (date > today) return states.get(date) === "booked" ? "booked" : "later";
    if (states.has(date)) return states.get(date)!;
    const day = byDate.get(date);
    return date === today ? "today" : day && !day.expected ? "rest" : "missed";
  });
  const lastBeforeToday = [...states.entries()].filter(([d, s]) => d < today && s === "done").map(([d]) => d).at(-1);
  const bookedThisMonth = [...placed.values()].filter(
    (r) => r.source === "free" && r.mode === "book" && r.date >= today && monthOf(r.date) === monthOf(today) && states.get(r.date) !== "today-done",
  ).length;
  const protectable = Array.from({ length: PROTECT_BACK_DAYS }, (_, i) => addDays(today, -(i + 1))).filter(
    (date) => states.get(date) === "missed" || (!states.has(date) && byDate.get(date)?.expected && date >= (first || today)),
  );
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
    freeShields: Math.max(0, freePerMonth - (freeSpent.get(monthOf(today)) || 0) - bookedThisMonth),
    nextRefill: nextMonthStart(today),
    autoApply,
    shieldUses: uses,
    days: Object.fromEntries(states),
    protectable: protectable.sort(),
  };
}
