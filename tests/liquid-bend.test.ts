import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { PAGE_GLASS_SCRIPT } from "../src/lib/frost";
import { boxesOverlap, samplePoints } from "../src/lib/liquid-glass-map";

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

test("sample points cover the corners and leave no gap a line of text could pass through", () => {
  const box = { left: 100, top: 700, right: 244, bottom: 744 };
  const points = samplePoints(box);
  assert.equal(points.length, 15);
  for (const [x, y] of points) assert.ok(x > box.left && x < box.right && y > box.top && y < box.bottom);
  const ys = [...new Set(points.map(([, y]) => y))].sort((a, b) => a - b);
  // A line of body text is at least 14 pixels tall, so rows closer than that catch it.
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] < 22);
  assert.ok(ys[0] - box.top <= 1 && box.bottom - ys[ys.length - 1] <= 1);
});
