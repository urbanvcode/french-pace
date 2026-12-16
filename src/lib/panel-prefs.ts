// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { GroupMode } from "@/lib/row-groups";

/**
 * How the bottom row's panels show their lists, kept on this device and shared by all of them: the
 * compact popup or the long panel (the expand button, last choice remembered), and how similar rows
 * fold together. Picked by the user on 11 Nov: compact first, then whatever they chose last; rows
 * fold by kind unless they switch to work sessions.
 */
export type PanelSize = "compact" | "long";
export type PanelPrefs = { size: PanelSize; grouping: GroupMode };

const KEY = "frenchprep:panel-prefs";
const CHANGED = "frenchprep:panel-prefs-changed";
const DEFAULTS: PanelPrefs = { size: "compact", grouping: "kind" };

let cached: { raw: string | null; value: PanelPrefs } | null = null;
/** Where the choice lives when the browser keeps nothing: until the page reloads. */
let memory: PanelPrefs | null = null;

function read(): PanelPrefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return memory ?? DEFAULTS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULTS;
  try {
    const saved = JSON.parse(raw || "null");
    value = {
      size: saved?.size === "long" ? "long" : "compact",
      grouping: saved?.grouping === "session" ? "session" : "kind",
    };
  } catch {
    /* unreadable: the defaults */
  }
  cached = { raw, value };
  return value;
}

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", storage);
  };
}

export function usePanelPrefs() {
  const prefs = useSyncExternalStore(subscribe, read, () => DEFAULTS);
  const change = useCallback((update: Partial<PanelPrefs>) => {
    const next = { ...read(), ...update };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      memory = next;
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [prefs, change] as const;
}
