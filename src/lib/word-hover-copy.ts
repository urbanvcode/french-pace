// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What the word popup says when the learner has no card for a word. The learner's own saved
// words are the dictionary (user, 10 Nov 2026), so the popup says the word isn't in it yet and
// what to do next, instead of « Sens non disponible dans le dictionnaire local ».
//
// The app has no interface-language setting yet; each line keeps its English beside the French
// so one can pick them up. The interface is French, so `fr` is what shows today.

export type HoverCopyLanguage = "fr" | "en";

const copy = {
  notSaved: { fr: "Pas encore dans votre dictionnaire", en: "Not in your dictionary yet" },
  nextStepClick: {
    fr: "Cliquez pour vérifier son sens ici ou l'ajouter.",
    en: "Click to check its meaning here or add it.",
  },
  nextStepTouch: {
    fr: "Touchez pour vérifier son sens ici ou l'ajouter.",
    en: "Tap to check its meaning here or add it.",
  },
} as const;

/** The line that takes the meaning's place when no saved card gives one. */
export function notSavedLine(language: HoverCopyLanguage = "fr") {
  return copy.notSaved[language];
}

/** The next step under it: « Touchez » where the screen has no pointer that can hover. */
export function notSavedNextStep(touch: boolean, language: HoverCopyLanguage = "fr") {
  return (touch ? copy.nextStepTouch : copy.nextStepClick)[language];
}

/** True on a touch screen without a hovering pointer (a phone, a tablet). */
export function touchOnly() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: none)").matches
  );
}
