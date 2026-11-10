"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import s from "./Tabs.module.css";

export type TabItem<T extends string> = {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  /** A quiet count after the label, such as how many items the tab holds. */
  count?: number;
  /** A fuller name than the visible label, when the label is a short form of it. */
  ariaLabel?: string;
};

/**
 * One tab bar (replaces the 12 hand-made role="tab" bars). Arrow keys, Home and End move between
 * tabs, and only the selected tab sits in the Tab order. Give each panel the id
 * `${idPrefix}-panel-${id}` and role="tabpanel" to link them.
 */
export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  idPrefix,
  variant = "segmented",
  fill = false,
  className = "",
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  idPrefix?: string;
  variant?: "segmented" | "underline";
  /** Share the whole width, for a bar heading a narrow panel. Otherwise it hugs its options. */
  fill?: boolean;
  className?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const enabled = items.filter((item) => !item.disabled);

  function onKeyDown(event: KeyboardEvent) {
    const at = enabled.findIndex((item) => item.id === value);
    const last = enabled.length - 1;
    const next = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at <= 0 ? last : at - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(enabled[next].id);
    bar.current
      ?.querySelector<HTMLButtonElement>(`[data-tab="${enabled[next].id}"]`)
      ?.focus();
  }

  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`${s.bar} ${s[variant]} ${fill ? s.fill : ""} ${className}`}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          data-tab={item.id}
          id={idPrefix ? `${idPrefix}-tab-${item.id}` : undefined}
          aria-controls={idPrefix ? `${idPrefix}-panel-${item.id}` : undefined}
          aria-selected={item.id === value}
          aria-label={item.ariaLabel}
          disabled={item.disabled}
          tabIndex={item.id === value ? 0 : -1}
          onClick={() => onChange(item.id)}
          className={s.tab}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.count !== undefined && <span className={s.count}>{item.count}</span>}
        </button>
      ))}
    </div>
  );
}
