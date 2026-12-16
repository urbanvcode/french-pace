// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CloseIcon, iconSize } from "./icons";
import TooltipButton from "./TooltipButton";
import s from "./Chip.module.css";

/**
 * A filter pill (replaces filter-chip-btn, relation-chip-btn and --category-filter-*). The whole
 * label and surface is the button, and aria-pressed carries the selected state.
 */
export default function Chip({
  selected = false,
  icon,
  count,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  icon?: ReactNode;
  count?: number;
}) {
  return (
    <button
      {...props}
      type={props.type || "button"}
      aria-pressed={selected}
      className={`${s.chip} ${className}`}
    >
      {icon}
      <span>{children}</span>
      {count !== undefined && <span className={s.count}>{count}</span>}
    </button>
  );
}

/**
 * Something attached that the learner can take off: a label with its own remove button. It isn't a
 * filter, so it has no selected state, and the two parts stay two separate controls.
 */
export function AttachedChip({
  icon,
  removeLabel,
  onRemove,
  className = "",
  children,
}: {
  icon?: ReactNode;
  /** Names the action and the thing, for example "Retirer le plan du jour". */
  removeLabel: string;
  onRemove: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`${s.attached} ${className}`}>
      {icon}
      <span className={s.attachedText}>{children}</span>
      <TooltipButton
        tooltip={removeLabel}
        aria-label={removeLabel}
        className={s.remove}
        onClick={onRemove}
      >
        <CloseIcon size={iconSize.xs} />
      </TooltipButton>
    </span>
  );
}

export function ChipRow({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={`${s.row} ${className}`}>
      {children}
    </div>
  );
}
