// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Next dev can expose localhost in request.url while the browser uses 127.0.0.1. */
export function assertLocalSettingsOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return; // Native local clients do not send a browser Origin header.
  try {
    const source = new URL(origin);
    const target = new URL(request.url);
    const host = new URL(
      `${target.protocol}//${request.headers.get("host") || target.host}`,
    );
    const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
    if (
      source.protocol === target.protocol &&
      source.port === host.port &&
      (source.hostname === host.hostname ||
        (local.has(source.hostname) && local.has(host.hostname)))
    )
      return;
  } catch {
    /* Invalid or opaque origins are rejected. */
  }
  throw new Error("Origine de la demande invalide.");
}
