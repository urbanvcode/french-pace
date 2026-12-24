// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Pile, Word } from "@/components/vocabulary/words/model";
import { db } from "@/lib/db";
import { seriesHeading } from "@/lib/vocabulary-tile";
import { vocabularySeriesSummaries } from "./vocabulary-series";

export const idsOf = (json: string): string[] => {
  try {
    const ids: unknown = JSON.parse(json);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};
/** The series made so far and the learner's own lists, as the Séries screen shows them. */
export async function seriesList(words: Word[]): Promise<{ series: Pile[]; lists: Pile[] }> {
  const [records, saved] = await Promise.all([
    db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, theme: true, createdAt: true, wordIdsJson: true } }),
    db.vocabularyList.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, createdAt: true, words: { select: { wordId: true } } } }),
  ]);
  const summaries = await vocabularySeriesSummaries(records);
  const ids = new Map(records.map((item) => [item.id, idsOf(item.wordIdsJson)]));
  const byId = new Map(words.map((word) => [word.id, word]));
  return {
    series: summaries.map((item) => ({ id: item.id, title: seriesHeading(item.title, item.words), subject: item.theme, number: item.seriesNumber, date: item.createdAt, search: item.searchText, ids: ids.get(item.id) ?? [] })),
    lists: saved.map((list) => ({ id: list.id, title: list.name, subject: "", number: 1, date: list.createdAt.toISOString(), search: list.words.flatMap(({ wordId }) => { const word = byId.get(wordId); return word ? [word.french, word.english] : []; }).join(" "), ids: list.words.map(({ wordId }) => wordId), list: true })),
  };
}
