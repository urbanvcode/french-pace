// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** WCAG contrast and colour-blind separation, measured on the same values the page paints. */
const toLinear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

const channels = (hex: string) => {
  const full =
    hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  return [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16));
};

const linear = (hex: string) => channels(hex).map((c) => toLinear(c / 255));

const luminance = (hex: string) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Same as color-mix(in srgb, colour share%, base). */
export function mix(colour: string, share: number, base: string) {
  const a = channels(colour);
  const b = channels(base);
  return `#${a
    .map((value, i) =>
      Math.round(value * share + b[i] * (1 - share))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

// Machado, Oliveira and Fernandes (2009), severity 1.
const vision = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

const oklab = ([r, g, b]: number[]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const seen = (hex: string, kind?: keyof typeof vision) => {
  const value = linear(hex);
  if (!kind) return oklab(value);
  return oklab(
    vision[kind].map((row) =>
      Math.max(
        0,
        Math.min(1, row[0] * value[0] + row[1] * value[1] + row[2] * value[2]),
      ),
    ),
  );
};

const distance = (a: number[], b: number[]) =>
  100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Closest two colours, as seen normally and as seen with red-green colour blindness. */
export function separation(colours: string[]) {
  let normal = Infinity;
  let colourBlind = Infinity;
  colours.forEach((a, i) =>
    colours.slice(i + 1).forEach((b) => {
      normal = Math.min(normal, distance(seen(a), seen(b)));
      colourBlind = Math.min(
        colourBlind,
        distance(seen(a, "protan"), seen(b, "protan")),
        distance(seen(a, "deutan"), seen(b, "deutan")),
      );
    }),
  );
  return { normal, colourBlind };
}
