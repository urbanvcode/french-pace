// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * What kind of fault a correction is: a short fixed list, so a mistake can be counted across texts
 * (Analyser, Mes tendances). Anything the model names outside the list is kept as `other`.
 */
export const faultCategories = [
  "agreement",
  "tense",
  "gender",
  "accent",
  "elision",
  "spelling",
  "connector",
  "register",
  "vocabulary",
  "syntax",
  "punctuation",
  "other",
] as const;
export type FaultCategory = (typeof faultCategories)[number];

export const faultCategoryLabels: Record<FaultCategory, string> = {
  agreement: "Accords",
  tense: "Temps et conjugaison",
  gender: "Genre des noms",
  accent: "Accents",
  elision: "Élision",
  spelling: "Orthographe",
  connector: "Connecteurs logiques",
  register: "Registre",
  vocabulary: "Choix des mots",
  syntax: "Construction de la phrase",
  punctuation: "Ponctuation",
  other: "Autres fautes",
};

export function asFaultCategory(value: unknown): FaultCategory {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "";
  return (faultCategories as readonly string[]).includes(key)
    ? (key as FaultCategory)
    : "other";
}
