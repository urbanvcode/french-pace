// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { providers } from "@/lib/ai/client";
import {
  savedSpeakingNotes,
  speakingNotes,
} from "@/lib/server/speaking-notes";

export const runtime = "nodejs";

/** Grammar and vocabulary notes already prepared for a speaking activity. */
export async function GET(request: Request) {
  try {
    const attemptId = z
      .string()
      .min(1)
      .parse(new URL(request.url).searchParams.get("attemptId"));
    return Response.json({ notes: await savedSpeakingNotes(attemptId) });
  } catch (error) {
    return failure(error);
  }
}

/** Prepares them on request with one AI call, then keeps them. */
export async function POST(request: Request) {
  try {
    const { attemptId, provider, refresh } = z
      .object({
        attemptId: z.string().min(1),
        provider: z.enum(providers),
        refresh: z.boolean().default(false),
      })
      .parse(await jsonBody(request));
    return Response.json({
      notes: await speakingNotes(attemptId, provider, undefined, refresh),
    });
  } catch (error) {
    return failure(error);
  }
}
