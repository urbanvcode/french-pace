// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Where a popup goes so that what floats above it doesn't sit on its own buttons (FloatingLayer).
 * No DOM here, so the choice can be tested by itself.
 */
export type Box = { left: number; top: number; right: number; bottom: number };
export type Clear = { top: number; right: number; bottom: number; left: number };
export type Size = { width: number; height: number };

export const NO_CLEAR: Clear = { top: 0, right: 0, bottom: 0, left: 0 };

/** Gap kept between the piece and the popup. */
const GAP = 8;
/** A popup may get shorter and scroll down to this, but no further while another side would do. */
const MIN_HEIGHT = 240;

export const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * The room to keep free so that a popup, centred in what's left of the view, clears `piece`. It
 * takes whichever side costs the least and still leaves the popup room. A popup with no room
 * anywhere takes the side that leaves the most height, and scrolls.
 */
export function clearFor(view: Size, popup: Size, piece: Box, now: Clear): Clear {
  const options: Clear[] = [
    { ...now, bottom: Math.max(now.bottom, view.height - piece.top + GAP) },
    { ...now, top: Math.max(now.top, piece.bottom + GAP) },
    { ...now, left: Math.max(now.left, piece.right + GAP) },
    { ...now, right: Math.max(now.right, view.width - piece.left + GAP) },
  ];
  const width = (clear: Clear) => view.width - clear.left - clear.right;
  const height = (clear: Clear) => view.height - clear.top - clear.bottom;
  const cost = (clear: Clear) =>
    clear.top + clear.right + clear.bottom + clear.left - now.top - now.right - now.bottom - now.left;
  const fits = options.filter(
    (clear) => width(clear) >= popup.width && height(clear) >= Math.min(popup.height, MIN_HEIGHT),
  );
  // A way that keeps the popup at its own height beats one that cuts it short: a popup with its
  // buttons below the fold is worse than one moved to the side.
  const whole = fits.filter((clear) => height(clear) >= popup.height);
  const pool = whole.length ? whole : fits;
  if (pool.length) return pool.reduce((best, clear) => (cost(clear) < cost(best) ? clear : best));
  // Only up or down: going sideways is what didn't fit, and it would leave all the height unused.
  return options.slice(0, 2).reduce((best, clear) => (height(clear) > height(best) ? clear : best));
}
