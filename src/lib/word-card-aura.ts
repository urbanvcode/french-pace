"use client";

import { useEffect, useState } from "react";

const key = "frenchprep:word-card-aura";
const event = "frenchprep:word-card-aura";

export function readWordCardAura(): boolean {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

export function saveWordCardAura(enabled: boolean) {
  try {
    localStorage.setItem(key, enabled ? "on" : "off");
  } catch {}
  window.dispatchEvent(new CustomEvent(event, { detail: enabled }));
}

export function useWordCardAura() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    const sync = () => setEnabled(readWordCardAura());
    sync();
    window.addEventListener(event, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(event, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return enabled;
}
