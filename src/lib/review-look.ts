"use client";

import { useEffect, useState } from "react";

/**
 * TEMPORARY (12.6 review): three versions of the open activity's head and the speaking rail, side
 * by side on the real app. `?look=a|b|c` picks one and is remembered, so the shell's own
 * navigation keeps it. A restyle, B rethink, C redesign. Removed once the user picks.
 */
export type ReviewLook = "a" | "b" | "c";
const KEY = "frenchprep:12.6-look";

export function useReviewLook(): ReviewLook {
  const [look, setLook] = useState<ReviewLook>("a");
  useEffect(() => {
    const read = (value: unknown): ReviewLook | null => (value === "a" || value === "b" || value === "c" ? value : null);
    const fromUrl = read(new URLSearchParams(window.location.search).get("look"));
    let saved: ReviewLook | null = null;
    try {
      if (fromUrl) localStorage.setItem(KEY, fromUrl);
      saved = read(localStorage.getItem(KEY));
    } catch {}
    const next = fromUrl || saved;
    if (next) setLook(next);
  }, []);
  return look;
}
