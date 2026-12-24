// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSyncExternalStore } from "react";

/** How words are shown everywhere: the view of a list, which mini card, and the layout of the word card. */
export type WordView = "cards" | "book" | "table";
export type WordLooks = { view: WordView; mini: 1 | 2; card: 1 | 2 | 3 };
const KEY = "frenchprep:word-looks", CHANGED = "frenchprep:word-looks-changed";
const FIRST: WordLooks = { view: "cards", mini: 1, card: 1 };
let raw: string | null | undefined, held = FIRST;

function read(): WordLooks {
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* chosen again next time */ }
  if (saved === raw) return held;
  raw = saved;
  let kept: Partial<WordLooks> = {};
  try { kept = JSON.parse(saved || "{}") ?? {}; } catch { /* the first looks stand */ }
  held = {
    view: kept.view === "book" || kept.view === "table" ? kept.view : FIRST.view,
    mini: kept.mini === 2 ? 2 : 1,
    card: kept.card === 2 || kept.card === 3 ? kept.card : 1,
  };
  return held;
}
function watch(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener("storage", changed); };
}
/** Remembered on this device; every open screen follows at once. */
export function setWordLooks(change: Partial<WordLooks>) {
  const next = { ...read(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { raw = undefined; held = next; }
  window.dispatchEvent(new Event(CHANGED));
}
export const useWordLooks = () => useSyncExternalStore(watch, read, () => FIRST);
