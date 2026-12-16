// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { SkillId } from "@/lib/skill-appearance";
import SurfaceButton from "./SurfaceButton";
import CapsuleDoor, { type Door } from "./CapsuleDoor";
import { iconSize } from "./icons";
import s from "./ModeSwitch.module.css";

export type ModeItem<T extends string> = {
  id: T;
  label: string;
  /** One quiet line of live meaning, such as « 2 aujourd’hui · 69 à rattraper » (shown with `detail`). */
  meta?: ReactNode;
  /** A small count after the name, like a tab's, with what it counts for assistive tech. */
  count?: number;
  countLabel?: string;
  /** A name from icons.ts or skill-icons.ts. */
  icon: LucideIcon;
  /** The mark's colour when chosen: a competence, or a flag colour for a mode that is none. */
  tone?: SkillId | "flag-1" | "flag-3";
};

/**
 * A page's choice between two or three top-level modes (12.15): glass segments on the wash, each
 * with its mark, its name and an optional count; `detail` makes them larger, with a line of meaning
 * each. The chosen one is raised on a thumb that glides to it; the others stay quiet. Keyboard as
 * tabs (arrows, Home, End); the whole segment is the target. For choices inside a panel, use Tabs.
 */
export default function ModeSwitch<T extends string>({
  items,
  value,
  onChange,
  label,
  detail = false,
  className = "",
  door,
}: {
  items: ModeItem<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  /** Larger segments with each item's line of meaning. Off: name, mark and count (the user's pick). */
  detail?: boolean;
  className?: string;
  /** Ways to sister screens at the capsule's end, after one divider, outside the tablist. */
  door?: Door | Door[];
}) {
  const bar = useRef<HTMLDivElement>(null);
  const id = useId();
  const compact = !detail;
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const at = Math.max(0, items.findIndex((item) => item.id === value));
  useLayoutEffect(() => {
    const host = bar.current;
    if (!host) return;
    const place = () => {
      const tab = host.querySelectorAll<HTMLElement>("[role=tab]")[at];
      if (tab) setThumb({ x: tab.offsetLeft, w: tab.offsetWidth });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(host);
    return () => watch.disconnect();
  }, [at, items.length]);
  function onKeyDown(event: KeyboardEvent) {
    const last = items.length - 1;
    const next = ({ ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at <= 0 ? last : at - 1, Home: 0, End: last } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(items[next].id);
    bar.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  }
  const tablist = (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={door ? s.modes : `${s.switch} ${compact ? s.compact : ""} material-frost ${className}`}
      style={{ "--modes": items.length } as CSSProperties}
    >
      {thumb && (
        <span
          className={s.thumb}
          aria-hidden="true"
          style={{ "--thumb-x": `${thumb.x}px`, "--thumb-w": `${thumb.w}px` } as CSSProperties}
        />
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const chosen = item.id === value;
        return (
          <SurfaceButton
            key={item.id}
            role="tab"
            data-mode={item.id}
            aria-selected={chosen}
            aria-label={item.label}
            aria-describedby={(item.meta && detail) || item.countLabel ? `${id}-${item.id}` : undefined}
            tabIndex={chosen ? 0 : -1}
            className={s.segment}
            onClick={() => onChange(item.id)}
          >
            <span className={s.mark} data-tone={item.tone || "flag-1"} aria-hidden="true">
              <Icon size={compact ? iconSize.md : iconSize.lg} />
            </span>
            <span className={s.text}>
              <span className={s.name}>
                {item.label}
                {item.count !== undefined && (
                  <span className={s.count} aria-hidden="true">
                    {item.count}
                  </span>
                )}
              </span>
              {item.meta && detail ? (
                <span id={`${id}-${item.id}`} className={s.meta}>
                  {item.meta}
                </span>
              ) : (
                item.countLabel && (
                  <span id={`${id}-${item.id}`} className={s.hidden}>
                    {item.countLabel}
                  </span>
                )
              )}
            </span>
          </SurfaceButton>
        );
      })}
    </div>
  );
  if (!door) return tablist;
  // With a door: the capsule's material holds the tablist, a divider and the door, in one piece.
  return (
    <div className={`${s.switch} ${s.withDoor} ${compact ? s.compact : ""} material-frost ${className}`} data-part="mode-switch">
      {tablist}
      {(Array.isArray(door) ? door : [door]).map((item, index) => (
        <CapsuleDoor key={item.label} {...item} divider={index === 0} />
      ))}
    </div>
  );
}
