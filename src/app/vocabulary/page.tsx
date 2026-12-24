// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import PageWash from "@/components/ui/PageWash";
import Dictionary from "@/components/vocabulary/words/Dictionary";
import EssentialsScreen from "@/components/vocabulary/words/EssentialsScreen";
import ExpressionsScreen from "@/components/vocabulary/words/ExpressionsScreen";
import Head from "@/components/vocabulary/words/Head";
import PackScreen from "@/components/vocabulary/words/PackScreen";
import SeriesScreen from "@/components/vocabulary/words/SeriesScreen";
import type { Place } from "@/components/vocabulary/words/model";
import w from "@/components/vocabulary/words/Words.module.css";
import { idsOf, seriesList } from "@/lib/server/series-list";
import { wordList } from "@/lib/server/word-list";
import { normalizeWord } from "@/lib/vocabulary";
import { tileWord } from "@/lib/vocabulary-tile";

export const dynamic = "force-dynamic";

function seriesThemeKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const PLACES: Record<string, Place> = { daily: "series", shortcuts: "expressions", essentials: "essentials" };
const FOCUSES = ["nouns", "verbs", "adjectives", "adverbs", "connectors", "expressions"];
type Search = { mode?: string; pack?: string; set?: string; theme?: string; instructions?: string; focus?: string; count?: string; schedule?: string; stage?: string; returnTo?: string; activityWords?: string };

export default async function Vocabulary({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const place: Place = search.pack ? "series" : (PLACES[search.mode || ""] ?? "dictionary");
  return (
    <div className={`${w.look} ${w.screen}`} data-page="vocabulary" data-skill="vocabulary">
      <PageWash skill="vocabulary" />
      <Head place={place} />
      {place === "dictionary" ? <Words /> : place === "series" ? <Series search={search} /> : place === "expressions" ? <ExpressionsScreen /> : <EssentialsScreen />}
    </div>
  );
}

async function Words() {
  const [words, lists] = await Promise.all([wordList(), db.vocabularyList.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })]);
  return <Dictionary words={words} lists={lists} />;
}

async function Series({ search }: { search: Search }) {
  const activityWords = [...new Map((search.activityWords || "").split("|").map((word) => word.trim()).filter(Boolean).map((word) => [normalizeWord(word), word])).values()];
  const [seriesRecords, pack, words] = await Promise.all([
    db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, theme: true, createdAt: true, wordIdsJson: true } }),
    search.pack ? db.vocabularyPack.findUnique({ where: { id: search.pack } }) : null,
    wordList(),
  ]);
  // The programme asks for a subject: a series that already covers it is used again.
  if (search.schedule === "1" && search.theme) {
    const candidates = seriesRecords.filter((item) => {
      if (seriesThemeKey(item.theme) !== seriesThemeKey(search.theme!))
        return false;
      try {
        return JSON.parse(item.wordIdsJson).length > 0;
      } catch {
        return false;
      }
    });
    const ids = candidates.flatMap(
      (item) => JSON.parse(item.wordIdsJson) as string[],
    );
    const words = ids.length
      ? await db.vocabularyItem.findMany({
          where: { id: { in: ids } },
          select: { id: true, french: true, detailsJson: true },
        })
      : [];
    const categories: Record<string, string> = {
      nouns: "nom",
      verbs: "verbe",
      adjectives: "adjectif",
      adverbs: "adverbe",
      connectors: "locution",
      expressions: "locution",
    };
    const category = categories[search.focus || ""];
    const existing = candidates.find((item) => {
      const wordIds = JSON.parse(item.wordIdsJson) as string[];
      if (
        !activityWords.every((required) =>
          words.some(
            (word) =>
              wordIds.includes(word.id) &&
              normalizeWord(word.french) === normalizeWord(required),
          ),
        )
      )
        return false;
      return wordIds.some((id) =>
        words.some((word) => {
          if (word.id !== id) return false;
          if (!category) return true;
          try {
            return (
              JSON.parse(word.detailsJson || "{}").partOfSpeech === category
            );
          } catch {
            return false;
          }
        }),
      );
    });
    if (existing) {
      if (search.stage === "discovery")
        redirect(
          `/vocabulary?mode=daily&set=${encodeURIComponent(existing.id)}`,
        );
      redirect(
        `/flashcards?${new URLSearchParams({ mode: "vocabulary", series: existing.id, focus: search.instructions || "" })}`,
      );
    }
  }
  const { series, lists } = await seriesList(words);
  const packIds = pack ? idsOf(pack.wordIdsJson) : [];
  const packWords = packIds.length ? await db.vocabularyItem.findMany({ where: { id: { in: packIds } } }) : [];
  packWords.sort((a, b) => packIds.indexOf(a.id) - packIds.indexOf(b.id));
  const count = Number(search.count);
  const asked = search.theme || search.count || search.focus || search.instructions
    ? {
        theme: (search.theme || "").slice(0, 150),
        instructions: search.instructions?.slice(0, 4000) || undefined,
        focus: FOCUSES.includes(search.focus || "") ? search.focus! : null,
        count: activityWords.length || (Number.isInteger(count) && count >= 1 && count <= 20 ? count : 5),
        required: activityWords.length ? activityWords : undefined,
      }
    : undefined;
  return (
    <>
      <SeriesScreen
        words={words}
        series={series}
        lists={lists}
        asked={asked}
        returnTo={search.returnTo?.startsWith("/flashcards?tab=activities") ? search.returnTo : null}
      />
      {pack && <PackScreen key={pack.id} id={pack.id} title={pack.title} level={pack.cefrLevel} words={packWords.map(tileWord)} back="/lessons" />}
    </>
  );
}
