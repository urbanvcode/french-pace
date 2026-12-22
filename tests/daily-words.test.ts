// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { dailyWordIds } from "../src/lib/dashboard-discoveries";

const old = new Date("2026-01-01T10:00:00");
const words = Array.from({ length: 300 }, (_, index) => ({ id: `word-${index}`, createdAt: old }));

test("saving words during the day leaves the word of the day alone", () => {
  const before = dailyWordIds(words, "2026-12-22");
  const added = Array.from({ length: 40 }, (_, index) => ({ id: `new-${index}`, createdAt: new Date("2026-12-22T09:00:00") }));
  assert.equal(before.length, 4);
  assert.deepEqual(dailyWordIds([...added, ...words].reverse(), "2026-12-22"), before);
});

test("removing another word leaves it alone too, and the next day brings others", () => {
  const today = dailyWordIds(words, "2026-12-22");
  assert.deepEqual(dailyWordIds(words.filter((word) => today.includes(word.id) || Number(word.id.slice(5)) % 3), "2026-12-22"), today);
  const days = new Set(Array.from({ length: 28 }, (_, index) => dailyWordIds(words, `2026-02-${String(index + 1).padStart(2, "0")}`)[0]));
  assert.ok(days.size > 22, `${days.size} different words in 28 days`);
});

test("words saved today are used when there are no others", () => {
  assert.deepEqual(dailyWordIds([{ id: "only", createdAt: new Date("2026-12-22T09:00:00") }], "2026-12-22"), ["only"]);
  assert.deepEqual(dailyWordIds([], "2026-12-22"), []);
});
