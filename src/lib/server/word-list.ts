// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Word } from "@/components/vocabulary/words/model";
import { db } from "@/lib/db";
import { savedWordTags, themesOfTags } from "./saved-word-themes";

type Extra = { id: string; ipa: string | null; simple: string | null; register: string | null; usage: string | null; example: string | null; exampleEnglish: string | null };

/**
 * Every saved word as a list shows it. The details are about 19 KB a word: SQLite reads out the few
 * lines a mini card needs, and the word card fetches the rest when it opens.
 */
export async function wordList(): Promise<Word[]> {
  const [rows, tagRows, extras, places] = await Promise.all([
    db.vocabularyItem.findMany({
      where: { saved: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, french: true, english: true, definitionFrench: true, partOfSpeech: true, cefrLevel: true, contextSentence: true, status: true, difficulty: true, favorite: true, repetitions: true, createdAt: true },
    }),
    savedWordTags(),
    db.$queryRaw<Extra[]>`
      SELECT id, json_extract(detailsJson, '$.pronunciation') AS ipa, json_extract(detailsJson, '$.pronunciationSimple') AS simple, json_extract(detailsJson, '$.register') AS register,
        json_extract(detailsJson, '$.usageFrequency') AS usage, json_extract(detailsJson, '$.examples[0].french') AS example, json_extract(detailsJson, '$.examples[0].english') AS exampleEnglish
      FROM VocabularyItem WHERE saved = 1 AND json_valid(detailsJson)`,
    db.vocabularyListWord.findMany({ select: { listId: true, wordId: true } }),
  ]);
  const tags = new Map(tagRows.map((row) => [row.id, row.tags]));
  const more = new Map(extras.map((row) => [row.id, row]));
  const lists = new Map<string, string[]>();
  for (const { listId, wordId } of places) lists.set(wordId, [...(lists.get(wordId) ?? []), listId]);
  return rows.map(({ definitionFrench, partOfSpeech, cefrLevel, contextSentence, createdAt, ...row }) => {
    const extra = more.get(row.id), own = tags.get(row.id) ?? [];
    return {
      ...row,
      saved: true,
      meaning: definitionFrench ?? "",
      kind: partOfSpeech ?? "mot",
      level: cefrLevel,
      date: createdAt.toISOString(),
      tags: own,
      themes: themesOfTags(own),
      lists: lists.get(row.id) ?? [],
      ipa: extra?.ipa ?? null,
      simple: extra?.simple ?? null,
      register: extra?.register && extra.register !== "courant" ? extra.register : null,
      usage: extra?.usage ?? undefined,
      example: extra?.example ?? contextSentence ?? "",
      exampleEnglish: extra?.exampleEnglish ?? "",
    };
  });
}
