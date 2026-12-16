// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import s from "./Slider.module.css";

/** The shared range control; the frost setting is its first user. */
export default function Slider({
  label,
  value,
  onChange,
  onCommit,
  min = 0,
  max = 1,
  step = 0.01,
  startLabel,
  endLabel,
  valueLabel,
  valueText,
  disabled,
  compact = false,
  className = "",
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  /** After the pointer lifts or a key is released: the place to save. */
  onCommit?: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  startLabel?: ReactNode;
  endLabel?: ReactNode;
  /** Read aloud and shown beside the label, for example "60 %". */
  valueLabel?: string;
  /** Read aloud only (aria-valuetext), when nothing should show beside the label, as on a seek bar. */
  valueText?: string;
  disabled?: boolean;
  /** A thin track and small thumb with the label kept for screen readers only, as on a seek bar. */
  compact?: boolean;
  className?: string;
}) {
  const filled = ((value - min) / (max - min)) * 100;
  return (
    <label className={`${s.slider} ${compact ? s.compact : ""} ${className}`}>
      <span className={s.head}>
        <span className={s.label}>{label}</span>
        {valueLabel && <span className={s.value}>{valueLabel}</span>}
      </span>
      <input
        type="range"
        className={s.input}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText ?? valueLabel}
        style={{ "--slider-filled": `${filled}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        onPointerUp={(event) => onCommit?.(Number(event.currentTarget.value))}
        onKeyUp={(event) => onCommit?.(Number(event.currentTarget.value))}
      />
      {(startLabel || endLabel) && (
        <span className={s.ends}>
          <span>{startLabel}</span>
          <span>{endLabel}</span>
        </span>
      )}
    </label>
  );
}
