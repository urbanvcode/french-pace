// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import { inferGrammarClassification } from "@/lib/grammar-topics";

import { analyzedTopicSchema, topicAnalysisPrompt } from "@/lib/grammar-topic-analysis";

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        query: z.string().trim().min(2).max(180),
        context: z.string().trim().max(1000).optional(),
        currentLevel: z.string().trim().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(50000).optional(),
      })
      .parse(await jsonBody(req));

    const prompt = topicAnalysisPrompt(b.query, b.context, b.currentLevel);
    const fallback = inferGrammarClassification(b.query, b.currentLevel);

    if (b.provider === "manual" && !b.response) {
      return Response.json({
        ...fallback,
        prompt,
      });
    }

    try {
      const raw =
        b.response ??
        (await generate(b.provider, prompt, { feature: "grammar-analyze-topic", task: "grammar-analysis" }));
      const parsed = analyzedTopicSchema.safeParse(parseJson(raw));
      if (parsed.success) {
        return Response.json(parsed.data);
      }
      return Response.json(fallback);
    } catch {
      return Response.json(fallback);
    }
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Analyse du thème", queuedPOST);
