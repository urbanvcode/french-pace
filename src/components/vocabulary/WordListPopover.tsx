// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** Keep the existing list editor and its handlers in a top-layer surface. */
export default function WordListPopover({
  anchor,
  children,
  word,
}: {
  anchor: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  word: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const surface = ref.current;
    if (!surface) return;
    surface.showPopover();
    const position = () => {
      const trigger = anchor.current?.querySelector(".lexical-list-trigger");
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect(),
        bounds = surface.getBoundingClientRect();
      surface.style.left = `${Math.max(12, Math.min(rect.right - bounds.width, innerWidth - bounds.width - 12))}px`;
      surface.style.top = `${Math.max(12, Math.min(rect.bottom + 8, innerHeight - bounds.height - 12))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(surface);
    const scroll = (event: Event) => {
      if (!surface.contains(event.target as Node)) position();
    };
    window.addEventListener("resize", position);
    document.addEventListener("scroll", scroll, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", scroll, true);
      if (surface.matches(":popover-open")) surface.hidePopover();
    };
  }, [anchor]);
  return (
    <div
      ref={ref}
      popover="manual"
      className="lexical-list-menu word-list-floating material-popover"
      id="lexical-word-list-picker"
      role="dialog"
      aria-label={`Listes pour ${word}`}
    >
      {children}
    </div>
  );
}
