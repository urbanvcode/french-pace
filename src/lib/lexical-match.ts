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
export function lexicalMatches<T extends MatchableWord>(
  query: string,
  words: T[],
  partOfSpeech?: string,
): T[] {
  const raw = lexicalKey(query);
  const key = withoutArticle(raw);
  const nounHint = /^(?:le |la |les |un |une |des |l')/.test(raw);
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
      ((pos === "nom" || !pos) && withoutArticle(word.french) === key)
    )
      return true;
    let details: any;
    try {
      details = JSON.parse(word.detailsJson || "null");
    } catch {
      return false;
    }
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
      Array.isArray(details?.wordFamily) &&
      details.wordFamily.some(
        (form: unknown) =>
          typeof form === "string" &&
          (lexicalKey(form) === raw || withoutArticle(form) === key),
      )
    )
      return true;
    if (
      Array.isArray(details?.wordFamilyRelations) &&
      details.wordFamilyRelations.some(
        (relation: any) =>
          typeof relation?.form === "string" &&
          (lexicalKey(relation.form) === raw ||
            withoutArticle(relation.form) === key),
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
