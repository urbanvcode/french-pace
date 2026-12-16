// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Bulle, the tutor's mark, in the same glass family as Perles, Goutte and Onde: a speech bubble with
// three small beads. It plays once and comes back exactly to where it began, so it can rest at any
// time: a soft swell, and the beads rise one after another, like someone about to speak. Frame 60
// on is the still. Nothing here loops: LottieMark plays it only when asked to.
// Run: node scripts/animations/build-bulle.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { composition, eased, ellipse, fill, gradientStroke, group, layer, path as shapePath, radial, smoothPath } from './lottie-kit.mjs';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/animations');
const SKY = '--aura-sky', INDIGO = '--aura-indigo', VIOLET = '--aura-violet';
const ROSE = '--aura-rose', GLOW = '--aura-glow';
const F = 72;
const size = s => [s, s, 100];
const number = list => list.map((l, index) => ({ ind: index + 1, ...l }));

/** A round bubble with a short tail, low on the left. */
function bubble(r) {
  const STEPS = 14;
  const from = 150, to = 480; // degrees, leaving the gap the tail grows from
  const points = [];
  for (let i = 0; i <= STEPS; i++) {
    const a = ((from + ((to - from) * i) / STEPS) * Math.PI) / 180;
    points.push([r * Math.cos(a), r * 0.92 * Math.sin(a)]);
  }
  points.push([-r * 0.86, r * 1.14]);
  return smoothPath(points, { sharp: [STEPS + 1] });
}

const R = 38;
const CENTRE = [60, 55, 0];

/** Each bead rises and falls once, a little after the one before it. */
const beadMotion = (x, start) => ({
  position: eased([[0, [60 + x, 55, 0]], [start, [60 + x, 55, 0]], [start + 9, [60 + x, 49, 0]], [start + 20, [60 + x, 55, 0]], [F, [60 + x, 55, 0]]]),
  scale: eased([[0, size(100)], [start, size(100)], [start + 9, size(122)], [start + 20, size(100)], [F, size(100)]]),
});

const bead = (x, start) => layer(F, beadMotion(x, start), group(ellipse(12), fill(GLOW, 96)));

const swell = eased([[0, size(100)], [8, size(100)], [24, size(105)], [48, size(100)], [F, size(100)]]);

const bulle = () => composition('Bulle', F, number([
  bead(-15, 10),
  bead(0, 18),
  bead(15, 26),
  layer(F, { position: { a: 0, k: CENTRE }, scale: swell },
    group(shapePath({ a: 0, k: bubble(R) }),
      gradientStroke([GLOW, GLOW], 1.2, [-R * 0.7, -R * 0.7], [R * 0.7, R * 0.7], { alphas: [[0, 72], [0.5, 8], [1, 48]] })),
    group(shapePath({ a: 0, k: bubble(R) }), radial([SKY, INDIGO, VIOLET, ROSE], R * 1.7, { centre: [-R * 0.35, -R * 0.4] }))),
]));

const file = path.join(out, 'tutor-bulle.json');
fs.writeFileSync(file, JSON.stringify(bulle()));
console.log(`tutor-bulle.json  ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
