// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  finalizeStudioReplacement,
  studioReplacementSource,
} from "@/lib/grammar-lab/studio-replacement";
import { z } from "zod";
import { generate, providers, turnDeadline } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import { labRequestSchema } from "@/lib/grammar-lab/generation";
import { guideLesson } from "@/lib/grammar-guide/to-studio";
import { writeGuide } from "@/lib/grammar-guide/write";
import { writeScript } from "@/lib/server/script-writer";
import {
  ensureStudioRevision,
  resolveStudioLesson,
} from "@/lib/grammar-lab/studio-exercises";
import { db } from "@/lib/db";
import { GRAMMAR_TOPICS, inferGrammarClassification } from "@/lib/grammar-topics";
import { failure, jsonBody } from "@/lib/http";
import { publicStudioLesson } from "@/lib/grammar-lab/studio-public";
export const maxDuration = 900;
/** One reply of the model, not counting its wait for a place. */
const TURN_MS = 8 * 60_000;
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
    let written = 0;
    const name = topic?.title || body.topic,
      call = (prompt: string, writes: boolean) => {
        const deadlines = [turnDeadline(TURN_MS)];
        // With Codex the lesson is Astra's; any other connection writes it itself. Luna reads it.
        return writes && body.provider === "codex-cli" ? writeScript("grammar", prompt, { deadlines, only: true, counted: !written++ }) : generate(body.provider, prompt, { feature: "studio-lesson", task: writes ? "study-content" : "atelier-check", deadlines });
      },
      { guide, review } = await writeGuide({ topic: name, level: body.level, context: body.context }, { write: (prompt) => call(prompt, true), check: (prompt) => call(prompt, false) }, (stage) => reportAIQueueStage(`Studio · ${stage}`)),
      result = { lesson: guideLesson(guide, { id, level: body.level, category: topic?.category ?? inferGrammarClassification(name).category }), metadata: { version: "guide-1", request: { topic: name, level: body.level, context: body.context }, review: { approved: true, ...review } } };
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
