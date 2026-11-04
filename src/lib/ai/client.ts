import { queuedGeneration } from "./request-queue";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import {
  cliEntrypoint,
  codexModelFor,
  generateWithCli,
  startJob,
  endJob,
} from "./local-cli";
import { codexReasoningFor, type GenerationTask } from "./generation-policy";
import { resolveGenerationConfig } from "../generation/config";
import { measureGenerationCall } from "./telemetry";
import { AUTOMATIC_PROVIDERS } from "./automatic-providers";
// Preserve old validated imports and saved records; availability and the UI
// expose only automatic connections.
export const providers = ["manual", ...AUTOMATIC_PROVIDERS] as const;
export type Provider = (typeof providers)[number];
const names = {
  gemini: "GEMINI",
  anthropic: "ANTHROPIC",
  openai: "OPENAI",
  openrouter: "OPENROUTER",
};

function getEnv(name: string): string {
  if (process.env[name]) return process.env[name]!;
  try {
    const file = path.join(process.cwd(), ".env.local");
    if (existsSync(file)) {
      const content = readFileSync(file, "utf8");
      const match = content.match(new RegExp(`^${name}=(.*)$`, "m"));
      if (match) return match[1].trim();
    }
  } catch {}
  return "";
}

export function providerStatus() {
  return AUTOMATIC_PROVIDERS.map((id) =>
    id === "gemini-cli" || id === "codex-cli"
      ? {
          id,
          configured: !!cliEntrypoint(id),
          model: "Local account · sign-in required",
        }
      : {
          id,
          configured:
            !!getEnv(`${names[id]}_API_KEY`) && !!getEnv(`${names[id]}_MODEL`),
          model: getEnv(`${names[id]}_MODEL`) || "",
        },
  );
}
async function executeGeneration(
  provider: Provider,
  prompt: string,
  options: {
    json?: boolean;
    image?: { mimeType: string; data: string };
    audio?: { mimeType: string; data: string }[];
    files?: { mimeType: string; fileUri: string }[];
    task?: GenerationTask;
    signal?: AbortSignal;
  } = { json: true },
) {
  const isJson = options?.json ?? true;
  if (provider === "manual")
    throw new Error(
      "Choose an account or API connection in IA et réglages to use AI features.",
    );
  assertAIAllowed();
  if (provider === "gemini-cli" || provider === "codex-cli")
    return generateWithCli(provider, prompt, options.task, options.signal);
  const prefix = names[provider],
    apiKey = getEnv(`${prefix}_API_KEY`),
    model = getEnv(`${prefix}_MODEL`);
  if (!apiKey || !model)
    throw new Error(
      `Set ${prefix}_API_KEY and ${prefix}_MODEL in .env.local, then restart the app.`,
    );
  const config = resolveGenerationConfig({ provider, task: options.task });
  const abortController = new AbortController();
  const abort = () => abortController.abort();
  if (options.signal?.aborted) throw new Error("Génération annulée.");
  options.signal?.addEventListener("abort", abort, { once: true });
  const job = startJob(provider, model, abortController);
  try {
    if (provider === "gemini") {
      const ai = new GoogleGenAI({ apiKey });
      const candidateModels = Array.from(
        new Set([model, ...config.fallbackModels]),
      );
      let lastError: unknown;
      const geminiContents =
        options?.image || options?.audio?.length || options?.files?.length
          ? [
              {
                role: "user",
                parts: [
                  { text: prompt },
                  ...(options.image ? [{ inlineData: options.image }] : []),
                  ...(options.files ?? []).map((file) => ({ fileData: file })),
                  ...(options.audio ?? []).map((audio) => ({
                    inlineData: audio,
                  })),
                ],
              },
            ]
          : prompt;

      for (const m of candidateModels) {
        for (let attempt = 0; attempt <= config.retries; attempt++) {
          if (abortController.signal.aborted) {
            throw new Error("Génération annulée.");
          }
          try {
            const r = await ai.models.generateContent({
              model: m,
              contents: geminiContents as any,
              config: {
                abortSignal: abortController.signal,
                ...(isJson ? { responseMimeType: "application/json" } : {}),
                httpOptions: { timeout: config.timeoutMs },
              },
            });
            if (abortController.signal.aborted)
              throw new Error("Génération annulée.");
            return r.text || "";
          } catch (err) {
            lastError = err;
            if (abortController.signal.aborted) {
              throw new Error("Génération annulée.");
            }
            const msg = err instanceof Error ? err.message : "";
            if (
              /503|504|deadline.exceeded|deadline expired|timed? ?out|ETIMEDOUT|high demand|temporar|404|no longer available|429|quota|resource_exhausted/i.test(
                msg,
              )
            ) {
              if (/429|quota|resource_exhausted/i.test(msg)) {
                break;
              }
              if (attempt < config.retries) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
                continue;
              }
              break;
            }
            throw err;
          }
        }
      }
      throw lastError;
    }
    if (provider === "anthropic") {
      const messagesContent: any = options?.image
        ? [
            { type: "text", text: prompt },
            {
              type: "image",
              source: {
                type: "base64",
                media_type: options.image.mimeType,
                data: options.image.data,
              },
            },
          ]
        : prompt;
      const r = await new Anthropic({
        apiKey,
        timeout: config.timeoutMs,
        maxRetries: config.retries,
      }).messages.create(
        {
          model,
          // Anthropic requires this; its defaults always set one.
          max_tokens: config.maxOutputTokens as number,
          messages: [{ role: "user", content: messagesContent }],
        },
        { signal: abortController.signal },
      );
      return r.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("");
    }
    const client = new OpenAI({
      apiKey,
      baseURL:
        provider === "openrouter" ? "https://openrouter.ai/api/v1" : undefined,
      timeout: config.timeoutMs,
      maxRetries: config.retries,
    });
    const openaiContent: any = options?.image
      ? [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: {
              url: `data:${options.image.mimeType};base64,${options.image.data}`,
            },
          },
        ]
      : prompt;
    const r = await client.chat.completions.create(
      {
        model,
        messages: [{ role: "user", content: openaiContent }],
        ...(isJson ? { response_format: { type: "json_object" } } : {}),
      },
      { signal: abortController.signal },
    );
    return r.choices[0]?.message.content || "";
  } catch (error) {
    if (error instanceof Error) {
      if (/429|quota|rate.limit/i.test(error.message)) {
        throw new Error(
          "Provider quota or rate limit reached. Retry later or choose another connection in IA et réglages.",
        );
      }
      if (error.message) {
        throw error;
      }
    }
    throw new Error(
      "The AI provider could not complete this request. Check your account connection or the configured API model and key in IA et réglages.",
    );
  } finally {
    options.signal?.removeEventListener("abort", abort);
    endJob(job);
  }
}

/** Isolated test runs must never reach a real AI account, CLI or API. */
function assertAIAllowed() {
  if (process.env.FRENCHPREP_BLOCK_AI === "1")
    throw new Error(
      "AI generation is disabled in isolated tests; mock the request.",
    );
}

export async function generate(
  provider: Provider,
  prompt: string,
  options: Parameters<typeof executeGeneration>[2] = { json: true },
): Promise<string> {
  if (provider === "manual")
    return executeGeneration(provider, prompt, options);
  assertAIAllowed();
  const { signal, ...storedOptions } = options;
  return measureGenerationCall(
    {
      provider,
      // API providers can fall back to another model; this is the configured one.
      model:
        provider === "codex-cli"
          ? codexModelFor(options.task)
          : provider === "gemini-cli"
            ? null
            : getEnv(`${names[provider]}_MODEL`) || null,
      task: options.task ?? "general",
      reasoning:
        provider === "codex-cli" ? codexReasoningFor(options.task) : null,
      promptChars: prompt.length,
    },
    (markStarted) =>
      queuedGeneration(provider, prompt, storedOptions, (queueSignal) => {
        markStarted();
        return executeGeneration(provider, prompt, {
          ...options,
          signal:
            signal && queueSignal
              ? AbortSignal.any([signal, queueSignal])
              : queueSignal || signal,
        });
      }),
  );
}
