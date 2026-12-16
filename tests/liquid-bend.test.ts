// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { PAGE_GLASS_SCRIPT } from "../src/lib/frost";
import { boxesOverlap, SAMPLE_STEP, samplePoints } from "../src/lib/liquid-glass-map";

/** Runs the pre-paint script against a stored appearance and returns what it set on <html>. */
function prePaint(stored: string | null) {
  const dataset: Record<string, string> = {};
  const style = { setProperty() {} };
  vm.runInNewContext(PAGE_GLASS_SCRIPT, {
    localStorage: { getItem: () => stored },
    document: { documentElement: { dataset, style } },
    JSON,
    String,
  });
  return dataset;
}

test("bending switched off shows before the first paint", () => {
  assert.equal(prePaint(JSON.stringify({ liquidBend: false })).liquidBend, "off");
});

test("bending stays on when nothing or anything else is saved", () => {
  for (const stored of [null, "{}", JSON.stringify({ liquidBend: true }), "not json"])
    assert.equal(prePaint(stored).liquidBend, undefined);
});

test("boxes that only touch don't overlap", () => {
  const a = { left: 0, top: 0, right: 10, bottom: 10 };
  assert.ok(boxesOverlap(a, { left: 9, top: 9, right: 20, bottom: 20 }));
  assert.ok(!boxesOverlap(a, { left: 10, top: 0, right: 20, bottom: 10 }));
  assert.ok(!boxesOverlap(a, { left: 0, top: 10, right: 10, bottom: 20 }));
});

test("sample points cover the edges and leave no gap a line of text could pass through", () => {
  const box = { left: 12, top: 842, right: 192, bottom: 888 };
  const points = samplePoints(box);
  for (const [x, y] of points) assert.ok(x > box.left && x < box.right && y > box.top && y < box.bottom);
  for (const axis of [0, 1] as const) {
    const values = [...new Set(points.map((point) => point[axis]))].sort((a, b) => a - b);
    // The row of marks is 46 pixels tall: a gap of 22, as first built, let a whole line slip through.
    for (let i = 1; i < values.length; i++) assert.ok(values[i] - values[i - 1] <= SAMPLE_STEP);
    const [start, end] = axis ? [box.top, box.bottom] : [box.left, box.right];
    assert.ok(values[0] - start <= 1 && end - values[values.length - 1] <= 1);
  }
  assert.ok(SAMPLE_STEP <= 10);
});
