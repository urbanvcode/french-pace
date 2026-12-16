// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { localDate } from "@/lib/schedule/planner";
import { loadStreak } from "@/lib/server/streak-data";

export const dynamic = "force-dynamic";

/** Today's streak, read only: whether today counts, the run and the week. */
export async function GET(request: Request) {
  try {
    const date = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .catch(localDate())
      .parse(new URL(request.url).searchParams.get("date") || localDate());
    return Response.json(await loadStreak(date), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
