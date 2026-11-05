import { tuningCases, heldOutCases } from "../../tests/fixtures/writing-suggestion-accuracy";
import { runCase, summarize } from "../../tests/fixtures/writing-suggestion-scoring";
const verbose = process.argv.includes("--fails");
const which = process.argv.includes("--held") ? "held" : "tuning";
async function run(cases: typeof tuningCases) { const r = []; for (const c of cases) r.push(await runCase(c)); return r; }
const results = await run(which === "held" ? heldOutCases : tuningCases);
console.log(`== ${which} (${results.length} cases) ==`);
console.log("kind  n  first top5 wrongCases nothing pass");
for (const [k, s] of Object.entries(summarize(results)).sort()) console.log(k.padEnd(6), String(s.n).padStart(3), String(s.first).padStart(5), String(s.top5).padStart(4), String(s.wrongCases).padStart(10), String(s.nothing).padStart(7), String(s.pass).padStart(4));
const times = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(`ms median ${times[times.length >> 1].toFixed(1)} p95 ${times[Math.floor(times.length * 0.95)].toFixed(1)} max ${times.at(-1)!.toFixed(1)}`);
if (verbose && which === "tuning") for (const r of results) if (!r.pass) console.log(`${r.id} [${r.first ? "1st" : r.top5 ? "top5" : "miss"}${r.wrong.length ? " WRONG:" + r.wrong.join(",") : ""}] ${JSON.stringify(r.before)} => ${r.shown.join(" | ")}`);
