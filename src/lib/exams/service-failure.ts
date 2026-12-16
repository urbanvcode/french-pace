// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { InvalidGenerationError } from "@/lib/ai/validated-json";
import { failure } from "@/lib/http";
import {
  GenerationCancelledError,
  ProviderAuthError,
  ProviderEmptyError,
  ProviderIncompleteError,
  ProviderRateLimitedError,
  ProviderRejectedError,
  ProviderTransientError,
  ProviderTruncatedError,
  isLimitError,
} from "@/lib/generation/providers/errors";
import { SERVICE_ERROR_MESSAGES, serviceErrorCode, type ServiceErrorCode } from "@/lib/service-error";

/**
 * Typed failures for the exam's AI routes (13.6): marking and the examiner's turns. A provider
 * failure becomes a code, a fixed French sentence that says what is kept, and whether a retry can
 * help, so a screen can offer « Réessayer » for that step alone. The learner's writing and
 * recordings live in the attempt and are never touched by a failure here.
 */
export type ExamServiceFailure = {
  error: string;
  code: ServiceErrorCode | "invalid_reply";
  retryable: boolean;
  /** What is safe, in words: the step can be retried alone. */
  kept: string;
};

const STATUS: Record<ExamServiceFailure["code"], number> = {
  busy: 503,
  limit: 429,
  interrupted: 503,
  empty: 502,
  timeout: 504,
  auth: 401,
  offline: 503,
  failed: 502,
  invalid_reply: 502,
};
const RETRYABLE: Record<ExamServiceFailure["code"], boolean> = {
  busy: true,
  limit: false,
  interrupted: true,
  empty: true,
  timeout: true,
  auth: false,
  offline: true,
  failed: true,
  invalid_reply: true,
};

/** Which failures are the AI service's, by class first, then by wording for untyped ones. */
export function examServiceCode(error: unknown): ExamServiceFailure["code"] | null {
  if (error instanceof ProviderRateLimitedError || isLimitError(error)) return "limit";
  if (error instanceof ProviderAuthError) return "auth";
  if (error instanceof ProviderTruncatedError || error instanceof ProviderIncompleteError || error instanceof ProviderEmptyError) return "empty";
  if (error instanceof ProviderTransientError) return serviceErrorCode(error.message) === "timeout" ? "timeout" : "busy";
  if (error instanceof ProviderRejectedError) return "failed";
  if (error instanceof GenerationCancelledError) return "interrupted";
  // A reply that can't be read, or doesn't hold what was asked, after the repair rounds.
  if (error instanceof SyntaxError || error instanceof z.ZodError || error instanceof InvalidGenerationError) return "invalid_reply";
  if (error instanceof Error && error.name === "AbortError") return "interrupted";
  if (error instanceof Error) {
    const code = serviceErrorCode(error.message);
    return code && code !== "failed" ? code : null;
  }
  return null;
}

const INVALID_REPLY = "La réponse reçue n’a pas pu être lue. Réessayez : rien de ce qui est déjà enregistré n’est perdu.";

/** A typed reply for a provider failure; anything else (a bad request, a finished task) stays as `failure` makes it. */
export function examFailure(error: unknown, kept: string, extra: Record<string, unknown> = {}) {
  const code = examServiceCode(error);
  if (!code) return failure(error);
  const body: ExamServiceFailure & Record<string, unknown> = {
    error: code === "invalid_reply" ? INVALID_REPLY : SERVICE_ERROR_MESSAGES[code],
    code,
    retryable: RETRYABLE[code],
    kept,
    ...extra,
  };
  return Response.json(body, { status: STATUS[code] });
}
