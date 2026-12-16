// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";

export const EXPERIMENTS_KEY = "frenchprep:experiments:v1";
export const EXPERIMENTS_EVENT = "frenchprep:experiments";
// New experiments can add their own settings without replacing existing entries.
export const EXPERIMENTS = [
  { id: "spotlight", title: "Recherche universelle" },
] as const;
export const SEARCH_SHORTCUTS = {
  "mod+k": "Ctrl / ⌘ + K",
  "mod+shift+k": "Ctrl / ⌘ + Maj + K",
  "mod+shift+f": "Ctrl / ⌘ + Maj + F",
  none: "Aucun raccourci",
} as const;
export type SearchShortcut = keyof typeof SEARCH_SHORTCUTS;
export type ExperimentalPreferences = {
  spotlight: {
    enabled: boolean;
    shortcut: SearchShortcut;
    showTrigger: boolean;
  };
};
export const DEFAULT_EXPERIMENTS: ExperimentalPreferences = {
  spotlight: { enabled: true, shortcut: "mod+k", showTrigger: false },
};
export function readExperiments(): ExperimentalPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(EXPERIMENTS_KEY) || "{}");
    return {
      spotlight: {
        enabled:
          typeof saved?.spotlight?.enabled === "boolean"
            ? saved.spotlight.enabled
            : true,
        shortcut: Object.hasOwn(SEARCH_SHORTCUTS, saved?.spotlight?.shortcut)
          ? saved.spotlight.shortcut
          : "mod+k",
        showTrigger:
          saved?.spotlight?.shortcut === "none" ||
          saved?.spotlight?.showTrigger === true,
      },
    };
  } catch {
    return DEFAULT_EXPERIMENTS;
  }
}
export function saveExperiments(value: ExperimentalPreferences) {
  if (value.spotlight.shortcut === "none")
    value = { ...value, spotlight: { ...value.spotlight, showTrigger: true } };
  let existing = {};
  try {
    existing = JSON.parse(localStorage.getItem(EXPERIMENTS_KEY) || "{}");
  } catch {}
  localStorage.setItem(
    EXPERIMENTS_KEY,
    JSON.stringify({ ...existing, ...value }),
  );
  window.dispatchEvent(new Event(EXPERIMENTS_EVENT));
}
export function useExperiments() {
  const [prefs, setPrefs] = useState(DEFAULT_EXPERIMENTS);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => {
      setPrefs(readExperiments());
      setReady(true);
    };
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === EXPERIMENTS_KEY) sync();
    };
    sync();
    window.addEventListener(EXPERIMENTS_EVENT, sync);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(EXPERIMENTS_EVENT, sync);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return { prefs, ready };
}
export function matchesSearchShortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"
  >,
  shortcut: SearchShortcut,
) {
  if (shortcut === "none" || event.altKey || (!event.ctrlKey && !event.metaKey))
    return false;
  const parts = shortcut.split("+");
  return (
    event.key.toLowerCase() === parts.at(-1) &&
    event.shiftKey === parts.includes("shift")
  );
}
