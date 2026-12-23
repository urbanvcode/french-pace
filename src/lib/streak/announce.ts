// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Something that can change today's streak was saved (an activity ticked or unticked, Français libre). */
export const STREAK_CHECK_EVENT = "frenchprep:streak-check";
/** Today's streak as the server just gave it; screens showing the streak follow it. */
export const STREAK_EVENT = "frenchprep:streak";
export function announceStreakCheck() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STREAK_CHECK_EVENT));
}
/** Today just started to count, with the days in a row it makes: the band of what is won shows it. */
export const STREAK_SECURED_EVENT = "frenchprep:streak-secured";
