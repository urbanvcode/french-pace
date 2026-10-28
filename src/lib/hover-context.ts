import { cachedHoverLookup, hoverLookupKey } from "./hover-lookup-cache";
import { contextHelpSchema } from "./word-context-result";

/** Resolve a sentence meaning without asking the learner to select a card. */
export async function hoverContextMeaning(
  word: string,
  sentence: string,
  provider: string,
  request: typeof fetch = fetch,
  force = false,
) {
  return cachedHoverLookup(
    `context:${provider}:${hoverLookupKey("fr", word, sentence)}`,
    async () => {
      const response = await request("/api/vocabulary/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word,
          sentence,
          provider,
          ...(force ? { force: true } : {}),
        }),
      });
      if (!response.ok) throw new Error("Sens contextuel indisponible.");
      return contextHelpSchema.parse((await response.json()).help);
    },
    force,
  );
}
