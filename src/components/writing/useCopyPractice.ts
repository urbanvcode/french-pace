// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { COPY_MODES, type CopyMode } from "@/lib/writing/copy-practice";

export type CopyPractice = {
  source: string;
  open: boolean;
  mode: CopyMode;
  typed: Record<CopyMode, string>;
  /** The words shown on request, by their place in the text. */
  shown: Record<CopyMode, number[]>;
};
const fresh = (source: string): CopyPractice => ({
  source, open: true, mode: "full", typed: { full: "", gaps: "", memory: "" }, shown: { full: [], gaps: [], memory: [] },
});

/** The copy under way, kept in the browser as it is typed. It never touches the learner's draft. */
export function useCopyPractice(promptId: string) {
  const key = `frenchprep:writing-copy:${promptId}`;
  const [practice, setPractice] = useState<CopyPractice | null>(null);
  useEffect(() => {
    let kept: CopyPractice | null = null;
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      if (value && typeof value.source === "string" && COPY_MODES.includes(value.mode) && COPY_MODES.every((mode) => typeof value.typed?.[mode] === "string" && Array.isArray(value.shown?.[mode]))) kept = value;
    } catch {}
    // The browser's copy is only readable once the page is there.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPractice(kept);
  }, [key]);
  const save = (next: CopyPractice) => {
    setPractice(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };
  return {
    practice: practice?.open ? practice : null,
    save,
    /** The same example picks up where it was left. */
    start: (source: string) => save(practice?.source === source ? { ...practice, open: true } : fresh(source)),
    close: () => practice && save({ ...practice, open: false }),
  };
}
