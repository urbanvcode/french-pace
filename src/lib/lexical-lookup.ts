import { db } from "./db";
import {
  lexicalMatches,
  validatedFormMatches,
  withoutArticle,
} from "./lexical-match";
import { analyzeFrenchForm } from "./french-morphology";
import { lexicalKey } from "./lexical-match";
import { searchLexicalMatches } from "./vocabulary-search";
import { contextualPartOfSpeech, lookupSurfaceForm } from "./lexical-context";
import {
  vocabularyCatalog,
  type CatalogEntry,
  reuseVocabularyCard,
} from "./vocabulary-catalog";

/** A subject directly before the queried form identifies its verbal use. */
export async function contextualFrenchVerb(query: string, context: string) {
  const form = lookupSurfaceForm(query);
  if ((await contextualPartOfSpeech(query, context)) !== "verbe")
    return undefined;
  const analyses = await analyzeFrenchForm(form);
  const verbs = analyses.filter((entry) => entry.partOfSpeech === "verbe");
  // Context establishes the category, but cannot disambiguate two different verbs.
  if (new Set(verbs.map((entry) => entry.lemma)).size !== 1) return undefined;
  return (
    verbs.find((entry) => entry.features.includes("indicatif")) || verbs[0]
  );
}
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
  context = "",
) {
  partOfSpeech ||= await contextualPartOfSpeech(query, context);
  const contextualVerb =
    !partOfSpeech || partOfSpeech === "verbe"
      ? await contextualFrenchVerb(query, context)
      : undefined;
  if (contextualVerb) {
    query = contextualVerb.lemma;
    partOfSpeech = "verbe";
  }
  const words = await savedWords(cached);
  // Search embedded family cards and standalone entries in the same pass.
  const catalog = vocabularyCatalog(words);
  const materialize = async (entries: CatalogEntry[]) => {
    const matches = new Map<string, (typeof words)[number]>();
    const seen = new Set<string>();
    for (const entry of [...entries].sort(
      (a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)),
    )) {
      const identity = lexicalKey(entry.french) + "::" + entry.partOfSpeech;
      if (seen.has(identity)) continue;
      seen.add(identity);
      const word = entry.parentId
        ? await reuseVocabularyCard(entry.french, entry.partOfSpeech)
        : words.find((row) => row.id === entry.id);
      if (word) matches.set(word.id, word);
    }
    return [...matches.values()];
  };
  const direct = lexicalMatches(query, catalog, partOfSpeech);
  const queryKey = lexicalKey(query);
  const exact = direct.filter(
    (word) =>
      lexicalKey(word.french) === queryKey ||
      withoutArticle(word.french) === withoutArticle(query),
  );
  if (exact.length) return materialize(exact);
  const analyses = await analyzeFrenchForm(query);
  const morphologyMatches = catalog.filter(
    (word) =>
      (!partOfSpeech ||
        !word.partOfSpeech ||
        word.partOfSpeech === partOfSpeech) &&
      analyses.some(
        (analysis) =>
          withoutArticle(analysis.lemma) === withoutArticle(word.french) &&
          (!word.partOfSpeech || analysis.partOfSpeech === word.partOfSpeech),
      ),
  );
  if (morphologyMatches.length) return materialize(morphologyMatches);
  const validated = validatedFormMatches(direct, analyses);
  if (validated.length) return materialize(validated);
  return tolerant
    ? materialize(
        validatedFormMatches(
          searchLexicalMatches(query, catalog, partOfSpeech),
          analyses,
        ),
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
