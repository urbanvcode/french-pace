// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import RevisionStudio from "@/components/flashcards/RevisionStudio";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { db } from "@/lib/db";
import { connection } from "next/server";
import { countThemes, savedWordTags } from "@/lib/server/saved-word-themes";

function key(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export default async function Flashcards({ searchParams }: { searchParams: Promise<{ mode?: string; series?: string; topic?: string; focus?: string; tab?: string; schedule?: string; activity?: string; attempt?: string; report?: string }> }) {
  await connection();
  const search = await searchParams;
  const categoryTitles = new Map(GRAMMAR_CATEGORIES.map((category) => [category.id, category.title]));
  const [lessons, savedSeries, savedWords] = await Promise.all([
    db.grammarLesson.findMany({ select: { id: true, concept: true, titleFrench: true } }),
    db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, theme: true, wordIdsJson: true } }),
    savedWordTags(),
  ]);
  const series = savedSeries.map((item) => ({
    id: item.id,
    title: item.theme,
    wordCount: (() => { try { return (JSON.parse(item.wordIdsJson) as unknown[]).length; } catch { return 0; } })(),
  }));
  const topics = GRAMMAR_TOPICS.map((topic) => ({
    ...topic,
    categoryTitle: categoryTitles.get(topic.category) || "Grammaire",
    savedLesson: lessons.some((lesson) => key(lesson.concept) === key(topic.concept) || key(lesson.titleFrench) === key(topic.title)),
  }));
  // Speed pass: only the tags, read by SQLite, counted in one pass (it read every saved word's
  // full details and parsed them once per theme, about a second per request).
  const vocabularyThemeCounts = countThemes(savedWords);
  return <RevisionStudio initialTab={search.tab || (search.mode || search.series || search.topic || search.focus ? "revision" : undefined)} initialScheduleId={search.schedule} initialActivityId={search.activity} initialAttemptId={search.attempt} initialReport={search.report === "1"} key={`${search.tab || ""}:${search.schedule || ""}:${search.activity || ""}:${search.attempt || ""}:${search.report || ""}:${search.mode || ""}:${search.series || ""}:${search.topic || ""}:${search.focus || ""}`} topics={topics} series={series} vocabularyThemeCounts={vocabularyThemeCounts} initialMode={search.mode === "grammar" ? "grammar" : "vocabulary"} initialSeriesId={series.some((item) => item.id === search.series) ? search.series : undefined} initialTopicId={topics.some((item) => item.id === search.topic) ? search.topic : undefined} initialFocus={search.focus?.slice(0, 600)} />;
}
