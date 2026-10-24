"use client";
import { Minus, Plus, Volume1 } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./ActivityListeningPlayer.module.css";

export default function AmbienceVolumeControl({ level, onChange, disabled = false }: { level: number; onChange: (value: number) => void; disabled?: boolean }) {
  const percent = Math.round(level * 100);
  return <div className={s.ambienceVolume} role="group" aria-label="Niveau du fond sonore">
    <Volume1 size={18} aria-hidden="true" />
    <TooltipButton className={s.iconButton} tooltip="Diminuer le fond sonore" aria-label="Diminuer le fond sonore" disabled={disabled || percent <= 0} onClick={() => onChange(Math.max(0, level - .05))}><Minus size={16} /></TooltipButton>
    <input aria-label="Volume du fond sonore" type="range" min={0} max={100} step={1} value={percent} aria-valuetext={`${percent} %`} disabled={disabled} onChange={event => onChange(Number(event.target.value) / 100)} />
    <TooltipButton className={s.iconButton} tooltip="Augmenter le fond sonore" aria-label="Augmenter le fond sonore" disabled={disabled || percent >= 100} onClick={() => onChange(Math.min(1, level + .05))}><Plus size={16} /></TooltipButton>
    <output>{percent} %</output>
  </div>;
}
