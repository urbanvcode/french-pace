// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Connections the application can use without a copy-and-paste exchange. */
export const AUTOMATIC_PROVIDERS = [
  "gemini-cli",
  "codex-cli",
  "gemini",
  "anthropic",
  "openai",
  "openrouter",
] as const;
export type AutomaticProvider = (typeof AUTOMATIC_PROVIDERS)[number];

export function isAutomaticProvider(
  value: unknown,
): value is AutomaticProvider {
  return (
    typeof value === "string" && AUTOMATIC_PROVIDERS.some((id) => id === value)
  );
}

export function preferredAutomaticProvider(
  items: { id: string; configured: boolean }[],
  saved?: string | null,
): AutomaticProvider {
  // Preserve an explicit account choice through authentication/quota outages.
  if (isAutomaticProvider(saved)) return saved;
  const available = items.filter(
    (item) => item.configured && isAutomaticProvider(item.id),
  );
  return (available.find((item) => item.id === "gemini")?.id ??
    available.find((item) => !item.id.endsWith("-cli"))?.id ??
    available[0]?.id ??
    "gemini") as AutomaticProvider;
}

export const AUTOMATIC_RESPONSE_ERROR =
  "La connexion IA n’a pas renvoyé de résultat exploitable. Réessayez ou vérifiez votre connexion dans IA et réglages.";

/** Legacy server fallbacks must never reopen a prompt/JSON exchange in the UI. */
export function assertAutomaticResponse(value: unknown): void {
  if (
    value &&
    typeof value === "object" &&
    "prompt" in value &&
    typeof value.prompt === "string"
  ) {
    throw new Error(AUTOMATIC_RESPONSE_ERROR);
  }
}
