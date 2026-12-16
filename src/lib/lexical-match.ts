// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cleanLexicalText } from "./french-expression-text";
/** Resolve canonical words, saved aliases, and source-backed inflected forms. */
export type MatchableWord = {
  french: string;
  partOfSpeech?: string | null;
  detailsJson?: string | null;
};
export function lexicalKey(value: string) {
  return cleanLexicalText(value)
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .trim()
    .replace(/\s+/g, " ");
}
export function withoutArticle(value: string) {
  return lexicalKey(value).replace(/^(?:le |la |les |un |une |des |l')/, "");
}

/** Aliases cannot replace the lemma or grammatical category of an attested form. */
export function validatedFormMatches<T extends MatchableWord>(
  words: T[],
  analyses: { lemma: string; partOfSpeech: string }[],
): T[] {
  return words.filter((word) => {
    return (
      !analyses.length ||
      analyses.some(
        (analysis) =>
          (!word.partOfSpeech || analysis.partOfSpeech === word.partOfSpeech) &&
          withoutArticle(analysis.lemma) === withoutArticle(word.french),
      )
    );
  });
}
/** Regular singulars of a plural noun, for a card saved only as « la charge ». */
function singularForms(plural: string) {
  const forms = new Set<string>();
  if (/(?:s|x)$/.test(plural)) forms.add(plural.slice(0, -1));
  if (/aux$/.test(plural)) forms.add(plural.slice(0, -3) + "al");
  if (/eaux$/.test(plural)) forms.add(plural.slice(0, -1));
  return forms;
}
// Hover looks up the same kept cards again and again (lexical-lookup.ts keeps them between
// hovers); parsing every card's details on each lookup took most of its time. Read-only here.
const unreadable = Symbol("unreadable details");
const detailsCache = new WeakMap<object, { json: string | null | undefined; value: unknown }>();
function parsedDetails(word: { detailsJson?: string | null }) {
  const kept = detailsCache.get(word);
  if (kept && kept.json === word.detailsJson) return kept.value;
  let value: unknown;
  try {
    value = JSON.parse(word.detailsJson || "null");
  } catch {
    value = unreadable;
  }
  detailsCache.set(word, { json: word.detailsJson, value });
  return value;
}
export function lexicalMatches<T extends MatchableWord>(
  query: string,
  words: T[],
  partOfSpeech?: string,
): T[] {
  const raw = lexicalKey(query);
  const key = withoutArticle(raw);
  const nounHint = /^(?:le |la |les |un |une |des |l')/.test(raw);
  // « les charges » is the plural of the saved card « la charge ».
  const singulars = /^(?:les |des )/.test(raw) ? singularForms(key) : new Set<string>();
  const matches = words.filter((word) => {
    const pos = word.partOfSpeech;
    if (partOfSpeech && pos && pos !== partOfSpeech) return false;
    if (nounHint && pos && pos !== "nom" && pos !== "locution") return false;
    // An expression cannot inherit the definition of one of its nouns.
    if (
      withoutArticle(raw).includes(" ") &&
      !withoutArticle(word.french).includes(" ") &&
      pos !== "verbe"
    )
      return false;
    // Keep articles that belong to expressions, e.g. « tout à fait ».
    if (
      lexicalKey(word.french) === raw ||
      ((pos === "nom" || !pos) && withoutArticle(word.french) === key) ||
      (pos === "nom" && singulars.has(withoutArticle(word.french)))
    )
      return true;
    const details: any = parsedDetails(word);
    if (details === unreadable) return false;
    if (
      Array.isArray(details?.lookupForms) &&
      details.lookupForms.some(
        (form: unknown) =>
          typeof form === "string" &&
          (lexicalKey(form) === raw || withoutArticle(form) === key),
      )
    )
      return true;
    if (
      Array.isArray(details?.inflections) &&
      details.inflections.some(
        (entry: any) =>
          typeof entry?.form === "string" &&
          (lexicalKey(entry.form) === raw ||
            withoutArticle(entry.form) === key),
      )
    )
      return true;
    if (
      pos === "nom" &&
      typeof details?.plural === "string" &&
      withoutArticle(details.plural) === key
    )
      return true;
    if (pos === "verbe") {
      const conjugated =
        Array.isArray(details?.conjugations) &&
        details.conjugations.some(
          (tense: any) =>
            Array.isArray(tense.forms) &&
            tense.forms.some((entry: any) => {
              if (typeof entry.form !== "string") return false;
              const form = lexicalKey(entry.form);
              const bare = form.replace(
                /^(?:je |j'|tu |il |elle |on |nous |vous |ils |elles )/,
                "",
              );
              return raw === form || raw === bare;
            }),
        );
      return conjugated;
    }
    return false;
  });
  return matches;
}
