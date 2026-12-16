// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Two choices in Réglages, Apparence: the full or the compact menu, and which side of the window's foot
 * the row of marks sits on. Both show before the first paint through MENU_LAYOUT_SCRIPT.
 *
 * The menu's choice keeps the key the hidden menu always used, so a learner who had it hidden gets
 * compact. A phone has a drawer instead and never writes it.
 */
const MENU_KEY = "frenchprep:sidebar-hidden";
const APPEARANCE_KEY = "frenchprep:appearance";
const CHANGED = "frenchprep:menu-layout";
/**
 * Under this width the full menu would leave the page too little, so it closes itself to the circle.
 * The learner's choice stays as it is and comes back when the window grows.
 */
export const MENU_NARROW = "(max-width: 1100px)";

export const SHELF_SIDES = ["left", "center", "right"] as const;
export type ShelfSide = (typeof SHELF_SIDES)[number];

export const normalizeShelfSide = (value: unknown): ShelfSide =>
  SHELF_SIDES.includes(value as ShelfSide) ? (value as ShelfSide) : "left";

export function readMenuCompact(): boolean {
  try {
    return localStorage.getItem(MENU_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveMenuCompact(compact: boolean) {
  try {
    localStorage.setItem(MENU_KEY, String(compact));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function readAppearance(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}");
  } catch {
    return {};
  }
}

export const readShelfSide = () => normalizeShelfSide(readAppearance().shelfSide);

export function applyShelfSide(side: ShelfSide) {
  document.documentElement.dataset.shelfSide = side;
}

export function saveShelfSide(side: ShelfSide) {
  applyShelfSide(side);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...readAppearance(), shelfSide: side }));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** Both choices, from this tab and from others. */
export function subscribeMenuLayout(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Runs before the first paint, so neither choice flashes the other way on loading a page. */
export const MENU_LAYOUT_SCRIPT = `try{var r=document.documentElement,s="left";try{var a=JSON.parse(localStorage.getItem("${APPEARANCE_KEY}")||"{}");if(a.shelfSide==="center"||a.shelfSide==="right")s=a.shelfSide}catch(e){}r.dataset.shelfSide=s;r.dataset.sidebarHidden=String(matchMedia("${MENU_NARROW}").matches||localStorage.getItem("${MENU_KEY}")==="true")}catch(e){}`;
