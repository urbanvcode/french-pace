const PREFIX = "frenchprep:ai-session:v1:";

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
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSessionAI<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // The result still remains available in component state when storage is unavailable.
  }
}

export async function withSessionAI<T>(
  key: string,
  load: () => Promise<T>,
  options: { force?: boolean } = {},
): Promise<T> {
  if (!options.force) {
    const cached = readSessionAI<T>(key);
    if (cached !== null) return cached;
  }
  const result = await load();
  writeSessionAI(key, result);
  return result;
}
