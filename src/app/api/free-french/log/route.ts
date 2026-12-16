// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { freeKinds } from "@/lib/free-french";
import { addFreeLog, freeLogs, removeFreeLog } from "@/lib/server/free-french";
import { refreshStudyStreak } from "@/lib/schedule/streak";

/** « J'ai terminé »: the minutes count for the streak and their own total, never for the programme. */
export async function POST(request: Request) {
  try {
    const b = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        kind: z.enum(freeKinds),
        source: z.string().trim().min(1).max(120),
        title: z.string().trim().min(1).max(200),
        minutes: z.number().int().min(1).max(240),
        note: z.string().trim().max(500).default(""),
      })
      .parse(await jsonBody(request));
    const log = await addFreeLog(b);
    const today = (await freeLogs(b.date)).filter((l) => l.date === b.date);
    const streak = await refreshStudyStreak(b.date);
    return Response.json({ log, minutes: today.reduce((n, l) => n + l.minutes, 0), streak });
  } catch (error) {
    return failure(error);
  }
}

/** Undo a log: its minutes leave the day, and the streak is worked out again. */
export async function DELETE(request: Request) {
  try {
    const b = z
      .object({ id: z.string().min(1).max(60), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
      .parse(await jsonBody(request));
    await removeFreeLog(b.id);
    const today = (await freeLogs(b.date)).filter((l) => l.date === b.date);
    const streak = await refreshStudyStreak(b.date);
    return Response.json({ logs: today, minutes: today.reduce((n, l) => n + l.minutes, 0), streak });
  } catch (error) {
    return failure(error);
  }
}
