"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * TEMPORARY, for the tutor redesign review (11 Nov 2026): the chat over the colour wash, or on a
 * plain page, side by side on the preview until the user picks. Removed with the switch once they do.
 */
export const TUTOR_BACKDROPS = ["wash", "plain"] as const;
export type TutorBackdrop = (typeof TUTOR_BACKDROPS)[number];

const KEY = "frenchprep:tutor-backdrop";
const EVENT = "frenchprep:tutor-backdrop";

function read(): TutorBackdrop {
  try {
    return localStorage.getItem(KEY) === "plain" ? "plain" : "wash";
  } catch {
    return "wash";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTutorBackdrop(): [TutorBackdrop, (backdrop: TutorBackdrop) => void] {
  const backdrop = useSyncExternalStore(subscribe, read, () => "wash" as TutorBackdrop);
  const set = useCallback((next: TutorBackdrop) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The switch is only for the review.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [backdrop, set];
}
