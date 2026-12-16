// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton from "./ControlButton";
import TickBloom from "./TickBloom";
import { CorrectIcon, iconSize } from "./icons";
import s from "./TickRing.module.css";

/**
 * The ring that validates a piece of work (12.15, from home's and the Planifier's rows): empty until
 * done, a faint tick on hover or focus, the tick once done, and TickBloom when it becomes done. Its
 * label says what pressing it does.
 */
export default function TickRing({
  checked,
  label,
  tooltip,
  disabled,
  onToggle,
  size = "default",
}: {
  checked: boolean;
  /** The accessible name, which names the work: « Marquer comme terminée : … ». */
  label: string;
  tooltip: string;
  disabled?: boolean;
  onToggle: () => void;
  size?: "default" | "row";
}) {
  const [blooms, setBlooms] = useState(0);
  const was = useRef(checked);
  useEffect(() => {
    if (checked && !was.current) setBlooms((count) => count + 1);
    was.current = checked;
  }, [checked]);
  return (
    <span className={s.place} data-checked={checked || undefined}>
      <ControlButton
        variant="icon"
        size={size}
        className={s.ring}
        tooltip={tooltip}
        aria-label={label}
        aria-pressed={checked}
        disabled={disabled}
        onClick={onToggle}
      >
        <CorrectIcon size={iconSize.md} className={checked ? "motion-mark" : ""} />
      </ControlButton>
      <TickBloom trigger={blooms} />
    </span>
  );
}
