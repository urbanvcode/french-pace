// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
type Entry = { value?: unknown; expires: number; pending?: Promise<unknown> };
const cache = new Map<string, Entry>();
export function invalidateHoverLookups() {
  cache.clear();
}
if (typeof window !== "undefined")
  window.addEventListener(
    "frenchprep:vocabulary-changed",
    invalidateHoverLookups,
  );
export function hoverLookupKey(
  language: string,
  word: string,
  context: string,
) {
  return JSON.stringify([
    language,
    word.normalize("NFC").toLocaleLowerCase("fr"),
    context.normalize("NFC").replace(/\s+/g, " ").trim(),
  ]);
}
export async function cachedHoverLookup<T>(
  key: string,
  load: () => Promise<T>,
  fresh = false,
): Promise<T> {
  const entry = cache.get(key);
  if (!fresh && entry && entry.expires > Date.now()) {
    if (entry.pending) return entry.pending as Promise<T>;
    return entry.value as T;
  }
  const next: Entry = { expires: Date.now() + 60_000 };
  const pending = load().then(
    (value) => {
      if (cache.get(key) === next) {
        next.value = value;
        delete next.pending;
      }
      return value;
    },
    (error) => {
      if (cache.get(key) === next) cache.delete(key);
      throw error;
    },
  );
  next.pending = pending;
  cache.set(key, next);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return pending;
}
