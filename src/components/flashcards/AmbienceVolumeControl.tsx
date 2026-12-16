// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import ControlButton from "@/components/ui/ControlButton";
import Slider from "@/components/ui/Slider";
import { AddIcon, QuietIcon, RemoveIcon, iconSize } from "@/components/ui/icons";
import s from "./ActivityListeningPlayer.module.css";

/** The background sound's level: a step down, the shared slider, a step up, and the percent. */
export default function AmbienceVolumeControl({ level, onChange, disabled = false }: { level: number; onChange: (value: number) => void; disabled?: boolean }) {
  const percent = Math.round(level * 100);
  return (
    <div className={`${s.ambienceVolume} motion-fade-in`} role="group" aria-label="Niveau du fond sonore">
      <ControlButton
        variant="icon"
        size="row"
        tooltip="Diminuer le fond sonore"
        disabled={disabled || percent <= 0}
        onClick={() => onChange(Math.max(0, level - 0.05))}
      >
        <RemoveIcon size={iconSize.md} />
      </ControlButton>
      <Slider
        compact
        label="Volume du fond sonore"
        min={0}
        max={100}
        step={1}
        value={percent}
        valueText={`${percent} %`}
        disabled={disabled}
        onChange={(value) => onChange(value / 100)}
      />
      <ControlButton
        variant="icon"
        size="row"
        tooltip="Augmenter le fond sonore"
        disabled={disabled || percent >= 100}
        onClick={() => onChange(Math.min(1, level + 0.05))}
      >
        <AddIcon size={iconSize.md} />
      </ControlButton>
      <output className={s.ambienceValue}>
        <QuietIcon size={iconSize.sm} aria-hidden="true" /> {percent} %
      </output>
    </div>
  );
}
