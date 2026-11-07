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

/** Runs before the first paint, so a learner who chose white cards never sees the wash flash by. */
export const PAGE_GLASS_SCRIPT = `try{if(JSON.parse(localStorage.getItem("${APPEARANCE_KEY}")||"{}").pageGlass===false)document.documentElement.dataset.pageGlass="off"}catch(e){}`;
