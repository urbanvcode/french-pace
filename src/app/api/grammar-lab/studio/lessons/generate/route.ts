// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  finalizeStudioReplacement,
  studioReplacementSource,
} from "@/lib/grammar-lab/studio-replacement";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import { labRequestSchema } from "@/lib/grammar-lab/generation";
import { generateStudioLesson } from "@/lib/grammar-lab/studio-generation";
import {
  ensureStudioRevision,
  resolveStudioLesson,
} from "@/lib/grammar-lab/studio-exercises";
import { db } from "@/lib/db";
import { GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { failure, jsonBody } from "@/lib/http";
import { publicStudioLesson } from "@/lib/grammar-lab/studio-public";
export const maxDuration = 600;
async function handler(req: Request) {
  try {
    const body = labRequestSchema
        .extend({
          provider: z.enum(providers).refine((p) => p !== "manual"),
          requestId: z.string().uuid(),
          topicId: z.string().optional(),
          replacementSource: studioReplacementSource.optional(),
        })
        .parse(await jsonBody(req)),
      topic = body.topicId
        ? GRAMMAR_TOPICS.find((t) => t.id === body.topicId)
        : null;
    if (body.topicId && !topic)
      throw new Error("Notion de catalogue introuvable.");
    const id = `g-${body.requestId}`,
      existing = await db.grammarLabLesson.findUnique({
        where: { id: `studio:${id}` },
      });
    if (existing) {
      await finalizeStudioReplacement(id, body.replacementSource);
      return Response.json({
        lesson: publicStudioLesson(await resolveStudioLesson(id)),
        href: `/grammar?lesson=${id}`,
      });
    }
    const result = await generateStudioLesson(
      { ...body, topic: topic?.title || body.topic },
      id,
      (p) => generate(body.provider, p, { feature: "studio-lesson", task: "grammar-analysis" }),
      (stage) => reportAIQueueStage(`Studio · ${stage}`),
    );
    await reportAIQueueStage("Studio · Enregistrer la leçon");
    await ensureStudioRevision(result.lesson, {
      ...result.metadata,
      provider: body.provider,
      catalogueTopicId: body.topicId || null,
      replacementSource: body.replacementSource,
    });
    await finalizeStudioReplacement(id, body.replacementSource);
    return Response.json({
      lesson: publicStudioLesson(result.lesson),
      href: `/grammar?lesson=${id}`,
    });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue("Grammar Studio · Nouvelle leçon", handler);
