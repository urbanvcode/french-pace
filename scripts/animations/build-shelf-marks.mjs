// U.9, direction A « Verre »: the bell, the envelope and the person, in the glass of Perles, Goutte
// and Bulle. Each takes one bead's colours from Perles, and each holds one bead of its own, which is
// what moves: the bell's clapper, the envelope's seal, the person's head.
//
// Nothing loops. Frame 0 is the rest, and every gesture comes back to it. The frame ranges are in
// src/app/design/shelf-buttons/marks.tsx (`glass`), so change them together.
// Run: node scripts/animations/build-shelf-marks.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  composition, eased, ellipse, gradientStroke, group, layer, path as shapePath, radial, stroke,
} from './lottie-kit.mjs';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/animations');
const SKY = '--aura-sky', INDIGO = '--aura-indigo', VIOLET = '--aura-violet';
const ROSE = '--aura-rose', PEACH = '--aura-peach', GLOW = '--aura-glow';
const RIM = { alphas: [[0, 72], [0.5, 8], [1, 48]] };
const size = s => [s, s, 100];

/** A closed outline from [x, y, inX, inY, outX, outY], with handles relative to each point. */
const outline = (points, closed = true) => ({
  c: closed,
  v: points.map(p => [p[0], p[1]]),
  i: points.map(p => [p[2] ?? 0, p[3] ?? 0]),
  o: points.map(p => [p[4] ?? 0, p[5] ?? 0]),
});

/** A box from its half width and half height, with round corners. */
const roundedBox = (w, h, r) => {
  const k = r * 0.55;
  return outline([
    [-w + r, -h, -k, 0],
    [w - r, -h, 0, 0, k, 0],
    [w, -h + r, 0, -k],
    [w, h - r, 0, 0, 0, k],
    [w - r, h, k, 0],
    [-w + r, h, 0, 0, -k, 0],
    [-w, h - r, 0, k],
    [-w, -h + r, 0, 0, 0, -k],
  ]);
};

/** A group of shapes moved away from the layer's centre, to swing around that centre. */
const moved = (x, y, ...items) => ({
  ty: 'gr',
  it: [...items, {
    ty: 'tr', p: { a: 0, k: [x, y] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 },
  }],
});

/** Coloured glass in any outline: a bright rim over a soft gradient, as on Bulle. */
const glass = (shape, tokens, reach, centre = [-reach * 0.25, -reach * 0.3]) => [
  group(shapePath({ a: 0, k: shape }),
    gradientStroke([GLOW, GLOW], 1.4, [-reach * 0.7, -reach * 0.7], [reach * 0.7, reach * 0.7], RIM)),
  group(shapePath({ a: 0, k: shape }), radial(tokens, reach * 1.25, { centre })),
];

const shine = (shape, opacity = 70, width = 4.5) => group(shapePath({ a: 0, k: shape }), stroke(GLOW, width, opacity));

const bead = (r, tokens) => [
  group(ellipse(r * 2 - 0.5), gradientStroke([GLOW, GLOW], 1, [-r * 0.7, -r * 0.7], [r * 0.7, r * 0.7], RIM)),
  group(ellipse(r * 2), radial(tokens, r * 1.3, { centre: [-r * 0.3, -r * 0.34] })),
];

/** One ring leaving the mark, for when something new arrives. */
const ripple = (F, token, start, from, to, peak = 50) => layer(F, {
  scale: eased([[0, size(from)], [start, size(from)], [start + 22, size(to)], [F, size(to)]]),
  opacity: eased([[0, 0], [start, 0], [start + 4, peak], [start + 22, 0], [F, 0]]),
}, group(ellipse(70), stroke(token, 1.6)));

/* ---------------------------------------------- The bell ---------------------------------------- */

// Rest 0. Hover: 0 to 25. Something new: 25 to 63.
const BELL = { F: 66, pivot: [60, 18, 0] };
const bellSwing = (scale, lag = 0) => eased([
  [0, 0], [lag + 4, -13 * scale], [lag + 10, 10 * scale], [lag + 16, -5 * scale], [lag + 21, 2 * scale], [25, 0],
  [25 + lag + 5, -19 * scale], [25 + lag + 12, 15 * scale], [25 + lag + 19, -9 * scale], [25 + lag + 26, 4 * scale], [59, 0], [BELL.F, 0],
]);

function cloche() {
  // Drawn from the pivot at the top: a soft dome and a short flare, wider and rounder than a stock bell.
  const body = outline([
    [0, 0, -13, 0, 13, 0],
    [23, 26, 0, -15, 0, 8],
    [25, 44, -1, -8, 1, 7],
    [34, 58, -5, -5, 4, 4],
    [30, 66, 4, 0],
    [-30, 66, 0, 0, -4, 0],
    [-34, 58, -4, 4, 5, -5],
    [-25, 44, -1, 7, 1, -8],
    [-23, 26, 0, 8, 0, -15],
  ]);
  const gleam = outline([[-13, 28, 0, 0, 0, -8], [-3, 12, -6, 2]], false);
  return composition('Cloche', BELL.F, [
    layer(BELL.F, { position: { a: 0, k: BELL.pivot }, rotation: bellSwing(1) },
      shine(gleam),
      ...glass(body, [PEACH, ROSE, VIOLET], 44, [-8, 12])),
    layer(BELL.F, { position: { a: 0, k: BELL.pivot }, rotation: bellSwing(1.35, 2) },
      moved(0, 75, ...bead(8.5, [PEACH, ROSE]))),
    ripple(BELL.F, ROSE, 27, 84, 150),
    ripple(BELL.F, VIOLET, 35, 84, 128, 36),
  ]);
}

/* -------------------------------------------- The envelope -------------------------------------- */

// Rest 0. Hover: 0 to 25, opening and closing. Open: 0 to 9, resting on 9. Closing: 9 to 25.
// Something new: 25 to 63, the seal swelling while a ring leaves.
const MAIL = { F: 66 };
const flapScale = eased([
  [0, [100, 100, 100]], [9, [100, -100, 100]], [14, [100, -100, 100]], [25, [100, 100, 100]], [MAIL.F, [100, 100, 100]],
]);
const sealMotion = eased([
  [0, [60, 66, 0]], [9, [60, 28, 0]], [14, [60, 28, 0]], [25, [60, 66, 0]],
  [33, [60, 58, 0]], [45, [60, 66, 0]], [MAIL.F, [60, 66, 0]],
]);
const sealScale = eased([
  [0, size(100)], [9, size(112)], [14, size(112)], [25, size(100)],
  [33, size(135)], [45, size(100)], [MAIL.F, size(100)],
]);

function enveloppe() {
  const body = roundedBox(40, 28, 13);
  const flap = outline([[-34, 0, 0, 0, 0, 0], [0, 26, 0, 0, 0, 0], [34, 0, 0, 0, 0, 0]], false);
  const flapFill = outline([[-38, -2], [0, 28], [38, -2]]);
  return composition('Enveloppe', MAIL.F, [
    layer(MAIL.F, { position: sealMotion, scale: sealScale }, ...bead(8.5, [PEACH, ROSE])),
    layer(MAIL.F, { position: { a: 0, k: [60, 40, 0] }, scale: flapScale },
      group(shapePath({ a: 0, k: flap }), stroke(GLOW, 4.2, 92)),
      group(shapePath({ a: 0, k: flapFill }), radial([SKY, INDIGO], 60, { centre: [-10, 0] }))),
    // The fold stays where it is, and its copy lifts: open, that's a roof over a fold.
    layer(MAIL.F, { position: { a: 0, k: [60, 40, 0] } }, group(shapePath({ a: 0, k: flap }), stroke(GLOW, 4.2, 92))),
    layer(MAIL.F, { position: { a: 0, k: [60, 60, 0] } }, ...glass(body, [SKY, INDIGO, VIOLET], 46)),
    ripple(MAIL.F, SKY, 27, 96, 158),
  ]);
}

/* --------------------------------------------- The person --------------------------------------- */

// Rest 0. Hover and opening: 0 to 25. The head, its bead, lifts and comes back. Nothing arrives here.
const USER = { F: 26 };
function profil() {
  const shoulders = outline([
    [0, 0, -19, 0, 19, 0],
    [33, 30, 0, -17, 0, 6],
    [26, 38, 5, 0],
    [-26, 38, 0, 0, -5, 0],
    [-33, 30, 0, 6, 0, -17],
  ]);
  const gleam = outline([[-19, 22, 0, 0, 2, -6], [-8, 11, -6, 1]], false);
  return composition('Profil', USER.F, [
    layer(USER.F, {
      position: eased([[0, [60, 37, 0]], [9, [60, 31, 0]], [25, [60, 37, 0]]]),
      scale: eased([[0, size(100)], [9, size(108)], [25, size(100)]]),
    }, ...bead(18.5, [ROSE, VIOLET])),
    layer(USER.F, {
      position: { a: 0, k: [60, 64, 0] },
      scale: eased([[0, size(100)], [10, size(104)], [25, size(100)]]),
    }, shine(gleam, 60, 3.8), ...glass(shoulders, [VIOLET, ROSE, PEACH], 42, [-8, 6])),
  ]);
}

const files = { 'shelf-cloche': cloche(), 'shelf-enveloppe': enveloppe(), 'shelf-profil': profil() };
for (const [name, data] of Object.entries(files)) {
  const file = path.join(out, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(`${name}.json  ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}
