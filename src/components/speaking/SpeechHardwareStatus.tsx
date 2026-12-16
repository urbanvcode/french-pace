// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import Badge from "@/components/ui/Badge";
import { SettingRow, SettingRows } from "@/components/ui/SettingsPanel";

type Hardware = { available: boolean; device: string; name?: string; memoryTotalMB?: number; memoryUsedMB?: number; utilization?: number };

/** The speech hardware, as rows of Réglages, Diagnostic (12.10): what runs the transcription and its load. */
export default function SpeechHardwareStatus({ en = false }: { en?: boolean }) {
  const [hardware, setHardware] = useState<Hardware | null>(null);
  useEffect(() => {
    fetch("/api/audio/hardware")
      .then((response) => response.json())
      .then(setHardware)
      .catch(() => setHardware({ available: false, device: "cpu" }));
  }, []);
  return (
    <SettingRows data-speech-hardware>
      <SettingRow
        label={
          hardware
            ? hardware.available
              ? en ? "GPU acceleration available" : "Accélération GPU disponible"
              : en ? "Running on the processor" : "Traitement sur processeur"
            : en ? "Checking the hardware…" : "Vérification du matériel…"
        }
        meta={
          hardware?.available
            ? hardware.name
            : en
              ? "The first transcription includes loading the model."
              : "La latence inclut le chargement du modèle lors de la première transcription."
        }
        control={<Badge>{hardware?.available ? "CUDA" : hardware ? "CPU" : "…"}</Badge>}
      />
      {hardware?.available && (
        <SettingRow
          label={en ? "Current load" : "Charge actuelle"}
          meta={`${hardware.utilization}% · VRAM ${Math.round((hardware.memoryUsedMB || 0) / 1024)} / ${Math.round((hardware.memoryTotalMB || 0) / 1024)} ${en ? "GB" : "Go"}`}
        />
      )}
    </SettingRows>
  );
}
