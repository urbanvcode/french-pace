"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import ControlButton from "./ControlButton";
import { NextIcon, PreviousIcon, iconSize } from "./icons";
import s from "./Tabs.module.css";

export type TabItem<T extends string> = {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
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
  scrollLabels = ["Défiler vers la gauche", "Défiler vers la droite"],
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
  /** The two scroll buttons' names, shown only when the options don't fit. */
  scrollLabels?: [string, string];
}) {
  const bar = useRef<HTMLDivElement>(null);
  const enabled = items.filter((item) => !item.disabled);
  // When the options don't fit (12.10): the row scrolls, fades at a cut edge, shows two small
  // scroll buttons, and keeps the selected tab in view, so every option stays reachable.
  const [cut, setCut] = useState({ start: false, end: false });
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setCut((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [items.length]);
  useEffect(() => {
    const el = bar.current;
    const tab = el?.querySelector<HTMLElement>(`[data-tab="${value}"]`);
    if (!el || !tab || el.scrollWidth <= el.clientWidth) return;
    const left = tab.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft) el.scrollLeft = left - 8;
    else if (left + tab.offsetWidth > el.scrollLeft + el.clientWidth)
      el.scrollLeft = left + tab.offsetWidth - el.clientWidth + 8;
  }, [value]);
  const scrollBy = (direction: 1 | -1) =>
    bar.current?.scrollBy({ left: direction * bar.current.clientWidth * 0.7, behavior: "smooth" });
  const overflowing = cut.start || cut.end;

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

  const tablist = (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`${s.bar} ${s[variant]} ${fill ? s.fill : ""} ${overflowing ? "" : className}`}
      data-cut-start={cut.start || undefined}
      data-cut-end={cut.end || undefined}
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
          disabled={item.disabled}
          tabIndex={item.id === value ? 0 : -1}
          onClick={() => onChange(item.id)}
          className={s.tab}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
  // The wrapper is always there (display: contents when it fits), so the bar is never remounted.
  return (
    <div className={overflowing ? `${s.scroller} ${className}` : s.plain}>
      {overflowing && (
        <ControlButton variant="icon" size="row" tooltip={scrollLabels[0]} disabled={!cut.start} tabIndex={-1} onClick={() => scrollBy(-1)}>
          <PreviousIcon size={iconSize.md} />
        </ControlButton>
      )}
      {tablist}
      {overflowing && (
        <ControlButton variant="icon" size="row" tooltip={scrollLabels[1]} disabled={!cut.end} tabIndex={-1} onClick={() => scrollBy(1)}>
          <NextIcon size={iconSize.md} />
        </ControlButton>
      )}
    </div>
  );
}

