// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type TimedSegment = { turnIndex: number; start: number; end: number };

/** Line boundaries from generated dialogue can be off by a few hundred
 * milliseconds: the next voice may already be speaking before the recorded
 * end. Find the silence between the two voices near each boundary and cut
 * there, so one line never carries the start of the next. */
export function refineSegments(
  samples: Float32Array,
  sampleRate: number,
  segments: TimedSegment[],
  { window = 0.6, after = 0.15, frame = 0.02, minQuiet = 0.06 } = {},
) {
  const frameSize = Math.max(1, Math.round(frame * sampleRate));
  let peak = 0;
  for (let i = 0; i < samples.length; i += 7) peak = Math.max(peak, Math.abs(samples[i]));
  const threshold = Math.max(0.004, peak * 0.03);
  const rms = (from: number) => {
    const start = Math.max(0, Math.round(from * sampleRate));
    const end = Math.min(samples.length, start + frameSize);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / Math.max(1, end - start));
  };
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const refined = new Map<number, { start: number; end: number }>(
    sorted.map((segment) => [segment.turnIndex, { start: segment.start, end: segment.end }]),
  );
  for (let index = 0; index < sorted.length - 1; index++) {
    const boundary = sorted[index].end;
    const from = Math.max(sorted[index].start, boundary - window);
    const to = boundary + after;
    // The latest quiet stretch long enough to be a pause between voices.
    let best: { start: number; end: number } | null = null;
    let runStart: number | null = null;
    for (let t = from; t <= to; t += frame) {
      if (rms(t) < threshold) {
        if (runStart === null) runStart = t;
      } else {
        if (runStart !== null && t - runStart >= minQuiet) best = { start: runStart, end: t };
        runStart = null;
      }
    }
    if (runStart !== null && to - runStart >= minQuiet) best = { start: runStart, end: to };
    if (!best) continue;
    const current = refined.get(sorted[index].turnIndex)!;
    const next = refined.get(sorted[index + 1].turnIndex)!;
    current.end = Math.max(current.start + 0.1, best.start + 0.03);
    next.start = Math.max(current.end, best.end - 0.02);
  }
  return refined;
}

/**
 * Cuts one line's audio into its sentences, so Répéter can take a long line a piece at a time.
 * Each cut goes in the quiet stretch nearest to where the text says it should fall (by the pieces'
 * share of the characters). Without a quiet stretch close enough, the estimate itself is used.
 */
export function splitSegment(
  samples: Float32Array | null,
  sampleRate: number,
  bounds: { start: number; end: number },
  weights: number[],
  { frame = 0.02, minQuiet = 0.12 } = {},
) {
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const length = bounds.end - bounds.start;
  let share = 0;
  const expected = weights.slice(0, -1).map((weight) => {
    share += weight;
    return bounds.start + (length * share) / total;
  });
  const quiet: { start: number; end: number }[] = [];
  if (samples) {
    const frameSize = Math.max(1, Math.round(frame * sampleRate));
    let peak = 0;
    const from = Math.max(0, Math.round(bounds.start * sampleRate));
    const to = Math.min(samples.length, Math.round(bounds.end * sampleRate));
    for (let i = from; i < to; i += 7) peak = Math.max(peak, Math.abs(samples[i]));
    const threshold = Math.max(0.004, peak * 0.04);
    let runStart: number | null = null;
    for (let at = from; at < to; at += frameSize) {
      let sum = 0;
      const stop = Math.min(to, at + frameSize);
      for (let i = at; i < stop; i++) sum += samples[i] * samples[i];
      const loud = Math.sqrt(sum / Math.max(1, stop - at)) >= threshold;
      const time = at / sampleRate;
      if (!loud && runStart === null) runStart = time;
      if (loud && runStart !== null) {
        if (time - runStart >= minQuiet) quiet.push({ start: runStart, end: time });
        runStart = null;
      }
    }
  }
  const reach = Math.max(1.2, length / weights.length / 3);
  const cuts: number[] = [];
  for (const target of expected) {
    const after = cuts.at(-1) ?? bounds.start;
    let best: number | null = null;
    for (const run of quiet) {
      const middle = (run.start + run.end) / 2;
      if (middle <= after + 0.3 || Math.abs(middle - target) > reach) continue;
      if (best === null || Math.abs(middle - target) < Math.abs(best - target)) best = middle;
    }
    cuts.push(Math.max(after + 0.2, best ?? target));
  }
  const edges = [bounds.start, ...cuts, bounds.end];
  return edges.slice(0, -1).map((start, at) => ({ start, end: Math.max(start + 0.1, edges[at + 1]) }));
}
