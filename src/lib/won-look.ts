// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How what is won arrives (user's choice, 23 Dec 2026): a band over the page by default; a view that travels
 * along the badge's stages; or the badge that flies to its place on the wall. Kept on this device.
 */
export type WonLook = "band" | "travel" | "wall";

const KEY = "frenchprep:won-look";
/** Réglages asks to see the chosen way, with an example that counts for nothing. */
export const WON_TRY_EVENT = "frenchprep:won-try";

export function readWonLook(): WonLook {
  try {
    const look = localStorage.getItem(KEY);
    return look === "travel" || look === "wall" ? look : "band";
  } catch {
    return "band";
  }
}
export function saveWonLook(look: WonLook) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* storage unavailable: the default stays */
  }
}
