// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { GenerationProviderId } from "../config";
import type { CompletionTiming, CompletionUsage } from "./types";

type Context = {
  provider: GenerationProviderId;
  model: string | null;
  cause?: unknown;
};

/** The caller or the Stop button ended the call. Same message the app shows today. */
export class GenerationCancelledError extends Error {
  constructor() {
    super("Génération annulée.");
    this.name = "GenerationCancelledError";
  }
}

export abstract class ProviderError extends Error {
  readonly provider: GenerationProviderId;
  readonly model: string | null;

  constructor(message: string, { provider, model, cause }: Context) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = new.target.name;
    this.provider = provider;
    this.model = model;
  }
}

/** The reply hit an output limit. `partialText` can be empty if thinking used up the limit. */
export class ProviderTruncatedError extends ProviderError {
  readonly partialText: string;
  readonly usage: CompletionUsage | null;
  readonly timing: CompletionTiming;

  constructor(
    context: Context & {
      partialText: string;
      usage: CompletionUsage | null;
      timing: CompletionTiming;
    },
  ) {
    super(
      `The reply from ${context.provider} was cut off at its output limit.`,
      context,
    );
    this.partialText = context.partialText;
    this.usage = context.usage;
    this.timing = context.timing;
  }
}

/** The output stops mid-JSON with no signal from the provider, or the CLI's stream ended early. */
export class ProviderIncompleteError extends ProviderError {
  readonly partialText: string;

  constructor(context: Context & { partialText: string }) {
    super(`The reply from ${context.provider} is incomplete.`, context);
    this.partialText = context.partialText;
  }
}

/** No usable reply. `blocked` means the provider declined, so the same request won't help. */
export class ProviderEmptyError extends ProviderError {
  readonly reason: "no-text" | "blocked";

  constructor(context: Context & { reason: "no-text" | "blocked"; detail?: string }) {
    super(
      context.reason === "blocked"
        ? `${context.provider} declined this request${context.detail ? ` (${context.detail})` : ""}.`
        : `${context.provider} returned an empty reply.`,
      context,
    );
    this.reason = context.reason;
  }
}

export class ProviderRateLimitedError extends ProviderError {
  readonly retryAfterMs: number | null;

  constructor(context: Context & { retryAfterMs?: number | null }) {
    super(
      "Provider quota or rate limit reached. Retry later or choose another connection in IA et réglages.",
      context,
    );
    this.retryAfterMs = context.retryAfterMs ?? null;
  }
}

export class ProviderAuthError extends ProviderError {}

/** Network failures, server errors and timeouts: the same request may work later. */
export class ProviderTransientError extends ProviderError {}

/** The provider refused the request itself (400, 404, 422). `modelUnavailable` allows a fallback model. */
export class ProviderRejectedError extends ProviderError {
  readonly modelUnavailable: boolean;

  constructor(message: string, context: Context & { modelUnavailable?: boolean }) {
    super(message, context);
    this.modelUnavailable = context.modelUnavailable ?? false;
  }
}

const LIMIT_TEXT =
  /usage.?limit|rate.?limit|too many requests|\b429\b|quota|resource.?exhausted|limit reached/iu;

export const isLimitMessage = (text: string) => LIMIT_TEXT.test(text);

/** Also recognises limit wording in errors that aren't typed. */
export function isLimitError(error: unknown) {
  return (
    error instanceof ProviderRateLimitedError ||
    (error instanceof Error && isLimitMessage(error.message))
  );
}

function retryAfterMs(error: { headers?: unknown }) {
  const headers = error.headers;
  const value = headers instanceof Headers ? headers.get("retry-after") : null;
  const seconds = value === null || value === "" ? NaN : Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

/** Sorts an SDK failure by HTTP status. Failures with no status are network errors. */
export function classifyProviderError(error: unknown, context: Context): ProviderError {
  if (error instanceof ProviderError) return error;
  const details = (error ?? {}) as { status?: unknown; message?: unknown; headers?: unknown };
  const status = typeof details.status === "number" ? details.status : null;
  const text = typeof details.message === "string" ? details.message : "";
  const withCause = { ...context, cause: error };
  if (status === 401 || status === 403)
    return new ProviderAuthError(
      `${context.provider} refused the API key. Check it in .env.local.`,
      withCause,
    );
  // Gemini reports a bad key as a plain 400.
  if (status === 400 && /API_KEY_INVALID|API key not valid/iu.test(text))
    return new ProviderAuthError(
      `${context.provider} refused the API key. Check it in .env.local.`,
      withCause,
    );
  // 402 is OpenRouter's out-of-credits status.
  if (status === 402 || status === 429)
    return new ProviderRateLimitedError({
      ...withCause,
      retryAfterMs: retryAfterMs(details),
    });
  if (status === 404)
    return new ProviderRejectedError(
      `${context.provider} has no model named ${context.model}.`,
      { ...withCause, modelUnavailable: true },
    );
  if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 409)
    return new ProviderRejectedError(
      `${context.provider} rejected the request (${status}): ${text}`,
      withCause,
    );
  return new ProviderTransientError(
    `${context.provider} could not complete the request${text ? `: ${text}` : "."}`,
    withCause,
  );
}
