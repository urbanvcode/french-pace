// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export function expressionCategory(tags: string[], part: string) {
  if (part === "connecteur" || tags.some(t => /argument|opposition|cause|conséquence|concession|logique/.test(t))) return "Argumentation";
  if (tags.some(t => /travail|carrière|emploi|profession|bureau/.test(t))) return "Travail et rendez-vous";
  if (tags.some(t => /relation|émotion|personne|famille|amour/.test(t))) return "Clarifier et échanger";
  if (tags.some(t => /vie|quotidien|maison|transport|nourriture|voyage|santé/.test(t))) return "Vie quotidienne";
  return "Autres";
}
