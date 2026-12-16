// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import OpenAI from "openai";
import { createApiProvider, type ApiCallInput, type ApiReply } from "./api-provider";
import type { ProviderCapabilities, ProviderFinish, ResponseFormat } from "./types";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

const CAPABILITIES: ProviderCapabilities = {
  schemaOutput: true,
  jsonMode: true,
  image: true,
  audio: false,
  files: false,
};

function finishFrom(reason: string | null | undefined): ProviderFinish {
  if (reason === "stop") return "stop";
  if (reason === "length") return "length";
  return "unknown";
}

function responseFormatFor(format: ResponseFormat) {
  if (format.type === "json") return { type: "json_object" as const };
  if (format.type === "json-schema")
    return {
      type: "json_schema" as const,
      json_schema: { name: format.name, schema: format.schema, strict: true },
    };
  return undefined;
}

/** OpenRouter can answer 200 with an error in the body. Fields the OpenAI SDK doesn't type. */
type OpenRouterExtras = {
  error?: { code?: unknown; message?: string };
  choices?: { error?: { code?: unknown; message?: string } }[];
};

function throwBodyError(reply: OpenRouterExtras) {
  const error = reply.error ?? reply.choices?.[0]?.error;
  if (error)
    throw Object.assign(new Error(error.message ?? "OpenRouter reported an error."), {
      status: typeof error.code === "number" ? error.code : undefined,
    });
}

async function chatCompletion(
  { apiKey, model, request, responseFormat, maxOutputTokens, timeoutMs, signal }: ApiCallInput,
  { baseURL, tokenLimit }: {
    baseURL?: string;
    /** OpenAI deprecated `max_tokens`; OpenRouter documents only that one. */
    tokenLimit: "max_completion_tokens" | "max_tokens";
  },
): Promise<ApiReply> {
  const format = responseFormatFor(responseFormat);
  const reply = await new OpenAI({ apiKey, baseURL, maxRetries: 0 }).chat.completions.create(
    {
      model,
      messages: [
        {
          role: "user",
          content: request.image
            ? [
                { type: "text", text: request.prompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${request.image.mimeType};base64,${request.image.data}`,
                  },
                },
              ]
            : request.prompt,
        },
      ],
      ...(format ? { response_format: format } : {}),
      ...(maxOutputTokens ? { [tokenLimit]: maxOutputTokens } : {}),
    },
    { signal, timeout: timeoutMs },
  );
  throwBodyError(reply as unknown as OpenRouterExtras);
  const choice = reply.choices?.[0];
  const usage = reply.usage;
  const blocked =
    choice?.finish_reason === "content_filter"
      ? "content_filter"
      : choice?.message?.refusal || undefined;
  return {
    text: choice?.message?.content ?? "",
    finish: finishFrom(choice?.finish_reason),
    ...(blocked ? { blocked } : {}),
    usage: usage
      ? {
          inputTokens: usage.prompt_tokens ?? null,
          outputTokens: usage.completion_tokens ?? null,
          reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? null,
        }
      : null,
  };
}

export const openaiProvider = createApiProvider({
  id: "openai",
  envName: "OPENAI",
  capabilities: CAPABILITIES,
  call: (input) => chatCompletion(input, { tokenLimit: "max_completion_tokens" }),
});

export const openrouterProvider = createApiProvider({
  id: "openrouter",
  envName: "OPENROUTER",
  capabilities: CAPABILITIES,
  call: (input) =>
    chatCompletion(input, { baseURL: OPENROUTER_BASE_URL, tokenLimit: "max_tokens" }),
});
