"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * TEMPORARY, for the tutor redesign review (11 Nov 2026): two working looks, side by side on the
 * preview, until the user picks. Removed with the switch once they do.
 */
export const TUTOR_LOOKS = ["restyle", "rethink"] as const;
export type TutorLook = (typeof TUTOR_LOOKS)[number];

const KEY = "frenchprep:tutor-look";
const EVENT = "frenchprep:tutor-look";

function read(): TutorLook {
  try {
    const value = localStorage.getItem(KEY);
    return value === "restyle" ? "restyle" : "rethink";
  } catch {
    return "rethink";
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

export function useTutorLook(): [TutorLook, (look: TutorLook) => void] {
  const look = useSyncExternalStore(subscribe, read, () => "rethink" as TutorLook);
  const set = useCallback((next: TutorLook) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The switch is only for the review.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [look, set];
}
