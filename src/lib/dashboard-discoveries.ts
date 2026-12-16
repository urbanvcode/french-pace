// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { localDate } from "@/lib/schedule/planner";
import { wordDetailsSchema } from "@/lib/vocabulary";
import type { CollectionWord } from "@/components/vocabulary/WordCard";

// Stable throughout a day, including reloads; changes with the local calendar date.
export function dailyWordIds(ids: string[], dateKey: string) {
  if (!ids.length) return [];
  const seed = [...dateKey].reduce(
    (value, letter) => (value * 31 + letter.charCodeAt(0)) >>> 0,
    0,
  );
  return Array.from(
    { length: Math.min(4, ids.length) },
    (_, index) => ids[(seed + index) % ids.length],
  );
}

export type DashboardDiscoveries = {
  dateKey: string;
  words: CollectionWord[];
  /** Up to four saved words due for review, the longest waiting first, for the review panel. */
  dueWords: CollectionWord[];
  news: {
    dateKey: string;
    stories: Array<{
      id: string;
      title: string;
      sourceName: string;
      category: string;
      imageUrl: string | null;
    }>;
  } | null;
};

export async function getDashboardDiscoveries(
  now = new Date(),
): Promise<DashboardDiscoveries> {
  const dateKey = localDate(now);
  const [words, due, edition] = await Promise.all([
    db.vocabularyItem.findMany({
      where: { saved: true },
      select: { id: true },
      orderBy: { id: "asc" },
    }),
    db.vocabularyItem.findMany({
      where: { saved: true, nextReviewDate: { lte: now } },
      orderBy: [{ nextReviewDate: "asc" }, { id: "asc" }],
      take: 4,
    }),
    db.newsEdition.findFirst({
      where: { dateKey: { lte: dateKey }, stories: { some: {} } },
      orderBy: { dateKey: "desc" },
      select: {
        dateKey: true,
        stories: {
          orderBy: { position: "asc" },
          take: 3,
          select: {
            story: {
              select: {
                id: true,
                title: true,
                sourceName: true,
                category: true,
                imageUrl: true,
              },
            },
          },
        },
      },
    }),
  ]);
  const ids = dailyWordIds(
    words.map((word) => word.id),
    dateKey,
  );
  const selected = ids.length
    ? await db.vocabularyItem.findMany({ where: { id: { in: ids } } })
    : [];
  return {
    dateKey,
    words: ids.flatMap((id) => {
      const word = selected.find((item) => item.id === id);
      return word ? [toCollectionWord(word)] : [];
    }),
    dueWords: due.map(toCollectionWord),
    news: edition
      ? {
          dateKey: edition.dateKey,
          stories: edition.stories.map((link) => link.story),
        }
      : null,
  };
}

type VocabularyRow = Awaited<
  ReturnType<typeof db.vocabularyItem.findMany>
>[number];

function toCollectionWord(word: VocabularyRow): CollectionWord {
  let details = null;
  try {
    const result = wordDetailsSchema.safeParse(
      JSON.parse(word.detailsJson || "null"),
    );
    if (result.success) details = result.data;
  } catch {}
  return {
    id: word.id,
    french: word.french,
    english: word.english,
    definitionFrench: word.definitionFrench,
    grammarFrench: word.grammarFrench,
    partOfSpeech: word.partOfSpeech,
    cefrLevel: word.cefrLevel,
    contextSentence: word.contextSentence,
    notes: word.notes,
    learned: !!word.learnedAt || word.status === "mastered",
    status: word.status,
    difficulty: word.difficulty,
    favorite: word.favorite,
    repetitions: word.repetitions,
    details,
  };
}
