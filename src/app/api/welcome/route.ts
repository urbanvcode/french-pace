// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { localDate } from "@/lib/schedule/planner";
import { welcomeFor } from "@/lib/server/encouragement";

export const dynamic = "force-dynamic";

/** The day's first moment: the situation, the streak and the day in a few figures. Reads only; no AI. */
export async function GET(request: Request) {
  try {
    const date = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .catch(localDate())
      .parse(new URL(request.url).searchParams.get("date") || localDate());
    return Response.json(await welcomeFor(date), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
