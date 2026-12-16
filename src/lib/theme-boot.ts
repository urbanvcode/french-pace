// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The theme on <html> before the first paint. The root layout puts THEME_BOOT_SCRIPT in <head>, so
 * the page never paints light for a moment in dark mode (or the reverse) while the app loads.
 * `AppPreferences` applies the same choice again once the app is running and on every change, with
 * `resolveAppearance`, so the script and the app can't disagree: a unit test runs the script
 * against it.
 */
export const THEMES = ["light", "dark", "system"] as const;
export const ACCENTS = ["green", "blue", "violet", "terracotta"] as const;
export type ThemeChoice = (typeof THEMES)[number];
export type AccentName = (typeof ACCENTS)[number];

export const APPEARANCE_KEY = "frenchprep:appearance";
// The same key as LEARNING_PREFERENCES_KEY, spelled out for the same reason as in brand-session.ts:
// that constant lives in a client module and this script is built on the server.
const LEARNING_KEY = "frenchprep:learning-preferences";

/** What a saved appearance means, and whether the page is dark. `systemDark` is only read for "system". */
export function resolveAppearance(saved: { theme?: unknown; accent?: unknown } | null | undefined, systemDark: boolean) {
  const theme = THEMES.find((name) => name === saved?.theme) ?? "light";
  const accent = ACCENTS.find((name) => name === saved?.accent) ?? "green";
  const dark = theme === "dark" || (theme === "system" && systemDark);
  return { theme, accent, dark };
}

export const THEME_BOOT_SCRIPT = `try{var d=document.documentElement,a={};try{a=JSON.parse(localStorage.getItem("${APPEARANCE_KEY}")||"{}")||{}}catch(e){}var T=${JSON.stringify(THEMES)},C=${JSON.stringify(ACCENTS)},t=T.indexOf(a.theme)>-1?a.theme:"light",c=C.indexOf(a.accent)>-1?a.accent:"green",k=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.dataset.theme=k?"dark":"light";d.dataset.accent=c;d.dataset.themeChoice=t;d.style.colorScheme=k?"dark":"light";if(typeof a.frost==="number"&&isFinite(a.frost))d.style.setProperty("--frost",String(Math.round(Math.min(1,Math.max(0,a.frost))*100)/100));try{var p=JSON.parse(localStorage.getItem("${LEARNING_KEY}")||"{}")||{};if(typeof p.textSize==="string")d.dataset.textSize=p.textSize;if(typeof p.reducedMotion==="boolean")d.dataset.reducedMotion=String(p.reducedMotion)}catch(e){}}catch(e){}`;
