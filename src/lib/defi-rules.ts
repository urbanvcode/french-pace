import { DEFI_THEMES } from "./badges/catalogue";
import { addDays, dateOrdinal, weekStart } from "./schedule/planner";

/* The Défi du jour's rules (8 Dec 2026), with no database: shared by the server and the page. */

/** Three stars need 90 % and a run of five (or all of a short défi); two need 70 %. */
export const starsFor = (right: number, total: number, bestCombo: number) => {
  const share = total ? right / total : 0;
  return share >= 0.9 && bestCombo >= Math.min(5, total) ? 3 : share >= 0.7 ? 2 : 1;
};

/** The theme of the week a date falls in: the themes in turn, one a week. */
export function themeOf(date: string) {
  const week = Math.floor((dateOrdinal(weekStart(date)) + 3) / 7);
  return DEFI_THEMES[((week % DEFI_THEMES.length) + DEFI_THEMES.length) % DEFI_THEMES.length];
}

/** Défis played on consecutive days, up to today (or yesterday while today waits). */
export function defiStreak(dates: string[], today: string) {
  const played = new Set(dates);
  let day = played.has(today) ? today : addDays(today, -1);
  let run = 0;
  while (played.has(day)) {
    run++;
    day = addDays(day, -1);
  }
  return run;
}
