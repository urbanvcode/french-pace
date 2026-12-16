// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { advanceAnalysis } from "@/lib/server/text-analysis";
import { failure, jsonBody } from "@/lib/http";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const body = z
      .object({ response: z.string().max(1500000).optional() })
      .parse(await jsonBody(req));
    return Response.json(
      await advanceAnalysis((await context.params).id, body.response),
    );
  } catch (e) {
    return failure(e);
  }
}
