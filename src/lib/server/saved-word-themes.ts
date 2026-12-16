// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "@/lib/vocabulary-themes";

/**
 * Each saved word's tags, read by SQLite from its details without loading the details themselves
 * (14 MB on a learner's real data). The 12.9 follow-up found that reading every saved word's full
 * details and parsing them once per theme cost about a second on every request. A word whose
 * details aren't valid JSON counts no theme, as before, instead of failing the whole query.
 */
export async function savedWordTags() {
  const rows = await db.$queryRaw<Array<{ id: string; french: string; tags: string | null }>>`
    SELECT id, french,
      CASE WHEN json_valid(detailsJson) THEN json_extract(detailsJson, '$.tags') END AS tags
    FROM VocabularyItem WHERE saved = 1`;
  return rows.map((row) => {
    let tags: string[] = [];
    try {
      const parsed: unknown = row.tags ? JSON.parse(row.tags) : [];
      if (Array.isArray(parsed))
        tags = parsed.filter((tag): tag is string => typeof tag === "string");
    } catch {}
    return { id: row.id, french: row.french, tags };
  });
}

/** The themes a word's tags fall under, each worked out once. */
export function themesOfTags(tags: string[]) {
  return VOCABULARY_THEMES.filter(({ id }) =>
    tags.some((tag) => vocabularyThemeMatches(id, tag)),
  ).map(({ id }) => id);
}

/** How many saved words each theme has, counted in one pass. */
export function countThemes(words: Array<{ tags: string[] }>) {
  const counts: Record<string, number> = Object.fromEntries(
    VOCABULARY_THEMES.map(({ id }) => [id, 0]),
  );
  for (const word of words)
    for (const theme of themesOfTags(word.tags)) counts[theme] += 1;
  return counts;
}
