// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";

/**
 * Text the learner is writing, kept on this device at every keystroke (the user, 21 Dec 2026:
 * « autosave in writing anywhere in the app »). It works like useState: after a reload or a visit
 * elsewhere, the text is back where it was. The third value forgets the copy once the text has been
 * sent or saved, and leaves what is on screen alone.
 */
const PREFIX = "frenchprep:text:";
/** Texts kept at once: the oldest go first, so abandoned ones never pile up. */
const KEPT = 60;

export function readSavedText(key: string): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(PREFIX + key) || "null");
    return typeof kept?.text === "string" ? kept.text : null;
  } catch {
    return null;
  }
}

/** Keeps the text, or drops the copy when there is nothing to lose. */
export function writeSavedText(key: string, text: string | null) {
  try {
    if (text === null) return localStorage.removeItem(PREFIX + key);
    const isNew = localStorage.getItem(PREFIX + key) === null;
    localStorage.setItem(PREFIX + key, JSON.stringify({ text, at: Date.now() }));
    if (!isNew) return;
    const all = Object.keys(localStorage)
      .filter((name) => name.startsWith(PREFIX))
      .map((name) => {
        try {
          return { name, at: Number(JSON.parse(localStorage.getItem(name)!).at) || 0 };
        } catch {
          return { name, at: 0 };
        }
      })
      .sort((a, b) => b.at - a.at);
    for (const { name } of all.slice(KEPT)) localStorage.removeItem(name);
  } catch {
    // Storage full or blocked: the text stays on screen.
  }
}

/** A short name for a text that has no id of its own, such as the version being rewritten. */
export function textKey(text: string) {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${hash.toString(36)}-${text.length}`;
}

export function useSavedText(key: string, initial = "") {
  const [text, setText] = useState(initial);
  const now = useRef(initial);
  const start = useRef(initial);
  // Read after the first paint, as the server can't know what this device keeps.
  useEffect(() => {
    start.current = initial;
    const next = readSavedText(key) ?? initial;
    now.current = next;
    setText(next);
    // The starting text only matters when the field changes: typing never waits on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const change = useCallback(
    (action: SetStateAction<string>) => {
      const next = typeof action === "function" ? action(now.current) : action;
      now.current = next;
      setText(next);
      writeSavedText(key, next === start.current ? null : next);
    },
    [key],
  );
  // With the text just saved: anything typed since then keeps its copy.
  const forget = useCallback(
    (sent?: string) => {
      if (sent === undefined || sent === now.current) writeSavedText(key, null);
    },
    [key],
  );
  return [text, change, forget] as const;
}
