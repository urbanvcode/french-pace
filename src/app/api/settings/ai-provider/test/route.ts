// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { savedAIProvider } from "@/lib/server/ai-provider-setting";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { GENERATION_PROVIDERS } from "@/lib/generation/providers";
import { callAI } from "@/lib/ai/gateway";
import { queuedGeneration } from "@/lib/ai/request-queue";
import { failure } from "@/lib/http";

export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const provider = await savedAIProvider();
    if (!provider) throw new Error("Choisissez d’abord une connexion IA.");
    if (process.env.FRENCHPREP_BLOCK_AI === "1")
      throw new Error(
        "AI generation is disabled in isolated tests; mock the request.",
      );
    const prompt = "Réponds simplement OK pour confirmer la connexion.";
    // Use normal queue limits and cancellation, and report the model that actually replied.
    const output = await callAI(
      { feature: "connection-test", provider, promptChars: prompt.length },
      (pass) =>
        queuedGeneration(
          provider,
          prompt,
          { connectionTest: true },
          async (signal) => {
            const result = await GENERATION_PROVIDERS[provider].complete({
              prompt,
              responseFormat: { type: "text" },
              signal,
            });
            return JSON.stringify({
              model: result.model,
              timingMs: result.timing.totalMs,
            });
          },
          pass,
        ),
    );
    return Response.json({ provider, ok: true, ...JSON.parse(output) });
  } catch (error) {
    return failure(error);
  }
}
