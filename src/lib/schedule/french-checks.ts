// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Faults in an exercise's French that code can prove, without asking a model. They are the ones that
 * reached the learner before: « elle aura devenue », « nous aurons testé déjà testé », and an
 * explanation that says its own answer is not the only one.
 */

const AVOIR =
  "ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aurai|auras|aura|aurons|aurez|auront|aurais|aurait|aurions|auriez|auraient|aie|aies|ait|ayons|ayez|aient|eus|eut|eûmes|eûtes|eurent|eût|avoir|ayant";
/** Participles of verbs that always build their compound tenses with être. */
const ETRE_PARTICIPLES =
  "allé|venu|devenu|revenu|parvenu|intervenu|survenu|arrivé|parti|né|mort|resté|tombé|décédé";
const ADVERBS =
  "ne|pas|plus|jamais|déjà|enfin|bientôt|toujours|encore|presque|vraiment|peut-être|aussi|bien|mal|sûrement|probablement|finalement|complètement|rapidement|récemment|tous|toutes|tout|rien|guère|souvent|vite";
const word = (body: string) => `(?<![\\p{L}\\p{M}-])(?:${body})(?![\\p{L}\\p{M}])`;

const wrongAuxiliary = new RegExp(
  `${word(AVOIR)}(?:-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles))?\\s+(?:${word(ADVERBS)}\\s+){0,3}(?<participle>${word(`(?:${ETRE_PARTICIPLES})e?s?`)})(?!\\s+liée?s?)`,
  "giu",
);

/** « aura devenue »: avoir with a verb that takes être. « a été » and « a un mort » are fine. */
export function auxiliaryErrors(text: string) {
  return [...text.matchAll(wrongAuxiliary)].map((match) => match[0].trim());
}

const repeatedParticiple =
  /(?<![\p{L}\p{M}-])(?<form>\p{L}{2,}(?:é|i|u|is|it|ert|int))(?:e?s?)\s+(?:(?<between>\p{L}+)\s+){0,2}\k<form>e?s?(?![\p{L}\p{M}])/giu;

/** « aurons testé déjà testé »: the gap's answer is already in the sentence beside it. */
export function repeatedParticiples(text: string) {
  return [...text.matchAll(repeatedParticiple)]
    .filter((match) => !/\s(?:à|a|après|par|en|et|ou|de|pour|contre|sur|ni|que)\s/iu.test(match[0]))
    .map((match) => match[0].trim());
}

/** « je ai », « que il »: a form dropped into a gap without its elision. « puis-je aller » is fine. */
export function elisionErrors(text: string) {
  return [...text.matchAll(/(?<![\p{L}\p{M}-])(?:je|que|ne|me|te|se|lorsque|puisque|jusque)\s+(?!onze|oui|huit|un\b|une\b)[aeiouéèêàâîôû]\p{L}*/giu)].map(
    (match) => match[0].trim(),
  );
}

/** Puts an answer in a sentence's gap. A repeated article or elision mark is not doubled. */
export function fillBlank(sentence: string, answer: string) {
  return sentence.replace(/_{2,}/u, answer).replace(/(['’])\s+/gu, "$1");
}

/** « pour ajuster les planches pour ajuster les planches »: three words or more said twice in a row. */
export function repeatedPhrases(text: string) {
  return [...text.matchAll(/(?<![\p{L}\p{M}])((?:[\p{L}\p{M}’'-]+\s+){2,}[\p{L}\p{M}’'-]+)[\s,]+\1(?![\p{L}\p{M}])/giu)].map((match) => match[1]);
}

export function sentenceErrors(text: string) {
  return [
    ...repeatedPhrases(text).map((found) => `« ${found} » est écrit deux fois de suite`),
    ...auxiliaryErrors(text).map((found) => `« ${found} » : ce verbe se conjugue avec être, pas avec avoir`),
    ...repeatedParticiples(text).map((found) => `« ${found} » : le même participe apparaît deux fois`),
    ...elisionErrors(text).map((found) => `« ${found} » : l’élision manque`),
  ];
}

const SELF_CONTRADICTION: [RegExp, string][] = [
  [/(?:aucune|pas d[’'])\s*(?:erreur|faute)(?!\s+(?:d[’'e]|dans les autres))/iu, "l’explication dit qu’il n’y a pas d’erreur"],
  [/(?:les deux|plusieurs)\s+(?:formes?|réponses?|temps|options?|phrases?|choix)\s+(?:sont|seraient|restent)\s+(?:aussi\s+)?(?:correct|possible|accept|valable|juste)/iu, "l’explication accepte plusieurs réponses"],
  [/(?:est|serait|reste)\s+(?:aussi|également|tout aussi|parfois)\s+(?:correct|possible|acceptable|accepté|valable|juste)/iu, "l’explication accepte une autre réponse"],
  [/on (?:peut|pourrait) (?:aussi|également) (?:dire|employer|utiliser|écrire|choisir)/iu, "l’explication accepte une autre réponse"],
];

/** An explanation that undoes its own key: « la phrase ne contient aucune erreur », « les deux formes sont possibles ». */
export function explanationContradictions(explanation: string) {
  return SELF_CONTRADICTION.flatMap(([pattern, issue]) => (pattern.test(explanation) ? [issue] : []));
}
