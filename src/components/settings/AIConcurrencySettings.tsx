// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { RunNextIcon, iconSize } from "@/components/ui/icons";

import { useEffect, useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";
import SettingsPanel, { SettingNote } from "@/components/ui/SettingsPanel";
import Slider from "@/components/ui/Slider";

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
          throw new Error(en ? "Unable to load settings." : "Les réglages n’ont pas pu être lus.");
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
        throw new Error(en ? "Unable to save settings." : "Les réglages n’ont pas pu être enregistrés.");
      setValue(body.settings.maxConcurrent);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const label = en ? "Maximum simultaneous requests" : "Requêtes simultanées au plus";
  return (
    <SettingsPanel
      icon={<RunNextIcon size={iconSize.md} />}
      title={en ? "Simultaneous AI requests" : "Requêtes IA simultanées"}
      meta={
        en
          ? "Default: 3. Extra requests wait in the queue. Lowering the limit lets active requests finish before more start."
          : "Par défaut : 3. Les demandes supplémentaires attendent dans la file. Réduire la limite laisse les requêtes en cours se terminer avant d’en démarrer d’autres."
      }
    >
      <Slider
        label={label}
        min={1}
        max={Math.max(10, value)}
        step={1}
        value={value}
        disabled={!ready || busy}
        valueLabel={String(value)}
        startLabel="1"
        endLabel={String(Math.max(10, value))}
        onChange={setValue}
        onCommit={(next) => void save(next)}
      />
      {busy && <SettingNote role="status">{en ? "Saving…" : "Enregistrement…"}</SettingNote>}
      {error && <SettingNote role="alert">{error}</SettingNote>}
    </SettingsPanel>
  );
}
