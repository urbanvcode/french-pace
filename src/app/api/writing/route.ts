import { createHash } from "node:crypto";
import { writingRequest } from "@/lib/writing/requests";
import { finalizeEvaluation, readEvaluation } from "@/lib/writing/evaluation";
import { z } from "zod";
import { db } from "@/lib/db";
import { writingPrompt } from "@/lib/ai/prompts";
import { generate, providers } from "@/lib/ai/client";
import { evaluationSchema, parseJson, wordCount } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
export async function POST(req: Request) {
  try {
    const b = z
      .object({
        promptId: z.string(),
        userText: z.string().trim().min(20).max(20000),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
        force: z.boolean().default(false),
        requestId: z.string().min(8).max(100).optional(),
      })
      .parse(await jsonBody(req));
    const task = await db.writingPrompt.findUniqueOrThrow({
      where: { id: b.promptId },
    });
    const prompt = writingPrompt(
      task.instructions,
      b.userText,
      task.targetCefr,
      task,
    );
    if (!b.force) {
      const saved = await db.writingSubmission.findFirst({
        where: { promptId: b.promptId, userText: b.userText },
        orderBy: { submittedAt: "desc" },
      });
      if (saved && readEvaluation(saved.feedbackJson))
        return Response.json({
          id: saved.id,
          result: readEvaluation(saved.feedbackJson),
          reused: true,
        });
    }
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    if (b.force && !b.requestId)
      throw new Error("Identifiant de demande requis.");
    const hash = createHash("sha256")
      .update(
        JSON.stringify([
          task.id,
          task.instructions,
          task.targetCefr,
          task.minWords,
          task.maxWords,
          b.userText,
        ]),
      )
      .digest("hex");
    const key = `evaluation:${b.promptId}:${b.force ? b.requestId : hash}`;
    const value = await writingRequest(
      key,
      b.promptId,
      "evaluation",
      async () => {
        const raw = parseJson(
          b.response ?? (await generate(b.provider, prompt)),
        );
        // Preserve manual exchanges made with the previous rubric.
        const result =
          b.response && (raw as { schemaVersion?: number }).schemaVersion !== 2
            ? evaluationSchema.parse(raw)
            : finalizeEvaluation(raw, b.userText, task);
        const {
          estimatedCefr,
          estimatedNclc,
          scoreGrammar,
          scoreVocabulary,
          scoreCoherence,
        } = result;
        const submission = await db.writingSubmission.create({
          data: {
            promptId: b.promptId,
            userText: b.userText,
            wordCount: wordCount(b.userText),
            estimatedCefr,
            estimatedNclc,
            scoreGrammar,
            scoreVocabulary,
            scoreCoherence,
            feedbackJson: JSON.stringify(result),
          },
        });
        return { id: submission.id, result };
      },
    );
    return Response.json(value);
  } catch (e) {
    return failure(e);
  }
}
