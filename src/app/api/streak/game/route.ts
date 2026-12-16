// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { countGameEvent, gameOverview } from "@/lib/server/game-progress";
import { loadGame, saveGame } from "@/lib/server/streak-shields";

export const dynamic = "force-dynamic";

/** Ma série's numbers: streak, week ring, défi calendar and badges (new tiers are dated here). */
export async function GET() {
  try {
    return Response.json(await gameOverview(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("event"), event: z.enum(["cards", "scenes", "pressure", "rescues"]), by: z.number().int().min(1).max(50).optional() }),
  z.object({ action: z.literal("target"), minutes: z.number().int().min(30).max(3000).nullable() }),
]);

/** Counts the game keeps itself, and the weekly goal. */
export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json());
    if (body.action === "event") {
      await countGameEvent(body.event, body.by);
      return Response.json({ ok: true });
    }
    const game = await loadGame();
    game.weeklyTarget = body.minutes;
    await saveGame(game);
    return Response.json(await gameOverview());
  } catch (error) {
    return failure(error);
  }
}
