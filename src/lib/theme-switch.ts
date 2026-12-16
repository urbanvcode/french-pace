// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { APPEARANCE_KEY, resolveAppearance, type ThemeChoice } from "@/lib/theme-boot";

function readSaved(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

/**
 * Light, dark or the system's, kept where the app has always kept it (the same key Réglages,
 * Apparence writes), and applied at once. Moved from Navbar; the profile popup's quick setting.
 */
export function setThemeChoice(choice: ThemeChoice) {
  const preferences = readSaved();
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const { theme, accent, dark } = resolveAppearance({ theme: choice, accent: preferences.accent }, systemDark);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...preferences, theme, accent }));
  } catch {}
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.themeChoice = theme;
  root.dataset.accent = accent;
  root.style.colorScheme = dark ? "dark" : "light";
  window.dispatchEvent(new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }));
}

export function setDarkMode(enabled: boolean) {
  setThemeChoice(enabled ? "dark" : "light");
}

/** The learner's choice (light, dark or system), following changes from this tab and others. */
export function useThemeChoice() {
  const [choice, setChoice] = useState<ThemeChoice>("light");
  useEffect(() => {
    const sync = () => setChoice(resolveAppearance(readSaved(), false).theme);
    sync();
    window.addEventListener("frenchprep:appearance", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("frenchprep:appearance", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return choice;
}

export function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () => setDark(document.documentElement.dataset.theme === "dark");
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    sync();
    window.addEventListener("frenchprep:appearance", sync);
    window.addEventListener("storage", sync);
    media.addEventListener("change", sync);
    return () => {
      window.removeEventListener("frenchprep:appearance", sync);
      window.removeEventListener("storage", sync);
      media.removeEventListener("change", sync);
    };
  }, []);
  return dark;
}
