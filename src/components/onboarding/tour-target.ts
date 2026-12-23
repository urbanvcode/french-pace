// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { TOUR_MENU_EVENT } from "@/lib/onboarding";

export type Box = { left: number; top: number; width: number; height: number };

/** Opens or folds the menu for the tour: the grid as a whole, or the rail's group that holds the place. */
export const setTourMenuOpen = (open: boolean, place?: string) =>
  window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: { open, place } }));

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

const all = (selector: string) => Array.from(document.querySelectorAll(selector));
/** Laid out, even if it still has to be scrolled to: each menu is in the page, only one is displayed. */
const laidOut = (selector: string) => all(selector).find((element) => !element.closest("[inert]") && element.getClientRects().length > 0) ?? null;

/** The menu's place a stop is about: its address, or the skills together. */
const placeOf = (selector: string) => (selector === "[data-menu-skills]" ? "/listening" : selector.match(/^\[data-menu-row="([^"]+)"\]$/)?.[1]);

/** What a stop lights, in whichever menu and row the learner chose; a folded one is opened first. */
export function findTarget(selector?: string): Element | null {
  if (!selector) return null;
  const place = placeOf(selector);
  // The grid is one sheet: its places carry another name, so both menus can be in the page.
  const found = laidOut(place && selector !== "[data-menu-skills]" ? `${selector}, [data-menu-drop="${place}"]` : selector);
  if (found) return found;
  if (place) setTourMenuOpen(true, place);
  // One button instead of a row of marks: it stands for each of them.
  return selector.startsWith("[data-shelf-button") || selector === "[data-tutor-launcher]" ? laidOut('[data-shelf-button="hub"]') : null;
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
