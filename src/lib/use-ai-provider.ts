"use client";
import { useEffect, useState } from "react";

const storageKey = "frenchprep:ai-provider";
let cachedProvider: string | null = null;
let pending: Promise<string> | null = null;
const listeners = new Set<(value: string) => void>();

function resolveProvider() {
  if (!pending)
    pending = fetch("/api/providers")
      .then((response) => response.json())
      .then((items: { id: string; configured: boolean }[]) => {
        const saved = typeof window !== "undefined" ? localStorage.getItem(storageKey) : null;
        // If user explicitly saved a working API or manual choice, honor it
        const validSaved =
          saved &&
          items.some(
            (item) => item.id === saved && item.configured && item.id !== "gemini-cli" && item.id !== "codex-cli"
          );
        if (validSaved) return saved!;

        // Automatically default to the best configured real API provider (e.g. Gemini with API key)
        const geminiApi = items.find((item) => item.id === "gemini" && item.configured);
        if (geminiApi) return "gemini";

        const otherApi = items.find(
          (item) => item.configured && !["manual", "gemini-cli", "codex-cli"].includes(item.id)
        );
        if (otherApi) return otherApi.id;

        return items.find((item) => item.configured && item.id !== "manual")?.id || "gemini";
      })
      .catch(() => (typeof window !== "undefined" ? localStorage.getItem(storageKey) : null) || "gemini");
  return pending;
}

export function useAIProvider() {
  const [provider, setValue] = useState("manual");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const listener = (value: string) => { setValue(value); setReady(true); };
    listeners.add(listener);
    if (cachedProvider) listener(cachedProvider);
    else resolveProvider().then((value) => { cachedProvider = value; for (const notify of listeners) notify(value); });
    return () => { listeners.delete(listener); };
  }, []);
  function setProvider(value: string) {
    cachedProvider = value;
    localStorage.setItem(storageKey, value);
    for (const notify of listeners) notify(value);
  }
  return { provider, setProvider, ready };
}
