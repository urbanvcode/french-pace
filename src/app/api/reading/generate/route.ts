// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import {
  alignAnalysisToSource,
  alignQuizEvidence,
  cefr,
  normalizeAnalysisInput,
  parseJson,
  validateAnalysis,
  wordCount,
} from "@/lib/schemas";
import {
  generatedReadingSchema,
  readingGenerationPrompt,
} from "@/lib/generated-content";
import { saveAnalysis } from "@/lib/lessons";
import { failure, jsonBody } from "@/lib/http";
import { lessonCreatorEngineOn } from "@/lib/server/lesson-creator-engine";
import { createReadingLessonOnEngine } from "@/lib/server/lesson-creator-reading";

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        level: cefr,
        theme: z.string().trim().max(180).default(""),
        instructions: z.string().trim().max(4000).optional(),
        exam: z.enum(["tcf", "tef", "general"]),
        length: z.enum(["standard", "long", "intense"]),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(500000).optional(),
        questionCount: z.number().int().min(3).max(30).optional(),
      })
      .parse(await jsonBody(request));
    // The recipes (6.7), when this skill's flag is on. A pasted reply keeps the path below.
    if (lessonCreatorEngineOn("reading", body.provider, body.response)) {
      const lesson = await createReadingLessonOnEngine({ ...body, questionCount: body.questionCount });
      return Response.json({ id: lesson.id });
    }
    const prompt =
      readingGenerationPrompt(body) +
      (body.instructions
        ? `\nConsigne du programme à respecter : ${body.instructions}`
        : "");
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    const rawResponse =
      body.response ?? (await generate(body.provider, prompt, { feature: "lesson-creator-reading" }));
    let candidate = normalizeReading(parseJson(rawResponse));
    let parsed = generatedReadingSchema.safeParse(candidate);
    if (!parsed.success && body.provider !== "manual") {
      const repairPrompt = `Répare ce JSON de compréhension écrite. Conserve le passage mot pour mot. Retourne uniquement le JSON complet conforme au schéma. Chaque question doit avoir optionA, optionB, optionC et optionD; targetSkill doit être exactement main_idea, detail, inference, tone_opinion, author_purpose, paraphrase, reference, sequence ou claim_evidence; distractorNotes doit contenir A, B, C et D comme chaînes. Erreurs détectées : ${JSON.stringify(parsed.error.issues)}\nSchéma : ${JSON.stringify(z.toJSONSchema(generatedReadingSchema))}\nJSON à réparer : ${JSON.stringify(candidate)}`;
      candidate = normalizeReading(
        parseJson(await generate(body.provider, repairPrompt, { feature: "lesson-creator-reading" })),
      );
      parsed = generatedReadingSchema.safeParse(candidate);
    }
    if (!parsed.success)
      throw new Error(
        "Le quiz généré était incomplet. Relancez la création ; aucune leçon partielle n’a été enregistrée.",
      );
    let result = parsed.data;
    const requestedMinimum = { standard: 350, long: 550, intense: 750 }[
      body.length
    ];
    if (
      wordCount(result.passage) < requestedMinimum &&
      body.provider !== "manual"
    ) {
      const expansionPrompt = `Le texte suivant est trop court. Recrée le JSON complet avec un passage de ${requestedMinimum} mots minimum, en plusieurs paragraphes, puis reconstruis l’analyse et les cinq questions à partir de ce nouveau passage. Respecte exactement le schéma et ne renvoie que le JSON. Schéma : ${JSON.stringify(z.toJSONSchema(generatedReadingSchema))}\nJSON trop court : ${JSON.stringify(result)}`;
      result = generatedReadingSchema.parse(
        normalizeReading(
          parseJson(await generate(body.provider, expansionPrompt, { feature: "lesson-creator-reading" })),
        ),
      );
    }
    result.analysis = generatedReadingSchema.shape.analysis.parse(
      alignAnalysisToSource(
        result.analysis,
        result.passage.split(/\n\s*\n+/).map((frenchText) => ({ frenchText })),
      ),
    );
    result.analysis = generatedReadingSchema.shape.analysis.parse(
      alignQuizEvidence(result.analysis, result.passage),
    );
    validateAnalysis(result.analysis, result.passage);
    const count = wordCount(result.passage);
    const absoluteMinimum = { standard: 250, long: 400, intense: 600 }[
      body.length
    ];
    if (count < absoluteMinimum)
      throw new Error(
        "Le texte généré reste trop court. Relancez la création avec un autre thème.",
      );
    const lesson = await db.lesson.create({
      data: {
        title: result.titleFrench,
        sourceType: "generated-reading",
        primarySkill: "reading",
        rawText: result.passage,
        cefrLevel: body.level,
        tagsJson: JSON.stringify([
          body.exam.toUpperCase(),
          "compréhension écrite",
          ...result.tags,
        ]),
      },
    });
    await saveAnalysis(lesson.id, result.analysis);
    return Response.json({ id: lesson.id });
  } catch (error) {
    return failure(error);
  }
}

function normalizeReading(input: unknown) {
  if (!input || typeof input !== "object") return input;
  const value = structuredClone(input) as Record<string, unknown>;
  value.analysis = normalizeAnalysisInput(value.analysis);
  return value;
}

export const POST = withAIQueue("Compréhension écrite", queuedPOST);
