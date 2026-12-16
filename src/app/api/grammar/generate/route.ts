// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import {
  generatedGrammarSchema,
  newGeneratedGrammarSchema,
  grammarGenerationPrompt,
} from "@/lib/generated-content";
import { failure, jsonBody } from "@/lib/http";

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        concept: z.string().trim().min(2).max(180),
        title: z.string().trim().max(180).optional(),
        category: z.string().trim().max(100).default("Grammaire générale"),
        lessonType: z
          .enum([
            "tense",
            "mood",
            "verb",
            "pronoun",
            "structure",
            "determiner",
            "agreement",
            "preposition",
            "other",
            "general",
          ])
          .default("general"),
        level: cefr,
        context: z.string().trim().max(1000).optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
      })
      .parse(await jsonBody(req));
    const prompt = grammarGenerationPrompt(b);
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    let generated: ReturnType<typeof generatedGrammarSchema.parse> | undefined;
    let attemptPrompt = prompt;
    const attempts = b.response || b.provider === "manual" ? 1 : 2;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const rawContent =
        b.response ??
        (await generate(b.provider, attemptPrompt, { feature: "grammar-lesson", task: "study-content" }));
      let generatedContent: unknown;
      try {
        generatedContent = parseJson(rawContent);
      } catch {
        if (attempt + 1 >= attempts)
          throw new Error(
            b.response
              ? "La réponse collée n’est pas un JSON lisible."
              : "L’IA n’a pas renvoyé de JSON lisible après une nouvelle tentative.",
          );
        attemptPrompt = `${prompt}\n\nLa tentative précédente n’était pas un JSON lisible. Génère à nouveau la leçon complète dans un seul objet JSON valide, sans texte autour.`;
        continue;
      }
      const selectedLessonType =
        b.lessonType !== "general"
          ? b.lessonType
          : (generatedContent as { lessonType?: string } | null)?.lessonType ||
            "general";
      const normalizedContent =
        generatedContent &&
        typeof generatedContent === "object" &&
        !Array.isArray(generatedContent)
          ? {
              ...generatedContent,
              lessonType: selectedLessonType,
              ...(["tense", "mood", "verb"].includes(selectedLessonType)
                ? {}
                : { conjugationTables: [] }),
            }
          : generatedContent;
      const validation = newGeneratedGrammarSchema.safeParse(normalizedContent);
      if (validation.success) {
        generated = validation.data;
        break;
      }
      if (attempt + 1 >= attempts) throw validation.error;
      const issues = validation.error.issues
        .slice(0, 12)
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("\n");
      attemptPrompt = `${prompt}\n\nLa tentative précédente a échoué à la validation. Génère à nouveau la leçon complète et corrige ces erreurs précises :\n${issues}\nPour chaque highlight, copie une sous-chaîne exacte de son texte français. Pour chaque QCM, donne exactement quatre choix distincts et une seule bonne réponse.`;
    }
    if (!generated)
      throw new Error("La leçon n’a pas pu être validée. Réessayez.");
    const result = {
      ...generated,
      level: b.level,
      category:
        b.category && b.category !== "Grammaire générale"
          ? b.category
          : generated.category,
      lessonType:
        b.lessonType && b.lessonType !== "general"
          ? b.lessonType
          : generated.lessonType,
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

export const POST = withAIQueue("Leçon de grammaire", queuedPOST);
