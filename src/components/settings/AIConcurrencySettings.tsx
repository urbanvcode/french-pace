"use client";

import { useEffect, useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";

export default function AIConcurrencySettings() {
  const en = useSettingsLanguage() === "en";
  const [value, setValue] = useState(3);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let mounted = true;
    fetch("/api/ai/queue", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error || "Unable to load settings.");
        if (mounted) {
          setValue(body.settings.maxConcurrent ?? 3);
          setReady(true);
        }
      })
      .catch((cause) => {
        if (mounted) setError(cause.message);
      });
    return () => {
      mounted = false;
    };
  }, []);
  async function save(maxConcurrent: number) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ai/queue", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "concurrency", maxConcurrent }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Unable to save settings.");
      setValue(body.settings.maxConcurrent);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stack">
      <h2>{en ? "Simultaneous AI requests" : "Requêtes IA simultanées"}</h2>
      <label className="stack">
        <span>
          {en
            ? "Maximum simultaneous requests"
            : "Nombre maximal de requêtes simultanées"}
        </span>
        <input
          type="number"
          min={1}
          step={1}
          value={value}
          disabled={!ready || busy}
          onChange={(event) => setValue(Number(event.target.value))}
          onBlur={() => { if (Number.isSafeInteger(value) && value >= 1) void save(value); else setError(en ? "Enter a positive whole number." : "Saisissez un entier positif."); }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        />
      </label>
      <p className="small muted">
        {en
          ? "Default: 3. Extra requests wait in the queue. Lowering the limit lets active requests finish before starting more."
          : "Par défaut : 3. Les demandes supplémentaires restent en attente. Réduire la limite laisse les requêtes en cours se terminer avant d’en démarrer d’autres."}
      </p>
      {busy && <p role="status">{en ? "Saving…" : "Enregistrement…"}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
