// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Two decimals: what is drawn on the server and in the browser is the same text. */
const r = (value: number) => Math.round(value * 100) / 100;

/** Half the width of a tongue of fire at a height from 0 (its foot) to 1 (its tip): round below, drawn out above. */
const profile = (h: number) => (h < 0.3 ? Math.sqrt(1 - ((0.3 - h) / 0.3) ** 2) : (1 - ((h - 0.3) / 0.7) ** 1.55) ** 1.35);

export type Tongue = { x: number; y: number; width: number; height: number; seed: number; lick: number };

/**
 * A tongue of fire at a moment. Waves climb it from foot to tip and grow as they rise, which is what
 * makes fire look like fire; the foot barely moves, so a face can sit on it.
 */
export function tonguePath({ x, y, width, height, seed, lick }: Tongue, t: number) {
  const tall = height * (1 + lick * 0.09 * Math.sin(t * 2.3 + seed) + lick * 0.05 * Math.sin(t * 5.1 + seed * 2));
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  const steps = 16;
  for (let step = 0; step <= steps; step++) {
    const h = step / steps;
    const sway = lick * width * h ** 1.7 * (0.34 * Math.sin(h * 4.6 - t * 4.2 + seed) + 0.17 * Math.sin(h * 9 - t * 7.4 + seed * 1.7));
    const breath = 1 + lick * 0.13 * h * Math.sin(h * 7 - t * 6.1 + seed * 2.3);
    const half = width * profile(h) * breath;
    left.push([x + sway - half, y - h * tall]);
    right.push([x + sway + half, y - h * tall]);
  }
  const points = [...left, ...right.reverse()];
  // Smooth through the middle of each pair of points.
  let path = "";
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    const middle = `${r((point[0] + next[0]) / 2)} ${r((point[1] + next[1]) / 2)}`;
    path += index ? `Q${r(point[0])} ${r(point[1])} ${middle}` : `M${middle}`;
  });
  return `${path}Q${r(points[0][0])} ${r(points[0][1])} ${r((points[0][0] + points[1][0]) / 2)} ${r((points[0][1] + points[1][1]) / 2)}Z`;
}

/** The whole fire, from the back to its heart. The first three burn in the outer colour. */
export const TONGUES: (Tongue & { part: "outer" | "middle" | "core" })[] = [
  { part: "outer", x: 34, y: 122, width: 21, height: 78, seed: 1.2, lick: 1.15 },
  { part: "outer", x: 87, y: 122, width: 21, height: 88, seed: 4.1, lick: 1.15 },
  { part: "outer", x: 60, y: 136, width: 46, height: 132, seed: 0, lick: 0.8 },
  { part: "middle", x: 61, y: 135, width: 37, height: 102, seed: 2.2, lick: 0.85 },
  { part: "core", x: 60, y: 134, width: 31, height: 72, seed: 5.3, lick: 0.55 },
];

/** Little flames that leave the tip, and sparks: where each is in its life, from 0 to 1. */
export const life = (t: number, index: number, speed: number) => (t * speed + index * 0.37) % 1;
