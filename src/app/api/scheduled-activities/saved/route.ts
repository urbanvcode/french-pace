// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { listSavedActivities, setActivitySaved } from "@/lib/server/saved-activities";

export const runtime = "nodejs";

/** The saved versions, as Activités tasks. */
export async function GET() {
  try {
    return Response.json({ tasks: await listSavedActivities() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

/** Saves or unsaves one version of an activity. */
export async function POST(request: Request) {
  try {
    const input = z
      .object({ attemptId: z.string().min(1).max(64), saved: z.boolean() })
      .parse(await jsonBody(request));
    return Response.json({ saved: await setActivitySaved(input.attemptId, input.saved) });
  } catch (error) {
    return failure(error);
  }
}
