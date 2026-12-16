// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { failure, jsonBody } from "@/lib/http";
import { newsAudioSettingsSchema, newsScriptSchema } from "@/lib/news-audio";
import { directNewsScript } from "@/lib/server/news-audio";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
export const runtime = "nodejs";
async function directedPOST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const input = z
      .object({
        script: newsScriptSchema,
        settings: newsAudioSettingsSchema,
        instructions: z.string().max(700).optional(),
        provider: z.enum(providers),
      })
      .parse(await jsonBody(request));
    return Response.json({ direction: await directNewsScript(input) });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue("Voice Director · journal", directedPOST);
