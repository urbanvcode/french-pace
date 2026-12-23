// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** « Vrai, faux ou non dit » (23 Dec 2026): a statement judged against the text, always in this order. */
export const TRUTH_OPTIONS = ["Vrai", "Faux", "Le texte ne le dit pas"] as const;
const SIGNS = ["V", "F", "?"];
export const isTruth = (options: readonly string[]) =>
  options.length === 3 && options.every((option, index) => option.trim().replace(/\.$/u, "").toLocaleLowerCase("fr") === TRUTH_OPTIONS[index].toLocaleLowerCase("fr"));
/** The sign on an answer's circle: its letter, or V, F and ? for a statement. */
export const answerSign = (options: readonly string[], index: number) => (isTruth(options) ? SIGNS[index] : "ABCDEFGHIJ"[index]);
