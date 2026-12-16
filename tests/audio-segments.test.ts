// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { refineSegments, splitSegment } from "../src/lib/audio-segments";

const rate = 8000;
function recording(parts: { from: number; to: number; loud: boolean }[]) {
  const samples = new Float32Array(Math.round(parts.at(-1)!.to * rate));
  for (const part of parts)
    for (let i = Math.round(part.from * rate); i < Math.round(part.to * rate); i++)
      samples[i] = part.loud ? 0.5 * Math.sin(i / 3) : 0;
  return samples;
}

test("a line stops in the pause even when the next voice starts before the recorded boundary", () => {
  // Voice A until 2.40 s, pause until 2.60 s, voice B from 2.60 s; the
  // generated boundary says 2.80 s, so B's first 200 ms used to leak in.
  const samples = recording([
    { from: 0, to: 2.4, loud: true },
    { from: 2.4, to: 2.6, loud: false },
    { from: 2.6, to: 5, loud: true },
  ]);
  const refined = refineSegments(samples, rate, [
    { turnIndex: 0, start: 0, end: 2.8 },
    { turnIndex: 1, start: 2.8, end: 5 },
  ]);
  const first = refined.get(0)!;
  const second = refined.get(1)!;
  assert.ok(first.end >= 2.4 && first.end <= 2.5, `end ${first.end}`);
  assert.ok(second.start >= 2.5 && second.start <= 2.62, `start ${second.start}`);
});

test("without a clear pause the recorded boundaries are kept", () => {
  const samples = recording([{ from: 0, to: 4, loud: true }]);
  const refined = refineSegments(samples, rate, [
    { turnIndex: 0, start: 0, end: 2 },
    { turnIndex: 1, start: 2, end: 4 },
  ]);
  assert.deepEqual(refined.get(0), { start: 0, end: 2 });
  assert.deepEqual(refined.get(1), { start: 2, end: 4 });
});

test("a long line is cut at the pauses between its sentences, near where the text puts them", () => {
  // Three sentences: 0–3 s, pause, 3.4–5 s, pause, 5.5–9 s.
  const samples = recording([
    { from: 0, to: 3, loud: true },
    { from: 3, to: 3.4, loud: false },
    { from: 3.4, to: 5, loud: true },
    { from: 5, to: 5.5, loud: false },
    { from: 5.5, to: 9, loud: true },
  ]);
  const pieces = splitSegment(samples, rate, { start: 0, end: 9 }, [30, 18, 36]);
  assert.equal(pieces.length, 3);
  assert.ok(Math.abs(pieces[0].end - 3.2) < 0.1, `first cut at ${pieces[0].end}`);
  assert.ok(Math.abs(pieces[1].end - 5.25) < 0.1, `second cut at ${pieces[1].end}`);
  assert.equal(pieces[2].end, 9);
});

test("without audio to read, a line is cut by the text's shares", () => {
  const pieces = splitSegment(null, rate, { start: 2, end: 12 }, [1, 1]);
  assert.deepEqual(pieces, [{ start: 2, end: 7 }, { start: 7, end: 12 }]);
});
