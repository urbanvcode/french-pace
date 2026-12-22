// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { leftAside, roadOf, skillReport, weakest, type Marked } from "../src/lib/progress";
import type { SkillId } from "../src/lib/skill-appearance";

const now = new Date("2026-12-22T15:00:00");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const marks = (skill: SkillId, list: [number, number, number][]): Marked[] => list.map(([days, score, total]) => ({ skill, at: ago(days), score, total }));
const report = (skill: SkillId, list: [number, number, number][]) => skillReport(skill, marks(skill, list), list.map(([days]) => ago(days)), now);

test("a result needs enough answers, and a trend needs them on both sides", () => {
  const down = report("grammar", [[2, 8, 20], [50, 21, 30]]);
  assert.deepEqual([down.value, down.trend, down.change], [40, "down", -30]);
  assert.deepEqual([report("reading", [[2, 17, 20], [50, 16, 20]]).trend, report("reading", [[2, 16, 20], [50, 16, 20]]).trend], ["up", "steady"]);
  // Three questions say nothing.
  const few = report("listening", [[2, 1, 3]]);
  assert.deepEqual([few.value, few.trend], [null, null]);
  // Too few this month: the last three months stand in, without a trend.
  const older = report("listening", [[3, 2, 5], [40, 14, 20]]);
  assert.deepEqual([older.value, older.older, older.trend], [64, true, null]);
  assert.equal(report("grammar", [[2, 15, 20]]).trend, null, "a first month has nothing to compare with");
  assert.deepEqual(report("grammar", [[2, 10, 20], [30, 10, 20]]).months.map((point) => point.month), ["2026-11", "2026-12"]);
});

test("one priority: the furthest behind, then the competence left aside", () => {
  const reports = [report("vocabulary", [[1, 18, 20]]), report("grammar", [[1, 9, 20], [50, 15, 20]]), report("listening", [[14, 10, 20]]), report("speaking", [])];
  assert.equal(weakest(reports)?.id, "grammar");
  assert.equal(leftAside(reports, now, "grammar")?.id, "listening", "dated ones come before never started");
  assert.equal(weakest([report("vocabulary", [[1, 18, 20]])]), null, "all is well");
  assert.equal(leftAside([report("vocabulary", [[1, 18, 20]]), report("speaking", [])], now)?.id, "speaking");
});

test("the road says what is late and what each day needs", () => {
  const day = (dateKey: string, validated: number, rest = false) => ({ dateKey, rest, planned: rest ? 0 : 60, validated });
  const programme = { title: "TCF B2", currentLevel: "B1", targetLevel: "B2", endDate: "2026-12-26" };
  const road = roadOf(programme, [day("2026-12-20", 60), day("2026-12-21", 0), day("2026-12-22", 0), day("2026-12-23", 0, true), day("2026-12-24", 0)], "2026-12-22");
  assert.deepEqual([road.planned, road.validated, road.expected, road.late, road.daysLeft, road.perDay], [240, 60, 120, 60, 4, 90]);
  assert.equal(roadOf(programme, [day("2026-12-20", 50), day("2026-12-22", 0)], "2026-12-22").late, 0, "ten minutes is not late");
  assert.equal(roadOf(programme, [day("2026-12-20", 60)], "2026-12-22").perDay, null);
});
