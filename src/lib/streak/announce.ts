// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Something that can change today's streak was saved (an activity ticked or unticked, Français libre). */
export const STREAK_CHECK_EVENT = "frenchprep:streak-check";
/** Today's streak as the server just gave it; screens showing the streak follow it. */
export const STREAK_EVENT = "frenchprep:streak";
export function announceStreakCheck() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STREAK_CHECK_EVENT));
}
