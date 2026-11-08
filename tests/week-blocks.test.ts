import test from "node:test";
import assert from "node:assert/strict";
import { weekBlocks } from "../src/lib/schedule/week-blocks";

test("a week with nothing validated draws no colour", () => {
  assert.deepEqual(weekBlocks(new Map(), 0), []);
  assert.deepEqual(weekBlocks(new Map([["listening", 0]]), 0), []);
});

test("small parts are left out, so a little practice never becomes slivers", () => {
  const blocks = weekBlocks(new Map([["listening", 60], ["grammar", 5], ["reading", 35]]), 100);
  assert.deepEqual(blocks.map(([id]) => id), ["listening", "reading"]);
});

test("at most three competences, always in the same order", () => {
  const week = new Map([["writing", 25], ["listening", 20], ["vocabulary", 30], ["reading", 25]]);
  const ids = weekBlocks(week, 100).map(([id]) => id);
  assert.equal(ids.length, 3);
  assert.deepEqual(ids, [...ids].sort((a, b) => ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"].indexOf(a) - ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"].indexOf(b)));
  assert.ok(!ids.includes("listening"));
});

test("unknown competences get no colour of their own", () => {
  assert.deepEqual(weekBlocks(new Map([["pratique", 80], ["grammar", 20]]), 100).map(([id]) => id), ["grammar"]);
});
