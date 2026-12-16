// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The frost setting: 0 is the clearest glass, 1 the most frosted. Saved with the theme in
 * `frenchprep:appearance` for now; per-profile saving comes later. When nothing is saved,
 * --frost keeps its default from src/styles/materials.css.
 */
export const FROST_DEFAULT = 0.6;
const APPEARANCE_KEY = "frenchprep:appearance";

export function normalizeFrost(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

function readAppearance(): Record<string, unknown> {
  try {
    const parsed = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readFrost(): number {
  return normalizeFrost(readAppearance().frost) ?? FROST_DEFAULT;
}

/** Sets the live value on <html>; null falls back to the stylesheet default. */
export function applyFrost(frost: number | null) {
  const root = document.documentElement.style;
  if (frost === null) root.removeProperty("--frost");
  else root.setProperty("--frost", String(frost));
}

export function saveFrost(frost: number) {
  const value = normalizeFrost(frost) ?? FROST_DEFAULT;
  applyFrost(value);
  try {
    localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ ...readAppearance(), frost: value }),
    );
  } catch {
    // Private windows can refuse storage; the value still applies for this page.
  }
}

/**
 * « Verre et voile de couleur », for the whole app: glass panels over a wash of colour (the
 * default), or white cards on the plain page. It only sets an attribute; src/styles/materials.css
 * does the rest, so a screen needs no code for it and there is one layout whichever it is.
 */
export function readPageGlass(): boolean {
  return readAppearance().pageGlass !== false;
}

export function applyPageGlass(on: boolean) {
  document.documentElement.dataset.pageGlass = on ? "on" : "off";
}

export function savePageGlass(on: boolean) {
  applyPageGlass(on);
  try {
    localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ ...readAppearance(), pageGlass: on }),
    );
  } catch {
    // Private windows can refuse storage; the choice still applies for this page.
  }
}

/**
 * How soft the wash is, for the whole app: 1 is the wash as designed, the default and the top; 0 is
 * no colour at all, with the glass still there. Text only gains contrast as it goes down.
 */
export const WASH_STRENGTH_DEFAULT = 1;

export function normalizeWashStrength(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

export function readWashStrength(): number {
  return normalizeWashStrength(readAppearance().washStrength) ?? WASH_STRENGTH_DEFAULT;
}

/** Sets the live value on <html>; null falls back to the stylesheet default. */
export function applyWashStrength(strength: number | null) {
  const root = document.documentElement.style;
  if (strength === null) root.removeProperty("--wash-strength");
  else root.setProperty("--wash-strength", String(strength));
}

export function saveWashStrength(strength: number) {
  const value = normalizeWashStrength(strength) ?? WASH_STRENGTH_DEFAULT;
  applyWashStrength(value);
  try {
    localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ ...readAppearance(), washStrength: value }),
    );
  } catch {
    // Private windows can refuse storage; the value still applies for this page.
  }
}

/**
 * « Verre qui courbe le fond »: real liquid glass bends the page along its edges in a few small
 * places (the menu's circle, the row of marks, home's badges). Off, those pieces keep blur and the
 * bright rim, as every browser but Chromium already shows them. On by default.
 */
export function readLiquidBend(): boolean {
  return readAppearance().liquidBend !== false;
}

export function applyLiquidBend(on: boolean) {
  document.documentElement.dataset.liquidBend = on ? "on" : "off";
}

export function saveLiquidBend(on: boolean) {
  applyLiquidBend(on);
  try {
    localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ ...readAppearance(), liquidBend: on }),
    );
  } catch {
    // Private windows can refuse storage; the choice still applies for this page.
  }
}

/** Runs before the first paint, so neither white cards, a softer wash nor bending switched off ever flash the default. */
export const PAGE_GLASS_SCRIPT = `try{var a=JSON.parse(localStorage.getItem("${APPEARANCE_KEY}")||"{}"),r=document.documentElement;if(a.pageGlass===false)r.dataset.pageGlass="off";if(a.liquidBend===false)r.dataset.liquidBend="off";if(a.iconLook==="tinted")r.dataset.iconLook="tinted";if(typeof a.washStrength==="number"&&a.washStrength>=0&&a.washStrength<=1)r.style.setProperty("--wash-strength",String(a.washStrength))}catch(e){}`;
