import { db } from "./db";
import { lexicalMatches, withoutArticle } from "./lexical-match";
import { analyzeFrenchForm } from "./french-morphology";
import { lexicalKey } from "./lexical-match";
export async function findSavedLexicalMatches(
  query: string,
  partOfSpeech?: string,
) {
  const words = await db.vocabularyItem.findMany({ where: { saved: true } });
  const direct = lexicalMatches(query, words, partOfSpeech);
  const queryKey = lexicalKey(query);
  const exact = direct.filter(
    (word) =>
      lexicalKey(word.french) === queryKey ||
      withoutArticle(word.french) === withoutArticle(query),
  );
  if (exact.length) return exact;
  if (direct.length) return direct;

  const analyses = await analyzeFrenchForm(query);
  if (!analyses.length) return [];
  const lemmas = new Map<string, Set<string>>();
  for (const analysis of analyses) {
    const key = withoutArticle(analysis.lemma);
    const parts = lemmas.get(key) || new Set<string>();
    parts.add(analysis.partOfSpeech);
    lemmas.set(key, parts);
  }
  return words.filter((word) => {
    const parts = lemmas.get(withoutArticle(word.french));
    if (!parts) return false;
    if (partOfSpeech && !parts.has(partOfSpeech)) return false;
    return !word.partOfSpeech || parts.has(word.partOfSpeech);
  });
}
/** Reuse legacy keys; distinguish a genuinely different grammatical entry. */
export async function vocabularyStorageKey(
  french: string,
  partOfSpeech: string,
) {
  const key = withoutArticle(french);
  const occupied = await db.vocabularyItem.findUnique({
    where: { normalizedKey: key },
  });
  return occupied?.partOfSpeech && occupied.partOfSpeech !== partOfSpeech
    ? `${key}::${partOfSpeech}`
    : key;
}
