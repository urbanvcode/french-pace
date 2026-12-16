// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Displacement map for the liquid-glass lens. Red moves pixels sideways, green up and down, and
 * mid-grey moves nothing, so the centre stays clear and only a band along the edge bends.
 *
 * Each pixel near the edge samples from further inside the shape, as a thick rounded rim does.
 * That also keeps every sample inside the element, so the bent band never shows an empty edge.
 */
export type LensShape = {
  width: number;
  height: number;
  radius: number;
  /** How far in from the edge the bending reaches, in pixels. */
  band: number;
};

/** Normalised depth inside the band: 1 on the edge, 0 at the band's inner limit. */
const profile = (t: number) => t * t * t;

/** RGBA pixels, row by row. Pure, so it can be tested without a canvas. */
export function lensPixels({ width, height, radius, band }: LensShape) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.min(radius, w / 2, h / 2);
  // A band reaching the middle would meet its opposite side and tear the centre line.
  const reach = Math.max(1, Math.min(band, Math.min(w, h) * 0.45));
  const pixels = new Uint8ClampedArray(w * h * 4);
  const halfX = w / 2 - r;
  const halfY = h / 2 - r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - halfX;
      const qy = Math.abs(py) - halfY;
      const outX = Math.max(qx, 0);
      const outY = Math.max(qy, 0);
      const outside = Math.hypot(outX, outY);
      // Distance in from the edge of the rounded rectangle.
      const depth = r - outside - Math.min(Math.max(qx, qy), 0);
      let nx = 0;
      let ny = 0;
      if (depth < reach && depth > -1) {
        if (outside > 0) {
          nx = (outX / outside) * Math.sign(px);
          ny = (outY / outside) * Math.sign(py);
        } else if (qx > qy) {
          nx = Math.sign(px);
        } else {
          ny = Math.sign(py);
        }
        const amount = profile(Math.min(1, 1 - Math.max(0, depth) / reach));
        nx *= amount;
        ny *= amount;
      }
      const at = (y * w + x) * 4;
      // Pointing inward: the pixel shows what lies towards the centre.
      pixels[at] = Math.round(127.5 - nx * 127.5);
      pixels[at + 1] = Math.round(127.5 - ny * 127.5);
      pixels[at + 2] = 128;
      pixels[at + 3] = 255;
    }
  }
  return { pixels, width: w, height: h };
}

const cache = new Map<string, string>();

/** PNG data URL of the map, cached by shape. Browser only. */
export function lensMapUrl(shape: LensShape) {
  const key = `${Math.round(shape.width)}x${Math.round(shape.height)}r${shape.radius}b${shape.band}`;
  const known = cache.get(key);
  if (known) return known;
  const { pixels, width, height } = lensPixels(shape);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  const url = canvas.toDataURL("image/png");
  if (cache.size > 40) cache.clear();
  cache.set(key, url);
  return url;
}

/**
 * Only Chromium really runs an SVG filter inside backdrop-filter. Safari and Firefox accept the
 * syntax and then draw nothing useful, so CSS.supports can't tell them apart.
 */
export function refractionSupported() {
  const data = (
    navigator as Navigator & {
      userAgentData?: { brands?: { brand: string }[] };
    }
  ).userAgentData;
  return !!data?.brands?.some((item) => item.brand === "Chromium");
}

type Box = { left: number; top: number; right: number; bottom: number };

/** Whether two boxes share any area. Touching edges don't count. */
export function boxesOverlap(a: Box, b: Box) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** The widest gap between sample points: anything this tall or wide, such as one line of small text, is hit. */
export const SAMPLE_STEP = 8;

/** Sample points over a box: a grid from edge to edge, never more than SAMPLE_STEP apart. */
export function samplePoints(box: Box, step = SAMPLE_STEP) {
  const points: [number, number][] = [];
  const inset = 1;
  const width = box.right - box.left - 2 * inset;
  const height = box.bottom - box.top - 2 * inset;
  const columns = Math.max(2, Math.ceil(width / step) + 1);
  const rows = Math.max(2, Math.ceil(height / step) + 1);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      points.push([box.left + inset + (width * column) / (columns - 1), box.top + inset + (height * row) / (rows - 1)]);
    }
  }
  return points;
}

/**
 * Whether any reading text lies behind a floating piece: a non-empty text node of something under
 * it, not the piece itself, its ancestors' own words or another floating piece, whose lines touch
 * the piece's box. Bending stops while this is true (the user's rule, 2026-11-05).
 */
export function readingTextUnder(node: Element) {
  const box = node.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  const seen = new Set<Element>();
  const range = document.createRange();
  for (const [x, y] of samplePoints(box)) {
    for (const under of document.elementsFromPoint(x, y)) {
      if (seen.has(under)) continue;
      seen.add(under);
      if (node.contains(under) || under.contains(node)) continue;
      if (under.closest("[data-floating-piece], .material-lens-defs")) continue;
      for (const child of under.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) continue;
        range.selectNodeContents(child);
        for (const line of range.getClientRects()) {
          if (boxesOverlap(line, box)) return true;
        }
      }
    }
  }
  return false;
}
