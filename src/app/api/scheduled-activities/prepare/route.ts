// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { providers } from "@/lib/ai/client";
import {
  activitiesToPrepare,
  prepareUpcomingActivities,
} from "@/lib/server/prepare-ahead";

export const runtime = "nodejs";

/** Starts background preparation of the next study days; returns immediately. */
export async function POST(request: Request) {
  try {
    const { provider } = z
      .object({ provider: z.enum(providers) })
      .parse(await jsonBody(request));
    const { activityIds } = await activitiesToPrepare();
    if (activityIds.length)
      void prepareUpcomingActivities(provider).catch((error) =>
        console.warn("[Prepare ahead]", error),
      );
    return Response.json({ queued: activityIds.length });
  } catch (error) {
    return failure(error);
  }
}
