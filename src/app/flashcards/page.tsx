import RevisionStudio from "@/components/flashcards/RevisionStudio";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { db } from "@/lib/db";
import { connection } from "next/server";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "@/lib/vocabulary-themes";

function key(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export default async function Flashcards() {
  await connection();
  const categoryTitles = new Map(GRAMMAR_CATEGORIES.map((category) => [category.id, category.title]));
  const [lessons, savedSeries, savedWords] = await Promise.all([
    db.grammarLesson.findMany({ select: { id: true, concept: true, titleFrench: true } }),
    db.dailyWordSet.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, theme: true, wordIdsJson: true } }),
    db.vocabularyItem.findMany({ where: { saved: true }, select: { detailsJson: true } }),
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
  const vocabularyThemeCounts = Object.fromEntries(VOCABULARY_THEMES.map(({ id: theme }) => [theme, savedWords.filter((word) => {
    try {
      const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
      return Array.isArray(tags) && tags.some((tag) => typeof tag === "string" && vocabularyThemeMatches(theme, tag));
    } catch { return false; }
  }).length]));
  return <RevisionStudio topics={topics} series={series} vocabularyThemeCounts={vocabularyThemeCounts} />;
}
