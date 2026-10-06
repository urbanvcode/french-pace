let cached: { at: number; request: Promise<string[]> } | undefined;
export function invalidateExpressionCatalog() {
  cached = undefined;
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("frenchprep:expressions-changed"));
}
/** Share one small request across all interactive text fragments on a page. */
export function savedExpressionCatalog() {
  if (!cached || Date.now() - cached.at > 30000)
    cached = {
      at: Date.now(),
      request: fetch("/api/vocabulary/expressions")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) =>
          Array.isArray(data?.expressions)
            ? data.expressions.filter(
                (value: unknown): value is string => typeof value === "string",
              )
            : [],
        )
        .catch(() => []),
    };
  return cached.request;
}
