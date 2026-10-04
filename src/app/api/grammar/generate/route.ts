import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import {
  generatedGrammarSchema,
  grammarGenerationPrompt,
} from "@/lib/generated-content";
import { failure, jsonBody } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const b = z
      .object({
        concept: z.string().trim().min(2).max(180),
        title: z.string().trim().max(180).optional(),
        category: z.string().trim().max(100).default("Grammaire générale"),
        lessonType: z.enum(["tense", "mood", "verb", "pronoun", "structure", "determiner", "agreement", "preposition", "other", "general"]).default("general"),
        level: cefr,
        context: z.string().trim().max(1000).optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
      })
      .parse(await jsonBody(req));
    const prompt = grammarGenerationPrompt(b);
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const generated = generatedGrammarSchema.parse(
      parseJson(b.response ?? (await generate(b.provider, prompt))),
    );
    const result = {
      ...generated,
      level: b.level,
      category: b.category && b.category !== "Grammaire générale" ? b.category : generated.category,
      lessonType: b.lessonType && b.lessonType !== "general" ? b.lessonType : generated.lessonType,
    };
    const lesson = await db.grammarLesson.create({
      data: {
        concept: b.concept,
        titleFrench: result.titleFrench,
        titleEnglish: result.titleEnglish,
        level: result.level,
        summaryFrench: result.summaryFrench,
        summaryEnglish: result.summaryEnglish,
        tagsJson: JSON.stringify(result.tags),
        lessonJson: JSON.stringify(result),
      },
    });
    return Response.json({ id: lesson.id });
  } catch (e) {
    return failure(e);
  }
}
