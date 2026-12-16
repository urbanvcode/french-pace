// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { stopTutorTurn } from "@/lib/server/tutor-cancel";

export const dynamic = "force-dynamic";

const body = z.object({ turnId: z.string().trim().min(8).max(60) });

/** Stops the job answering this turn. `stopped: 0` means none is running, perhaps not yet. */
export async function POST(request: Request) {
  try {
    const { turnId } = body.parse(await jsonBody(request));
    return Response.json({ stopped: await stopTutorTurn(turnId) });
  } catch (error) {
    return failure(error);
  }
}
