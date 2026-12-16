// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLayoutEffect } from "react";

/**
 * « Le journal parlé » (12.17): the window opens centred in the screen, inside the room the floating
 * layer leaves (CSS margin-block: auto does that), and once its content is there it stays where it
 * is, so nothing already read moves when it grows (the audio panel opens, a longer subject). It moves
 * up only by what it needs to keep clear of the bottom, and is centred again on the next opening.
 *
 * The floating layer may set `margin: auto !important` on the dialog to clear its pieces, so the
 * pinned margin is set inline with `important`. Nothing animates: reduced motion needs nothing more.
 */
export function usePinnedCentre(selector: string, pinned: boolean) {
  useLayoutEffect(() => {
    if (!pinned) return;
    const dialog = document.querySelector<HTMLElement>(selector);
    if (!dialog) return;
    const offsets = () => {
      const style = getComputedStyle(dialog);
      return { top: parseFloat(style.top) || 0, bottom: parseFloat(style.bottom) || 0 };
    };
    // Where the centred window sits in the layout (its used margin, not its rect: the entrance
    // animation may still be moving it), in the viewport; kept from here on.
    let place = offsets().top + (parseFloat(getComputedStyle(dialog).marginTop) || 0);
    const apply = () => {
      const { top, bottom } = offsets();
      const height = dialog.offsetHeight;
      const lowest = window.innerHeight - bottom - height;
      // Up only by what is needed to stay above the bottom clearance, never above the top one.
      place = Math.max(top, Math.min(place, lowest));
      dialog.style.setProperty("margin-top", `${place - top}px`, "important");
      dialog.style.setProperty("margin-bottom", "auto", "important");
    };
    apply();
    const watch = new ResizeObserver(apply);
    watch.observe(dialog);
    window.addEventListener("resize", apply);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", apply);
      dialog.style.removeProperty("margin-top");
      dialog.style.removeProperty("margin-bottom");
    };
  }, [selector, pinned]);
}
