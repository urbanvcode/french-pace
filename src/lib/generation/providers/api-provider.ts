import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { resolveGenerationConfig, type GenerationProviderId } from "../config";
import {
  ProviderAuthError,
  ProviderEmptyError,
  ProviderError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  ProviderTruncatedError,
  classifyProviderError,
} from "./errors";
import type {
  CompletionRequest,
  CompletionResult,
  CompletionUsage,
  GenerationProvider,
  ProviderCapabilities,
  ProviderFinish,
  ResponseFormat,
} from "./types";

export type ApiCallInput = {
  apiKey: string;
  model: string;
  request: CompletionRequest;
  responseFormat: ResponseFormat;
  /** null: leave the provider's own limit in place. */
  maxOutputTokens: number | null;
  /** Time left before the deadline. */
  timeoutMs: number;
  signal: AbortSignal;
};

export type ApiReply = {
  text: string;
  finish: ProviderFinish;
  /** Set when the provider declined or filtered the reply; the text isn't usable. */
  blocked?: string;
  usage: CompletionUsage | null;
};

type ApiAdapter = {
  id: GenerationProviderId;
  /** `GEMINI` reads GEMINI_API_KEY and GEMINI_MODEL. */
  envName: string;
  capabilities: ProviderCapabilities;
  /** One call with no retries; the SDK's own retries must be off so the deadline holds. */
  call: (input: ApiCallInput) => Promise<ApiReply>;
};

function readEnv(name: string) {
  if (process.env[name]) return process.env[name]!;
  try {
    const file = path.join(process.cwd(), ".env.local");
    if (existsSync(file)) {
      const match = readFileSync(file, "utf8").match(
        new RegExp(`^${name}=(.*)$`, "m"),
      );
      if (match) return match[1].trim();
    }
  } catch {}
  return "";
}

const cancelled = () => new Error("Génération annulée.");

/**
 * Retries and fallback models for one provider. `timeoutMs` from the config is
 * the deadline for the whole call, so fallbacks can't stretch it: a pause or
 * attempt only starts with time left, and each attempt gets only what's left.
 */
export function createApiProvider(adapter: ApiAdapter): GenerationProvider {
  const { id, envName, capabilities } = adapter;
  const modelFor = (configured: string | null) =>
    configured || readEnv(`${envName}_MODEL`);

  const assertSupported = (request: CompletionRequest) => {
    const unsupported = [
      request.image && !capabilities.image && "images",
      request.audio?.length && !capabilities.audio && "audio",
      request.files?.length && !capabilities.files && "files",
    ].filter(Boolean);
    if (unsupported.length)
      throw new ProviderRejectedError(
        `${id} does not accept ${unsupported.join(" or ")} as input.`,
        { provider: id, model: null },
      );
  };

  return {
    id,
    capabilities: () => capabilities,
    status() {
      const model = modelFor(resolveGenerationConfig({ provider: id }).model);
      return {
        id,
        configured: !!readEnv(`${envName}_API_KEY`) && !!model,
        model,
      };
    },
    async complete(request): Promise<CompletionResult> {
      // Isolated test runs must never reach a real AI account.
      if (process.env.FRENCHPREP_BLOCK_AI === "1")
        throw new Error(
          "AI generation is disabled in isolated tests; mock the request.",
        );
      if (request.signal?.aborted) throw cancelled();
      assertSupported(request);

      const config = resolveGenerationConfig({
        provider: id,
        task: request.task,
        stage: request.stage,
      });
      const apiKey = readEnv(`${envName}_API_KEY`);
      const primary = modelFor(config.model);
      if (!apiKey || !primary)
        throw new ProviderAuthError(
          `Set ${envName}_API_KEY and ${envName}_MODEL in .env.local, then restart the app.`,
          { provider: id, model: primary || null },
        );

      const started = Date.now();
      const deadline = started + config.timeoutMs;
      const timing = (attempts: number) => ({
        totalMs: Date.now() - started,
        attempts,
      });
      let attempts = 0;
      let lastError: ProviderError | null = null;

      for (const model of new Set([primary, ...config.fallbackModels])) {
        for (let retry = 0; retry <= config.retries; retry++) {
          const timeoutMs = deadline - Date.now();
          if (timeoutMs <= 0) {
            throw (
              lastError ??
              new ProviderTransientError(`${id} ran out of time.`, {
                provider: id,
                model,
              })
            );
          }
          attempts++;
          try {
            const timeout = AbortSignal.timeout(timeoutMs);
            const reply = await adapter.call({
              apiKey,
              model,
              request,
              responseFormat: request.responseFormat ?? { type: "json" },
              maxOutputTokens: config.maxOutputTokens,
              timeoutMs,
              signal: request.signal
                ? AbortSignal.any([request.signal, timeout])
                : timeout,
            });
            const context = { provider: id, model };
            if (reply.blocked !== undefined)
              throw new ProviderEmptyError({
                ...context,
                reason: "blocked",
                detail: reply.blocked,
              });
            // Before the empty check: thinking can use the whole limit and leave no text.
            if (
              reply.finish === "length" &&
              (!request.acceptPartial || !reply.text.trim())
            )
              throw new ProviderTruncatedError({
                ...context,
                partialText: reply.text,
                usage: reply.usage,
                timing: timing(attempts),
              });
            if (!reply.text.trim())
              throw new ProviderEmptyError({ ...context, reason: "no-text" });
            return {
              text: reply.text,
              finish: reply.finish,
              model,
              usage: reply.usage,
              timing: timing(attempts),
            };
          } catch (error) {
            if (request.signal?.aborted) throw cancelled();
            const context = { provider: id, model, cause: error };
            const typed =
              !(error instanceof ProviderError) && Date.now() >= deadline
                ? new ProviderTransientError(
                    `${id} did not reply within ${Math.round(config.timeoutMs / 1000)}s.`,
                    context,
                  )
                : classifyProviderError(error, context);
            lastError = typed;
            // The next model may have room or quota; the same model won't.
            if (
              typed instanceof ProviderRateLimitedError ||
              (typed instanceof ProviderRejectedError && typed.modelUnavailable)
            )
              break;
            const retryable =
              typed instanceof ProviderTransientError ||
              (typed instanceof ProviderEmptyError && typed.reason === "no-text");
            if (!retryable) throw typed;
            if (retry < config.retries) {
              try {
                await sleep(
                  Math.min(
                    config.retryDelayMs,
                    Math.max(deadline - Date.now(), 0),
                  ),
                  undefined,
                  { signal: request.signal },
                );
              } catch {
                throw cancelled();
              }
            }
          }
        }
      }
      throw lastError!;
    },
  };
}
