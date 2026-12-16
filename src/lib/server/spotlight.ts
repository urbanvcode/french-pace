// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { GRAMMAR_TOPICS } from "../grammar-topics";
import { analyzeFrenchForm } from "../french-morphology";
import {
  NAVIGATION_ITEMS,
  creationSuggestions,
  headword,
  rankSearch,
  searchIntent,
  SEARCH_SKILLS,
  type SearchSkill,
  type SearchCategory,
  type SearchItem,
  type SearchReply,
} from "../spotlight";

/** Fetch metadata only. Results never include document bodies or generated word cards. */
export async function searchEverywhere(
  raw: string,
  category: SearchCategory = "all",
  skill?: SearchSkill,
): Promise<SearchReply> {
  const intent = searchIntent(raw, category);
  const include = (kind: SearchCategory) =>
    intent.category === "all" || intent.category === kind;
  const [
    words,
    grammar,
    lessons,
    lists,
    sets,
    packs,
    conversations,
    news,
    days,
    writing,
    speaking,
  ] = await Promise.all([
    include("word")
      ? db.vocabularyItem.findMany({
          where: { saved: true },
          select: {
            id: true,
            french: true,
            english: true,
            definitionFrench: true,
            partOfSpeech: true,
            cefrLevel: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("grammar")
      ? db.grammarLesson.findMany({
          select: {
            id: true,
            concept: true,
            titleFrench: true,
            titleEnglish: true,
            summaryFrench: true,
            level: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("lesson")
      ? db.lesson.findMany({
          select: {
            id: true,
            title: true,
            primarySkill: true,
            sourceType: true,
            cefrLevel: true,
            tagsJson: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("list")
      ? db.vocabularyList.findMany({
          select: { id: true, name: true, _count: { select: { words: true } } },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("series")
      ? db.dailyWordSet.findMany({
          select: { id: true, title: true, theme: true, cefrLevel: true },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("series")
      ? db.vocabularyPack.findMany({
          select: { id: true, title: true, cefrLevel: true, focus: true },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("conversation")
      ? db.dailyConversation.findMany({
          select: {
            id: true,
            titleFrench: true,
            topic: true,
            category: true,
            level: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("news")
      ? db.newsStory.findMany({
          select: { id: true, title: true, category: true, sourceName: true },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("activity")
      ? db.scheduleDay.findMany({
          select: { scheduleId: true, dateKey: true, activitiesJson: true },
          orderBy: { dateKey: "desc" },
        })
      : [],
    include("lesson")
      ? db.writingPrompt.findMany({
          where: { generated: true },
          select: {
            id: true,
            title: true,
            promptType: true,
            targetCefr: true,
            tagsJson: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    include("lesson")
      ? db.speakingPrompt.findMany({
          where: { generated: true },
          select: { id: true, title: true, promptType: true, targetCefr: true },
          orderBy: { createdAt: "desc" },
        })
      : [],
  ]);
  const items: SearchItem[] = [
    ...words.map((w) => ({
      id: `word:${w.id}`,
      kind: "word" as const,
      title: w.french,
      description: [w.english, w.partOfSpeech, w.cefrLevel]
        .filter(Boolean)
        .join(" · "),
      aliases: [w.english, w.definitionFrench || ""],
      wordId: w.id,
    })),
    ...grammar.map((g) => ({
      id: `grammar:${g.id}`,
      kind: "grammar" as const,
      title: g.titleFrench,
      description: `${g.level} · ${g.summaryFrench.slice(0, 180)}`,
      aliases: [g.concept, g.titleEnglish || ""],
      href: `/grammar/${encodeURIComponent(g.id)}`,
      level: g.level,
    })),
    ...lessons.map((l) => ({
      id: `lesson:${l.id}`,
      kind: "lesson" as const,
      title: l.title,
      description: `${SEARCH_SKILLS[l.primarySkill as SearchSkill] || l.primarySkill} · ${l.cefrLevel} · ${l.sourceType}`,
      aliases: [l.tagsJson, l.primarySkill],
      skill: Object.hasOwn(SEARCH_SKILLS, l.primarySkill)
        ? (l.primarySkill as SearchSkill)
        : undefined,
      format: l.sourceType,
      href:
        l.primarySkill === "writing"
          ? `/writing?lesson=${encodeURIComponent(l.id)}`
          : `/study/${encodeURIComponent(l.id)}`,
    })),
    ...writing.map((w) => ({
      id: `writing:${w.id}`,
      kind: "lesson" as const,
      title: w.title,
      description: `Écriture · ${w.targetCefr} · ${w.promptType.replaceAll("_", " ")}`,
      aliases: ["writing", w.tagsJson, w.promptType],
      skill: "writing" as const,
      format: w.promptType,
      href: `/writing?prompt=${encodeURIComponent(w.id)}`,
    })),
    ...speaking.map((p) => ({
      id: `speaking:${p.id}`,
      kind: "lesson" as const,
      title: p.title,
      description: `Expression orale · ${p.targetCefr} · ${p.promptType.replaceAll("_", " ")}`,
      aliases: ["speaking", p.promptType],
      skill: "speaking" as const,
      format: p.promptType,
      href: `/speaking?mode=lesson&promptId=${encodeURIComponent(p.id)}`,
    })),
    ...lists.map((l) => ({
      id: `list:${l.id}`,
      kind: "list" as const,
      title: l.name,
      description: `${l._count.words} mots · Liste personnelle`,
      href: `/vocabulary?mode=dictionary&list=${encodeURIComponent(l.id)}`,
    })),
    ...sets.map((s) => ({
      id: `set:${s.id}`,
      kind: "series" as const,
      title: s.title || s.theme,
      description: `${s.cefrLevel} · Série quotidienne`,
      aliases: [s.theme],
      href: `/vocabulary?mode=daily&set=${encodeURIComponent(s.id)}`,
    })),
    ...packs.map((p) => ({
      id: `pack:${p.id}`,
      kind: "series" as const,
      title: p.title,
      description: `${p.cefrLevel} · Série thématique`,
      aliases: [p.focus],
      href: `/vocabulary?mode=daily&pack=${encodeURIComponent(p.id)}`,
    })),
    ...conversations.map((c) => ({
      id: `conversation:${c.id}`,
      kind: "conversation" as const,
      title: c.titleFrench,
      description: `${c.level} · ${c.category}`,
      aliases: [c.topic],
      href: `/daily-french/${encodeURIComponent(c.id)}`,
    })),
    ...news.map((n) => ({
      id: `news:${n.id}`,
      kind: "news" as const,
      title: n.title,
      description: `${n.category} · ${n.sourceName}`,
      href: `/easy-news/${encodeURIComponent(n.id)}`,
    })),
    ...NAVIGATION_ITEMS,
  ];
  const seen = new Set<string>();
  for (const day of days) {
    let activities: unknown;
    try {
      activities = JSON.parse(day.activitiesJson);
    } catch {
      continue;
    }
    if (!Array.isArray(activities)) continue;
    for (const activity of activities) {
      if (
        !activity ||
        typeof activity.id !== "string" ||
        typeof activity.title !== "string"
      )
        continue;
      const id = `activity:${day.scheduleId}:${activity.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        id,
        kind: "activity",
        title: activity.title,
        description: `${SEARCH_SKILLS[activity.skill as SearchSkill] || activity.skill || "Activité"} · ${activity.requestedFormat === "writing" ? "Production écrite · " : activity.requestedFormat === "interactive" ? "Quiz · " : ""}${activity.minutes || 15} min · ${day.dateKey}`,
        skill: Object.hasOwn(SEARCH_SKILLS, activity.skill)
          ? (activity.skill as SearchSkill)
          : undefined,
        format:
          typeof activity.requestedFormat === "string"
            ? activity.requestedFormat
            : undefined,
        aliases: [
          activity.customTopic,
          activity.objective,
          activity.guidance,
          activity.skill,
          activity.requestedFormat,
        ].filter((s): s is string => typeof s === "string"),
        href: `/flashcards?${new URLSearchParams({ tab: "activities", schedule: day.scheduleId, activity: activity.id })}`,
      });
    }
  }
  let lemmas: string[] = [];
  if (include("word") && /^[\p{L}’'-]{2,45}$/u.test(intent.query)) {
    try {
      lemmas = (await analyzeFrenchForm(intent.query)).map(
        (form) => form.lemma,
      );
    } catch {
      /* Plain search remains available if the lexicon cannot load. */
    }
  }
  const scopedItems =
    skill && (intent.category === "activity" || intent.category === "lesson")
      ? items.filter((item) => item.skill === skill)
      : items;
  const matches = rankSearch(
    scopedItems,
    intent.query,
    intent.category,
    lemmas,
  );
  const suggestions = creationSuggestions(
    intent.query,
    intent.category,
    items,
  ).filter(
    (item) =>
      item.create !== "word" ||
      !matches.some(
        (match) =>
          match.kind === "word" &&
          lemmas.some((lemma) => headword(lemma) === headword(match.title)),
      ),
  );
  if (include("grammar") && intent.query) {
    const topics = GRAMMAR_TOPICS.filter(
      (topic) =>
        !grammar.some((g) =>
          [g.concept, g.titleFrench].some(
            (title) =>
              headword(title) === headword(topic.concept) ||
              headword(title) === headword(topic.title),
          ),
        ),
    );
    const catalogue = rankSearch(
      topics.map((t) => ({
        id: `topic:${t.id}`,
        kind: "grammar",
        title: t.title,
        description: `${t.level} · À créer · ${t.description}`,
        aliases: [t.concept],
        create: "grammar",
        topic: t.concept,
        level: t.level,
        grammarType: t.type,
      })),
      intent.query,
      "grammar",
    ).slice(0, 3);
    suggestions.unshift(...catalogue);
  }
  const clean = (item: SearchItem) => {
    const { aliases, ...visible } = item;
    return visible;
  };
  const visible =
    !intent.query && intent.category === "all"
      ? [
          ...matches.filter((item) => item.kind === "navigation").slice(0, 4),
          ...matches.filter((item) => item.kind !== "navigation").slice(0, 3),
        ]
      : matches.slice(0, 36);
  return {
    results: visible.map(clean),
    suggestions: suggestions.map((item) =>
      clean(
        (item.create === "activity" || item.create === "lesson") && skill
          ? { ...item, skill }
          : item,
      ),
    ),
    total:
      !intent.query && intent.category === "all"
        ? visible.length
        : matches.length,
    query: intent.query,
  };
}
