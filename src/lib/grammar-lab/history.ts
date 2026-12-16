// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "../db";
import {
  LAB_CATEGORY_FAMILIES,
  categoryForFamilies,
  LAB_LEVELS,
} from "./catalogue";
import {
  GRAMMAR_CATEGORIES,
  getCategoryFromLessonType,
  inferGrammarClassification,
  normalizeTopicText,
  type GrammarCategory,
} from "../grammar-topics";
export const LAB_HISTORY_PAGE_SIZE = 8;
export type LabHistoryItem = {
  id: string;
  /**
   * Where the lesson lives (12.11): a lab lesson opens in the lab's reader, a Studio lesson
   * (« studio:<id> ») in the Studio's viewer, an original lesson on its own older page.
   */
  format?: "lab" | "studio" | "original";
  revisionId: string;
  title: string;
  topic: string;
  level: string;
  category: GrammarCategory;
  tags: string[];
  /** The concepts the lesson teaches, with their one-line meaning, for looking a concept up. */
  concepts: { label: string; description: string }[];
  /** One line on what the lesson is for (the plan's summary, or a Studio lesson's objective). */
  summary: string;
  minutes: number | null;
  updatedAt: string;
  number: number;
};
export type LabHistoryPage = {
  items: LabHistoryItem[];
  total: number;
  allTotal: number;
  page: number;
  pageCount: number;
  tags: { label: string; count: number }[];
};
export type LabHistoryFilter = {
  q?: string;
  category?: string;
  level?: string;
  tag?: string;
  page?: number;
  sort?: string;
};
const from = Prisma.sql`FROM "GrammarLabLesson" l JOIN "GrammarLabRevision" r ON r.id=l.activeRevisionId AND r.lessonId=l.id`;
const generated = Prisma.sql`COALESCE(json_extract(r.metadataJson,'$.provider'),'') <> 'reference'`;
// Lab lessons keep their concepts under plan; Studio lessons at the top of the content (12.11).
const conceptsOf = Prisma.sql`COALESCE(json_extract(r.contentJson,'$.plan.concepts'),json_extract(r.contentJson,'$.concepts'),'[]')`;
type HistoryRow = {
  id: string;
  revisionId: string;
  title: string;
  topic: string;
  level: string;
  updatedAt: Date;
  number: number;
  families: string | null;
  concepts: string | null;
  rawCategory: string | null;
  summary: string | null;
  minutes: number | null;
};
const rowColumns = Prisma.sql`l.id,r.id revisionId,l.title,l.topic,l.level,l.updatedAt,r.number,json_extract(r.contentJson,'$.plan.families') families,${conceptsOf} concepts,json_extract(r.contentJson,'$.category') rawCategory,COALESCE(json_extract(r.contentJson,'$.plan.summary'),json_extract(r.contentJson,'$.objective')) summary,COALESCE(json_extract(r.contentJson,'$.plan.estimatedMinutes'),json_extract(r.contentJson,'$.minutes')) minutes`;
const parse = <T>(json: string | null, fallback: T): T => {
  try {
    return (json && JSON.parse(json)) || fallback;
  } catch {
    return fallback;
  }
};
/**
 * A lesson's category: the plan's families, else a Studio lesson's own category (« Pronoms »,
 * « temps »), else its concepts' families, else what its title says. Before 12.11 every Studio
 * lesson fell back to « Phrases ».
 */
export function lessonCategory(
  families: string[],
  rawCategory: string | null,
  conceptFamilies: string[],
  title: string,
): GrammarCategory {
  if (families.length) return categoryForFamilies(families);
  const raw = normalizeTopicText(rawCategory || "");
  const named = GRAMMAR_CATEGORIES.find(
    (c) => raw && (c.id === raw || normalizeTopicText(c.shortTitle) === raw || normalizeTopicText(c.title) === raw),
  );
  if (named) return named.id;
  const family = conceptFamilies.find((f) =>
    Object.values(LAB_CATEGORY_FAMILIES).some((list) => list.includes(f)),
  );
  if (family) return categoryForFamilies([family]);
  return inferGrammarClassification(title).category;
}
function toItem(r: HistoryRow): LabHistoryItem {
  const concepts = parse<{ label?: string; description?: string; family?: string }[]>(r.concepts, []).filter(
    (c) => c && typeof c.label === "string",
  );
  return {
    id: r.id,
    revisionId: r.revisionId,
    title: r.title,
    topic: r.topic,
    level: r.level,
    updatedAt: new Date(r.updatedAt).toISOString(),
    number: r.number,
    category: lessonCategory(
      parse<string[]>(r.families, []),
      r.rawCategory,
      concepts.map((c) => c.family || ""),
      `${r.title} ${r.topic}`,
    ),
    tags: concepts.map((c) => c.label!),
    concepts: concepts.map((c) => ({ label: c.label!, description: c.description || "" })),
    summary: r.summary || "",
    minutes: r.minutes == null ? null : Number(r.minutes),
    format: r.id.startsWith("studio:") ? "studio" : "lab",
  };
}
const GENERIC_TAGS = new Set(["grammaire", "a1", "a2", "b1", "b2", "c1", "c2"]);
/**
 * Every saved lesson at once (newest first), for « Mes leçons »'s index of concepts (12.11): lab and
 * Studio lessons, and the original lessons, whose tags stand in for concepts.
 */
export async function readLabShelf(limit = 500): Promise<LabHistoryItem[]> {
  const [rows, originals] = await Promise.all([
    db.$queryRaw<HistoryRow[]>(
      Prisma.sql`SELECT ${rowColumns} ${from} WHERE ${generated} ORDER BY l.updatedAt DESC,l.id ASC LIMIT ${limit}`,
    ),
    db.grammarLesson.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, titleFrench: true, level: true, createdAt: true, tagsJson: true, lessonJson: true },
    }),
  ]);
  const old = originals.map((o): LabHistoryItem => {
    const lesson = parse<{ lessonType?: string; summaryFrench?: string; category?: string }>(o.lessonJson, {});
    const tags = parse<unknown[]>(o.tagsJson, [])
      .filter((t): t is string => typeof t === "string" && !GENERIC_TAGS.has(t.toLowerCase()));
    return {
      id: o.id,
      revisionId: o.id,
      title: o.titleFrench,
      topic: o.titleFrench,
      level: o.level,
      category: lessonCategory([], lesson.category || null, [], o.titleFrench) === "phrases" && lesson.lessonType
        ? getCategoryFromLessonType(lesson.lessonType)
        : lessonCategory([], lesson.category || null, [], o.titleFrench),
      tags,
      concepts: tags.map((label) => ({ label, description: "" })),
      summary: lesson.summaryFrench || "",
      minutes: null,
      updatedAt: o.createdAt.toISOString(),
      number: 1,
      format: "original",
    };
  });
  return [...rows.map(toItem), ...old]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}
export async function readLabHistory(
  input: LabHistoryFilter = {},
): Promise<LabHistoryPage> {
  const filters: Prisma.Sql[] = [generated];
  if (input.level && LAB_LEVELS.includes(input.level))
    filters.push(Prisma.sql`l.level=${input.level}`);
  if (input.category && Object.hasOwn(LAB_CATEGORY_FAMILIES, input.category)) {
    const families = LAB_CATEGORY_FAMILIES[input.category as GrammarCategory];
    const category = GRAMMAR_CATEGORIES.find((c) => c.id === input.category)!;
    const names = [category.id, normalizeTopicText(category.shortTitle), normalizeTopicText(category.title)];
    filters.push(
      Prisma.sql`(EXISTS(SELECT 1 FROM json_each(r.contentJson,'$.plan.families') f WHERE f.value IN (${Prisma.join(families)})) OR (json_extract(r.contentJson,'$.plan.families') IS NULL AND (lower(COALESCE(json_extract(r.contentJson,'$.category'),'')) IN (${Prisma.join(names)}) OR EXISTS(SELECT 1 FROM json_each(${conceptsOf}) c WHERE json_extract(c.value,'$.family') IN (${Prisma.join(families)})))))`,
    );
  }
  const q = (input.q || "").trim().slice(0, 180);
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(
      Prisma.sql`(l.title LIKE ${pattern} ESCAPE ${"\\"} OR l.topic LIKE ${pattern} ESCAPE ${"\\"} OR EXISTS(SELECT 1 FROM json_each(${conceptsOf}) c WHERE json_extract(c.value,'$.label') LIKE ${pattern} ESCAPE ${"\\"}))`,
    );
  }
  const scope = Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`;
  const facets = await db.$queryRaw<{ label: string; count: bigint }[]>(
    Prisma.sql`SELECT json_extract(c.value,'$.label') label,COUNT(DISTINCT l.id) count ${from},json_each(${conceptsOf}) c ${scope} GROUP BY label ORDER BY count DESC,label LIMIT 60`,
  );
  if (input.tag)
    filters.push(
      Prisma.sql`EXISTS(SELECT 1 FROM json_each(${conceptsOf}) c WHERE json_extract(c.value,'$.label')=${input.tag.slice(0, 200)})`,
    );
  const where = Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`;
  const [counts, allCounts] = await Promise.all([
    db.$queryRaw<{ n: bigint }[]>(
      Prisma.sql`SELECT COUNT(*) n ${from} ${where}`,
    ),
    db.$queryRaw<{ n: bigint }[]>(
      Prisma.sql`SELECT COUNT(*) n ${from} WHERE ${generated}`,
    ),
  ]);
  const total = Number(counts[0].n),
    pageCount = Math.max(1, Math.ceil(total / LAB_HISTORY_PAGE_SIZE)),
    page = Math.max(
      1,
      Math.min(
        pageCount,
        Number.isFinite(input.page) ? Math.floor(input.page!) : 1,
      ),
    );
  const order =
    input.sort === "az"
      ? Prisma.sql`l.title COLLATE NOCASE ASC,l.id ASC`
      : input.sort === "oldest"
        ? Prisma.sql`l.updatedAt ASC,l.id ASC`
        : Prisma.sql`l.updatedAt DESC,l.id ASC`;
  const rows = await db.$queryRaw<HistoryRow[]>(
    Prisma.sql`SELECT ${rowColumns} ${from} ${where} ORDER BY ${order} LIMIT ${LAB_HISTORY_PAGE_SIZE} OFFSET ${(page - 1) * LAB_HISTORY_PAGE_SIZE}`,
  );
  return {
    items: rows.map(toItem),
    total,
    allTotal: Number(allCounts[0].n),
    page,
    pageCount,
    tags: facets.map((t) => ({ label: t.label, count: Number(t.count) })),
  };
}
