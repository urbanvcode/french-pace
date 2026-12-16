// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BADGES, BADGE_FAMILIES, tierFor } from "../src/lib/badges/catalogue";
import { DEFI_LIVES, defiStreak, isRight, pointsFor, scoreRun, starsFor, themeOf, type ScoredQuestion } from "../src/lib/defi-rules";
import { existsSync } from "node:fs";

test("the catalogue has 76 badges, each with a picture and rising steps", () => {
  assert.equal(ALL_BADGES.length, 76);
  assert.equal(BADGE_FAMILIES.length, 6);
  assert.equal(new Set(ALL_BADGES.map((b) => b.id)).size, 76);
  for (const badge of ALL_BADGES) {
    assert.ok(existsSync(`public/badges/${badge.id}.webp`), `${badge.id} has its picture`);
    for (let i = 1; i < 5; i++) assert.ok(badge.steps[i] > badge.steps[i - 1], `${badge.id} steps rise`);
  }
});

test("a badge's tier is how many steps its count has passed", () => {
  const steps: [number, number, number, number, number] = [3, 5, 7, 10, 14];
  assert.equal(tierFor(steps, 0), 0);
  assert.equal(tierFor(steps, 3), 1);
  assert.equal(tierFor(steps, 9), 3);
  assert.equal(tierFor(steps, 99), 5);
});

test("stars: three need 90 % and a combo, two need 70 %", () => {
  assert.equal(starsFor(8, 8, 8), 3);
  assert.equal(starsFor(8, 8, 4), 2);
  assert.equal(starsFor(6, 8, 3), 2);
  assert.equal(starsFor(3, 8, 2), 1);
  assert.equal(starsFor(0, 0, 0), 1);
});

test("the défi streak runs back from today, or from yesterday while today waits", () => {
  assert.equal(defiStreak(["2026-12-06", "2026-12-07", "2026-12-08"], "2026-12-08"), 3);
  assert.equal(defiStreak(["2026-12-06", "2026-12-07"], "2026-12-08"), 2);
  assert.equal(defiStreak(["2026-12-05", "2026-12-07"], "2026-12-08"), 1);
  assert.equal(defiStreak(["2026-12-01"], "2026-12-08"), 0);
});

test("the weekly theme holds for the whole week and changes the next", () => {
  assert.equal(themeOf("2026-12-07").id, themeOf("2026-12-13").id);
  assert.notEqual(themeOf("2026-12-07").id, themeOf("2026-12-14").id);
});

test("points: 100, a speed bonus up to 50, the combo up to × 3, the boss doubled", () => {
  assert.equal(pointsFor(false, 0, 0, 15000), 0);
  assert.equal(pointsFor(true, 1, 15000, 15000), 100);
  assert.equal(pointsFor(true, 1, 0, 15000), 150);
  assert.equal(pointsFor(true, 3, 15000, 15000), 150);
  assert.equal(pointsFor(true, 20, 15000, 15000), 300);
  assert.equal(pointsFor(true, 1, 15000, 15000, true), 200);
});

test("word order is right only in the sentence's own order, whatever the shuffle", () => {
  const q: ScoredQuestion = { id: "o", type: "order", choices: ["mange", "Je", "pomme", "une"], answer: -1, solution: ["Je", "mange", "une", "pomme"] };
  assert.ok(isRight(q, [1, 0, 3, 2]));
  assert.ok(!isRight(q, [0, 1, 3, 2]));
  assert.ok(!isRight(q, -1));
});

test("lives: each miss costs one, and after the third the rest isn't counted", () => {
  const qs: ScoredQuestion[] = Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, type: "choice", choices: ["a", "b"], answer: 0 }));
  const answers = { q0: { a: 0, ms: 15000 }, q1: { a: 1, ms: 1 }, q2: { a: -1, ms: 15000 }, q3: { a: 1, ms: 1 }, q4: { a: 0, ms: 1 }, q5: { a: 0, ms: 1 } };
  const run = scoreRun(qs, answers);
  assert.equal(DEFI_LIVES, 3);
  assert.equal(run.lives, 0);
  assert.equal(run.right, 1);
  assert.equal(run.answered, 4);
  assert.equal(run.points, 100);
});
