import RevisionStudio from "@/components/flashcards/RevisionStudio";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { db } from "@/lib/db";
import { connection } from "next/server";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "@/lib/vocabulary-themes";
import { listScheduledActivities } from "@/lib/server/scheduled-activities";
import { localDate } from "@/lib/schedule/planner";

function key(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export default async function Flashcards({ searchParams }: { searchParams: Promise<{ mode?: string; series?: string; topic?: string; focus?: string; tab?: string; schedule?: string; activity?: string; attempt?: string; report?: string }> }) {
  await connection();
  const search = await searchParams;
  const categoryTitles = new Map(GRAMMAR_CATEGORIES.map((category) => [category.id, category.title]));
  const [lessons, savedSeries, savedWords, activities] = await Promise.all([
    db.grammarLesson.findMany({ select: { id: true, concept: true, titleFrench: true } }),
    db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, theme: true, wordIdsJson: true } }),
    db.vocabularyItem.findMany({ where: { saved: true }, select: { detailsJson: true } }),
    listScheduledActivities().catch(() => []),
  ]);
  // The mode switch says what waits in Activités: today's and the late ones, not yet validated.
  const today = localDate();
  const activityCounts = {
    today: activities.filter((task) => !task.activity.checked && task.dateKey === today).length,
    late: activities.filter((task) => !task.activity.checked && task.dateKey < today).length,
  };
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
  const vocabularyThemeCounts = Object.fromEntries(VOCABULARY_THEMES.map(({ id: theme }) => [theme, savedWords.filter((word) => {
    try {
      const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
      return Array.isArray(tags) && tags.some((tag) => typeof tag === "string" && vocabularyThemeMatches(theme, tag));
    } catch { return false; }
  }).length]));
  return <RevisionStudio activityCounts={activityCounts} initialTab={search.tab || (search.mode || search.series || search.topic || search.focus ? "revision" : undefined)} initialScheduleId={search.schedule} initialActivityId={search.activity} initialAttemptId={search.attempt} initialReport={search.report === "1"} key={`${search.tab || ""}:${search.schedule || ""}:${search.activity || ""}:${search.attempt || ""}:${search.report || ""}:${search.mode || ""}:${search.series || ""}:${search.topic || ""}:${search.focus || ""}`} topics={topics} series={series} vocabularyThemeCounts={vocabularyThemeCounts} initialMode={search.mode === "grammar" ? "grammar" : "vocabulary"} initialSeriesId={series.some((item) => item.id === search.series) ? search.series : undefined} initialTopicId={topics.some((item) => item.id === search.topic) ? search.topic : undefined} initialFocus={search.focus?.slice(0, 600)} />;
}
