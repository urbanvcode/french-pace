// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** One display convention for saved and newly generated noun cards. */
export function vocabularyHeadword(
  french: string,
  partOfSpeech?: string | null,
  gender?: string | null,
  grammar?: string | null,
) {
  const text = french.trim();
  if (
    partOfSpeech !== "nom" ||
    /^(?:le\s|la\s|les\s|un\s|une\s|des\s|l['’])/iu.test(text)
  )
    return text;
  if (
    /(?:toujours|uniquement|seulement)[^.]*pluriel|nom\s+(?:(?:féminin|masculin)\s+)?pluriel/iu.test(
      grammar || "",
    )
  )
    return `des ${text}`;
  if (gender === "masculin") return `un ${text}`;
  if (gender === "féminin") return `une ${text}`;
  return text;
}

export const VOCABULARY_HEADWORD_INSTRUCTION =
  "Présentation cohérente du mot vedette : conserve l’article d’un nom s’il est déjà présent; pour un nom nu au singulier, ajoute un ou une selon son genre attesté. Conserve intégralement les prépositions et articles qui appartiennent à une locution (de préférence, en soirée, aux heures creuses). Ne transforme pas une locution en nom isolé. Pour la famille d’une locution, examine aussi son noyau lexical : propose seulement ses dérivés attestés et pertinents, en expliquant leur lien avec l’expression; l’absence de dérivation de la locution entière ne suffit pas à exclure cette famille. Verbes à l’infinitif; adjectifs et adverbes sans article. Renseigne usageFrequency et 2 à 4 tags thématiques courts (50 caractères maximum chacun). Dans wordFamilyRelations, indique un seul mot vedette par champ form. Pour les variantes de genre, choisis une forme et indique l’autre dans note si elle est utile.";
