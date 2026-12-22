// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";

/** « Créer » is one window with two sides, opened from anywhere by one of two events. */
export type What = "activity" | "lesson";
export const CREATE_ACTIVITY_EVENT = "frenchprep:create-activity";
export const CREATE_LESSON_EVENT = "frenchprep:create-lesson";

/** Opens the creator on its first question, or past it when the competence is known. */
export function openCreator(what: What, skill?: SkillId) {
  window.dispatchEvent(
    what === "activity"
      ? new CustomEvent(CREATE_ACTIVITY_EVENT, { detail: { skill } })
      : new CustomEvent(CREATE_LESSON_EVENT, { detail: { skill: skill ?? "listening", chooseSkill: !skill } }),
  );
}
