// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLayoutEffect, useRef } from "react";
import s from "./SelectionGlide.module.css";

/**
 * The selected item's outline, drawn once for a whole group and gliding from the old choice to the
 * new one (12.13c: the Planifier's week tiles and month cells). Put it inside the group's element,
 * which must be positioned; it outlines the child matching `selector`. It moves only when `watch`
 * changes or the group is resized, so nothing runs while idle, and under reduced motion it simply
 * is in its new place. Without script the selected item draws its own outline (see `.fallback`).
 */
export default function SelectionGlide({
  selector = '[aria-pressed="true"]',
  watch,
}: {
  selector?: string;
  /** What decides the selection, so the outline moves when it changes. */
  watch: unknown;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const marker = ref.current;
    const host = marker?.parentElement;
    if (!marker || !host) return;
    const place = () => {
      const target = host.querySelector<HTMLElement>(selector);
      if (!target) {
        marker.dataset.shown = "";
        return;
      }
      const frame = host.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      marker.style.setProperty("--glide-x", `${box.left - frame.left}px`);
      marker.style.setProperty("--glide-y", `${box.top - frame.top}px`);
      marker.style.setProperty("--glide-w", `${box.width}px`);
      marker.style.setProperty("--glide-h", `${box.height}px`);
      marker.dataset.shown = "true";
    };
    place();
    host.dataset.glide = "true";
    // The first place is set without motion; later changes glide.
    const frame = requestAnimationFrame(() => (marker.dataset.ready = "true"));
    const observer = new ResizeObserver(() => {
      marker.dataset.ready = "";
      place();
      requestAnimationFrame(() => (marker.dataset.ready = "true"));
    });
    observer.observe(host);
    // Items arriving with an animation end where they belong: place the outline there too.
    const settle = (event: AnimationEvent) => {
      if (event.target === marker) return;
      marker.dataset.ready = "";
      place();
      requestAnimationFrame(() => (marker.dataset.ready = "true"));
    };
    host.addEventListener("animationend", settle);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("animationend", settle);
    };
  }, [selector, watch]);
  return <span ref={ref} className={s.glide} data-part="selection-glide" aria-hidden="true" />;
}

/** For the group's selected item when script hasn't run: its own outline, hidden once the glide is there. */
export const selectionFallback = s.fallback;
