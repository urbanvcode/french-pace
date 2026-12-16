// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Small helpers for writing Lottie by hand. Colours are token names, painted at load time by
// src/lib/lottie-palette.ts; the grey below is only what the raw JSON would show unpainted.
const GREY = [0.6, 0.6, 0.65];

export const round = (n, places = 2) => {
  const f = 10 ** places;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? 0 : r;
};
const fixed = k => ({ a: 0, k });

/**
 * Keyframes sampled from a looping function fn(t), t from 0 to 1, returning a number or array.
 * Each segment carries the curve's own slope, so motion stays smooth with very few keyframes.
 */
export function sampled(fn, frames, samples = 12) {
  const at = t => [fn(t)].flat();
  const e = 1e-3;
  const slope = t => {
    const a = at(t - e), b = at(t + e);
    return a.map((v, i) => (b[i] - v) / (2 * e * frames)); // per frame
  };
  const dt = frames / samples;
  const k = [];
  for (let i = 0; i < samples; i++) {
    const t0 = i / samples, t1 = (i + 1) / samples;
    const v0 = at(t0), v1 = at(t1), m0 = slope(t0), m1 = slope(t1);
    const span = v0.map((v, d) => v1[d] - v);
    const handle = (m, d, base, sign) => {
      if (Math.abs(span[d]) < 1e-3) return round(base, 3);
      const y = base + (sign * m * dt) / 3 / span[d];
      return Math.abs(y) > 8 ? round(base, 3) : round(y, 3);
    };
    k.push({
      t: round(t0 * frames, 2),
      s: v0.map(v => round(v)),
      o: { x: v0.map(() => 0.333), y: v0.map((_, d) => handle(m0[d], d, 0, 1)) },
      i: { x: v0.map(() => 0.667), y: v0.map((_, d) => handle(m1[d], d, 1, -1)) },
    });
  }
  k.push({ t: frames, s: at(1).map(v => round(v)) });
  return { a: 1, k };
}

/** Calm eased keyframes through [[frame, value], ...]; value may be a number or array. */
export function eased(points) {
  return {
    a: 1,
    k: points.map(([t, value], index) => {
      const s = [value].flat();
      if (index === points.length - 1) return { t, s };
      return {
        t,
        s,
        o: { x: s.map(() => 0.45), y: s.map(() => 0) },
        i: { x: s.map(() => 0.25), y: s.map(() => 1) },
      };
    }),
  };
}

export const ellipse = d => ({ ty: 'el', d: 1, p: fixed([0, 0]), s: fixed([d, d]) });
export const path = ks => ({ ty: 'sh', ks });

export const fill = (token, opacity = 100) => ({ ty: 'fl', nm: token, c: fixed([...GREY, 1]), o: fixed(opacity), r: 1 });

export const stroke = (token, width, opacity = 100) => ({
  ty: 'st', nm: token, c: fixed([...GREY, 1]), o: fixed(opacity), w: fixed(width), lc: 2, lj: 2,
});

function stops(tokens, alphas) {
  const last = tokens.length - 1;
  const colour = tokens.flatMap((_, i) => [round(i / (last || 1), 3), ...GREY]);
  const alpha = alphas ? alphas.flatMap(([at, percent]) => [at, percent / 100]) : [];
  return { p: tokens.length, k: fixed([...colour, ...alpha]) };
}

/**
 * Radial gradient from a centre outward. `alphas` is [[position, opacity], ...] for a soft edge.
 * Pass `stopsAt` to place the colour stops somewhere other than evenly.
 */
export function radial(tokens, radius, { opacity = 100, alphas, centre = [0, 0] } = {}) {
  return {
    ty: 'gf', nm: tokens.join('|'), o: fixed(opacity), r: 1, t: 2,
    s: fixed(centre), e: fixed([centre[0] + radius, centre[1]]), h: fixed(0), a: fixed(0),
    g: stops(tokens, alphas),
  };
}

export function linearFill(tokens, from, to, { opacity = 100, alphas } = {}) {
  return {
    ty: 'gf', nm: tokens.join('|'), o: fixed(opacity), r: 1, t: 1,
    s: fixed(from), e: fixed(to), g: stops(tokens, alphas),
  };
}

export function gradientStroke(tokens, width, from, to, { opacity = 100, alphas } = {}) {
  return {
    ty: 'gs', nm: tokens.join('|'), o: fixed(opacity), w: fixed(width), lc: 2, lj: 2, ml: 4, t: 1,
    s: fixed(from), e: fixed(to), g: stops(tokens, alphas),
  };
}

export const trim = (start, end) => ({
  ty: 'tm', s: typeof start === 'number' ? fixed(start) : start, e: typeof end === 'number' ? fixed(end) : end,
  o: fixed(0), m: 1,
});

const groupTransform = {
  ty: 'tr', p: fixed([0, 0]), a: fixed([0, 0]), s: fixed([100, 100]), r: fixed(0), o: fixed(100),
};

export const group = (...items) => ({ ty: 'gr', it: [...items, groupTransform] });

const asProp = (value, fallback) => {
  if (value === undefined) return fixed(fallback);
  return typeof value === 'object' && !Array.isArray(value) ? value : fixed(value);
};

/** A shape layer. */
export function layer(frames, { position, scale, rotation, opacity, mask } = {}, ...shapes) {
  return {
    ddd: 0, ty: 4, nm: 'shape', sr: 1, ao: 0, ip: 0, op: frames, st: 0, bm: 0,
    ks: {
      o: asProp(opacity, 100),
      r: asProp(rotation, 0),
      p: asProp(position, [60, 60, 0]),
      a: fixed([0, 0, 0]),
      s: asProp(scale, [100, 100, 100]),
    },
    shapes,
    ...(mask ? { hasMask: true, masksProperties: mask } : {}),
  };
}

/** Whole-file wrapper. A 120 x 120 canvas at 30 fps; lottie-web draws between frames. */
export const composition = (name, frames, layers, assets = []) => ({
  v: '5.7.0', fr: 30, ip: 0, op: frames, w: 120, h: 120, nm: name, ddd: 0, assets,
  layers: layers.map((l, index) => ({ ind: index + 1, ...l })),
  markers: [],
});

/** A circular mask at the centre of the canvas. */
export function circleMask(r) {
  const c = 60, k = r * 0.5523;
  return [{
    inv: false, mode: 'a', o: fixed(100), x: fixed(0),
    pt: fixed({
      c: true,
      v: [[c + r, c], [c, c + r], [c - r, c], [c, c - r]],
      i: [[0, -k], [k, 0], [0, k], [-k, 0]],
      o: [[0, k], [-k, 0], [0, -k], [k, 0]],
    }),
  }];
}

/** A smooth path through points, Catmull-Rom style. Indexes in `sharp` stay as hard points. */
export function smoothPath(points, { closed = true, sharp = [], tension = 1 / 6, directions } = {}) {
  const n = points.length;
  const at = i => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const v = [], i = [], o = [];
  points.forEach((p, index) => {
    const a = at(index - 1), b = at(index + 1);
    const hard = sharp.includes(index);
    // Handles follow the local direction, and each is as long as its own neighbour is far away,
    // so unevenly spaced points still make an even curve.
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // A known direction at this point beats an estimate from its neighbours.
    const known = directions?.[index];
    const ux = hard ? 0 : known ? known[0] : (b[0] - a[0]) / span;
    const uy = hard ? 0 : known ? known[1] : (b[1] - a[1]) / span;
    const out = Math.hypot(b[0] - p[0], b[1] - p[1]) * tension * 2;
    const back = Math.hypot(p[0] - a[0], p[1] - a[1]) * tension * 2;
    v.push([round(p[0], 1), round(p[1], 1)]);
    o.push([round(ux * out, 1), round(uy * out, 1)]);
    i.push([round(-ux * back, 1), round(-uy * back, 1)]);
  });
  return { c: closed, v, i, o };
}

/** Path keyframes sampled from a looping function, stepping evenly. */
export function sampledPath(fn, frames, samples) {
  const k = [];
  for (let i = 0; i < samples; i++) {
    k.push({ t: round((i / samples) * frames), s: [fn(i / samples)], o: { x: [0.333], y: [0.333] }, i: { x: [0.667], y: [0.667] } });
  }
  k.push({ t: frames, s: [fn(0)] });
  return { a: 1, k };
}

/** A layer that shows a shared composition, with an optional mask. */
export function precomp(frames, refId, { rotation, scale, position, mask, opacity } = {}) {
  return {
    ddd: 0, ty: 0, nm: refId, refId, sr: 1, ao: 0, ip: 0, op: frames, st: 0, bm: 0, w: 120, h: 120,
    ks: {
      o: asProp(opacity, 100),
      r: asProp(rotation, 0),
      p: asProp(position, [60, 60, 0]),
      a: fixed([60, 60, 0]),
      s: asProp(scale, [100, 100, 100]),
    },
    ...(mask ? { hasMask: true, masksProperties: mask } : {}),
  };
}

/** A mask that follows animated path keyframes. */
export const pathMask = pt => [{ inv: false, mode: 'a', o: fixed(100), x: fixed(0), pt }];
