// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { withAIQueue } from "@/lib/ai/request-queue";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { finishRevanche, playRevanche, removeWeakPoint, revancheOverview, seedRevanche, startRevanche } from "@/lib/server/revanche";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await revancheOverview(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), provider: z.enum(providers) }),
  z.object({ action: z.literal("seed"), provider: z.enum(providers) }),
  z.object({ action: z.literal("play"), id: z.string().min(1), key: z.string().min(3).max(40), answer: z.string().max(200).optional(), help: z.boolean().optional() }),
  z.object({ action: z.literal("finish"), id: z.string().min(1) }),
]);
export const POST = withAIQueue("La Revanche", async (request: Request) => {
  try {
    const input = inputSchema.parse(await jsonBody(request));
    if ("provider" in input && input.provider === "manual") throw new Error("Connectez un service d’IA dans les réglages pour préparer une revanche.");
    if (input.action === "start") return Response.json({ session: await startRevanche(input.provider) });
    if (input.action === "seed") return Response.json(await seedRevanche(input.provider));
    if (input.action === "play") return Response.json({ session: await playRevanche(input.id, input) });
    return Response.json({ session: await finishRevanche(input.id) });
  } catch (error) {
    return failure(error);
  }
});

export async function DELETE(request: Request) {
  try {
    await removeWeakPoint(z.object({ id: z.string().min(1) }).parse(await jsonBody(request)).id);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
