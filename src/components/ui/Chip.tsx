"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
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
