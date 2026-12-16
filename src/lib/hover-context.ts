// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cachedHoverLookup, hoverLookupKey } from "./hover-lookup-cache";
import { contextHelpSchema } from "./word-context-result";

export type ContextCheck = {
  help: ReturnType<typeof contextHelpSchema.parse>;
  /** After a recheck: the same sense as the answer kept before it, or a different one. */
  recheck?: "same" | "changed";
  previous?: ReturnType<typeof contextHelpSchema.parse>;
};

/** How long the browser waits for a check, the AI queue's wait included. */
export const CONTEXT_CHECK_WAIT_MS = 60_000;
export const CONTEXT_CHECK_WAIT_MESSAGE =
  "La vérification attend encore l’IA après une minute. Elle continue dans la file des tâches ; réessayez dans un instant.";
const FALLBACK_MESSAGE = "Vérification indisponible. Réessayez.";

/** The server's own message for a failed check, or a plain one. */
export class ContextCheckError extends Error {}

/** Resolve a sentence meaning without asking the learner to select a card. */
export async function hoverContextMeaning(
  word: string,
  sentence: string,
  provider: string,
  request: typeof fetch = fetch,
  force = false,
  waitMs = CONTEXT_CHECK_WAIT_MS,
): Promise<ContextCheck> {
  return cachedHoverLookup(
    `context:${provider}:${hoverLookupKey("fr", word, sentence)}`,
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), waitMs);
      let response: Response;
      try {
        response = await request("/api/vocabulary/context", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            word,
            sentence,
            provider,
            ...(force ? { force: true } : {}),
          }),
          signal: controller.signal,
        });
      } catch (error) {
        throw new ContextCheckError(
          controller.signal.aborted ? CONTEXT_CHECK_WAIT_MESSAGE : FALLBACK_MESSAGE,
          { cause: error },
        );
      } finally {
        clearTimeout(timer);
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new ContextCheckError(
          typeof body?.error === "string" && body.error ? body.error : FALLBACK_MESSAGE,
        );
      const previous = contextHelpSchema.safeParse(body.previous);
      return {
        help: contextHelpSchema.parse(body.help),
        ...(body.recheck === "same" || body.recheck === "changed" ? { recheck: body.recheck } : {}),
        ...(previous.success ? { previous: previous.data } : {}),
      };
    },
    force,
  );
}
