// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The page's one big moment: the wash behind it swells once and settles, for something that
 * deserves the whole page's attention, such as finishing the day. Plays once and leaves nothing
 * running. Under reduced motion the shared CSS drops it.
 */
export function swellWash() {
  const wash = document.querySelector<HTMLElement>(".page-wash:not([data-contained])");
  if (!wash) return;
  wash.classList.remove("motion-wash-swell");
  // Reading a size restarts the animation if it was already playing.
  void wash.offsetWidth;
  wash.classList.add("motion-wash-swell");
  const stop = (event: AnimationEvent) => {
    if (event.target !== wash.lastElementChild) return;
    wash.classList.remove("motion-wash-swell");
    wash.removeEventListener("animationend", stop);
  };
  wash.addEventListener("animationend", stop);
}
