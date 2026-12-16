// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { wordDetailsSchema } from "@/lib/vocabulary";
import { vocabularySearchKey } from "@/lib/vocabulary-search";
import { withoutArticle } from "@/lib/lexical-match";
import PageWash from "@/components/ui/PageWash";
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import Lab from "./Lab";

export const dynamic = "force-dynamic";

const key = (french: string) => vocabularySearchKey(withoutArticle(french));

/**
 * Sample of the word card in the large-type style (13 Nov 2026), on a saved word from the learner's
 * dictionary, chosen with ?q=. The page only reads; the card itself works as the current one does.
 */
export default async function WordCardSample({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const all = await db.vocabularyItem.findMany({
    where: { saved: true, detailsJson: { not: null } },
    select: { id: true, french: true, partOfSpeech: true },
    orderBy: { createdAt: "desc" },
  });
  const wanted = key(q || "prévenir");
  const match =
    all.find((item) => key(item.french) === wanted) ||
    (q ? all.find((item) => key(item.french).startsWith(wanted)) || all.find((item) => key(item.french).includes(wanted)) : undefined);
  const chosen = match || all.find((item) => item.partOfSpeech === "verbe") || all[0];
  // A few of each kind, most recent first, to try the card on different words.
  const suggestions = [
    ["verbe", 4],
    ["nom", 3],
    ["adjectif", 2],
    ["adverbe", 1],
    ["locution", 2],
  ].flatMap(([kind, count]) => all.filter((item) => item.partOfSpeech === kind && item.id !== chosen?.id).slice(0, count as number));

  let word: CollectionWord | null = null;
  if (chosen) {
    const row = await db.vocabularyItem.findUniqueOrThrow({ where: { id: chosen.id } });
    let details: CollectionWord["details"] = null;
    try {
      const parsed = wordDetailsSchema.safeParse(JSON.parse(row.detailsJson || "null"));
      if (parsed.success) details = parsed.data;
    } catch {}
    word = {
      id: row.id,
      french: row.french,
      english: row.english,
      definitionFrench: row.definitionFrench,
      grammarFrench: row.grammarFrench,
      partOfSpeech: row.partOfSpeech,
      cefrLevel: row.cefrLevel,
      notes: row.notes,
      contextSentence: row.contextSentence,
      learned: Boolean(row.learnedAt),
      saved: row.saved,
      status: row.status,
      difficulty: row.difficulty,
      favorite: row.favorite,
      repetitions: row.repetitions,
      details,
    };
  }

  return (
    <>
      <PageWash skill="vocabulary" />
      <Lab
        word={word}
        query={q}
        missing={q && !match ? q : ""}
        suggestions={suggestions.map((item) => item.french)}
      />
    </>
  );
}
