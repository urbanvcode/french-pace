// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The plan the welcome sketches (« Votre programme »): the goal, the time per day and the days.
 * Planifier starts its first programme from it, so the learner doesn't answer twice.
 */
export const PLAN_DRAFT_KEY = "frenchprep:plan-draft";
export type PlanDraft = { track: "learning" | "exam"; examType: string; minutes: number; weekdays: number[] };
export const PLAN_DEFAULT: PlanDraft = { track: "learning", examType: "tcf", minutes: 30, weekdays: [1, 2, 3, 4, 5] };
/** Planifier's own daily amounts, in minutes (its smallest is half an hour). */
export const PLAN_MINUTES = [30, 60, 90, 120];

/** The saved draft, or null when the welcome never got to it. */
export function readPlanDraft(): PlanDraft | null {
  try {
    const raw = localStorage.getItem(PLAN_DRAFT_KEY);
    return raw ? { ...PLAN_DEFAULT, ...JSON.parse(raw) } : null;
  } catch {
    return null;
  }
}
