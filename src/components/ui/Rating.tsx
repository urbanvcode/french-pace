// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import { RatingIcon, iconSize } from "./icons";
import TooltipButton from "./TooltipButton";
import s from "./Rating.module.css";

/**
 * A score out of a few stars (12.10b, the audio lab's listening scores). Each star is a button with
 * its own name and the shared tooltip; hovering one previews the score up to it, and a star newly
 * reached pops once (motion-mark). The marks take --rating-mark, a token, so the look changes in one
 * place. Under reduced motion the stars simply fill.
 */
export default function Rating({
  label,
  value,
  onChange,
  max = 5,
  starLabel,
  starTooltip,
  disabled = false,
  className = "",
}: {
  /** The group's name, such as « Prononciation française ». */
  label: string;
  /** 0 while unrated. */
  value: number;
  onChange: (score: number) => void;
  max?: number;
  /** Each star's accessible name; « {label} : 3 sur 5 » by default. */
  starLabel?: (score: number) => string;
  /** Each star's tooltip, such as what that end of the scale means; « 3/5 » by default. */
  starTooltip?: (score: number) => string;
  disabled?: boolean;
  className?: string;
}) {
  const [preview, setPreview] = useState(0);
  const shown = preview || value;
  return (
    <div
      role="group"
      aria-label={label}
      className={`${s.rating} ${className}`}
      data-previewing={preview ? true : undefined}
      onPointerLeave={() => setPreview(0)}
    >
      {Array.from({ length: max }, (_, index) => {
        const score = index + 1;
        return (
          <TooltipButton
            key={score}
            tooltip={starTooltip ? starTooltip(score) : `${score}/${max}`}
            className={s.star}
            aria-label={starLabel ? starLabel(score) : `${label} : ${score} sur ${max}`}
            aria-pressed={value === score}
            data-on={shown >= score || undefined}
            disabled={disabled}
            onPointerEnter={() => setPreview(score)}
            onClick={() => onChange(score)}
          >
            <RatingIcon
              key={value >= score ? "on" : "off"}
              size={iconSize.lg}
              fill={shown >= score ? "currentColor" : "none"}
              className={value >= score ? `motion-mark ${s.mark}` : s.mark}
              aria-hidden="true"
            />
          </TooltipButton>
        );
      })}
    </div>
  );
}
