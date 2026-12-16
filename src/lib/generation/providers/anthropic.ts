// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Anthropic from "@anthropic-ai/sdk";
import { createApiProvider } from "./api-provider";
import type { ProviderFinish } from "./types";

function finishFrom(reason: Anthropic.StopReason | null): ProviderFinish {
  if (reason === "end_turn" || reason === "stop_sequence") return "stop";
  if (reason === "max_tokens" || reason === "model_context_window_exceeded")
    return "length";
  return "unknown";
}

export const anthropicProvider = createApiProvider({
  id: "anthropic",
  envName: "ANTHROPIC",
  capabilities: {
    // output_config.format. There is no JSON mode without a schema, so plain
    // `json` requests rely on the prompt; replies are always validated.
    schemaOutput: true,
    jsonMode: false,
    image: true,
    audio: false,
    files: false,
  },
  async call({ apiKey, model, request, responseFormat, maxOutputTokens, timeoutMs, signal }) {
    const reply = await new Anthropic({ apiKey, maxRetries: 0 }).messages.create(
      {
        model,
        // Anthropic requires this; its defaults always set one.
        max_tokens: maxOutputTokens as number,
        messages: [
          {
            role: "user",
            content: request.image
              ? [
                  { type: "text", text: request.prompt },
                  {
                    type: "image",
                    source: {
                      type: "base64",
                      media_type: request.image
                        .mimeType as Anthropic.Base64ImageSource["media_type"],
                      data: request.image.data,
                    },
                  },
                ]
              : request.prompt,
          },
        ],
        ...(responseFormat.type === "json-schema"
          ? {
              output_config: {
                format: { type: "json_schema" as const, schema: responseFormat.schema },
              },
            }
          : {}),
      },
      { signal, timeout: timeoutMs },
    );
    return {
      text: reply.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join(""),
      finish: finishFrom(reply.stop_reason),
      ...(reply.stop_reason === "refusal"
        ? { blocked: reply.stop_details?.category ?? "refusal" }
        : {}),
      usage: {
        inputTokens: reply.usage.input_tokens,
        outputTokens: reply.usage.output_tokens,
        reasoningTokens: null,
      },
    };
  },
});
