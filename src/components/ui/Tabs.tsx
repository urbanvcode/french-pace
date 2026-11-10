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
  scrollLabels = ["Défiler vers la gauche", "Défiler vers la droite"],
  size = "default",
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
  /**
   * The bar's outer height, matching ControlButton's size of the same name, so a segmented bar and
   * the pills, round buttons and capsules beside it share one height (12.13c). "default" is as before.
   */
  size?: "default" | "comfortable" | "row";
}) {
  const bar = useRef<HTMLDivElement | null>(null);
  // The bar moves into a scroller when it overflows, so the effects follow the element itself.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const setBar = (node: HTMLDivElement | null) => {
    bar.current = node;
    setElement(node);
  };
  const enabled = items.filter((item) => !item.disabled);
  // When the options don't fit (12.10): the row scrolls, fades at a cut edge, shows two small
  // scroll buttons, and keeps the selected tab in view, so every option stays reachable.
  const [cut, setCut] = useState({ start: false, end: false });
  useEffect(() => {
    const el = element;
    if (!el) return;
    // Inside the scroller the bar is narrower than its room (the two buttons take some), so whether
    // the options fit is judged against the scroller: when the room grows again, as in a panel
    // that opens with a slide (12.4), the bar goes back to plain.
    const scroller = el.parentElement?.hasAttribute("data-tabs-scroller") ? el.parentElement : null;
    const measure = () => {
      const fits = el.scrollWidth <= (scroller ? scroller.clientWidth : el.clientWidth) + 1;
      const start = !fits && el.scrollLeft > 1;
      const end = !fits && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setCut((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (scroller) observer.observe(scroller);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [element, items.length]);
  useEffect(() => {
    const el = element;
    const tab = el?.querySelector<HTMLElement>(`[data-tab="${value}"]`);
    if (!el || !tab || el.scrollWidth <= el.clientWidth) return;
    const box = tab.getBoundingClientRect();
    const frame = el.getBoundingClientRect();
    if (box.left < frame.left) el.scrollLeft += box.left - frame.left - 8;
    else if (box.right > frame.right) el.scrollLeft += box.right - frame.right + 8;
  }, [value, element]);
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
      ref={setBar}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`${s.bar} ${s[variant]} ${size !== "default" ? s[size] : ""} ${fill ? s.fill : ""} ${overflowing ? "" : className}`}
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
  // Fits: the bar alone, exactly as before. Cut: the bar between two scroll buttons.
  if (!overflowing) return tablist;
  return (
    <div className={`${s.scroller} ${className}`} data-tabs-scroller>
      <ControlButton variant="icon" size={size} tooltip={scrollLabels[0]} disabled={!cut.start} tabIndex={-1} onClick={() => scrollBy(-1)}>
        <PreviousIcon size={iconSize.md} />
      </ControlButton>
      {tablist}
      <ControlButton variant="icon" size={size} tooltip={scrollLabels[1]} disabled={!cut.end} tabIndex={-1} onClick={() => scrollBy(1)}>
        <NextIcon size={iconSize.md} />
      </ControlButton>
    </div>
  );
}

