// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Coming back from « Analyser mes réponses »: the activity opens again on the correction it was left on,
 * where it was on the screen, not at its top (24 Dec 2026). Kept for this tab only, and used once.
 */
const RETURN = "frenchprep:correction-return", LEFT = "frenchprep:correction-left";
const read = (key: string) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { sessionStorage.setItem(key, value); } catch {} };

/** The correction in view, remembered while it is open. */
export const leaveAt = (attemptId: string, open: string | null, part?: string | number) => write(LEFT, JSON.stringify({ attemptId, open, part }));
/** The analysis of this attempt is open: the next time its activity opens is a return. */
export const markReturn = (attemptId: string) => write(RETURN, attemptId);
/** Where to land, when this is a return; null for an ordinary visit. */
export function takeReturn(attemptId: string): { open: string | null; part?: string | number } | null {
  if (read(RETURN) !== attemptId) return null;
  try { sessionStorage.removeItem(RETURN); } catch {}
  try {
    const left = JSON.parse(read(LEFT) || "null");
    return left?.attemptId === attemptId ? { open: typeof left.open === "string" ? left.open : null, part: left.part } : { open: null };
  } catch { return { open: null }; }
}
