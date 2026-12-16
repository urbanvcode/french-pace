// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, type ReactNode, type TextareaHTMLAttributes } from "react";
import s from "./TextArea.module.css";

/**
 * A labelled text area with an optional status line under it (« Notes enregistrées », an error and
 * its action). Tokens only, with its focus, disabled and dark states, so screens don't style their own.
 */
export default function TextArea({
  label,
  status,
  className = "",
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode;
  status?: ReactNode;
}) {
  const own = useId();
  const field = id || own;
  return (
    <div className={`${s.field} ${className}`}>
      <label className={s.label} htmlFor={field}>
        {label}
      </label>
      <textarea {...props} id={field} className={s.input} />
      {status && (
        <div className={s.status} aria-live="polite">
          {status}
        </div>
      )}
    </div>
  );
}
