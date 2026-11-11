/**
 * How round icon buttons look, app-wide (icons pass, the user's choice on 2026-11-11): "ring", the
 * default, a thin tinted ring with the circle on hover; or "tinted", the soft circle always there, as
 * in the compact menu. Saved with the theme in `frenchprep:appearance`; PAGE_GLASS_SCRIPT sets it on
 * <html> before the first paint. ControlButton.module.css does the rest.
 */
export const ICON_LOOKS = ["ring", "tinted"] as const;
export type IconLook = (typeof ICON_LOOKS)[number];
const APPEARANCE_KEY = "frenchprep:appearance";

export const normalizeIconLook = (value: unknown): IconLook => (value === "tinted" ? "tinted" : "ring");

function readAppearance(): Record<string, unknown> {
  try {
    const parsed = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export const readIconLook = () => normalizeIconLook(readAppearance().iconLook);

export function applyIconLook(look: IconLook) {
  const root = document.documentElement;
  if (look === "tinted") root.dataset.iconLook = "tinted";
  else delete root.dataset.iconLook;
}

export function saveIconLook(look: IconLook) {
  applyIconLook(look);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...readAppearance(), iconLook: look }));
  } catch {
    // Private windows can refuse storage; the choice still applies for this page.
  }
}
