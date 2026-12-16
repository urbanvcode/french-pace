// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { providers } from "@/lib/ai/client";
import {
  adaptSpeakingSwap,
  saveSpeakingSwapProgress,
  savedSpeakingSwap,
} from "@/lib/server/speaking-swap";

export const runtime = "nodejs";

/** The swapped role of a speaking activity: its saved adaptation and progress. */
export async function GET(request: Request) {
  try {
    const attemptId = z
      .string()
      .min(1)
      .parse(new URL(request.url).searchParams.get("attemptId"));
    return Response.json(await savedSpeakingSwap(attemptId));
  } catch (error) {
    return failure(error);
  }
}

/** « Adapter avec l'IA » (one AI call, then kept), or a progress save for the swapped role. */
export async function POST(request: Request) {
  try {
    const body = z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("adapt"), attemptId: z.string().min(1), provider: z.enum(providers) }),
        z.object({ action: z.literal("save"), attemptId: z.string().min(1), progress: z.unknown() }),
      ])
      .parse(await jsonBody(request));
    if (body.action === "adapt")
      return Response.json({ adaptation: await adaptSpeakingSwap(body.attemptId, body.provider) });
    return Response.json({ progress: await saveSpeakingSwapProgress(body.attemptId, body.progress) });
  } catch (error) {
    return failure(error);
  }
}
