// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Original animations for FrenchPrep's other moments, in the same glass family as Fusion. Loops are
// seamless. One-shots (right answer, results, ready) finish well before frame 60, which holds as
// their still for reduced motion. Run: node scripts/animations/build-moments.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  circleMask, composition, eased, ellipse, fill, gradientStroke, group, layer,
  path as shapePath, precomp, radial, sampled, smoothPath, stroke, trim,
} from './lottie-kit.mjs';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/animations');
const TAU = Math.PI * 2;
const SKY = '--aura-sky', INDIGO = '--aura-indigo', VIOLET = '--aura-violet';
const ROSE = '--aura-rose', PEACH = '--aura-peach', GLOW = '--aura-glow';
const CORRECT = '--state-correct', CORRECT_SOFT = '--state-correct-soft';
const RIM = { alphas: [[0, 72], [0.5, 8], [1, 48]] };

const number = list => list.map((l, index) => ({ ind: index + 1, ...l }));
const size = s => [s, s, 100];

/** A thin moon of light under a round edge (degrees, 270 is the top). */
function crescent(radius, fromDeg = 234, toDeg = 306, thickness = radius * 0.17) {
  const STEPS = 6, pts = [];
  const angle = u => ((fromDeg + (toDeg - fromDeg) * u) * Math.PI) / 180;
  for (let i = 0; i <= STEPS; i++) pts.push([radius * Math.cos(angle(i / STEPS)), radius * Math.sin(angle(i / STEPS))]);
  for (let i = STEPS - 1; i >= 1; i--) {
    const r = radius - thickness * Math.sin((Math.PI * i) / STEPS);
    pts.push([r * Math.cos(angle(i / STEPS)), r * Math.sin(angle(i / STEPS))]);
  }
  return smoothPath(pts, { sharp: [0, STEPS] });
}

const shine = (r, opacity = 72) => group(shapePath({ a: 0, k: crescent(r * 0.86) }), fill(GLOW, opacity));
const rim = r => group(ellipse(r * 2 - 0.6),
  gradientStroke([GLOW, GLOW], Math.max(0.7, r * 0.035), [-r * 0.7, -r * 0.7], [r * 0.7, r * 0.7], RIM));

/** A small sphere of coloured glass, all in one layer. */
const bead = (F, r, tokens, motion = {}) => layer(F, motion,
  shine(r), rim(r),
  group(ellipse(r * 2), radial(tokens, r * 1.3, { centre: [-r * 0.3, -r * 0.34] })));

const softGlow = (F, tokens, r, motion = {}, opacity = 34) => layer(F, motion,
  group(ellipse(r * 2), radial(tokens, r, { opacity, alphas: [[0, 100], [0.55, 70], [1, 0]] })));

/** A four-point star: tips on the axes, sides drawn in towards the centre. */
function star(tip) {
  const turn = ([x, y], q) => [[x, y], [-y, x], [-x, -y], [y, -x]][q];
  const side = [-tip * 0.78, tip * 0.08];
  return {
    c: true,
    v: [0, 1, 2, 3].map(q => turn([tip, 0], q)),
    o: [0, 1, 2, 3].map(q => turn(side, q)),
    i: [0, 1, 2, 3].map(q => turn([side[0], -side[1]], q)),
  };
}

// Speech is uneven: a few rhythms added together, which still loops because each is a whole number.
const speech = t => clamp(0.5 + 0.26 * Math.sin(TAU * 3 * t) + 0.16 * Math.sin(TAU * 7 * t + 1) + 0.1 * Math.sin(TAU * 11 * t + 2));
function clamp(x) { return Math.max(0, Math.min(1, x)); }

/** Queue, Perles: three beads waiting in line, a quiet swell passing along them. */
function perles() {
  const F = 108;
  const lift = (i, t) => {
    const phase = (t - i / 3 + 1) % 1;
    return phase < 0.5 ? Math.sin(Math.PI * phase * 2) ** 2 : 0;
  };
  // The logo's three dots: the flag's first colour, its second, its third.
  const colours = [[SKY, INDIGO], [VIOLET, VIOLET], [PEACH, ROSE]];
  return composition('Perles', F, [0, 1, 2].map(i => bead(F, 15, colours[i], {
    position: sampled(t => [24 + 36 * i, 60 - 6 * lift(i, t), 0], F, 18),
    scale: sampled(t => size(80 + 32 * lift(i, t)), F, 18),
  })));
}

const orbInks = (F, tokens, base) => {
  const ink = (token, r, ax, ay, phase) => layer(F, {
    position: sampled(t => [60 + ax * Math.cos(TAU * t + phase), 60 + ay * Math.sin(TAU * t + phase * 1.7), 0], F, 8),
  }, group(ellipse(r * 2), radial([token, token], r, { alphas: [[0, 100], [0.5, 62], [1, 0]] })));
  return [
    ink(tokens[0], 22, 14, 12, 0.6),
    ink(tokens[1], 26, 15, 14, 2.8),
    ink(tokens[2], 24, 14, 15, 4.6),
    layer(F, {}, group(ellipse(120), fill(base))),
  ];
};

/** One ring travelling from one size to another, fading at both ends. Repeats `cycles` times. */
const ring = (F, token, from, to, peak, cycles, offset) => {
  const at = t => ((t * cycles + offset) % 1);
  return layer(F, {
    scale: sampled(t => size(from + (to - from) * at(t)), F, cycles * 12),
    opacity: sampled(t => [peak * Math.sin(Math.PI * at(t)) ** 2], F, cycles * 12),
  }, group(ellipse(60), stroke(token, 1)));
};

function voiceOrb(name, F, { inks, base, pulse, rings }) {
  const R = 30;
  const motion = { scale: sampled(t => size(pulse(t)), F, Math.round(F / 5)) };
  return composition(name, F, [
    layer(F, motion, shine(R), rim(R)),
    { ...precomp(F, 'inks', { mask: circleMask(R) }), ks: precomp(F, 'inks', { scale: motion.scale }).ks },
    ...rings,
    softGlow(F, [inks[1], base], 44, motion, 30),
  ], [{ id: 'inks', layers: number(orbInks(F, inks, base)) }]);
}

/** Voice, Onde (speaking): the orb swells with an uneven speech rhythm, sending rings outward. */
const ondeParle = () => {
  const F = 180;
  return voiceOrb('Onde parle', F, {
    inks: [PEACH, ROSE, SKY], base: VIOLET,
    pulse: t => 92 + 18 * speech(t),
    rings: [0, 1 / 3, 2 / 3].map(o => ring(F, ROSE, 98, 190, 34, 3, o)),
  });
};

/** Voice, Onde (listening): cooler and stiller, rings drawn gently inward. */
const ondeEcoute = () => {
  const F = 240;
  return voiceOrb('Onde ecoute', F, {
    inks: [SKY, INDIGO, VIOLET], base: INDIGO,
    pulse: t => 96 + 4 * Math.sin(TAU * 2 * t),
    rings: [0, 0.5].map(o => ring(F, SKY, 186, 102, 30, 2, o)),
  });
};

const TICK = { c: false, v: [[-15, 1], [-4, 12], [16, -11]], i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]] };
const drawTick = (F, token, width, from, to, motion = {}) => layer(F, motion,
  group(shapePath({ a: 0, k: TICK }), trim(0, eased([[0, 0], [from, 0], [to, 100], [F, 100]])), stroke(token, width)));
const rippleOnce = (F, token, start, to, peak = 46, width = 1.4) => layer(F, {
  scale: eased([[0, size(70)], [start, size(70)], [start + 24, size(to)], [F, size(to)]]),
  opacity: eased([[0, 0], [start, 0], [start + 4, peak], [start + 24, 0], [F, 0]]),
}, group(ellipse(70), stroke(token, width)));
const pop = (start, peak = 108) => eased([[0, size(0)], [start, size(0)], [start + 12, size(peak)], [start + 19, size(97)], [start + 26, size(100)], [66, size(100)]]);

/** Right answer, Eclosion: a soft green drop blooms, a ripple leaves, a tick draws itself. */
const eclosion = () => {
  const F = 66;
  return composition('Eclosion', F, [
    drawTick(F, CORRECT, 6.5, 12, 28),
    layer(F, { scale: pop(0) }, shine(34, 60), rim(34), group(ellipse(68), fill(CORRECT_SOFT))),
    rippleOnce(F, CORRECT, 8, 150),
  ]);
};

/** Results, Eclat: a bead appears and a few smaller ones burst outward, then fade. */
const eclat = () => {
  const F = 66;
  const colours = [[SKY, INDIGO], [PEACH, ROSE], [VIOLET, ROSE], [SKY, VIOLET], [ROSE, PEACH], [INDIGO, VIOLET]];
  const sparks = colours.map((tokens, i) => {
    const a = (i / 6) * TAU - 1.2, far = i % 2 ? 44 : 50;
    return bead(F, i % 2 ? 4.5 : 6, tokens, {
      position: eased([[0, [60, 60, 0]], [6, [60, 60, 0]], [32, [60 + far * Math.cos(a), 60 + far * Math.sin(a), 0]], [F, [60 + far * Math.cos(a), 60 + far * Math.sin(a), 0]]]),
      opacity: eased([[0, 0], [6, 0], [10, 100], [30, 100], [50, 0], [F, 0]]),
    });
  });
  return composition('Eclat', F, [
    bead(F, 26, [PEACH, VIOLET], { scale: pop(0, 112) }),
    ...sparks,
    softGlow(F, [ROSE, INDIGO], 56, { scale: pop(0, 104) }),
  ]);
};

/** Ready, Goutte: a bead grows from nothing, sends out a ripple and settles with a glint. */
const goutteReady = () => {
  const F = 66;
  return composition('Goutte prete', F, [
    layer(F, { scale: eased([[0, size(0)], [20, size(0)], [30, size(112)], [36, size(100)], [F, size(100)]]) },
      group(shapePath({ a: 0, k: star(11) }), fill(GLOW, 94))),
    bead(F, 26, [PEACH, VIOLET], { scale: pop(2, 110) }),
    rippleOnce(F, VIOLET, 6, 142, 54),
    rippleOnce(F, ROSE, 13, 118, 40),
  ]);
};

const files = {
  'queue-perles': perles(),
  'speaking-onde': ondeParle(),
  'listening-onde': ondeEcoute(),
  'correct-eclosion': eclosion(),
  'results-eclat': eclat(),
  'ready-goutte': goutteReady(),
};
for (const [name, data] of Object.entries(files)) {
  const file = path.join(out, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(`${name}.json  ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}
