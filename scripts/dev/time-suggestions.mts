import { tuningCases, heldOutCases } from "../../tests/fixtures/writing-suggestion-accuracy";
import { runCase } from "../../tests/fixtures/writing-suggestion-scoring";
const cases = [...tuningCases, ...heldOutCases].filter((c) => !c.saved);
const first = await runCase(cases[0]);
const rounds: number[][] = [];
for (let r = 0; r < 3; r++) { const t: number[] = []; for (const c of cases) t.push((await runCase(c)).ms); rounds.push(t); }
const all = rounds.flat().sort((a, b) => a - b);
const q = (p: number) => all[Math.min(all.length - 1, Math.floor(all.length * p))].toFixed(1);
console.log(`cold first call ${first.ms.toFixed(0)} ms; warm n=${all.length} median ${q(0.5)} p90 ${q(0.9)} p95 ${q(0.95)} p99 ${q(0.99)} max ${all.at(-1)!.toFixed(1)} ms`);
