// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { HelpLang } from "./help-content";

/**
 * First-run state, kept on this device like the other preferences: whether the welcome was seen, the
 * tour finished, and the language chosen for help. Events let the menu, Aide and the welcome open
 * the same welcome and tour.
 */
const KEY = "frenchprep:onboarding";
export const WELCOME_EVENT = "frenchprep:welcome";
export const TOUR_EVENT = "frenchprep:tour";
/** The tour opens and folds the menu with this: detail `{ open, place }`, the place being what it is about to light. */
export const TOUR_MENU_EVENT = "frenchprep:tour-menu";

export type OnboardingState = {
  welcomeSeen: boolean;
  tourDone: boolean;
  lang: HelpLang;
};

const fallbackLang = (): HelpLang =>
  typeof navigator !== "undefined" &&
  navigator.language?.toLowerCase().startsWith("fr")
    ? "fr"
    : "en";

export function readOnboarding(): OnboardingState {
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) || "{}",
    ) as Partial<OnboardingState>;
    return {
      welcomeSeen: !!saved.welcomeSeen,
      tourDone: !!saved.tourDone,
      lang:
        saved.lang === "fr" || saved.lang === "en"
          ? saved.lang
          : fallbackLang(),
    };
  } catch {
    return { welcomeSeen: false, tourDone: false, lang: fallbackLang() };
  }
}

export function saveOnboarding(change: Partial<OnboardingState>) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...readOnboarding(), ...change }),
    );
  } catch {
    // Private mode or full storage: the welcome may show again, nothing breaks.
  }
}

export const openWelcome = () => window.dispatchEvent(new Event(WELCOME_EVENT));
/** The whole tour, or from the first stop of a chapter. */
export const startTour = (from = 0) => window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: from }));
