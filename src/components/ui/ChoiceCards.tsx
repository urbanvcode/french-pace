// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { CorrectIcon, iconSize } from "./icons";
import SurfaceButton from "./SurfaceButton";
import s from "./ChoiceCards.module.css";
import type { ReactNode } from "react";

/**
 * Choices as cards (an optional mark on the left in a soft tint of the screen's colour, the title and
 * its line, and the round tick at the right, the mark and tick centred on the title), or as compact pills.
 */
export default function ChoiceCards<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  compact = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; detail?: string; icon?: ReactNode; /** Its accessible name, when the visible words aren't enough. */ name?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <fieldset className={s.group} disabled={disabled}>
      <legend>{label}</legend>
      <div className={compact ? s.chips : s.cards}>
        {options.map((option) => (
          <SurfaceButton
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            aria-label={option.name}
            className={`${s.choice} ${option.icon && !compact ? s.withMark : ""} ${value === option.value ? s.selected : ""}`}
            onClick={() => onChange(option.value)}
          >
            {option.icon && (
              <span aria-hidden="true" className={s.optionIcon}>
                {option.icon}
              </span>
            )}
            <span className={s.copy}>
              <b>{option.label}</b>
              {option.detail && <small>{option.detail}</small>}
            </span>
            {!compact && (
              <span className={s.indicator} aria-hidden="true">
                {value === option.value && <CorrectIcon size={iconSize.xs} />}
              </span>
            )}
          </SurfaceButton>
        ))}
      </div>
    </fieldset>
  );
}
