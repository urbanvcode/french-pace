// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import { failure, jsonBody } from "@/lib/http";
import { explainInputSchema, explainPrompt, explanationSchema } from "@/lib/quiz/explain-answer";

async function queuedPOST(request: Request) {
  try {
    const { provider, ...rest } = z.looseObject({ provider: z.enum(providers) }).parse(await jsonBody(request));
    const input = explainInputSchema.parse(rest);
    if (provider === "manual") throw new Error("Connectez un fournisseur IA dans Réglages pour obtenir une explication détaillée.");
    const explanation = await generateValidatedJson(
      explainPrompt(input),
      (prompt) => generate(provider, prompt, { feature: "explain-answer" }),
      (value) => {
        const read = explanationSchema.parse(value);
        if (read.options.length !== input.options.length) throw new Error("Il faut une note par option.");
        return read;
      },
    );
    return Response.json({ explanation });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Explication détaillée d’une réponse", queuedPOST);
