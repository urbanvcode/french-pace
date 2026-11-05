import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import {
  generatedWritingSchema,
  writingBounds,
  writingGenerationPrompt,
} from "@/lib/generated-content";
import { failure, jsonBody } from "@/lib/http";

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        exam: z.enum(["tcf", "tef", "general"]),
        task: z.string().trim().min(1).max(30),
        level: cefr,
        theme: z.string().trim().max(180).default(""),
        instructions: z.string().trim().max(4000).optional(),
        lessonId: z.string().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
      })
      .parse(await jsonBody(req));
    const allowed =
      b.exam === "tcf"
        ? ["task1", "task2", "task3"]
        : b.exam === "tef"
          ? ["sectionA", "sectionB"]
          : ["opinion", "email", "summary"];
    if (!allowed.includes(b.task))
      throw new Error("Cette tâche ne correspond pas au parcours choisi.");
    const source = b.lessonId
      ? await db.lesson.findUniqueOrThrow({ where: { id: b.lessonId } })
      : null;
    const prompt =
      writingGenerationPrompt({
        ...b,
        source: source ? { title: source.title, text: source.rawText } : null,
      }) +
      (b.instructions
        ? `\nConsigne du programme à respecter : ${b.instructions}`
        : "");
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const result = generatedWritingSchema.parse(
      parseJson(
        b.response ??
          (await generate(b.provider, prompt, { feature: "lesson-creator-writing", task: "writing-assistance" })),
      ),
    );
    const bounds = writingBounds(b.exam, b.task);
    const saved = await db.writingPrompt.create({
      data: {
        lessonId: source?.id,
        promptType: b.task,
        title: result.titleFrench,
        instructions: result.instructionsFrench,
        englishInstructions: result.instructionsEnglish,
        examType: b.exam,
        minWords: bounds.min,
        maxWords: bounds.max,
        suggestedWords: bounds.suggested,
        targetCefr: result.level,
        tagsJson: JSON.stringify(result.tags),
        generated: true,
      },
    });
    return Response.json({ id: saved.id });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Expression écrite", queuedPOST);
