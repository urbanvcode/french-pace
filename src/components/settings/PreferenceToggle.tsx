"use client";
import type { ReactNode } from "react";
import s from "./LearningControls.module.css";

export default function PreferenceToggle({
  title,
  description,
  icon,
  checked,
  onChange,
  disabled,
  en = false,
  pressed = false,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  en?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={s.toggle}
      role={pressed ? undefined : "switch"}
      aria-label={title}
      aria-checked={pressed ? undefined : checked}
      aria-pressed={pressed ? checked : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      {icon && (
        <span className={s.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      <span className={s.copy}>
        <b>{title}</b>
        {description && <small>{description}</small>}
      </span>
      <span className={s.state} aria-hidden="true">
        <span>
          {checked ? (en ? "On" : "Activé") : en ? "Off" : "Désactivé"}
        </span>
        <i className={s.switch} />
      </span>
    </button>
  );
}
