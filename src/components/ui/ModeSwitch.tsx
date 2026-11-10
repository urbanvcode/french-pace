"use client";

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { SkillId } from "@/lib/skill-appearance";
import SurfaceButton from "./SurfaceButton";
import { iconSize } from "./icons";
import s from "./ModeSwitch.module.css";

export type ModeItem<T extends string> = {
  id: T;
  label: string;
  /** One quiet line of live meaning, such as « 2 aujourd’hui · 69 à rattraper ». */
  meta?: ReactNode;
  /** A name from icons.ts or skill-icons.ts. */
  icon: LucideIcon;
  /** The mark's colour when chosen: a competence, or a flag colour for a mode that is none. */
  tone?: SkillId | "flag-1" | "flag-3";
};

/**
 * A page's choice between two or three top-level modes (12.15): larger glass segments on the wash,
 * each with its mark, its name and a line of meaning. The chosen one is raised on a thumb that
 * glides to it; the others stay quiet. Keyboard as tabs (arrows, Home, End); the whole segment is
 * the target. For choices inside a panel, use Tabs.
 */
export default function ModeSwitch<T extends string>({
  items,
  value,
  onChange,
  label,
  compact = false,
  className = "",
}: {
  items: ModeItem<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  /** Name and mark only, the meaning moved to each segment's name (a smaller take). */
  compact?: boolean;
  className?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const id = useId();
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
  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`${s.switch} ${compact ? s.compact : ""} material-frost ${className}`}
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
            aria-describedby={item.meta && !compact ? `${id}-${item.id}` : undefined}
            tabIndex={chosen ? 0 : -1}
            className={s.segment}
            onClick={() => onChange(item.id)}
          >
            <span className={s.mark} data-tone={item.tone || "flag-1"} aria-hidden="true">
              <Icon size={compact ? iconSize.md : iconSize.lg} />
            </span>
            <span className={s.text}>
              <span className={s.name}>{item.label}</span>
              {item.meta && !compact && (
                <span id={`${id}-${item.id}`} className={s.meta}>
                  {item.meta}
                </span>
              )}
            </span>
          </SurfaceButton>
        );
      })}
    </div>
  );
}
