// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Fusion, FrenchPrep's "AI generating" animation. The surface is calculated, not drawn: drops
// add up in a field, and the outline is where that field crosses a threshold. That is what gives
// real necks and pinch-offs. Frame 60 is a composed still for reduced motion.
// Run: node scripts/animations/build-fusion.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  composition, ellipse, fill, group, layer, linearFill, path as shapePath, pathMask, precomp,
  radial, sampled, sampledPath, smoothPath,
} from './lottie-kit.mjs';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/animations');
const TAU = Math.PI * 2;
const SKY = '--aura-sky', INDIGO = '--aura-indigo', VIOLET = '--aura-violet';
const ROSE = '--aura-rose', PEACH = '--aura-peach', GLOW = '--aura-glow', DEPTH = '--aura-depth';
const SOFT = [[0, 100], [0.5, 62], [1, 0]];

// A drop's influence ends at 1.6 times its radius, so separated drops are clean and round.
const REACH = 1.6;
const influence = ratio => { const q = 1 - (ratio / REACH) ** 2; return q > 0 ? q * q : 0; };
const SURFACE = influence(1); // the field value exactly on a lone drop's edge
const INNER = influence(0.92); // a slightly smaller surface: the band between them is the glass

const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = x => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;

const field = (x, y, drops) => drops.reduce((sum, d) => {
  const dx = x - d.x, dy = y - d.y;
  const stretch = d.wobble ? 1 + d.wobble(Math.atan2(dy, dx)) : 1;
  return sum + influence(Math.hypot(dx, dy) / (d.r * stretch));
}, 0);

/** Walks out from a point until it leaves the liquid. */
function reachAt(x, y, angle, drops, level, cap) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const inside = r => field(x + cos * r, y + sin * r, drops) >= level;
  let r = 0;
  while (r < cap && inside(r)) r += 0.5;
  if (r >= cap && inside(cap)) return cap;
  // Close in on the exact edge, so neighbouring points sit on one clean curve.
  let low = Math.max(0, r - 0.5), high = Math.min(r, cap);
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2;
    if (inside(mid)) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

const neckWidth = (a, b, level) => {
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  if (field(x, y, [a, b]) < level) return 0;
  return reachAt(x, y, Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2, [a, b], level, 40);
};
const merged = (a, b, level) => smooth((neckWidth(a, b, level) / a.r - 0.3) / 0.4);

/** One drop's outline as canvas points. Outlines of a merged group overlap, and masks unite them. */
function outline(dropsAt, index, verts, level) {
  return t => {
    const drops = dropsAt(t), d = drops[index];
    const partner = drops[index === 0 ? 1 : 0];
    const cap = Math.max(d.r * 1.4, Math.hypot(d.x - partner.x, d.y - partner.y));
    const facing = Math.atan2(partner.y - d.y, partner.x - d.x);
    const one = merged(d, partner, level);
    const x = lerp(d.x, (d.x + partner.x) / 2, one), y = lerp(d.y, (d.y + partner.y) / 2, one);
    // Slightly more points towards the partner, and at the two ends of a long merged shape.
    const density = (1 - one) * 0.144;
    const angles = Array.from({ length: verts }, (_, i) => {
      const step = (i / verts) * TAU;
      return facing + step - density * Math.sin(step) - 0.16 * Math.sin(2 * step);
    });
    const reaches = angles.map(a => reachAt(x, y, a, drops, level, lerp(cap, 70, one)));
    // An outline never jumps along a ray into the neck; the neck shape covers that area.
    const limited = reaches.map((r, i) => Math.min(r, lerp(1.14, 3, one) * Math.min(reaches[(i + 1) % verts], reaches[(i + verts - 1) % verts])));
    const points = angles.map((a, i) => [x + limited[i] * Math.cos(a), y + limited[i] * Math.sin(a)]);
    // Where a point is truly on the surface, the surface itself says which way the curve runs.
    const directions = points.map(([px, py], i) => {
      if (Math.abs(limited[i] - reaches[i]) > 1e-6 || reaches[i] >= lerp(cap, 70, one) - 1e-6) return null;
      const e = 0.05;
      const gx = field(px + e, py, drops) - field(px - e, py, drops);
      const gy = field(px, py + e, drops) - field(px, py - e, drops);
      const size = Math.hypot(gx, gy);
      if (size < 1e-9) return null;
      const next = points[(i + 1) % verts], back = points[(i + verts - 1) % verts];
      const run = (-gy / size) * (next[0] - back[0]) + (gx / size) * (next[1] - back[1]);
      return run >= 0 ? [-gy / size, gx / size] : [gy / size, -gx / size];
    });
    return smoothPath(points, { directions });
  };
}

/** The liquid between two drops, measured across the line joining them. Has no area once they part. */
function neck(dropsAt, level) {
  const STATIONS = [0.2, 0.35, 0.5, 0.65, 0.8];
  return t => {
    const [a, b] = dropsAt(t);
    const along = Math.atan2(b.y - a.y, b.x - a.x);
    const open = smooth(neckWidth(a, b, level) / 2.5) * (1 - merged(a, b, level));
    const side = sign => STATIONS.map((u, i) => {
      const x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u);
      const angle = along + (sign * Math.PI) / 2;
      const tucked = [0.55, 0.94, 0.99, 0.94, 0.55][i];
      const width = open * tucked * (field(x, y, [a, b]) >= level ? reachAt(x, y, angle, [a, b], level, 40) : 0);
      return [x + width * Math.cos(angle), y + width * Math.sin(angle)];
    });
    return smoothPath([...side(1), ...side(-1).reverse()], { sharp: [0, 4, 5, 9], tension: 1 / 8 });
  };
}

/** A moon of light that follows the moving surface, in canvas coordinates. */
function surfaceLight(dropsAt, index, fromDeg, toDeg, inset, thickness) {
  const STEPS = 6;
  return t => {
    const drops = dropsAt(t), pts = [];
    const d = index === 'middle'
      ? { x: (drops[0].x + drops[1].x) / 2, y: (drops[0].y + drops[1].y) / 2 }
      : drops[index];
    const angle = u => ((fromDeg + (toDeg - fromDeg) * u) * Math.PI) / 180;
    const edge = (u, depth) => {
      const r = Math.max(0, reachAt(d.x, d.y, angle(u), drops, INNER, 70) - depth);
      return [d.x + r * Math.cos(angle(u)), d.y + r * Math.sin(angle(u))];
    };
    for (let i = 0; i <= STEPS; i++) pts.push(edge(i / STEPS, inset));
    for (let i = STEPS - 1; i >= 1; i--) pts.push(edge(i / STEPS, inset + thickness * Math.sin((Math.PI * i) / STEPS)));
    return smoothPath(pts, { sharp: [0, STEPS] });
  };
}

/** 1 while a highlight's whole arc is clear of the other drop, falling to 0 as it gets covered. */
function exposure(dropsAt, index, fromDeg, toDeg) {
  return t => {
    const drops = dropsAt(t), d = drops[index], other = drops[1 - index];
    let nearest = Infinity;
    for (let i = 0; i <= 6; i++) {
      const a = ((fromDeg + ((toDeg - fromDeg) * i) / 6) * Math.PI) / 180;
      const r = reachAt(d.x, d.y, a, drops, INNER, 70);
      nearest = Math.min(nearest, Math.hypot(d.x + r * Math.cos(a) - other.x, d.y + r * Math.sin(a) - other.y) / other.r);
    }
    return smooth((nearest - 1.3) / 0.4);
  };
}

const number = list => list.map((l, index) => ({ ind: index + 1, ...l }));
const follow = (F, fn, samples = 16) => sampled(t => [...fn(t), 0], F, samples);
const sizeBy = (F, fn, samples = 16) => sampled(t => { const s = fn(t); return [s, s, 100]; }, F, samples);

function ink(F, token, r, position) {
  return layer(F, { position }, group(ellipse(r * 2), radial([token, token], r, { alphas: SOFT })));
}

/** Everything that makes liquid read as glass, built around the calculated surface. */
function liquid(name, F, { dropsAt, verts, keys, inks, lights, glows }) {
  const masks = level => [
    ...verts.flatMap((count, i) => pathMask(sampledPath(outline(dropsAt, i, count, level), F, keys))),
    ...pathMask(sampledPath(neck(dropsAt, level), F, keys)),
  ];
  const rimLight = layer(F, {}, group(ellipse(170),
    linearFill([GLOW, GLOW], [-44, -44], [44, 44], { alphas: [[0, 66], [0.5, 6], [1, 48]] })));
  const assets = [
    { id: 'inks', layers: number(inks) },
    { id: 'core', layers: number([...lights, precomp(F, 'inks')]) },
    { id: 'rim', layers: number([rimLight, precomp(F, 'inks', { scale: [108, 108, 100] })]) },
  ];
  return composition(name, F, [
    precomp(F, 'core', { mask: masks(INNER) }),
    precomp(F, 'rim', { mask: masks(SURFACE) }),
    ...glows,
  ], assets);
}

const topLight = (F, path, opacity) => layer(F, { position: [0, 0, 0], opacity }, group(shapePath(sampledPath(path, F, 12)), fill(GLOW, 70)));
const glow = (F, tokens, r, position, scale, opacity = 34) => layer(F, { position, scale },
  group(ellipse(r * 2), radial(tokens, r, { opacity, alphas: [[0, 100], [0.55, 70], [1, 0]] })));

/** Fusion: a warm drop and a cool drop meet, mix into one, then part having traded places. */
const fusionDrops = t => {
    const angle = TAU * t + 0.5, u = (2 * t) % 1;
    const together = smooth(u / 0.34) * (1 - smooth((u - 0.6) / 0.34));
    const settle = 1.8 * Math.sin(TAU * clamp01((u - 0.3) / 0.3)) * (1 - clamp01((u - 0.3) / 0.3));
    const sep = lerp(28.5, 6, together) + settle;
    const breath = 0.006 + 0.016 * together;
    const wobble = a => breath * Math.sin(2 * a + TAU * t);
    const r = lerp(20, 27, together);
    return [
      { x: 60 + sep * Math.cos(angle), y: 60 + sep * Math.sin(angle), r, wobble },
      { x: 60 - sep * Math.cos(angle), y: 60 - sep * Math.sin(angle), r, wobble },
    ];
};

function fusion() {
  const F = 240;
  const dropsAt = fusionDrops;
  const a = t => dropsAt(t)[0], b = t => dropsAt(t)[1];
  const oneness = t => smooth((13 - Math.hypot(a(t).x - b(t).x, a(t).y - b(t).y) / 2) / 4);
  const shown = (index, t) => exposure(dropsAt, index, 234, 306)(t) * (1 - oneness(t));
  const swirl = (who, turn, radius, phase) => follow(F, t => {
    const d = who(t), angle = TAU * turn * t + phase;
    return [d.x + radius * Math.cos(angle), d.y + radius * Math.sin(angle)];
  }, 20);
  const inks = [
    layer(F, {}, group(ellipse(130), radial([DEPTH, DEPTH], 52, { alphas: [[0, 0], [0.68, 0], [1, 34]] }))),
    ink(F, PEACH, 22, swirl(a, 2, 7, 0)),
    ink(F, SKY, 24, swirl(b, -2, 8, 2)),
    ink(F, ROSE, 30, swirl(a, -1, 5, 3)),
    ink(F, INDIGO, 30, swirl(b, 1, 5, 1)),
    layer(F, {}, group(ellipse(130), fill(VIOLET))),
  ];
  return liquid('Fusion', F, {
    dropsAt, verts: [14, 14], keys: 20, inks,
    lights: [
      topLight(F, surfaceLight(dropsAt, 'middle', 232, 308, 3, 5.5), sampled(t => [100 * oneness(t)], F, 16)),
      topLight(F, surfaceLight(dropsAt, 0, 234, 306, 2.6, 4.5), sampled(t => [100 * shown(0, t)], F, 16)),
      topLight(F, surfaceLight(dropsAt, 1, 234, 306, 2.6, 4.5), sampled(t => [100 * shown(1, t)], F, 16)),
    ],
    glows: [
      glow(F, [PEACH, ROSE], 29, follow(F, t => [a(t).x, a(t).y + 2]), sizeBy(F, () => 100, 2)),
      glow(F, [SKY, INDIGO], 29, follow(F, t => [b(t).x, b(t).y + 2]), sizeBy(F, () => 100, 2)),
    ],
  });
}

const file = path.join(out, 'ai-fusion.json');
fs.writeFileSync(file, JSON.stringify(fusion()));
console.log(`ai-fusion.json  ${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
