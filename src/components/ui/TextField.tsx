"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import s from "./TextField.module.css";

/**
 * A labelled one-line text field (12.15), the pill-shaped sibling of TextArea, with an optional hint
 * under it. Tokens only, with its focus, disabled and dark states, so screens don't style their own.
 * For a search, use SearchField.
 */
export default function TextField({
  label,
  hint,
  className = "",
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  hint?: ReactNode;
  type?: "text" | "email" | "url";
}) {
  const own = useId();
  const field = id || own;
  return (
    <div className={`${s.field} ${className}`}>
      <label className={s.label} htmlFor={field}>
        {label}
      </label>
      <input type="text" {...props} id={field} className={s.input} />
      {hint && <span className={s.hint}>{hint}</span>}
    </div>
  );
}
