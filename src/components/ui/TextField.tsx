// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import s from "./TextField.module.css";

/**
 * A one-line field (12.10): its label above, the field drawing its own surface and border, the
 * input transparent inside it, and an optional control at its end (a reveal button).
 */
export default function TextField({
  label,
  hint,
  end,
  bare = false,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
  end?: ReactNode;
  /** Inside a capsule that draws the surface (12.8, the conversation's message bar): no box of its own. */
  bare?: boolean;
}) {
  return (
    <label className={`${s.field} ${bare ? s.bare : ""} ${className}`}>
      <span className={s.label}>{label}</span>
      <span className={s.box}>
        <input {...props} className={s.input} />
        {end}
      </span>
      {hint && <span className={s.hint}>{hint}</span>}
    </label>
  );
}
