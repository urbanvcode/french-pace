"use client";

import { useEffect, useState } from "react";

/** The switch between light and dark, kept where the app has always kept it. Moved from Navbar. */
export function setDarkMode(enabled: boolean) {
  const theme = enabled ? "dark" : "light";
  let preferences: Record<string, unknown> = {};
  try {
    preferences = JSON.parse(localStorage.getItem("frenchprep:appearance") || "{}");
  } catch {}
  const accent = ["green", "blue", "violet", "terracotta"].includes(String(preferences.accent))
    ? String(preferences.accent)
    : "green";
  try {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ ...preferences, theme, accent }));
  } catch {}
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themeChoice = theme;
  root.dataset.accent = accent;
  root.style.colorScheme = theme;
  window.dispatchEvent(new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }));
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
