"use client";
import { useEffect, useState } from "react";
import {
  AUTOMATIC_PROVIDERS,
  isAutomaticProvider,
  preferredAutomaticProvider,
} from "./ai/automatic-providers";

const storageKey = "frenchprep:ai-provider";
let cachedProvider: string | null = null;
let pending: Promise<string> | null = null;
const listeners = new Set<(value: string) => void>();
const providerIds = new Set<string>(AUTOMATIC_PROVIDERS);
function savedProvider() {
  try {
    const value = localStorage.getItem(storageKey);
    if (value && !isAutomaticProvider(value)) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function resolveProvider() {
  if (!pending)
    pending = fetch("/api/providers")
      .then((response) => response.json())
      .then((items: { id: string; configured: boolean }[]) => {
        let migrate = false;
        try {
          migrate = localStorage.getItem(storageKey) === "manual";
        } catch {}
        const saved = savedProvider();
        const selected = preferredAutomaticProvider(items, saved);
        if (migrate) {
          try {
            localStorage.setItem(storageKey, selected);
          } catch {}
        }
        return selected;
      })
      .catch(() => savedProvider() || "gemini");
  return pending;
}

export function useAIProvider() {
  const [provider, setValue] = useState("gemini");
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
