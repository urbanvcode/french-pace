// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { importLegacyHistory } from "@/lib/server/tutor-store";

export const dynamic = "force-dynamic";

const body = z.object({ sessions: z.array(z.unknown()).max(200) });

/** The old browser history, sent once by the screen. Sending it again changes nothing. */
export async function POST(request: Request) {
  try {
    return Response.json(await importLegacyHistory(body.parse(await jsonBody(request)).sessions));
  } catch (error) {
    return failure(error);
  }
}
