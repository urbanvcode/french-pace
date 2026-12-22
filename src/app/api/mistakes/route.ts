// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { finishRound, markMistake, mistakesOverview, playRound, startRound } from "@/lib/server/mistakes";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await mistakesOverview(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

const id = z.string().min(1).max(60);
const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), ids: z.array(id).min(1).max(20).optional() }),
  z.object({ action: z.literal("play"), id, key: z.string().min(3).max(40), answer: z.string().max(500).optional() }),
  z.object({ action: z.literal("finish"), id }),
  z.object({ action: z.literal("mark"), id, status: z.enum(["active", "understood", "unfair"]) }),
]);

/** No AI here: a review asks the learner's own questions again. */
export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await jsonBody(request));
    if (input.action === "start") return Response.json({ round: await startRound(input.ids) });
    if (input.action === "play") return Response.json({ round: await playRound(input.id, input) });
    if (input.action === "finish") return Response.json({ round: await finishRound(input.id) });
    await markMistake(input.id, input.status);
    return Response.json(await mistakesOverview());
  } catch (error) {
    return failure(error);
  }
}
