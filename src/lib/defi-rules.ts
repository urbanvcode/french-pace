// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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

/* The Défi as a game (8 Dec 2026): question kinds, the clock, points, combo and lives. */
export type DefiQuestionType = "choice" | "truefalse" | "match" | "order";
export type DefiAnswer = number | number[];
/** What the rules need of a question: its kind, the right choice, or the right word order. */
export type ScoredQuestion = { id: string; type: DefiQuestionType; choices: string[]; answer: number; solution?: string[]; boss?: boolean };

export const DEFI_LIVES = 3;

/** How long each kind may take, in milliseconds; a match board shares its clock across its pairs. */
export function timeLimit(type: DefiQuestionType, withText = false) {
  if (withText) return 90_000;
  return type === "truefalse" ? 7_000 : type === "match" ? 45_000 : type === "order" ? 30_000 : 15_000;
}

export function isRight(question: ScoredQuestion, answer: DefiAnswer | undefined) {
  if (answer === undefined) return false;
  if (question.type === "order") {
    if (!Array.isArray(answer) || !question.solution) return false;
    const words = answer.map((i) => question.choices[i]);
    return words.length === question.solution.length && words.every((w, i) => w === question.solution![i]);
  }
  return answer === question.answer;
}

/**
 * Points for one answer: 100, up to 50 more for answering fast, times the combo (×1 to ×3, a
 * quarter more for each right answer in a row), doubled for the boss question.
 */
export function pointsFor(right: boolean, combo: number, ms: number, limit: number, boss = false) {
  if (!right) return 0;
  const speed = Math.round(50 * Math.max(0, 1 - ms / limit));
  const multiplier = Math.min(3, 1 + 0.25 * Math.max(0, combo - 1));
  return Math.round((100 + speed) * multiplier * (boss ? 2 : 1));
}
export const comboMultiplier = (combo: number) => Math.min(3, 1 + 0.25 * Math.max(0, combo - 1));

export type DefiPlay = { right: number; points: number; bestCombo: number; lives: number; answered: number };

/**
 * Replays the answers in order, as the game played them: a wrong or missing answer costs a life and
 * breaks the combo, and once the lives are gone the rest counts as unanswered.
 */
export function scoreRun(questions: (ScoredQuestion & { withText?: boolean })[], answers: Record<string, { a?: DefiAnswer; ms?: number }>): DefiPlay {
  let right = 0;
  let points = 0;
  let combo = 0;
  let bestCombo = 0;
  let lives = DEFI_LIVES;
  let answered = 0;
  for (const q of questions) {
    if (lives <= 0) break;
    const given = answers[q.id];
    if (!given) continue;
    answered++;
    const ok = isRight(q, given.a);
    if (ok) {
      right++;
      combo++;
      bestCombo = Math.max(bestCombo, combo);
    } else {
      combo = 0;
      lives--;
    }
    const limit = timeLimit(q.type, q.withText);
    points += pointsFor(ok, combo, Math.max(0, Math.min(limit, given.ms ?? limit)), limit, q.boss);
  }
  return { right, points, bestCombo, lives, answered };
}
