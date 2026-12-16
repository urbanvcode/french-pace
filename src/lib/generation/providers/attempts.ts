// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { setTimeout as sleep } from "node:timers/promises";
import type { GenerationProviderId, StageConfig } from "../config";
import {
  GenerationCancelledError,
  ProviderEmptyError,
  ProviderError,
  ProviderIncompleteError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  ProviderTruncatedError,
  classifyProviderError,
} from "./errors";
import type {
  CompletionRequest,
  CompletionResult,
  CompletionTiming,
  CompletionUsage,
  ProviderCapabilities,
  ProviderFinish,
  ResponseFormat,
} from "./types";

export type AttemptInput = {
  model: string;
  request: CompletionRequest;
  responseFormat: ResponseFormat;
  reasoning: StageConfig["reasoning"];
  /** null: leave the provider's own limit in place. */
  maxOutputTokens: number | null;
  /** Time left before the deadline. */
  timeoutMs: number;
  signal: AbortSignal;
};

export type ProviderReply = {
  text: string;
  finish: ProviderFinish;
  /** Set when the provider declined or filtered the reply; the text isn't usable. */
  blocked?: string;
  usage: CompletionUsage | null;
  timing?: Pick<CompletionTiming, "firstEventMs" | "turnStartedMs">;
};

/** True when JSON opens and never closes. Prose and stray closers are left to the validators. */
export function looksCutOff(text: string) {
  const start = text.search(/[{[]/u);
  if (start < 0) return false;
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (depth === 0) return false;
    }
  }
  return true;
}

/** The checks every provider runs before doing anything else. */
export function assertCanRun(
  id: GenerationProviderId,
  capabilities: ProviderCapabilities,
  request: CompletionRequest,
) {
  // Isolated test runs must never reach a real AI account.
  if (process.env.FRENCHPREP_BLOCK_AI === "1")
    throw new Error(
      "AI generation is disabled in isolated tests; mock the request.",
    );
  if (request.signal?.aborted) throw new GenerationCancelledError();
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
}

/**
 * Retries and fallback models. `timeoutMs` from the config is the deadline for
 * the whole call, so fallbacks can't stretch it: a pause or attempt only starts
 * with time left, and each attempt gets only what's left.
 */
export async function runAttempts(
  {
    id,
    config,
    primaryModel,
    request,
  }: {
    id: GenerationProviderId;
    config: StageConfig;
    primaryModel: string;
    request: CompletionRequest;
  },
  call: (input: AttemptInput) => Promise<ProviderReply>,
): Promise<CompletionResult> {
  const started = Date.now();
  const deadline = started + config.timeoutMs;
  const responseFormat = request.responseFormat ?? { type: "json" };
  let attempts = 0;
  let lastError: ProviderError | null = null;
  const timing = (extra?: ProviderReply["timing"]): CompletionTiming => {
    const totalMs = Date.now() - started;
    return {
      ...extra,
      totalMs,
      attempts,
      slow: config.softTimeoutMs !== null && totalMs > config.softTimeoutMs,
    };
  };

  for (const model of new Set([primaryModel, ...config.fallbackModels])) {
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
      const timeout = AbortSignal.timeout(timeoutMs);
      try {
        const reply = await call({
          model,
          request,
          responseFormat,
          reasoning: config.reasoning,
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
            timing: timing(reply.timing),
          });
        // No stop signal and unclosed JSON: how a cut-off shows up when the provider won't say.
        if (
          reply.finish === "unknown" &&
          responseFormat.type !== "text" &&
          !request.acceptPartial &&
          looksCutOff(reply.text)
        )
          throw new ProviderIncompleteError({
            ...context,
            partialText: reply.text,
          });
        if (!reply.text.trim())
          throw new ProviderEmptyError({ ...context, reason: "no-text" });
        return {
          text: reply.text,
          finish: reply.finish,
          model,
          usage: reply.usage,
          timing: timing(reply.timing),
        };
      } catch (error) {
        if (error instanceof GenerationCancelledError || request.signal?.aborted)
          throw new GenerationCancelledError();
        const context = { provider: id, model, cause: error };
        const typed =
          !(error instanceof ProviderError) && timeout.aborted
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
              Math.min(config.retryDelayMs, Math.max(deadline - Date.now(), 0)),
              undefined,
              { signal: request.signal },
            );
          } catch {
            throw new GenerationCancelledError();
          }
        }
      }
    }
  }
  throw lastError!;
}
