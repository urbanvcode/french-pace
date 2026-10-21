"use client";
import { useEffect, useState } from "react";

const storageKey = "frenchprep:ai-provider";
let cachedProvider: string | null = null;
let pending: Promise<string> | null = null;
const listeners = new Set<(value: string) => void>();
const providerIds = new Set([
  "manual",
  "gemini-cli",
  "codex-cli",
  "gemini",
  "anthropic",
  "openai",
  "openrouter",
]);
function savedProvider() {
  try {
    const value = localStorage.getItem(storageKey);
    return value && providerIds.has(value) ? value : null;
  } catch {
    return null;
  }
}

function resolveProvider() {
  if (!pending)
    pending = fetch("/api/providers")
      .then((response) => response.json())
      .then((items: { id: string; configured: boolean }[]) => {
        const saved = savedProvider();
        // Explicit choices include CLI accounts and survive temporary outages.
        if (saved) return saved;

        // Automatically default to the best configured real API provider (e.g. Gemini with API key)
        const geminiApi = items.find(
          (item) => item.id === "gemini" && item.configured,
        );
        if (geminiApi) return "gemini";

        const otherApi = items.find(
          (item) =>
            item.configured &&
            !["manual", "gemini-cli", "codex-cli"].includes(item.id),
        );
        if (otherApi) return otherApi.id;

        return (
          items.find((item) => item.configured && item.id !== "manual")?.id ||
          "gemini"
        );
      })
      .catch(() => savedProvider() || "gemini");
  return pending;
}

export function useAIProvider() {
  const [provider, setValue] = useState("manual");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const listener = (value: string) => {
      setValue(value);
      setReady(true);
    };
    listeners.add(listener);
    if (cachedProvider) listener(cachedProvider);
    else
      resolveProvider().then((value) => {
        // A selection made while detection was pending wins over detection.
        cachedProvider = cachedProvider || savedProvider() || value;
        for (const notify of listeners) notify(cachedProvider);
      });
    const sync = (event: StorageEvent) => {
      if (
        event.key !== storageKey ||
        !event.newValue ||
        !providerIds.has(event.newValue) ||
        cachedProvider === event.newValue
      )
        return;
      cachedProvider = event.newValue;
      for (const notify of listeners) notify(event.newValue);
    };
    window.addEventListener("storage", sync);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", sync);
    };
  }, []);
  function setProvider(value: string) {
    if (!providerIds.has(value)) return;
    cachedProvider = value;
    try {
      localStorage.setItem(storageKey, value);
    } catch {}
    for (const notify of listeners) notify(value);
  }
  return { provider, setProvider, ready };
}
