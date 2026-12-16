// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { withAIQueue } from "@/lib/ai/request-queue";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { aiPick } from "@/lib/server/free-french";
import { freeContext } from "@/lib/server/free-french-context";

/** The day's AI pick among today's options, once a day (kept after). */
async function queuedPOST(request: Request) {
  try {
    const b = z
      .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), provider: z.enum(providers) })
      .parse(await jsonBody(request));
    if (b.provider === "manual") return Response.json({ pick: null });
    return Response.json({ pick: await aiPick(b.date, await freeContext(b.date), b.provider) });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Français libre", queuedPOST);
