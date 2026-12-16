// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Runs when a link inside `area` is clicked. It listens on the window, before anything else: the
 * word card's overlay takes a card's link on the document and stops it there, so a link's own
 * onClick never hears about it.
 */
export function useLinkOpened(area: RefObject<HTMLElement | null>, opened: () => void) {
  const latest = useRef(opened);
  latest.current = opened;
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a[href]") && area.current?.contains(target)) latest.current();
    };
    window.addEventListener("click", click, true);
    return () => window.removeEventListener("click", click, true);
  }, [area]);
}
