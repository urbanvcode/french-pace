// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Once per browser session, the logo plays its reveal and then stays as the still logo.
 * The decision is made before the page paints, by the small script in the root layout, so a
 * reload in the same session never shows the logo ghosted and replaying for a moment.
 *
 * The script puts `data-brand-reveal="done"` on <html> when there is nothing to play: the reveal
 * already ran in this session, or the learner wants less motion (the device setting, or Réglages).
 * Without the attribute the logo waits, empty, until the Brand component starts the reveal.
 */
export const BRAND_REVEAL_KEY = "frenchprep:brand-reveal";
export const BRAND_REVEAL_ATTRIBUTE = "data-brand-reveal";
// The same key as LEARNING_PREFERENCES_KEY. It is spelled out here because that constant lives in a
// client module, and the layout script that uses it is built on the server.
const LEARNING_PREFERENCES_KEY = "frenchprep:learning-preferences";

export const BRAND_REVEAL_SCRIPT = `try{var d=document.documentElement,r=matchMedia("(prefers-reduced-motion: reduce)").matches;try{r=r||/"reducedMotion"\s*:\s*true/.test(localStorage.getItem("${LEARNING_PREFERENCES_KEY}")||"")}catch(e){}if(r||sessionStorage.getItem("${BRAND_REVEAL_KEY}"))d.setAttribute("${BRAND_REVEAL_ATTRIBUTE}","done")}catch(e){}`;

/** The reveal has played this session, or has nothing to play (storage may be blocked). */
export function brandRevealSettled(): boolean {
  try {
    return document.documentElement.getAttribute(BRAND_REVEAL_ATTRIBUTE) === "done";
  } catch {
    return true;
  }
}

export function markBrandRevealPlayed() {
  try {
    sessionStorage.setItem(BRAND_REVEAL_KEY, "1");
  } catch {
    /* Blocked storage only means a later reload may play it again. */
  }
}

export function brandMotionReduced(): boolean {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.dataset.reducedMotion === "true"
  );
}
