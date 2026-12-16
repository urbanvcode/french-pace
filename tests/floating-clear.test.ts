// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { clearFor, NO_CLEAR, overlaps } from "../src/lib/floating-clear";

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

test("a panel low at the side moves a popup the shortest way that leaves it room", () => {
  const panel = { left: 1000, top: 300, right: 1420, bottom: 880 };
  const clear = clearFor(desktop, { width: 520, height: 240 }, panel, NO_CLEAR);
  assert.deepEqual(clear, { ...NO_CLEAR, right: 448 });
});

test("a bar along the bottom moves a popup up", () => {
  const bar = { left: 40, top: 800, right: 350, bottom: 840 };
  const clear = clearFor(phone, { width: 358, height: 300 }, bar, NO_CLEAR);
  assert.deepEqual(clear, { ...NO_CLEAR, bottom: 52 });
});

test("on a phone a wide popup can't go sideways, so it goes above a tall panel", () => {
  const panel = { left: 8, top: 420, right: 382, bottom: 836 };
  const clear = clearFor(phone, { width: 358, height: 300 }, panel, NO_CLEAR);
  assert.equal(clear.bottom, 844 - 420 + 8);
  assert.equal(clear.left, 0);
  assert.equal(clear.right, 0);
});

test("a tall popup may get shorter and scroll rather than sit on a piece", () => {
  const panel = { left: 8, top: 420, right: 382, bottom: 836 };
  const clear = clearFor(phone, { width: 358, height: 760 }, panel, NO_CLEAR);
  assert.equal(clear.bottom, 432);
});

test("a popup that would be cut short above a low piece goes sideways when it fits there whole", () => {
  const view = { width: 1280, height: 720 };
  const shelf = { left: 24, top: 586, right: 272, bottom: 696 };
  // 860 wide and 640 tall: above the shelf only 570 is left, but beside it there is room for all.
  const beside = clearFor(view, { width: 860, height: 640 }, shelf, NO_CLEAR);
  assert.deepEqual(beside, { ...NO_CLEAR, left: 280 });
  // 1040 wide does not fit beside the shelf, so it is cut short above it, as before.
  const above = clearFor(view, { width: 1040, height: 640 }, shelf, NO_CLEAR);
  assert.deepEqual(above, { ...NO_CLEAR, bottom: 720 - 586 + 8 });
});

test("with no good room anywhere it keeps the most height", () => {
  const panel = { left: 0, top: 200, right: 390, bottom: 640 };
  const clear = clearFor(phone, { width: 390, height: 500 }, panel, NO_CLEAR);
  assert.equal(844 - clear.top - clear.bottom, 844 - 648);
});

test("room already kept for one piece is kept when another is added", () => {
  const strip = { ...NO_CLEAR, bottom: 72 };
  const left = { left: 0, top: 500, right: 300, bottom: 830 };
  const clear = clearFor(desktop, { width: 520, height: 240 }, left, strip);
  assert.equal(clear.bottom >= 72, true);
  assert.equal(clear.left, 308);
});

test("overlaps counts only real overlap, not touching", () => {
  const a = { left: 0, top: 0, right: 10, bottom: 10 };
  assert.equal(overlaps(a, { left: 5, top: 5, right: 20, bottom: 20 }), true);
  assert.equal(overlaps(a, { left: 10, top: 0, right: 20, bottom: 10 }), false);
});
