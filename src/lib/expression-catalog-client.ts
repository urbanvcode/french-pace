// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
let cached: { at: number; request: Promise<string[]>; value?: string[] } | undefined;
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
  const entry = cached;
  void entry.request.then((value) => {
    entry.value = value;
  });
  return cached.request;
}
/**
 * The list already read, if it is still fresh: a text drawn after the first one starts with it and
 * isn't drawn a second time when the shared request answers (speed pass, 11 Nov: a list of 391
 * activities drew 782 texts three times each).
 */
export function knownExpressionCatalog() {
  return cached && Date.now() - cached.at <= 30000 ? cached.value : undefined;
}
