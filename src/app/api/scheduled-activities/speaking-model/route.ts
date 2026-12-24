// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { speakingModelLines } from "@/lib/server/scheduled-activities";

export const runtime = "nodejs";

/** The model line of every moment, for the steps opened before « Apprendre » is done. */
export async function GET(request: Request) {
  try {
    const attemptId = z.string().min(1).parse(new URL(request.url).searchParams.get("attemptId"));
    return Response.json({ lines: await speakingModelLines(attemptId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
