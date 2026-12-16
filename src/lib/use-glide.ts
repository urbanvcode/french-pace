// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { motionMs } from "@/lib/motion";

/**
 * When a list re-orders, its items glide from where they were to where they are now, rather than
 * jumping. Give each item an id, and change `order` when the list changes. Runs only then, so
 * nothing moves while idle; under reduced motion items simply are in their new place. Returns a
 * function that measures the items again, for a caller about to change the list after a scroll or
 * a row opening (a removed row, before it goes).
 */
export function useGlide(
  container: RefObject<HTMLElement | null>,
  selector: string,
  order: unknown,
) {
  const places = useRef(new Map<string, number>());
  const measured = useRef(false);
  const remember = () => {
    const host = container.current;
    if (!host) return;
    places.current = new Map(
      [...host.querySelectorAll<HTMLElement>(selector)].map((item) => [item.id, item.getBoundingClientRect().top]),
    );
  };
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
  return remember;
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

/**
 * When a layout changes around something that stays (the tutor's writing box, centred in an empty
 * chat, settling at the foot once the first message is sent), it glides from where it was to where
 * it is now, in both directions, rather than jumping. Runs only when `state` changes; under reduced
 * motion it simply is in its new place.
 */
export function usePlaceGlide(elements: RefObject<HTMLElement | null>[], state: unknown) {
  const places = useRef<({ left: number; top: number } | undefined)[]>([]);
  useLayoutEffect(() => {
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    elements.forEach((ref, index) => {
      const element = ref.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      const before = places.current[index];
      places.current[index] = { left: box.left, top: box.top };
      if (reduced || !before) return;
      const dx = before.left - box.left;
      const dy = before.top - box.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: motionMs("--motion-emphasis"),
        easing: getComputedStyle(element).getPropertyValue("--motion-ease-out") || "ease-out",
      });
    });
    // Only a change of state moves anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

/**
 * Rows that are removed leave rather than vanish (a dismissed notification, a generation taken off
 * the list): they slide a little to the side and fade, once, then `remove` takes them away; with
 * useGlide on the list, the rows below glide up into the gap. Under reduced motion the shift is
 * zero and the exit short, so only a brief fade is left. If `remove` fails (it returns false or
 * throws), the rows come back.
 */
export async function leaveThen(
  elements: (Element | null | undefined)[],
  remove: () => unknown,
) {
  const items = elements.filter((item): item is HTMLElement => item instanceof HTMLElement);
  const root = getComputedStyle(document.documentElement);
  const shift = parseFloat(root.getPropertyValue("--motion-shift")) || 0;
  const animations = items.map((item) =>
    item.animate(
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: `translateX(${shift * 3}px)` },
      ],
      {
        duration: motionMs("--motion-exit"),
        easing: root.getPropertyValue("--motion-ease-in") || "ease-in",
        fill: "forwards",
      },
    ),
  );
  await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
  let removed = true;
  try {
    removed = (await remove()) !== false;
  } catch {
    removed = false;
  }
  if (!removed) animations.forEach((animation) => animation.cancel());
}
