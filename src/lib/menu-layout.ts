// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The menu's three ways (full, a grid from one circle, a slim rail), the row's style and the side of the
 * window's foot it sits on. The menu and the side show before the first paint through MENU_LAYOUT_SCRIPT.
 *
 * The menu's choice keeps the key the hidden menu always used, so a learner who had it hidden gets the
 * grid. A phone always has the grid and never writes it.
 */
const MENU_KEY = "frenchprep:sidebar-hidden";
const APPEARANCE_KEY = "frenchprep:appearance";
const CHANGED = "frenchprep:menu-layout";
/**
 * Under this width the full menu would leave the page too little, so it closes itself to the circle.
 * The learner's choice stays as it is and comes back when the window grows.
 */
export const MENU_NARROW = "(max-width: 1100px)";
export const MENU_PHONE = "(max-width: 780px)";

export const SHELF_SIDES = ["left", "center", "right"] as const;
export type ShelfSide = (typeof SHELF_SIDES)[number];

export const normalizeShelfSide = (value: unknown): ShelfSide =>
  SHELF_SIDES.includes(value as ShelfSide) ? (value as ShelfSide) : "left";

export const MENU_KINDS = ["full", "grid", "rail"] as const;
export type MenuKind = (typeof MENU_KINDS)[number];
const SAVED: Record<MenuKind, string> = { full: "false", grid: "true", rail: "rail" };

export function readMenuKind(): MenuKind {
  try {
    const saved = localStorage.getItem(MENU_KEY);
    return MENU_KINDS.find((kind) => SAVED[kind] === saved) ?? "full";
  } catch {
    return "full";
  }
}

export function saveMenuKind(kind: MenuKind) {
  try {
    localStorage.setItem(MENU_KEY, SAVED[kind]);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

/** The row at the foot: a capsule of marks, one button that unfolds them, or a bar in words. */
export const ROW_STYLES = ["capsule", "button", "bar"] as const;
export type RowStyle = (typeof ROW_STYLES)[number];

function readAppearance(): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}");
  } catch {
    return {};
  }
}

export const readShelfSide = () => normalizeShelfSide(readAppearance().shelfSide);

export const readRowStyle = (): RowStyle => {
  const saved = readAppearance().rowStyle;
  return ROW_STYLES.includes(saved as RowStyle) ? (saved as RowStyle) : "capsule";
};

export function saveRowStyle(rowStyle: RowStyle) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...readAppearance(), rowStyle }));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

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
export const MENU_LAYOUT_SCRIPT = `try{var r=document.documentElement,s="left";try{var a=JSON.parse(localStorage.getItem("${APPEARANCE_KEY}")||"{}");if(a.shelfSide==="center"||a.shelfSide==="right")s=a.shelfSide}catch(e){}r.dataset.shelfSide=s;var m=localStorage.getItem("${MENU_KEY}"),k=matchMedia("${MENU_PHONE}").matches||m==="true"?"grid":m==="rail"?"rail":matchMedia("${MENU_NARROW}").matches?"grid":"full";r.dataset.menu=k;r.dataset.sidebarHidden=String(k==="grid")}catch(e){}`;
