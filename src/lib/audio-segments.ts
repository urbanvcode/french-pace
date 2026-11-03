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
