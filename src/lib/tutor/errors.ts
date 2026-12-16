// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Every way a tutor turn can fail, in learner language and with no connection or model names. A
 * failure is a value the screen shows beside the conversation; it never becomes a chat message.
 */
export const TUTOR_ERRORS = {
  bad_request: { status: 400, retryable: false, message: "Ce message n’a pas pu être envoyé. Vérifiez-le et réessayez." },
  not_found: { status: 404, retryable: false, message: "Cette conversation n’existe plus. Elle a peut-être été supprimée." },
  no_connection: { status: 409, retryable: false, message: "Aucune connexion pour le tuteur. Choisissez-en une dans Réglages." },
  image_not_accepted: { status: 422, retryable: false, message: "Cette connexion ne lit pas les images. Envoyez votre question sans l’image." },
  stopped: { status: 409, retryable: true, message: "Réponse annulée. Votre question est toujours là." },
  busy: { status: 429, retryable: true, message: "Le tuteur est très demandé en ce moment. Réessayez dans un instant." },
  // A connection's usage limit lasts until its reset, often hours: « dans un instant » misled (14.2c).
  // Same words as the activities' (SERVICE_ERROR_MESSAGES.limit).
  limit: { status: 429, retryable: true, message: "La limite d’utilisation de votre connexion est atteinte. Réessayez plus tard ou choisissez une autre connexion dans Réglages." },
  invalid_reply: { status: 502, retryable: true, message: "Le tuteur n’a pas pu formuler sa réponse. Réessayez." },
  service: { status: 502, retryable: true, message: "Le tuteur n’a pas pu répondre. Réessayez dans un instant." },
} as const;
export type TutorErrorCode = keyof typeof TUTOR_ERRORS;

export class TutorError extends Error {
  readonly code: TutorErrorCode;
  constructor(code: TutorErrorCode, options?: { cause?: unknown }) {
    super(TUTOR_ERRORS[code].message, options);
    this.name = "TutorError";
    this.code = code;
  }
}

export type TutorErrorBody = {
  version: 2;
  error: { code: TutorErrorCode; message: string; retryable: boolean };
};

export function tutorErrorResponse(code: TutorErrorCode) {
  const { status, message, retryable } = TUTOR_ERRORS[code];
  const body: TutorErrorBody = { version: 2, error: { code, message, retryable } };
  return Response.json(body, { status });
}

/** Sorts a provider or gateway failure into a code. Its own text never reaches the learner. */
export function classifyTutorFailure(error: unknown): TutorErrorCode {
  if (error instanceof TutorError) return error.code;
  const name = error instanceof Error ? error.name : "";
  const text = error instanceof Error ? error.message : "";
  if (name === "AbortError" || name === "GenerationCancelledError" || /génération (annulée|arrêtée)/iu.test(text))
    return "stopped";
  if (name === "ProviderRateLimitedError") return "limit";
  if (name === "ProviderAuthError") return "no_connection";
  return "service";
}

/**
 * Reads the reply in the browser. The old job wrapper can answer with a bare `{ error: "text" }`
 * before this route runs, so both shapes end up as the same value.
 */
export function readTutorFailure(body: unknown, status: number): TutorErrorBody["error"] {
  const error = (body as { error?: unknown } | null)?.error;
  if (error && typeof error === "object" && "code" in error) return error as TutorErrorBody["error"];
  const code: TutorErrorCode =
    typeof error === "string" && /arrêtée|annulée/iu.test(error)
      ? "stopped"
      : status === 429
        ? "busy"
        : "service";
  return { code, message: TUTOR_ERRORS[code].message, retryable: TUTOR_ERRORS[code].retryable };
}
