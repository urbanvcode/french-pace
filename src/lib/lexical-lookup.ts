import { db } from "./db";
import {
  lexicalMatches,
  validatedFormMatches,
  withoutArticle,
} from "./lexical-match";
import { analyzeFrenchForm } from "./french-morphology";
import { lexicalKey } from "./lexical-match";
import { searchLexicalMatches } from "./vocabulary-search";
let hoverSnapshot:
  | { until: number; words: Awaited<ReturnType<typeof readSavedWords>> }
  | undefined;
let hoverRead: Promise<Awaited<ReturnType<typeof readSavedWords>>> | undefined;
function readSavedWords() {
  return db.vocabularyItem.findMany({ where: { saved: true } });
}
async function savedWords(cached: boolean) {
  if (!cached) return readSavedWords();
  if (hoverSnapshot && hoverSnapshot.until > Date.now())
    return hoverSnapshot.words;
  hoverRead ??= readSavedWords()
    .then((words) => {
      hoverSnapshot = { words, until: Date.now() + 2000 };
      return words;
    })
    .finally(() => {
      hoverRead = undefined;
    });
  return hoverRead;
}
export async function findSavedLexicalMatches(
  query: string,
  partOfSpeech?: string,
  tolerant = false,
  cached = false,
) {
  const words = await savedWords(cached);
  const direct = lexicalMatches(query, words, partOfSpeech);
  const queryKey = lexicalKey(query);
  const exact = direct.filter(
    (word) =>
      lexicalKey(word.french) === queryKey ||
      withoutArticle(word.french) === withoutArticle(query),
  );
  if (exact.length) return exact;
  const analyses = await analyzeFrenchForm(query);
  const lemmas = new Map<string, Set<string>>();
  for (const analysis of analyses) {
    const key = withoutArticle(analysis.lemma);
    const parts = lemmas.get(key) || new Set<string>();
    parts.add(analysis.partOfSpeech);
    lemmas.set(key, parts);
  }
  const morphologyMatches = words.filter((word) => {
    const parts = lemmas.get(withoutArticle(word.french));
    if (!parts) return false;
    if (partOfSpeech && !parts.has(partOfSpeech)) return false;
    return !word.partOfSpeech || parts.has(word.partOfSpeech);
  });
  if (morphologyMatches.length) return morphologyMatches;
  const validated = validatedFormMatches(direct, analyses);
  if (validated.length) return validated;
  return tolerant
    ? validatedFormMatches(
        searchLexicalMatches(query, words, partOfSpeech),
        analyses,
      )
    : [];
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
