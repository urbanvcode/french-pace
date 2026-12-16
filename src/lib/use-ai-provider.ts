// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { isAutomaticProvider } from "./ai/automatic-providers";

const storageKey = "frenchprep:ai-provider";
const syncKey = "frenchprep:ai-provider-updated";
const initialState = { provider: "gemini", ready: false, error: "" };
let state = initialState;
let pending: Promise<void> | null = null;
let changes = Promise.resolve();
const listeners = new Set<(value: typeof state) => void>();
function publish(update: Partial<typeof state>) {
  state = { ...state, ...update };
  for (const notify of listeners) notify(state);
}
function legacyProvider() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
async function requestProvider(body?: object) {
  const response = await fetch(
    "/api/settings/ai-provider",
    body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await response.json();
  if (!response.ok || !isAutomaticProvider(data.provider))
    throw new Error(
      "Impossible de lire ou d’enregistrer la connexion IA. Réessayez.",
    );
  return data.provider as string;
}
function refresh(initialize = false) {
  if (!pending) {
    publish({ error: "" });
    pending = changes
      .then(async () => {
        try {
          const provider = await requestProvider(
            initialize
              ? {
                  action: "initialize",
                  legacyProvider: legacyProvider(),
                }
              : undefined,
          );
          if (initialize) {
            try {
              localStorage.removeItem(storageKey);
            } catch {}
          }
          publish({ provider, ready: true, error: "" });
        } catch (error) {
          publish({ ready: false, error: (error as Error).message });
        }
      })
      .finally(() => {
        pending = null;
      });
    changes = pending;
  }
  return pending;
}

/**
 * The connection as it is once any read or change in flight has finished. A handler that
 * runs before the first read ends (a Save right after the page opens) must use this, not the
 * `ready` it captured when it was created, or it skips the AI step for good.
 */
export async function readyAIProvider() {
  if (!state.ready) await refresh(true);
  await changes;
  return state;
}

export function useAIProvider() {
  // Always start from the constant server state so hydration matches the server
  // render even when another component already published a ready provider.
  const [value, setValue] = useState(initialState);
  useEffect(() => {
    listeners.add(setValue);
    setValue(state);
    void refresh(true);
    const sync = (event: StorageEvent) => {
      if (event.key === syncKey) void refresh();
    };
    const focus = () => {
      void refresh(true);
    };
    window.addEventListener("storage", sync);
    window.addEventListener("focus", focus);
    return () => {
      listeners.delete(setValue);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", focus);
    };
  }, []);
  function setProvider(provider: string) {
    if (!isAutomaticProvider(provider)) return;
    publish({ ready: false, error: "" });
    changes = changes.then(async () => {
      try {
        const selected = await requestProvider({ action: "change", provider });
        publish({ provider: selected, ready: true, error: "" });
        try {
          localStorage.setItem(syncKey, String(Date.now()));
        } catch {}
      } catch (error) {
        publish({ ready: true, error: (error as Error).message });
      }
    });
  }
  return { ...value, setProvider, retry: () => refresh(true) };
}
