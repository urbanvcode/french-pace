// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GoogleGenAI } from "@google/genai";
import { createApiProvider } from "./api-provider";
import type { ProviderFinish } from "./types";

// FinishReason values that mean Gemini withheld the reply (@google/genai 2.23).
const BLOCKED = new Set([
  "SAFETY",
  "RECITATION",
  "LANGUAGE",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
]);

function finishFrom(reason: string | undefined): ProviderFinish {
  if (reason === "STOP") return "stop";
  if (reason === "MAX_TOKENS") return "length";
  return "unknown";
}

export const geminiProvider = createApiProvider({
  id: "gemini",
  envName: "GEMINI",
  capabilities: {
    schemaOutput: true,
    jsonMode: true,
    image: true,
    audio: true,
    files: true,
  },
  async call({ apiKey, model, request, responseFormat, maxOutputTokens, timeoutMs, signal }) {
    const reply = await new GoogleGenAI({ apiKey }).models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: request.prompt },
            ...(request.image ? [{ inlineData: request.image }] : []),
            ...(request.files ?? []).map((file) => ({ fileData: file })),
            ...(request.audio ?? []).map((audio) => ({ inlineData: audio })),
          ],
        },
      ],
      config: {
        abortSignal: signal,
        httpOptions: { timeout: timeoutMs },
        ...(responseFormat.type === "text"
          ? {}
          : { responseMimeType: "application/json" }),
        ...(responseFormat.type === "json-schema"
          ? { responseJsonSchema: responseFormat.schema }
          : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      },
    });
    const reason = reply.candidates?.[0]?.finishReason as string | undefined;
    const promptBlock = reply.promptFeedback?.blockReason as string | undefined;
    const usage = reply.usageMetadata;
    return {
      text: reply.text ?? "",
      finish: finishFrom(reason),
      ...(promptBlock
        ? { blocked: promptBlock }
        : reason && BLOCKED.has(reason)
          ? { blocked: reason }
          : {}),
      usage: usage
        ? {
            inputTokens: usage.promptTokenCount ?? null,
            outputTokens: usage.candidatesTokenCount ?? null,
            reasoningTokens: usage.thoughtsTokenCount ?? null,
          }
        : null,
    };
  },
});
