// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import {
  generatedGrammarSchema,
  newGeneratedGrammarSchema,
  grammarGenerationPrompt,
} from "@/lib/generated-content";
import { failure, jsonBody } from "@/lib/http";

async function queuedPOST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
      })
      .parse(await jsonBody(request));
    const lesson = await db.grammarLesson.findUnique({ where: { id } });
    if (!lesson)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });

    let previous = generatedGrammarSchema.safeParse({});
    try {
      previous = generatedGrammarSchema.safeParse(
        JSON.parse(lesson.lessonJson),
      );
    } catch {
      /* Use general grammar defaults for legacy content. */
    }
    const prompt = grammarGenerationPrompt({
      concept: lesson.concept,
      level: lesson.level,
      category: previous.success
        ? previous.data.category
        : "Grammaire française",
      lessonType: previous.success ? previous.data.lessonType : "general",
      title: lesson.titleFrench,
      context:
        "Régénère cette leçon avec des explications, exemples et questions pédagogiquement exacts. Conserve strictement le niveau CECR demandé.",
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });

    const generated = newGeneratedGrammarSchema.parse(
      parseJson(
        body.response ??
          (await generate(body.provider, prompt, { feature: "grammar-regenerate", task: "study-content" })),
      ),
    );
    const result = { ...generated, level: lesson.level };
    await db.grammarLesson.update({
      where: { id },
      data: {
        titleFrench: result.titleFrench,
        titleEnglish: result.titleEnglish,
        level: lesson.level,
        summaryFrench: result.summaryFrench,
        summaryEnglish: result.summaryEnglish,
        tagsJson: JSON.stringify(result.tags),
        lessonJson: JSON.stringify(result),
      },
    });
    return Response.json({ id, updated: true });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Grammaire", queuedPOST);
