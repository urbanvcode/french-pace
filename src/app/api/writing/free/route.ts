// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { generate, providers, turnDeadline } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { parseJson, wordCount } from "@/lib/schemas";
import {
  readFreeWriting,
  validateFreeWriting,
} from "@/lib/writing/free-writing";
import {
  freeFromReply,
  freePrompt,
  isJudgementReply,
  judgeFree,
} from "@/lib/writing/judgement/server";

export async function GET() {
  try {
    const items = await db.writingSubmission.findMany({
      where: { prompt: { promptType: "free-writing" } },
      orderBy: { submittedAt: "desc" },
      take: 30,
    });
    // One saved result that no longer reads drops out alone instead of hiding the whole list.
    return Response.json({
      items: items.flatMap((item) => {
        const result = readFreeWriting(item.feedbackJson);
        return result
          ? [
              {
                id: item.id,
                text: item.userText,
                date: item.submittedAt,
                result,
              },
            ]
          : [];
      }),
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
    const reused = saved && readFreeWriting(saved.feedbackJson);
    if (saved && reused) return Response.json({ id: saved.id, result: reused });
    // Chunk M.2: the one writing judgement, without a task.
    const prompt = freePrompt(b.userText);
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const raw = b.response ? parseJson(b.response) : null;
    // A manual reply made with the earlier Free prompt is still accepted.
    const result = raw
      ? isJudgementReply(raw)
        ? freeFromReply(raw, b.userText)
        : validateFreeWriting(raw, b.userText)
      : await judgeFree(
          b.userText,
          (p) =>
            generate(b.provider, p, {
              feature: "writing-correction",
              task: "writing-correction",
            }),
          (p) =>
            generate(b.provider, p, {
              feature: "writing-correction",
              task: "writing-assistance",
              deadlines: [turnDeadline(60_000)],
            }),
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
