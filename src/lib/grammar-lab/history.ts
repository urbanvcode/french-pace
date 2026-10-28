import { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "../db";
import {
  LAB_CATEGORY_FAMILIES,
  categoryForFamilies,
  LAB_LEVELS,
} from "./catalogue";
import { type GrammarCategory } from "../grammar-topics";
export const LAB_HISTORY_PAGE_SIZE = 8;
export type LabHistoryItem = {
  id: string;
  revisionId: string;
  title: string;
  topic: string;
  level: string;
  category: GrammarCategory;
  tags: string[];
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
export async function readLabHistory(
  input: LabHistoryFilter = {},
): Promise<LabHistoryPage> {
  const filters: Prisma.Sql[] = [generated];
  if (input.level && LAB_LEVELS.includes(input.level))
    filters.push(Prisma.sql`l.level=${input.level}`);
  if (input.category && Object.hasOwn(LAB_CATEGORY_FAMILIES, input.category)) {
    const families = LAB_CATEGORY_FAMILIES[input.category as GrammarCategory];
    filters.push(
      Prisma.sql`EXISTS(SELECT 1 FROM json_each(r.contentJson,'$.plan.families') f WHERE f.value IN (${Prisma.join(families)}))`,
    );
  }
  const q = (input.q || "").trim().slice(0, 180);
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(
      Prisma.sql`(l.title LIKE ${pattern} ESCAPE ${"\\"} OR l.topic LIKE ${pattern} ESCAPE ${"\\"} OR EXISTS(SELECT 1 FROM json_each(r.contentJson,'$.plan.concepts') c WHERE json_extract(c.value,'$.label') LIKE ${pattern} ESCAPE ${"\\"}))`,
    );
  }
  const scope = Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`;
  const facets = await db.$queryRaw<{ label: string; count: bigint }[]>(
    Prisma.sql`SELECT json_extract(c.value,'$.label') label,COUNT(DISTINCT l.id) count ${from},json_each(r.contentJson,'$.plan.concepts') c ${scope} GROUP BY label ORDER BY count DESC,label LIMIT 60`,
  );
  if (input.tag)
    filters.push(
      Prisma.sql`EXISTS(SELECT 1 FROM json_each(r.contentJson,'$.plan.concepts') c WHERE json_extract(c.value,'$.label')=${input.tag.slice(0, 200)})`,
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
  const rows = await db.$queryRaw<
    {
      id: string;
      revisionId: string;
      title: string;
      topic: string;
      level: string;
      updatedAt: Date;
      number: number;
      families: string;
      concepts: string;
    }[]
  >(
    Prisma.sql`SELECT l.id,r.id revisionId,l.title,l.topic,l.level,l.updatedAt,r.number,json_extract(r.contentJson,'$.plan.families') families,json_extract(r.contentJson,'$.plan.concepts') concepts ${from} ${where} ORDER BY ${order} LIMIT ${LAB_HISTORY_PAGE_SIZE} OFFSET ${(page - 1) * LAB_HISTORY_PAGE_SIZE}`,
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      revisionId: r.revisionId,
      title: r.title,
      topic: r.topic,
      level: r.level,
      updatedAt: new Date(r.updatedAt).toISOString(),
      number: r.number,
      // Studio revisions have no plan.families/concepts, so json_extract gives null.
      category: categoryForFamilies(JSON.parse(r.families || "[]") || []),
      tags: ((JSON.parse(r.concepts || "[]") || []) as { label: string }[]).map((c) => c.label),
    })),
    total,
    allTotal: Number(allCounts[0].n),
    page,
    pageCount,
    tags: facets.map((t) => ({ label: t.label, count: Number(t.count) })),
  };
}
