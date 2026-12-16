// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "./db";
import { normalizeWord } from "./vocabulary";
import {
  lexicalMatches,
  validatedFormMatches,
  withoutArticle,
} from "./lexical-match";
import { analyzeFrenchForm } from "./french-morphology";
import { likelyFrenchAnalyses } from "./french-likely-reading";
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
  const analyses = await likelyFrenchAnalyses(form, await analyzeFrenchForm(form), context);
  const verbs = analyses.filter((entry) => entry.partOfSpeech === "verbe");
  // Context establishes the category, but cannot disambiguate two different verbs.
  if (new Set(verbs.map((entry) => entry.lemma)).size !== 1) return undefined;
  // In the order the sentence gives (french-likely-reading.ts): « a été remis » is the
  // participle, not the passé simple « remis » that « indicatif » first used to pick.
  return verbs[0];
}
function readSavedWords() {
  return db.vocabularyItem.findMany({ where: { saved: true } });
}
type SavedWords = Awaited<ReturnType<typeof readSavedWords>>;
/**
 * The saved cards and their catalog, kept between hovers. Reading 700+ cards and rebuilding
 * the catalog took 150 ms or more on every hover; a cheap version query (count, latest
 * update, content revisions) tells when anything changed, including raw content updates.
 */
let snapshot:
  | { version: string; at: number; words: SavedWords; catalog: CatalogEntry[] }
  | undefined;
let reading: Promise<NonNullable<typeof snapshot>> | undefined;
async function savedVersion() {
  // Edits through Prisma touch no timestamp, so the text itself is measured; an edit that
  // keeps every length is caught by the 60 s limit below, and the word menu always reads fresh.
  const [row] = await db.$queryRaw<Record<string, unknown>[]>`
    SELECT count(*) AS n,
      total(length(coalesce(french, '')) + length(coalesce(english, '')) + length(coalesce(definitionFrench, ''))
        + length(coalesce(grammarFrench, '')) + length(coalesce(partOfSpeech, '')) + length(coalesce(detailsJson, ''))
        + length(coalesce(contextSentence, ''))) AS chars,
      total(contentRevision) AS revisions,
      max(contentUpdatedAt) AS content,
      max(createdAt) AS created
    FROM VocabularyItem WHERE saved = 1`;
  return JSON.stringify(row, (_key, value) => (typeof value === "bigint" ? String(value) : value));
}
const SNAPSHOT_MAX_MS = 60_000;
async function savedWords(cached: boolean) {
  if (!cached) {
    const words = await readSavedWords();
    return { words, catalog: vocabularyCatalog(words) };
  }
  const version = await savedVersion();
  if (snapshot?.version === version && Date.now() - snapshot.at < SNAPSHOT_MAX_MS)
    return snapshot;
  reading ??= readSavedWords()
    .then(
      (words) =>
        (snapshot = { version, at: Date.now(), words, catalog: vocabularyCatalog(words) }),
    )
    .finally(() => {
      reading = undefined;
    });
  return reading;
}
/** For tests: forget the kept cards. */
export function forgetSavedWordSnapshot() {
  snapshot = undefined;
}
/**
 * A family entry already turned into its own card, found by its key. Hover uses it instead of
 * rebuilding the whole catalog to make the card again, which took about half a second.
 */
async function madeFromFamily(entry: CatalogEntry) {
  const key = normalizeWord(entry.french);
  const rows = await db.vocabularyItem.findMany({
    where: { normalizedKey: { in: [key, `${key}::${entry.partOfSpeech}`] } },
  });
  return (
    rows.find((row) => row.partOfSpeech === entry.partOfSpeech) ||
    rows.find((row) => !row.partOfSpeech || !entry.partOfSpeech)
  );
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
  // Search embedded family cards and standalone entries in the same pass.
  const { words, catalog } = await savedWords(cached);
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
        ? ((cached && (await madeFromFamily(entry))) ||
          (await reuseVocabularyCard(entry.french, entry.partOfSpeech)))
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
  const analyses = await likelyFrenchAnalyses(
    query,
    await analyzeFrenchForm(query),
    context,
  );
  // Cards of the likeliest reading first: « vit » is vivre before voir.
  const best = (word: CatalogEntry) =>
    analyses.findIndex(
      (analysis) =>
        withoutArticle(analysis.lemma) === withoutArticle(word.french) &&
        (!word.partOfSpeech || analysis.partOfSpeech === word.partOfSpeech),
    );
  const morphologyCandidates = catalog.filter(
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
  const topRank = Math.min(...morphologyCandidates.map(best));
  const morphologyMatches = morphologyCandidates.filter(
    (word) => best(word) === topRank,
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
