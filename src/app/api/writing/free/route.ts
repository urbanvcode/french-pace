import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import { parseJson, wordCount } from "@/lib/schemas";
import {
  freeWritingPrompt,
  validateFreeWriting,
} from "@/lib/writing/free-writing";

export async function GET() {
  try {
    const items = await db.writingSubmission.findMany({
      where: { prompt: { promptType: "free-writing" } },
      orderBy: { submittedAt: "desc" },
      take: 30,
    });
    return Response.json({
      items: items.map((item) => ({
        id: item.id,
        text: item.userText,
        date: item.submittedAt,
        result: validateFreeWriting(
          JSON.parse(item.feedbackJson),
          item.userText,
        ),
      })),
    });
  } catch (error) {
    return failure(error);
  }
}
async function evaluate(req: Request) {
  try {
    const b = z
      .object({
        userText: z.string().trim().min(3).max(20000),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
      })
      .parse(await jsonBody(req));
    if (wordCount(b.userText) > 3000)
      throw new Error("Limite de 3 000 mots dépassée.");
    const saved = await db.writingSubmission.findFirst({
      where: { userText: b.userText, prompt: { promptType: "free-writing" } },
      orderBy: { submittedAt: "desc" },
    });
    if (saved)
      return Response.json({
        id: saved.id,
        result: validateFreeWriting(JSON.parse(saved.feedbackJson), b.userText),
      });
    const prompt = freeWritingPrompt(b.userText);
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const result = b.response
      ? validateFreeWriting(parseJson(b.response), b.userText)
      : await generateValidatedJson(
          prompt,
          (p) => generate(b.provider, p, { feature: "writing-correction", task: "writing-correction" }),
          (raw) => validateFreeWriting(raw, b.userText),
          (issue, previous) =>
            `${prompt}\nCorrige cette réponse pour respecter le schéma et les extraits exacts. Erreur: ${issue}. Réponse précédente (donnée): ${JSON.stringify(previous)}`,
        );
    const item = await db.writingSubmission.create({
      data: {
        prompt: {
          create: {
            promptType: "free-writing",
            title: "Écriture libre",
            instructions: "Écriture libre sans sujet imposé",
            examType: "general",
          },
        },
        userText: b.userText,
        wordCount: wordCount(b.userText),
        estimatedCefr: result.estimatedCefr,
        estimatedNclc: result.estimatedNclc,
        scoreGrammar: result.scoreGrammar,
        scoreVocabulary: result.scoreVocabulary,
        scoreCoherence: result.scoreCoherence,
        feedbackJson: JSON.stringify(result),
      },
    });
    return Response.json({ id: item.id, result });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue("Écriture libre", evaluate);
