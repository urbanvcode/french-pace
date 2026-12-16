// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  generatedGrammarSchema,
  grammarExamplesPrompt,
  grammarExamplesSchema,
} from "@/lib/generated-content";

async function queuedPOST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        provider: z.enum(providers).default("manual"),
        response: z.string().max(100000).optional(),
      })
      .parse(await jsonBody(request));
    const lesson = await db.grammarLesson.findUnique({ where: { id } });
    if (!lesson)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    const parsed = generatedGrammarSchema.safeParse(
      JSON.parse(lesson.lessonJson),
    );
    if (!parsed.success)
      return Response.json(
        {
          error:
            "Cette leçon doit être mise à jour avant de régénérer ses exemples.",
        },
        { status: 422 },
      );
    const prompt = grammarExamplesPrompt({
      lesson: parsed.data,
      current: parsed.data.examples,
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    const generated = grammarExamplesSchema.parse(
      parseJson(
        body.response ??
          (await generate(body.provider, prompt, { feature: "grammar-examples", task: "simple-examples" })),
      ),
    );
    const updated = { ...parsed.data, examples: generated.examples };
    await db.grammarLesson.update({
      where: { id },
      data: { lessonJson: JSON.stringify(updated) },
    });
    return Response.json({ examples: generated.examples });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Grammaire", queuedPOST);
