// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Prisma } from "@prisma/client-frenchprep-v4";
import { z } from "zod";
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import type { TextHistoryItem } from "@/lib/text-workspace";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .parse(params.get("page") || 1);
    const mode = z
      .enum(["all", "reading", "writing"])
      .parse(params.get("mode") || "all");
    const query = (params.get("q") || "").trim().slice(0, 200);
    // Sort and paginate the combined collection in the database, including older writing.
    const collection = Prisma.sql`
      WITH history AS (
        SELECT id, 'reading' AS mode, title, createdAt AS date, status
        FROM TextAnalysis
        WHERE (${mode} IN ('all', 'reading'))
          AND (${query} = '' OR instr(lower(title), lower(${query})) > 0 OR instr(lower(source), lower(${query})) > 0)
        UNION ALL
        SELECT s.id, 'writing' AS mode, substr(s.userText, 1, 90) AS title, s.submittedAt AS date, s.estimatedCefr AS status
        FROM WritingSubmission s JOIN WritingPrompt p ON s.promptId = p.id
        WHERE p.promptType = 'free-writing' AND (${mode} IN ('all', 'writing'))
          AND (${query} = '' OR instr(lower(s.userText), lower(${query})) > 0)
      )`;
    const [counts, rows] = await db.$transaction([
      db.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`${collection} SELECT count(*) AS total FROM history`,
      ),
      db.$queryRaw<
        (Omit<TextHistoryItem, "date"> & {
          date: number | bigint | string | Date;
        })[]
      >(
        Prisma.sql`${collection} SELECT * FROM history ORDER BY date DESC, mode, id DESC LIMIT 20 OFFSET ${(page - 1) * 20}`,
      ),
    ]);
    return Response.json({
      total: Number(counts[0].total),
      page,
      items: rows.map((row) => ({
        ...row,
        date: new Date(
          typeof row.date === "bigint" ? Number(row.date) : row.date,
        ).toISOString(),
      })),
    });
  } catch (error) {
    return failure(error);
  }
}
