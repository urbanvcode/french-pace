"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { motionMs } from "@/lib/motion";

/**
 * When a list re-orders, its items glide from where they were to where they are now, rather than
 * jumping. Give each item an id, and change `order` when the list changes. Runs only then, so
 * nothing moves while idle; under reduced motion items simply are in their new place.
 */
export function useGlide(
  container: RefObject<HTMLElement | null>,
  selector: string,
  order: unknown,
) {
  const places = useRef(new Map<string, number>());
  const measured = useRef(false);
  useLayoutEffect(() => {
    const host = container.current;
    if (!host) return;
    const items = [...host.querySelectorAll<HTMLElement>(selector)];
    const next = new Map(items.map((item) => [item.id, item.getBoundingClientRect().top]));
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    if (measured.current && !reduced) {
      for (const item of items) {
        const before = places.current.get(item.id);
        const now = next.get(item.id);
        if (before === undefined || now === undefined || Math.abs(before - now) < 1) continue;
        item.animate(
          [{ transform: `translateY(${before - now}px)` }, { transform: "none" }],
          {
            duration: motionMs("--motion-emphasis"),
            easing: getComputedStyle(item).getPropertyValue("--motion-ease-out") || "ease-out",
          },
        );
      }
    }
    places.current = next;
    measured.current = true;
    // Only a change of order moves anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);
}

/**
 * When a layout opens or closes beside something (12.4: a tool's panel beside the reading card), the
 * things that moved sideways glide from where they were rather than jumping. Give the hook the
 * elements to follow and the state that moves them. Runs only when that state changes, so nothing
 * moves while idle; under reduced motion they simply are in their new place.
 */
export function useSideGlide(elements: RefObject<HTMLElement | null>[], state: unknown) {
  const places = useRef<(number | undefined)[]>([]);
  useLayoutEffect(() => {
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    elements.forEach((ref, index) => {
      const element = ref.current;
      if (!element) return;
      const now = element.getBoundingClientRect().left;
      const before = places.current[index];
      places.current[index] = now;
      if (reduced || before === undefined || Math.abs(before - now) < 1) return;
      element.animate([{ transform: `translateX(${before - now}px)` }, { transform: "none" }], {
        duration: motionMs("--motion-emphasis"),
        easing: getComputedStyle(element).getPropertyValue("--motion-ease") || "ease",
      });
    });
    // Only a change of state moves anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}
