// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { localDate } from "@/lib/schedule/planner";
import { DefiError, buildDefi, saveDefi } from "@/lib/server/defi";
import { gameOverview } from "@/lib/server/game-progress";

export const dynamic = "force-dynamic";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A day's Défi du jour (today, or a past day to replay). Reads only; no AI. */
export async function GET(request: Request) {
  try {
    const today = localDate();
    const date = dateSchema.catch(today).parse(new URL(request.url).searchParams.get("date") || today);
    if (date > today) return Response.json({ error: "Ce défi n’est pas encore prêt." }, { status: 400 });
    return Response.json(await buildDefi(date), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

const resultSchema = z.object({
  date: dateSchema,
  /** Each answer: the choice (or the word order) and how long it took. A timeout is -1. */
  answers: z.record(z.string(), z.object({ a: z.union([z.number().int().min(-1).max(20), z.array(z.number().int().min(0).max(20)).max(20)]), ms: z.number().min(0).max(600000) })),
  seconds: z.number().min(0).max(36000),
});

/** Today's scored attempt: checked here, saved once, then the badges and the streak are read again. */
export async function POST(request: Request) {
  try {
    const result = await saveDefi(resultSchema.parse(await request.json()));
    const overview = await gameOverview();
    return Response.json({ result, overview });
  } catch (error) {
    if (error instanceof DefiError) return Response.json({ error: error.message }, { status: 409 });
    return failure(error);
  }
}
