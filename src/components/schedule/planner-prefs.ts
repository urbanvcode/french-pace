// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** How the Planifier's top looks, kept on this device: the learner's choice of three, folded or not. */
export type PlannerTopId = "weeks" | "flower" | "words";
export type PlannerPrefs = { top: PlannerTopId; folded: boolean };

const KEY = "frenchprep:planner-prefs";

export function plannerPrefs(): PlannerPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return { top: saved?.top === "flower" || saved?.top === "words" ? saved.top : "weeks", folded: saved?.folded === true };
  } catch {
    return { top: "weeks", folded: false };
  }
}

export function savePlannerPrefs(prefs: PlannerPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* Kept for this visit only. */
  }
}
