// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure } from "@/lib/http";
import { portraitProgress } from "@/lib/server/portrait-progress";

export const dynamic = "force-dynamic";

/** How far the learner is on the three things that open a profile picture. Read only. */
export async function GET() {
  try {
    return Response.json(await portraitProgress(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
