// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How a popup opens (user's choice, 23 Dec 2026): a band that rises from the foot of the screen by default;
 * a window in the middle of the page; or no box at all, set on the page's colour. Kept on this device.
 */
export type PopupLook = "band" | "window" | "open";
const KEY = "frenchprep:popup-look", EVENT = "frenchprep:popup-look-changed";
export function readPopupLook(): PopupLook {
  try {
    const look = localStorage.getItem(KEY);
    return look === "window" || look === "open" ? look : "band";
  } catch {
    return "band";
  }
}
export function savePopupLook(look: PopupLook) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* storage unavailable: the default stays */
  }
  window.dispatchEvent(new Event(EVENT));
}
export function subscribePopupLook(listen: () => void) {
  window.addEventListener(EVENT, listen);
  window.addEventListener("storage", listen);
  return () => {
    window.removeEventListener(EVENT, listen);
    window.removeEventListener("storage", listen);
  };
}
