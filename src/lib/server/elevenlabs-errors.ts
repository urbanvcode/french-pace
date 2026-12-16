// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Sorts paid-audio failures into five kinds a learner can act on, in French, and retries
 * only the failures where a repeat cannot cost credits twice.
 *
 *   rate-limit  wait, then retry by hand (never retried automatically)
 *   no-credits  retrying cannot help until the balance is topped up (never retried)
 *   auth        the key is missing or refused: points to Réglages (never retried)
 *   transient   the service failed: retried quietly, a few times, when it provably did not
 *               process the request; otherwise stopped, because credits may be spent
 *   rejected    the request itself was refused, so the same request fails again (never retried)
 *
 * Raw SDK errors, status codes and provider bodies never leave this file.
 */
export type ElevenErrorKind =
  "rate-limit" | "no-credits" | "auth" | "transient" | "rejected";

/** `learner` screens never name the provider; the settings page may. */
export type ElevenSurface = "learner" | "settings";

export class ElevenAudioError extends Error {
  readonly kind: ElevenErrorKind;
  /** Seconds the provider asked us to wait (rate limit only). */
  readonly retryAfterSeconds?: number;
  /** True when the request may have been processed (and charged) before it failed. */
  readonly outcomeUnknown: boolean;
  constructor(
    kind: ElevenErrorKind,
    message: string,
    extra: { retryAfterSeconds?: number; outcomeUnknown?: boolean } = {},
  ) {
    super(message);
    this.name = "ElevenAudioError";
    this.kind = kind;
    this.retryAfterSeconds = extra.retryAfterSeconds;
    this.outcomeUnknown = extra.outcomeUnknown ?? false;
  }
}

type Facts = {
  kind: ElevenErrorKind;
  /** The provider answered, or never received the request: repeating it cannot be charged twice. */
  safeToRepeat: boolean;
  outcomeUnknown: boolean;
  retryAfterSeconds?: number;
};

/**
 * The one HTTP status where the service says it did not process the request. 500 and 408
 * are not repeated: a wrong guess costs money (the user's decision, 6 Nov 2026).
 */
const SAFE_TRANSIENT_STATUSES = new Set([503]);
/** Network errors raised before any byte reached the service. */
const NEVER_SENT_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

function detailStatus(body: unknown): string {
  const detail = (body as { detail?: unknown } | null | undefined)?.detail;
  const status = (detail as { status?: unknown } | null | undefined)?.status;
  return typeof status === "string" ? status.toLowerCase() : "";
}

function networkCode(error: unknown): string {
  for (
    let cause: unknown = (error as { cause?: unknown })?.cause, depth = 0;
    cause && depth < 4;
    cause = (cause as { cause?: unknown }).cause, depth++
  ) {
    const code = (cause as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

function retryAfter(error: unknown): number | undefined {
  const headers = (error as { rawResponse?: { headers?: unknown } })
    ?.rawResponse?.headers as
    { get?: (name: string) => string | null } | undefined;
  const value = headers?.get?.("retry-after");
  const seconds = value ? Number(value) : NaN;
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(Math.ceil(seconds), 600)
    : undefined;
}

export function classifyElevenFailure(error: unknown): Facts {
  if (error instanceof ElevenAudioError)
    return {
      kind: error.kind,
      safeToRepeat: false,
      outcomeUnknown: error.outcomeUnknown,
      retryAfterSeconds: error.retryAfterSeconds,
    };
  const status = (error as { statusCode?: unknown })?.statusCode;
  const body = (error as { body?: unknown })?.body;
  const named = detailStatus(body);
  if (typeof status === "number") {
    if (named === "quota_exceeded" || status === 402)
      return { kind: "no-credits", safeToRepeat: false, outcomeUnknown: false };
    if (status === 401 || status === 403)
      return { kind: "auth", safeToRepeat: false, outcomeUnknown: false };
    if (status === 429) {
      // The service itself is overloaded: not this account's limit, so it clears quickly.
      if (named === "system_busy")
        return { kind: "transient", safeToRepeat: true, outcomeUnknown: false };
      return {
        kind: "rate-limit",
        safeToRepeat: false,
        outcomeUnknown: false,
        retryAfterSeconds: retryAfter(error),
      };
    }
    if (status >= 500 || status === 408)
      return {
        kind: "transient",
        safeToRepeat: SAFE_TRANSIENT_STATUSES.has(status),
        outcomeUnknown: !SAFE_TRANSIENT_STATUSES.has(status),
      };
    if (status >= 400)
      return { kind: "rejected", safeToRepeat: false, outcomeUnknown: false };
  }
  // No status: a timeout or a network failure. Only a request that never left is safe to repeat.
  const code = networkCode(error);
  if (code && NEVER_SENT_CODES.has(code))
    return { kind: "transient", safeToRepeat: true, outcomeUnknown: false };
  return { kind: "transient", safeToRepeat: false, outcomeUnknown: true };
}

const PROVIDER = "ElevenLabs";

export function elevenMessage(
  kind: ElevenErrorKind,
  surface: ElevenSurface,
  options: { retryAfterSeconds?: number; outcomeUnknown?: boolean } = {},
): string {
  const settings = surface === "settings";
  switch (kind) {
    case "rate-limit": {
      const wait = options.retryAfterSeconds
        ? options.retryAfterSeconds < 90
          ? `environ ${options.retryAfterSeconds} secondes`
          : `environ ${Math.ceil(options.retryAfterSeconds / 60)} minutes`
        : "une minute";
      return settings
        ? `${PROVIDER} reçoit trop de demandes de ce compte. Patientez ${wait}, puis relancez.`
        : `Trop de demandes de voix en même temps. Patientez ${wait}, puis relancez.`;
    }
    case "no-credits":
      return settings
        ? `Le crédit ${PROVIDER} est épuisé. Relancer ne changera rien tant que le crédit n’est pas rechargé.`
        : "Le crédit de la voix premium est épuisé. Relancer ne changera rien tant qu’il n’est pas rechargé ; choisissez une voix locale en attendant.";
    case "auth":
      return settings
        ? `Clé ${PROVIDER} absente, refusée ou sans les droits nécessaires. Vérifiez la clé enregistrée et ses autorisations (Text to Speech, Voices en lecture, Models, User).`
        : "La voix premium n’est pas connectée, ou sa clé est refusée. Ouvrez Réglages › Audio et voix pour la vérifier ; relancer avant ne servira à rien.";
    case "rejected":
      return settings
        ? `${PROVIDER} a refusé cette demande (texte, voix ou modèle). Relancer sans rien changer donnera le même résultat.`
        : "La voix premium a refusé cette demande. Relancer sans rien changer donnera le même résultat ; changez de voix ou de texte.";
    case "transient":
      if (options.outcomeUnknown)
        return settings
          ? `${PROVIDER} n’a pas confirmé la fin de la demande. Du crédit a peut-être été utilisé : consultez votre solde avant de relancer.`
          : "La voix n’a pas confirmé la fin de la demande. Du crédit a peut-être été utilisé : consultez votre solde avant de relancer.";
      return settings
        ? `${PROVIDER} ne répond pas pour le moment. Plusieurs essais ont échoué ; réessayez dans quelques minutes.`
        : "Le service de voix ne répond pas pour le moment. Plusieurs essais ont échoué ; réessayez dans quelques minutes.";
  }
}

export function toElevenAudioError(
  error: unknown,
  surface: ElevenSurface = "learner",
): ElevenAudioError {
  if (error instanceof ElevenAudioError) return error;
  const facts = classifyElevenFailure(error);
  return new ElevenAudioError(
    facts.kind,
    elevenMessage(facts.kind, surface, facts),
    facts,
  );
}

/** Waits 1.5 s, then 4 s: two repeats, three tries at most. */
export const ELEVEN_BACKOFF_MS = [1500, 4000] as const;

export type ElevenCallOptions = {
  surface?: ElevenSurface;
  /**
   * Free reads can repeat after any transient failure. Paid calls repeat only when the
   * failure proves the request was not processed.
   */
  free?: boolean;
  /** Injected in tests so they take no real time. */
  sleep?: (ms: number) => Promise<void>;
  /** Share of the delay added at random so parallel jobs do not retry together. */
  jitter?: () => number;
};

const realSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Shared by every call site. Tests replace it so no test waits for real. */
export const elevenTimers = {
  sleep: realSleep as (ms: number) => Promise<void>,
  jitter: () => Math.random() * 0.2,
};

/**
 * Runs one provider request. The request is the only thing repeated: it is called again
 * only after it threw, so a request that succeeded is never sent twice, and the caller
 * saves its receipt after this returns.
 */
export async function callEleven<T>(
  request: () => Promise<T>,
  options: ElevenCallOptions = {},
): Promise<T> {
  const sleep = options.sleep ?? elevenTimers.sleep;
  const jitter = options.jitter ?? elevenTimers.jitter;
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      const facts = classifyElevenFailure(error);
      const mayRepeat =
        facts.kind === "transient" && (facts.safeToRepeat || options.free);
      if (!mayRepeat || attempt >= ELEVEN_BACKOFF_MS.length) {
        if (error instanceof ElevenAudioError) throw error;
        // A free read that kept failing has no credit at stake, so it never says "check your balance".
        const outcomeUnknown = options.free ? false : facts.outcomeUnknown;
        throw new ElevenAudioError(
          facts.kind,
          elevenMessage(facts.kind, options.surface ?? "learner", {
            ...facts,
            outcomeUnknown,
          }),
          { retryAfterSeconds: facts.retryAfterSeconds, outcomeUnknown },
        );
      }
      await sleep(Math.round(ELEVEN_BACKOFF_MS[attempt] * (1 + jitter())));
    }
  }
}
