// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { loadPatterns } from "@/lib/server/answer-patterns";

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(3650).optional(),
  format: z.string().trim().min(1).max(80).optional(),
});

/** Results by target, the misses that come back and what to review next, from the finished attempts. Free: no AI. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = querySchema.parse({
      days: url.searchParams.get("days") ?? undefined,
      format: url.searchParams.get("format") ?? undefined,
    });
    return Response.json(await loadPatterns(query), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
