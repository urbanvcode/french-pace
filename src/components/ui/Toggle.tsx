"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import s from "./Toggle.module.css";

/**
 * One switch look (replaces PreferenceToggle and about 15 class-based toggles). The whole label
 * and surface is clickable. Built on a real checkbox, so it works with forms and assistive tech.
 */
export default function Toggle({
  label,
  hint,
  layout = "inline",
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role"> & {
  label: ReactNode;
  hint?: ReactNode;
  /** "row": a settings row, its text first and the switch at the end, across the whole width. */
  layout?: "inline" | "row";
}) {
  return (
    <label className={`${s.toggle} ${layout === "row" ? s.row : ""} ${className}`}>
      <input {...props} type="checkbox" role="switch" className={s.input} />
      <span className={s.track} aria-hidden="true" />
      <span className={s.text}>
        <span className={s.label}>{label}</span>
        {hint && <span className={s.hint}>{hint}</span>}
      </span>
    </label>
  );
}
