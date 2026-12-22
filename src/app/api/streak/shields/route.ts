// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { localDate } from "@/lib/schedule/planner";
import { ShieldError, gameTurn, loadGame, placeShield, saveGame, streakWithShields } from "@/lib/server/streak-shields";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["protect", "book", "cancel"]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), today: z.string().optional() }),
  z.object({ action: z.literal("auto"), on: z.boolean(), today: z.string().optional() }),
  z.object({ action: z.literal("target"), minutes: z.number().int().min(30).max(3000).nullable(), today: z.string().optional() }),
]);

/** Place, book or give back a Bouclier; switch auto-apply; set the weekly goal. Returns the streak. */
export async function POST(request: Request) {
  try {
    const input = body.parse(await request.json());
    const today = input.today && /^\d{4}-\d{2}-\d{2}$/.test(input.today) ? input.today : localDate();
    if (input.action === "auto" || input.action === "target") {
      return Response.json(
        await gameTurn(async () => {
          const game = await loadGame();
          if (input.action === "auto") game.autoApply = input.on;
          else game.weeklyTarget = input.minutes;
          await saveGame(game);
          return streakWithShields(today, game);
        }),
      );
    }
    return Response.json(await placeShield(input.action, input.date, today));
  } catch (error) {
    if (error instanceof ShieldError) return Response.json({ error: error.message }, { status: 409 });
    return failure(error);
  }
}
