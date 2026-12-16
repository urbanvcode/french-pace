// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Paints a Lottie file from design tokens when it loads, so the JSON holds no real colours.
//
// In the JSON, a colour names its token instead:
//   fill or stroke      nm: "--aura-rose"
//   gradient            nm: "--aura-rose|--aura-violet"   one token per colour stop, in order
//
// Stop positions and transparency stay as authored. Anything without a token name is left alone.

type Json = Record<string, unknown>;
export type ReadToken = (name: string) => string;

/** Token values are hex in tokens.css. Returns channels from 0 to 1. */
export function hexToChannels(value: string): [number, number, number] {
  let hex = value.trim().replace(/^#/, "");
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  if (!/^[\da-f]{6}$/i.test(hex))
    throw new Error(`Lottie palette token is not a hex colour: "${value}"`);
  const channel = (start: number) =>
    Math.round((parseInt(hex.slice(start, start + 2), 16) / 255) * 1000) / 1000;
  return [channel(0), channel(2), channel(4)];
}

function paintShape(shape: Json, read: ReadToken) {
  const name = typeof shape.nm === "string" ? shape.nm : "";
  if (!name.startsWith("--")) return;
  if (shape.ty === "fl" || shape.ty === "st") {
    (shape.c as Json).k = [...hexToChannels(read(name)), 1];
  } else if (shape.ty === "gf" || shape.ty === "gs") {
    const stops = (shape.g as { k: { k: number[] } }).k.k;
    name.split("|").forEach((token, index) => {
      const [r, g, b] = hexToChannels(read(token));
      stops[index * 4 + 1] = r;
      stops[index * 4 + 2] = g;
      stops[index * 4 + 3] = b;
    });
  }
}

function paintShapes(shapes: Json[], read: ReadToken) {
  for (const shape of shapes) {
    paintShape(shape, read);
    if (Array.isArray(shape.it)) paintShapes(shape.it as Json[], read);
  }
}

function paintLayers(layers: Json[], read: ReadToken) {
  for (const layer of layers) {
    if (Array.isArray(layer.shapes)) paintShapes(layer.shapes as Json[], read);
  }
}

/** Returns a painted copy. The original can be painted again when the theme changes. */
export function applyLottiePalette<T>(data: T, read: ReadToken): T {
  const copy = JSON.parse(JSON.stringify(data)) as Json;
  paintLayers((copy.layers as Json[]) ?? [], read);
  for (const asset of (copy.assets as Json[]) ?? []) {
    if (Array.isArray(asset.layers)) paintLayers(asset.layers as Json[], read);
  }
  return copy as T;
}

/** Reads tokens from the live page, following the current theme and accent. */
export function readPageToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name);
}
