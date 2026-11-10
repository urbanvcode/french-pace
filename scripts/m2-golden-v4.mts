// M.2, one-off: adds the practice-ability-v4 column to the expression golden fixture. v2 and v3 stay as recorded.
import { readFileSync, writeFileSync } from "node:fs";
import { scoreExam, type LevelEstimate } from "../src/lib/exams/scoring";
const file = "tests/fixtures/exam-scoring-golden.json";
const golden = JSON.parse(readFileSync(file, "utf8"));
const pick = (e: LevelEstimate) => ({ status: e.status, cefr: e.cefr, nclc: e.nclc, centralScore: e.centralScore ?? null, scoreRange: e.scoreRange, nclcRange: e.nclcRange ?? null, reason: e.reason ?? null });
let changed = 0;
for (const x of golden.expression) {
  x.v4 = pick(scoreExam({ kind: "expression", exam: x.exam, skill: x.skill, bands: x.bands, eligible: x.eligible }));
  if (JSON.stringify(x.v4) !== JSON.stringify(x.v3)) changed++;
}
golden.note = `${golden.note} v4 (M.2, 2026-11-10): expression ranges widen when tasks are two or more levels apart.`;
writeFileSync(file, `${JSON.stringify(golden, null, 1)}\n`);
console.log(`v4 differs from v3 on ${changed} of ${golden.expression.length} expression cases.`);
