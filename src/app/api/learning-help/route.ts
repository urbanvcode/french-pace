// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { AUTOMATIC_PROVIDERS } from "@/lib/ai/automatic-providers";
import { withAIQueue } from "@/lib/ai/request-queue";
import { failure, jsonBody } from "@/lib/http";
import { learningHelp } from "@/lib/server/learning-help";

async function queuedPOST(request: Request) {
  try {
    const input = z
      .object({
        action: z.enum(["explain", "examples", "simplify", "grammar"]),
        text: z.string().trim().min(1).max(30000),
        context: z.string().trim().max(30000).default(""),
        provider: z.enum(AUTOMATIC_PROVIDERS),
      })
      .parse(await jsonBody(request));
    return Response.json(await learningHelp(input, input.provider));
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue("Aide en contexte", queuedPOST);
