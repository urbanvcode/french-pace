// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { wordContextHelp } from "@/lib/server/word-context-help";

async function queuedPOST(request: Request) {
  try {
    const input = z
      .object({
        word: z.string().trim().min(1).max(150),
        sentence: z.string().trim().min(1).max(4000),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(15000).optional(),
        force: z.boolean().default(false),
      })
      .parse(await jsonBody(request));
    return Response.json(
      await wordContextHelp(
        input.word,
        input.sentence,
        input.provider,
        input.response,
        undefined,
        input.force,
      ),
    );
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Dans cette phrase", queuedPOST);
