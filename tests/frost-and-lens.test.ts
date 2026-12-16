// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { FROST_DEFAULT, normalizeFrost } from "../src/lib/frost";
import { lensPixels } from "../src/lib/liquid-glass-map";
import { parseDuration } from "../src/lib/motion";

test("durations read the same however the minifier wrote them", () => {
  assert.equal(parseDuration("150ms"), 150);
  assert.equal(parseDuration(".15s"), 150);
  assert.equal(parseDuration(" 0.1s "), 100);
  assert.equal(parseDuration("0ms"), 0);
  assert.equal(parseDuration(""), 0);
});

test("normalizeFrost clamps numbers and rejects everything else", () => {
  assert.equal(normalizeFrost(0.25), 0.25);
  assert.equal(normalizeFrost(-1), 0);
  assert.equal(normalizeFrost(9), 1);
  assert.equal(normalizeFrost(0.123456), 0.12);
  for (const bad of [undefined, null, "0.5", Number.NaN, Infinity, {}])
    assert.equal(normalizeFrost(bad), null);
  assert.ok(FROST_DEFAULT >= 0 && FROST_DEFAULT <= 1);
});

const shape = { width: 200, height: 60, radius: 30, band: 18 };
const read = (x: number, y: number) => {
  const { pixels, width } = lensPixels(shape);
  const at = (y * width + x) * 4;
  return { r: pixels[at], g: pixels[at + 1], a: pixels[at + 3] };
};

test("the lens leaves the centre untouched", () => {
  const { r, g, a } = read(100, 30);
  assert.equal(r, 128);
  assert.equal(g, 128);
  assert.equal(a, 255);
});

test("the lens pulls every edge towards the inside", () => {
  // Left edge: samples to the right, so red rises above neutral.
  assert.ok(read(1, 30).r > 200);
  // Right edge: samples to the left.
  assert.ok(read(198, 30).r < 60);
  // Top edge: samples downwards.
  assert.ok(read(100, 0).g > 200);
  // Bottom edge: samples upwards.
  assert.ok(read(100, 59).g < 60);
});

test("the lens is continuous across the middle of a pill", () => {
  // A band too wide for the shape would meet its other side and tear the centre line.
  const narrow = lensPixels({ width: 200, height: 40, radius: 20, band: 60 });
  const at = (20 * narrow.width + 100) * 4;
  assert.ok(Math.abs(narrow.pixels[at + 1] - 128) <= 3);
});

test("the lens bends corners diagonally and stays symmetric", () => {
  const corner = read(10, 8);
  assert.ok(corner.r > 128 && corner.g > 128);
  const mirrored = read(189, 8);
  assert.equal(mirrored.r, 255 - corner.r);
  assert.equal(mirrored.g, corner.g);
});

test("a square lens with sharp corners has no empty pixels", () => {
  const { pixels } = lensPixels({ width: 12, height: 12, radius: 0, band: 4 });
  for (let at = 3; at < pixels.length; at += 4) assert.equal(pixels[at], 255);
});
