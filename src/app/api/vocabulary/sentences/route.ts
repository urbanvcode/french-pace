// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";

const schema = z.object({
  sentences: z
    .array(
      z.object({
        french: z.string().min(4).max(500),
        english: z.string().min(2).max(500),
        noteFrench: z.string().min(2).max(800),
      }),
    )
    .length(5),
});
async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        id: z.string(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(100000).optional(),
      })
      .parse(await jsonBody(request));
    const word = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: body.id },
    });
    const prompt = `Crée cinq nouvelles phrases françaises naturelles qui emploient correctement ${JSON.stringify(word.french)}, niveau ${word.cefrLevel}. Varie les personnes, les temps ou les constructions quand c'est pertinent. Chaque phrase a une traduction anglaise masquée et une note française qui explique l'usage exact. Retourne uniquement un JSON conforme à ${JSON.stringify(z.toJSONSchema(schema))}. Contexte connu : ${JSON.stringify(word.contextSentence)}.`;
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    return Response.json(
      schema.parse(
        parseJson(
          body.response ??
            (await generate(body.provider, prompt, {
              feature: "word-examples",
              task: "simple-examples",
            })),
        ),
      ),
    );
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
