// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { seriesHeading, tileWord, type SeriesView } from "@/lib/vocabulary-tile";

type SeriesRecord = {
  id: string;
  theme: string;
  wordIdsJson: string;
  createdAt: Date;
};
export function seriesSearchKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/\s+/g, " ")
    .trim();
}

export async function vocabularySeriesSummaries(records?: SeriesRecord[]) {
  const sets =
    records ||
    (await db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" } }));
  const idsFor = (item: SeriesRecord): string[] => {
    try {
      const ids = JSON.parse(item.wordIdsJson);
      return Array.isArray(ids)
        ? ids.filter((id) => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  };
  const allIds = [...new Set(sets.flatMap(idsFor))];
  const [words, titles] = await Promise.all([
    allIds.length
      ? db.vocabularyItem.findMany({
          where: { id: { in: allIds } },
          select: { id: true, french: true, english: true, cefrLevel: true },
        })
      : Promise.resolve([]),
    db.$queryRaw<
      Array<{ id: string; title: string | null }>
    >`SELECT id, title FROM DailyWordSet`,
  ]);
  const byId = new Map(words.map((word) => [word.id, word]));
  const names = new Map(titles.map((item) => [item.id, item.title]));
  const numbers = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const set of [...sets].reverse()) {
    const key = seriesSearchKey(set.theme);
    const number = (counts.get(key) || 0) + 1;
    counts.set(key, number);
    numbers.set(set.id, number);
  }
  return sets.map((set) => {
    const members = idsFor(set).flatMap((id) =>
      byId.has(id) ? [byId.get(id)!] : [],
    );
    const theme =
      set.theme.split(". Mots et objectif du programme :")[0].trim() ||
      "Découverte du vocabulaire";
    const title =
      names.get(set.id)?.trim() ||
      `${theme.slice(0, 70)}${
        members.length
          ? ` · ${members
              .slice(0, 3)
              .map((word) => word.french)
              .join(", ")}`
          : ` · Série ${numbers.get(set.id)}`
      }`;
    return {
      id: set.id,
      title,
      theme: set.theme,
      createdAt: set.createdAt.toISOString(),
      wordCount: members.length,
      seriesNumber: numbers.get(set.id) || 1,
      words: members.map((word) => word.french),
      levels: [...new Set(members.map((word) => word.cefrLevel))].sort(),
      searchText: seriesSearchKey(
        [
          title,
          set.theme,
          ...members.flatMap((word) => [word.french, word.english]),
        ].join(" "),
      ),
    };
  });
}

/** One series with its words, in the series' own order. */
export async function vocabularySeriesView(id: string): Promise<SeriesView> {
  const records = await db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" } });
  const set = records.find((item) => item.id === id);
  const summary = set && (await vocabularySeriesSummaries(records)).find((item) => item.id === id);
  if (!set || !summary) throw new Error("Cette série n’existe plus.");
  const ids: string[] = JSON.parse(set.wordIdsJson);
  const words = await db.vocabularyItem.findMany({ where: { id: { in: ids } } });
  words.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  return {
    id,
    heading: seriesHeading(summary.title, summary.words),
    number: summary.seriesNumber,
    createdAt: summary.createdAt,
    words: words.map(tileWord),
  };
}
