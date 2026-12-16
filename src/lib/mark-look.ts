// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Which look the job, sound and tutor marks wear (user's choice, 2026-11-07): the app's colourful
 * set by default, or the plain ring and bars. Kept on this device, like the frost setting.
 */
export type MarkLookName = "drawn" | "lottie";

const KEY = "frenchprep:mark-look";
const CHANGED = "frenchprep:mark-look-changed";

export function readMarkLook(): MarkLookName {
  try {
    return localStorage.getItem(KEY) === "drawn" ? "drawn" : "lottie";
  } catch {
    return "lottie";
  }
}

export function saveMarkLook(look: MarkLookName) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* storage unavailable: the choice lasts until the next reload */
  }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: look }));
}

export function subscribeMarkLook(listen: (look: MarkLookName) => void) {
  const changed = (event: Event) => listen((event as CustomEvent<MarkLookName>).detail);
  // Another tab of the app changed it: its storage write reaches this one.
  const elsewhere = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listen(readMarkLook());
  };
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", elsewhere);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener("storage", elsewhere);
  };
}
