// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { InputHTMLAttributes, Ref } from "react";
import { SearchIcon, iconSize } from "./icons";
import s from "./SearchField.module.css";

/**
 * The one search field (12.13): a rounded field that owns its whole surface, input included, so no
 * page or legacy rule can paint a box inside it. Its name comes from `label`.
 */
export default function SearchField({
  label,
  className = "",
  children,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; ref?: Ref<HTMLInputElement> }) {
  return (
    <label className={`${s.field} ${className}`}>
      <SearchIcon size={iconSize.md} aria-hidden="true" />
      <input {...props} type="search" aria-label={label} className={s.input} />
      {children}
    </label>
  );
}
