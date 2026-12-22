// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import ControlButton from "./ControlButton";
import CapsuleDoor, { type Door } from "./CapsuleDoor";
import { NextIcon, PreviousIcon, iconSize } from "./icons";
import { useTooltip } from "./Tooltip";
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
  /**
   * Icon-only tab (12.5): the label is kept for screen readers, hidden from view, and shown as the
   * shared tooltip on hover and focus. Give it an icon that says what the tab is.
   */
  tooltip?: string;
  /** A small dot by the icon: something is kept here, such as a saved version (12.5). */
  marked?: boolean;
  /** A thin divider before this tab, between two kinds of choice in one bar (times, then lists). */
  dividerBefore?: boolean;
  /** Draw the count as a small round badge, for a count that asks for attention (« À rattraper 3 »). */
  countBadge?: boolean;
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
  door,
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
  /**
   * A way to a sister screen at the capsule's end (segmented only): the bar becomes a capsule that
   * holds the tablist, a divider and the door, so the door sits in the same material, outside the tabs.
   */
  door?: Door;
}) {
  const bar = useRef<HTMLDivElement | null>(null);
  // The bar moves into a scroller when it overflows, so the effects follow the element itself.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  // Stable, or React would let go of the bar and take it back on every render.
  const setBar = useCallback((node: HTMLDivElement | null) => {
    bar.current = node;
    setElement(node);
  }, []);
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
      // It goes back to plain only with some room to spare: beside a neighbour whose width moves with
      // it, an exact fit would flip between the two forever.
      const fits = scroller ? el.scrollWidth <= scroller.clientWidth - 24 : el.scrollWidth <= el.clientWidth + 1;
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
      className={`${s.bar} ${s[variant]} ${size !== "default" ? s[size] : ""} ${fill ? s.fill : ""} ${door ? s.inDoor : overflowing ? "" : className}`}
      data-cut-start={cut.start || undefined}
      data-cut-end={cut.end || undefined}
    >
      {items.map((item) => (
        <TabButton
          key={item.id}
          item={item}
          selected={item.id === value}
          idPrefix={idPrefix}
          onSelect={() => onChange(item.id)}
        />
      ))}
    </div>
  );
  const capsule = (inner: ReactNode) => (
    <div className={`${s.doorBar} ${s[variant]} ${size !== "default" ? s[size] : ""} ${className}`} data-part="tabs-capsule">
      {inner}
      <CapsuleDoor {...door!} />
    </div>
  );
  // Fits: the bar alone, exactly as before. Cut: the bar between two scroll buttons.
  if (!overflowing) return door ? capsule(tablist) : tablist;
  const scroller = (
    <div className={`${s.scroller} ${door ? "" : className}`} data-tabs-scroller>
      <ControlButton variant="icon" size={size} tooltip={scrollLabels[0]} disabled={!cut.start} tabIndex={-1} onClick={() => scrollBy(-1)}>
        <PreviousIcon size={iconSize.md} />
      </ControlButton>
      {tablist}
      <ControlButton variant="icon" size={size} tooltip={scrollLabels[1]} disabled={!cut.end} tabIndex={-1} onClick={() => scrollBy(1)}>
        <NextIcon size={iconSize.md} />
      </ControlButton>
    </div>
  );
  return door ? capsule(scroller) : scroller;
}


function TabButton<T extends string>({
  item,
  selected,
  idPrefix,
  onSelect,
}: {
  item: TabItem<T>;
  selected: boolean;
  idPrefix?: string;
  onSelect: () => void;
}) {
  const { trigger, describedBy, handlers, node } = useTooltip(item.tooltip ?? "");
  const tip = Boolean(item.tooltip);
  return (
    <>
      {item.dividerBefore && <span className={s.divider} aria-hidden="true" />}
      <button
        ref={(element) => {
          trigger.current = element;
        }}
        type="button"
        role="tab"
        data-tab={item.id}
        id={idPrefix ? `${idPrefix}-tab-${item.id}` : undefined}
        aria-controls={idPrefix && selected ? `${idPrefix}-panel-${item.id}` : undefined}
        aria-selected={selected}
        aria-label={item.ariaLabel}
        aria-describedby={tip ? describedBy : undefined}
        disabled={item.disabled}
        tabIndex={selected ? 0 : -1}
        {...(tip ? handlers : {})}
        onClick={() => {
          if (tip) handlers.onClick();
          onSelect();
        }}
        className={`${s.tab} ${tip ? s.iconOnly : ""}`}
      >
        {item.icon}
        <span className={tip ? s.hiddenLabel : undefined}>{item.label}</span>
        {item.count !== undefined && <span className={`${s.count} ${item.countBadge ? s.countBadge : ""}`}>{item.count}</span>}
        {item.marked && <span className={s.mark} aria-hidden="true" />}
      </button>
      {tip && node}
    </>
  );
}
