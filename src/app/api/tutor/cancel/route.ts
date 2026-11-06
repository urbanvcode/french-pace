import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { clearTutorTurn, stopTutorTurn } from "@/lib/server/tutor-cancel";

export const dynamic = "force-dynamic";

const body = z.object({ turnId: z.string().trim().min(8).max(60), clear: z.boolean().optional() });

/**
 * Stops the job answering this turn; `stopped: 0` means none is running, perhaps not yet. With
 * `clear`, takes a turn that has ended off the job list instead.
 */
export async function POST(request: Request) {
  try {
    const { turnId, clear } = body.parse(await jsonBody(request));
    if (clear) return Response.json({ cleared: await clearTutorTurn(turnId) });
    return Response.json({ stopped: await stopTutorTurn(turnId) });
  } catch (error) {
    return failure(error);
  }
}
