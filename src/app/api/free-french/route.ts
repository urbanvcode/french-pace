// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { localDate } from "@/lib/schedule/planner";
import { freeFrenchDay, freeLogs } from "@/lib/server/free-french";
import { freeContext } from "@/lib/server/free-french-context";
import { loadStreak } from "@/lib/server/streak-data";

export const dynamic = "force-dynamic";

/** Today's « Français libre »: options from the learner's sources, the day's pick, minutes logged and the streak. No AI here. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(localDate()).parse(url.searchParams.get("date") || localDate());
    const context = await freeContext(date);
    // « Actualiser »: read the sources again instead of the day's kept options.
    const refresh = url.searchParams.get("refresh") === "1";
    const [day, logs, streak] = await Promise.all([freeFrenchDay(date, context, refresh), freeLogs(date), loadStreak(date)]);
    const today = logs.filter((log) => log.date === date);
    return Response.json(
      { ...day, theme: context.theme, logs: today, minutes: today.reduce((n, log) => n + log.minutes, 0), streak },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
