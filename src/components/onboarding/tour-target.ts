// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { TOUR_MENU_EVENT } from "@/lib/onboarding";

export type Box = { left: number; top: number; width: number; height: number };

/** Opens or folds the compact menu (the circle in the corner) for the tour. */
export const setCompactMenuOpen = (open: boolean) =>
  window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: { open } }));

/** On screen and not hidden away (an inert or folded menu counts as hidden). */
export function shown(element: Element | null): element is Element {
  if (!element || element.closest("[inert]")) return false;
  const r = element.getBoundingClientRect();
  return (
    r.width > 2 &&
    r.height > 2 &&
    r.left >= 0 &&
    r.top >= 0 &&
    r.right <= window.innerWidth &&
    r.bottom <= window.innerHeight
  );
}

/** The first match that is on screen: a page can hold the same mark twice (full menu, phone drawer). */
const firstShown = (selector: string) =>
  Array.from(document.querySelectorAll(selector)).find(shown) ?? null;

/** The same place in the compact menu, when the full one isn't showing. */
function compactTwin(selector: string): string | null {
  if (selector === ".menu-logo") return "[data-menu-circle]";
  if (selector === "[data-menu-group]") return '[data-menu-drop="/listening"]';
  const row = selector.match(/^\[data-menu-row="([^"]+)"\]$/);
  return row ? `[data-menu-drop="${row[1]}"]` : null;
}

/** What a stop lights: its own target, else its twin in the compact menu, which it opens. */
export function findTarget(selector?: string): Element | null {
  if (!selector) return null;
  const own = firstShown(selector);
  if (own) return own;
  const twin = compactTwin(selector);
  // Not a menu place (the footer's Réglages): the stop scrolls it into view.
  if (!twin)
    return (
      Array.from(document.querySelectorAll(selector)).find(
        (e) => !e.closest("[inert]"),
      ) ?? null
    );
  if (!firstShown("[data-menu-circle]")) return null;
  if (twin !== "[data-menu-circle]") setCompactMenuOpen(true);
  return firstShown(twin) ?? document.querySelector(twin);
}

/** The air between the thing and its light. */
const PAD = 6;
/** The lit window around the target, in viewport pixels; null when it isn't on screen. */
export function litBox(target: Element | null): Box | null {
  if (!target) return null;
  const r = target.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return {
    left: r.left - PAD,
    top: r.top - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}
