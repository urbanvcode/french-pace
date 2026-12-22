// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { localDate } from "@/lib/schedule/planner";
import { wordDetailsSchema } from "@/lib/vocabulary";
import type { CollectionWord } from "@/components/vocabulary/WordCard";

/** A steady number for a word on a date (FNV-1a, then mixed so that near ids land far apart). */
function draw(text: string) {
  let hash = 0x811c9dc5;
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * The day's words. Each word draws its own number for the date and the highest win, so saving or
 * removing other words doesn't change the day's choice (22 Dec: the word of the day moved each time
 * one was added). Words added today wait for tomorrow, unless there are no others.
 */
export function dailyWordIds(words: { id: string; createdAt: Date }[], dateKey: string) {
  const dayStart = new Date(`${dateKey}T00:00:00`);
  const older = words.filter((word) => word.createdAt < dayStart);
  return (older.length ? older : words)
    .map((word) => ({ id: word.id, drawn: draw(`${dateKey}:${word.id}`) }))
    .sort((a, b) => b.drawn - a.drawn || a.id.localeCompare(b.id))
    .slice(0, 4)
    .map((word) => word.id);
}

export type DashboardDiscoveries = {
  dateKey: string;
  words: CollectionWord[];
  /** Up to three saved words due for review, the longest waiting first. */
  dueWords: string[];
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
      select: { id: true, createdAt: true },
    }),
    db.vocabularyItem.findMany({
      where: { saved: true, nextReviewDate: { lte: now } },
      orderBy: [{ nextReviewDate: "asc" }, { id: "asc" }],
      take: 3,
      select: { french: true },
    }),
    db.newsEdition.findFirst({
      where: { dateKey: { lte: dateKey }, stories: { some: {} } },
      orderBy: { dateKey: "desc" },
      select: {
        dateKey: true,
        stories: {
          orderBy: { position: "asc" },
          take: 1,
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
  const ids = dailyWordIds(words, dateKey);
  const selected = ids.length
    ? await db.vocabularyItem.findMany({ where: { id: { in: ids } } })
    : [];
  return {
    dateKey,
    words: ids.flatMap((id) => {
      const word = selected.find((item) => item.id === id);
      return word ? [toCollectionWord(word)] : [];
    }),
    dueWords: due.map((word) => word.french),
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
