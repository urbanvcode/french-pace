// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { WritingSuggestion } from "./suggestions";

export const suggestionTypes = ["word", "expression", "construction"] as const;
export type SuggestionType = (typeof suggestionTypes)[number];
export type SuggestionTypes = Record<SuggestionType, boolean>;
export const defaultSuggestionTypes: SuggestionTypes = {
  word: true,
  expression: true,
  construction: true,
};
export const suggestionTypeLabels = {
  word: {
    fr: "Mots",
    en: "Words",
    description: "Vocabulaire et complétions orthographiques",
    englishDescription: "Vocabulary and spelling completions",
  },
  expression: {
    fr: "Expressions",
    en: "Expressions",
    description: "Formules utiles et suites de paragraphe",
    englishDescription: "Useful phrases and paragraph continuations",
  },
  construction: {
    fr: "Grammaire et conjugaison",
    en: "Grammar & conjugation",
    description: "Structures de phrase et formes verbales",
    englishDescription: "Sentence patterns and verb forms",
  },
};
export function sanitizeSuggestionTypes(
  value: unknown,
): Partial<SuggestionTypes> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    suggestionTypes
      .filter(
        (key) => typeof (value as Record<string, unknown>)[key] === "boolean",
      )
      .map((key) => [key, (value as SuggestionTypes)[key]]),
  );
}
export function suggestionType(item: WritingSuggestion): SuggestionType {
  return item.category || (/\s/.test(item.text.trim()) ? "expression" : "word");
}
