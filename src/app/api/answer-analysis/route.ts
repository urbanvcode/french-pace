// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { AnalysisUnavailable, loadAnswerAnalysis } from "@/lib/server/answer-analysis";

const querySchema = z.object({
  source: z.enum(["activity", "practice", "reading_exam", "competency_exam", "quiz", "writing"]),
  id: z.string().min(1).max(180),
});

/** A finished attempt's answers against the key. Before correction it refuses, with no content. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = querySchema.parse({
      source: url.searchParams.get("source"),
      id: url.searchParams.get("id"),
    });
    return Response.json(await loadAnswerAnalysis(query.source, query.id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AnalysisUnavailable)
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    return failure(error);
  }
}
