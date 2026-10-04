import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  generatedGrammarSchema,
  grammarExercisePrompt,
  grammarExerciseSetSchema,
} from "@/lib/generated-content";

const requestSchema = z.object({
  format: z
    .enum(["mixed", "fill_blank", "correction", "transformation"])
    .default("mixed"),
  count: z.number().int().min(4).max(10).default(6),
  focus: z.string().trim().max(600).optional(),
  sourceSetId: z.string().trim().min(1).max(80).optional(),
  provider: z.enum(providers).default("manual"),
  response: z.string().max(250000).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const input = requestSchema.parse(await jsonBody(request));
    const lesson = await db.grammarLesson.findUnique({ where: { id } });
    if (!lesson) throw new Error("Leçon introuvable.");
    const parsedLesson = generatedGrammarSchema.parse(
      JSON.parse(lesson.lessonJson),
    );
    let inspiration:
      | ReturnType<typeof grammarExerciseSetSchema.parse>["questions"]
      | undefined;
    if (input.sourceSetId) {
      const sourceSet = await db.grammarExerciseSet.findFirst({
        where: { id: input.sourceSetId, lessonId: lesson.id },
      });
      if (!sourceSet)
        throw new Error(
          "La série à améliorer est introuvable pour cette leçon.",
        );
      inspiration = grammarExerciseSetSchema.parse({
        titleFrench: sourceSet.titleFrench,
        instructionsFrench: sourceSet.instructionsFrench,
        questions: JSON.parse(sourceSet.questionsJson),
      }).questions;
    }
    const prompt = grammarExercisePrompt({
      lesson: parsedLesson,
      format: input.format,
      count: input.count,
      focus: input.focus,
      inspiration,
    });

    if (input.provider === "manual" && !input.response)
      return Response.json({ prompt });
    const generated = grammarExerciseSetSchema.parse(
      parseJson(input.response ?? (await generate(input.provider, prompt))),
    );
    if (generated.questions.length !== input.count)
      throw new Error(
        `L’IA doit fournir exactement ${input.count} questions. Relancez la génération.`,
      );

    const exerciseSet = await db.grammarExerciseSet.create({
      data: {
        lessonId: lesson.id,
        titleFrench: generated.titleFrench,
        instructionsFrench: generated.instructionsFrench,
        format: input.format,
        focus: input.focus || "",
        questionsJson: JSON.stringify(generated.questions),
      },
    });
    return Response.json({
      id: exerciseSet.id,
      titleFrench: exerciseSet.titleFrench,
      instructionsFrench: exerciseSet.instructionsFrench,
      format: exerciseSet.format,
      focus: exerciseSet.focus,
      questionCount: generated.questions.length,
      createdAt: exerciseSet.createdAt,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: lessonId } = await params;
    const input = z
      .object({ id: z.string().trim().min(1).max(80) })
      .parse(await jsonBody(request));
    await db.$transaction(async (tx) => {
      const set = await tx.grammarExerciseSet.findFirst({
        where: { id: input.id, lessonId },
        select: { id: true },
      });
      if (!set)
        throw new Error("Cette série est introuvable dans cette leçon.");
      await tx.practiceSession.deleteMany({
        where: { grammarExerciseSetId: set.id },
      });
      await tx.grammarExerciseSet.delete({ where: { id: set.id } });
    });
    return Response.json({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}
