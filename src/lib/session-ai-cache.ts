// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
const PREFIX = "frenchprep:ai-session:v1:";
const memory = new Map<string, unknown>();
const pending = new Map<string, Promise<unknown>>();

export function sessionAIKey(scope: string, ...parts: unknown[]) {
  const input = JSON.stringify(parts);
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${scope}:${(hash >>> 0).toString(36)}`;
}

export function readSessionAI<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const value = JSON.parse(raw) as T;
    memory.set(key, value);
    return value;
  } catch {
    return null;
  }
}

export function writeSessionAI<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  memory.set(key, value);
  try {
    sessionStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Memory still retains successful results when browser storage is full or blocked.
  }
}

export async function withSessionAI<T>(
  key: string,
  load: () => Promise<T>,
  options: { force?: boolean } = {},
): Promise<T> {
  if (typeof window === "undefined") return load();
  if (!options.force) {
    const cached = readSessionAI<T>(key);
    if (cached !== null) return cached;
    const existing = pending.get(key);
    if (existing) return existing as Promise<T>;
  }
  const operation = Promise.resolve()
    .then(load)
    .then((result) => {
      writeSessionAI(key, result);
      return result;
    });
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(key) === operation) pending.delete(key);
  }
}
