// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { generate, providers, providerStatus } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import { jsonBody, failure } from "@/lib/http";
import {
  generateLabLesson,
  labRequestSchema,
} from "@/lib/grammar-lab/generation";
import { saveLabRevision } from "@/lib/grammar-lab/store";
import { GRAMMAR_TOPICS } from "@/lib/grammar-topics";
export const maxDuration = 600;
async function handler(req: Request) {
  try {
    const body = labRequestSchema
      .extend({
        topicId: z
          .string()
          .refine(
            (id) => GRAMMAR_TOPICS.some((t) => t.id === id),
            "Notion inconnue.",
          )
          .optional(),
        provider: z
          .enum(providers)
          .refine(
            (p) => p !== "manual",
            "Choisissez une connexion automatique dans Réglages.",
          ),
      })
      .parse(await jsonBody(req));
    const result = await generateLabLesson(
      body,
      (prompt) => generate(body.provider, prompt, { feature: "grammar-lab-lesson", task: "grammar-analysis" }),
      (stage) => reportAIQueueStage(`Grammaire Lab · ${stage}`),
    );
    const saved = await saveLabRevision(result.lesson, {
      ...result.metadata,
      catalogueTopicId: body.topicId,
      provider: body.provider,
      model:
        providerStatus().find((p) => p.id === body.provider)?.model ||
        "configured connection",
    });
    return Response.json(saved);
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue(
  "Grammaire Lab · Préparer le parcours",
  handler,
);
