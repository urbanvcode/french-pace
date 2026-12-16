// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readTurnStage } from "@/lib/server/tutor-turn-stage";

export const dynamic = "force-dynamic";

/** What a running turn is doing, for the wait line. Reads memory only: no AI call, no database. */
export async function GET(request: Request) {
  return Response.json({ stage: readTurnStage(new URL(request.url).searchParams.get("turnId") ?? "") });
}
