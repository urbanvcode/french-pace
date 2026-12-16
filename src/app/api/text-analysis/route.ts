// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  ANALYSIS_VERSION,
  analysisChunks,
  segmentParagraphs,
} from "@/lib/text-analysis";
import { analysisInclude } from "@/lib/server/text-analysis";
export const runtime = "nodejs";
export async function GET(req: Request) {
  try {
    const url = new URL(req.url),
      query = (url.searchParams.get("q") || "").slice(0, 200);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .parse(url.searchParams.get("page") || 1);
    const where = query
      ? {
          OR: [{ title: { contains: query } }, { source: { contains: query } }],
        }
      : {};
    const [total, items] = await Promise.all([
      db.textAnalysis.count({ where }),
      db.textAnalysis.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * 20,
        take: 20,
        select: {
          id: true,
          title: true,
          source: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);
    return Response.json({
      total,
      page,
      items: items.map((r) => ({ ...r, source: r.source.slice(0, 180) })),
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: Request) {
  try {
    const body = z
      .object({
        source: z.string().max(120000),
        provider: z.enum(providers),
        requestId: z.string().uuid(),
      })
      .parse(await jsonBody(req));
    const chunks = analysisChunks(segmentParagraphs(body.source));
    if (!chunks.length) throw new Error("Collez du texte français à analyser.");
    const record = await db.textAnalysis.upsert({
      where: { requestId: body.requestId },
      update: {},
      create: {
        requestId: body.requestId,
        title: body.source.trim().slice(0, 75),
        source: body.source,
        provider: body.provider,
        version: ANALYSIS_VERSION,
        chunks: {
          create: [
            ...chunks.map((sentences, position) => ({
              position,
              sourceJson: JSON.stringify(sentences),
            })),
            { position: chunks.length, kind: "summary", sourceJson: "[]" },
          ],
        },
      },
      include: analysisInclude,
    });
    return Response.json(record);
  } catch (error) {
    return failure(error);
  }
}
