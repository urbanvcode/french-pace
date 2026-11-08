"use client";

import { useEffect, useState } from "react";
import Badge from "@/components/ui/Badge";
import { SettingRow, SettingRows } from "@/components/ui/SettingsPanel";

type Hardware = { available: boolean; device: string; name?: string; memoryTotalMB?: number; memoryUsedMB?: number; utilization?: number };

/** The speech hardware, as rows of Réglages, Diagnostic (12.10): what runs the transcription and its load. */
export default function SpeechHardwareStatus() {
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
        label={hardware ? (hardware.available ? "Accélération GPU disponible" : "Traitement sur processeur") : "Vérification du matériel…"}
        meta={
          hardware?.available
            ? hardware.name
            : "La latence inclut le chargement du modèle lors de la première transcription."
        }
        control={<Badge>{hardware?.available ? "CUDA" : hardware ? "CPU" : "…"}</Badge>}
      />
      {hardware?.available && (
        <SettingRow
          label="Charge actuelle"
          meta={`${hardware.utilization}% · VRAM ${Math.round((hardware.memoryUsedMB || 0) / 1024)} / ${Math.round((hardware.memoryTotalMB || 0) / 1024)} Go`}
        />
      )}
    </SettingRows>
  );
}
