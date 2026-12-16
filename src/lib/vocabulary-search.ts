// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  lexicalKey,
  lexicalMatches,
  withoutArticle,
  type MatchableWord,
} from "./lexical-match";

/** Accent tolerance belongs to user search, not exact lexical identity. */
export function vocabularySearchKey(value: string) {
  return lexicalKey(value).normalize("NFD").replace(/\p{M}/gu, "");
}
function verbSurface(value: string) {
  return value.replace(
    /^(?:je |j'|tu |il\/elle\/on |ils\/elles |il |elle |on |nous |vous |ils |elles |en )/,
    "",
  );
}
function entries(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function formsFor(word: MatchableWord) {
  const forms = [word.french];
  if (word.partOfSpeech === "nom" || !word.partOfSpeech)
    forms.push(withoutArticle(word.french));
  let details;
  try {
    details = JSON.parse(word.detailsJson || "null");
  } catch {
    return forms;
  }
  for (const form of entries(details?.lookupForms))
    if (typeof form === "string") forms.push(form);
  for (const entry of entries(details?.inflections))
    if (typeof entry?.form === "string") forms.push(entry.form);
  if (word.partOfSpeech === "nom" && typeof details?.plural === "string")
    forms.push(withoutArticle(details.plural));
  if (word.partOfSpeech === "verbe") {
    for (const table of [
      ...entries(details?.conjugations),
      ...entries(details?.conjugationReference),
    ]) {
      for (const entry of entries(table?.forms)) {
        if (typeof entry?.form !== "string") continue;
        forms.push(entry.form, verbSurface(lexicalKey(entry.form)));
      }
    }
  }
  return forms;
}

/** Small edits, including swapped adjacent letters, compared against attested forms. */
function editDistance(a: string, b: string) {
  const rows = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) rows[i][0] = i;
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  return rows[a.length][b.length];
}

export function searchLexicalMatches<T extends MatchableWord>(
  query: string,
  words: T[],
  partOfSpeech?: string,
  allowTypos = true,
): T[] {
  const exact = lexicalMatches(query, words, partOfSpeech);
  if (exact.length) return exact;
  const key = vocabularySearchKey(query);
  if (!key) return [];
  const nounHint = /^(?:le |la |les |un |une |des |l')/.test(key);
  const candidates = words
    .filter(
      (word) =>
        (!partOfSpeech ||
          !word.partOfSpeech ||
          word.partOfSpeech === partOfSpeech) &&
        (!nounHint ||
          !word.partOfSpeech ||
          word.partOfSpeech === "nom" ||
          word.partOfSpeech === "locution") &&
        (!withoutArticle(key).includes(" ") ||
          withoutArticle(word.french).includes(" ") ||
          word.partOfSpeech === "verbe"),
    )
    .map((word) => {
      const normalize = (value: string) => {
        const normalized = vocabularySearchKey(value);
        return word.partOfSpeech === "nom"
          ? withoutArticle(normalized)
          : word.partOfSpeech === "verbe"
            ? verbSurface(normalized)
            : normalized;
      };
      return {
        word,
        query: normalize(query),
        forms: formsFor(word).map(normalize),
      };
    });
  const accentMatches = candidates.filter((entry) =>
    entry.forms.includes(entry.query),
  );
  if (accentMatches.length) return accentMatches.map((entry) => entry.word);
  // Avoid guessing meanings for short words such as « mais », « mai » and « ou ».
  if (!allowTypos || key.length < 5) return [];
  const scores = candidates.map((entry) => ({
    word: entry.word,
    score: Math.min(
      Infinity,
      ...entry.forms
        .filter(
          (form) =>
            entry.query.length >= 5 &&
            Math.abs(form.length - entry.query.length) <=
              (entry.query.length >= 9 ? 2 : 1) &&
            form.split(" ").length === entry.query.split(" ").length,
        )
        .map((form) => {
          const distance = editDistance(entry.query, form);
          return distance <= (entry.query.length >= 9 ? 2 : 1)
            ? distance
            : Infinity;
        }),
    ),
  }));
  const best = Math.min(...scores.map((entry) => entry.score));
  return Number.isFinite(best)
    ? scores.filter((entry) => entry.score === best).map((entry) => entry.word)
    : [];
}

export function searchVocabulary<
  T extends MatchableWord & {
    english?: string;
    definitionFrench?: string | null;
  },
>(query: string, words: T[]): T[] {
  const key = vocabularySearchKey(query);
  if (!key) return words;
  const lexical = searchLexicalMatches(query, words, undefined, false);
  if (lexical.length) return lexical;
  const matches = words.filter((word) =>
    [word.french, word.english, word.definitionFrench].some(
      (value) => value && vocabularySearchKey(value).includes(key),
    ),
  );
  return matches.length ? matches : searchLexicalMatches(query, words);
}
