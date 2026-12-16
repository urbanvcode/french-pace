// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "../db";
import { getCategoryFromLessonType } from "../grammar-topics";
import { z } from "zod";
export async function studioLibrary(url: URL) {
  const page = z.coerce
    .number()
    .int()
    .min(0)
    .max(10000)
    .parse(url.searchParams.get("page") || 0);
  const sort = z
    .enum(["title", "category", "level", "createdAt"])
    .parse(url.searchParams.get("sort") || "createdAt");
  const direction = z
    .enum(["asc", "desc"])
    .parse(url.searchParams.get("direction") || "desc");
  const query = (url.searchParams.get("search") || "").slice(0, 150);
  const terms = query
    .split(/[^\p{L}\p{N}%_!]+/u)
    .filter(
      (word) =>
        word &&
        ![
          "le",
          "la",
          "les",
          "l",
          "de",
          "du",
          "des",
          "d",
          "un",
          "une",
          "et",
        ].includes(word.toLowerCase()),
    );
  const patterns = (terms.length ? terms : [query]).map(
    (word) => "%" + word.replace(/[!%_]/g, (char) => "!" + char) + "%",
  );
  const studioFilter = Prisma.join(
    patterns.map(
      (pattern) =>
        Prisma.sql`(l.title LIKE ${pattern} ESCAPE '!' OR CASE WHEN json_valid(r.metadataJson) THEN json_extract(r.metadataJson,'$.request.topic') ELSE '' END LIKE ${pattern} ESCAPE '!')`,
    ),
    " AND ",
  );
  const originalFilter = Prisma.join(
    patterns.map(
      (pattern) =>
        Prisma.sql`(titleFrench LIKE ${pattern} ESCAPE '!' OR concept LIKE ${pattern} ESCAPE '!')`,
    ),
    " AND ",
  );
  const source = Prisma.sql`
    SELECT substr(l.id, 8) AS id, l.title AS title, l.level AS level, l.createdAt AS createdAt,
      'studio' AS format, '[]' AS tagsJson,
      CASE WHEN json_valid(r.contentJson) THEN json_extract(r.contentJson, '$.category') ELSE NULL END AS category, NULL AS lessonType
    FROM GrammarLabLesson l LEFT JOIN GrammarLabRevision r ON r.id = l.activeRevisionId
    WHERE l.id LIKE 'studio:g-%' AND ${studioFilter}
    UNION ALL
    SELECT id, titleFrench AS title, level, createdAt, 'original' AS format, tagsJson, NULL AS category,
      CASE WHEN json_valid(lessonJson) THEN json_extract(lessonJson, '$.lessonType') ELSE NULL END AS lessonType
    FROM GrammarLesson WHERE ${originalFilter}
  `;
  type Row = {
    id: string;
    title: string;
    level: string;
    createdAt: Date | number | bigint;
    format: string;
    tagsJson: string;
    category: string | null;
    lessonType: string | null;
  };
  const sortColumn =
    sort === "category"
      ? Prisma.sql`COALESCE(category, CASE lessonType WHEN 'tense' THEN 'temps' WHEN 'mood' THEN 'modes' WHEN 'verb' THEN 'verbes' WHEN 'pronoun' THEN 'pronoms' WHEN 'agreement' THEN 'accords' WHEN 'determiner' THEN 'accords' ELSE 'phrases' END)`
      : Prisma.raw(sort);
  const [rows, count] = await Promise.all([
    db.$queryRaw<Row[]>(
      Prisma.sql`SELECT * FROM (${source}) ORDER BY ${sortColumn} COLLATE NOCASE ${Prisma.raw(direction.toUpperCase())}, format ASC, id ASC LIMIT 8 OFFSET ${page * 8}`,
    ),
    db.$queryRaw<{ total: bigint }[]>(
      Prisma.sql`SELECT COUNT(*) AS total FROM (${source})`,
    ),
  ]);
  return {
    page,
    sort,
    direction,
    total: Number(count[0].total),
    lessons: rows.map((r) => {
      let tags: string[] = [];
      try {
        const value: unknown = JSON.parse(r.tagsJson);
        if (Array.isArray(value))
          tags = value
            .filter((v): v is string => typeof v === "string")
            .slice(0, 3);
      } catch {}
      return {
        id: r.id,
        title: r.title,
        level: r.level,
        createdAt: new Date(
          typeof r.createdAt === "bigint" ? Number(r.createdAt) : r.createdAt,
        ).toISOString(),
        format: r.format,
        tags,
        category:
          r.category || getCategoryFromLessonType(r.lessonType || "other"),
      };
    }),
  };
}
