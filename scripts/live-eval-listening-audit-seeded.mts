// Chunk 6.5c: how often does the factual audit catch an error planted in a sourced document? Test
// only: the audit isn't changed by this. Plants one fault per copy, from a file of seeds written by
// hand against the saved sources, runs the real `auditFacts` on each several times, and reads each
// clean document too, to count what it blocks with nothing planted. Luna only, run through
// scripts/live-eval.mjs --listening-audit-seeded.
//
//   --seeds file.json   [{ "report": "a.json", "case": "h-news-B2#1", "fault": "figure", "find": "…", "replace": "…" }]
//   --reads N (default 2, seeded)  --clean-reads N (default 3)  --max-calls N  --jobs N  --list
//
// A fault counts as caught when a blocking finding's quote holds what was planted. A block elsewhere
// is counted apart: the document would go back, but not for this reason.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const seedsFile = arg("--seeds");
if (!seedsFile) throw new Error("--seeds is required.");
const reads = Number(arg("--reads") ?? 2);
const cleanReads = Number(arg("--clean-reads") ?? 3);
const maxCalls = Number(arg("--max-calls") ?? 150);
const jobsAtOnce = Number(arg("--jobs") ?? 3);
const listOnly = process.argv.includes("--list");

const [{ auditFacts }, providers, { isLimitError }] = await Promise.all([
  import("../src/lib/generation/recipes/listening-factual"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
]);
type Exercise = import("../src/lib/schedule/listening-content").ListeningExercise;
type Seed = { report: string; case: string; fault: string; find: string; replace: string };
type Row = { case: string; source?: unknown; result?: { exercise: Exercise } };
const seeds = JSON.parse(readFileSync(seedsFile, "utf8")) as Seed[];
const loaded = new Map<string, Row[]>();
const rowOf = (seed: Seed) => {
  if (!loaded.has(seed.report)) loaded.set(seed.report, (JSON.parse(readFileSync(seed.report, "utf8")) as { results: Row[] }).results);
  const row = loaded.get(seed.report)!.find((entry) => entry.case === seed.case);
  if (!row?.result || !row.source) throw new Error(`No sourced set for ${seed.case} in ${seed.report}`);
  return row;
};

type Case = { id: string; document: string; fault: string; planted: string | null; row: Row; exercise: Exercise };
const cases: Case[] = [];
const documents = new Set<string>();
for (const [at, seed] of seeds.entries()) {
  const row = rowOf(seed);
  const exercise = row.result!.exercise;
  const lines = exercise.turns.filter((turn) => turn.text.includes(seed.find));
  // A seed that doesn't apply, or applies twice, would measure something else.
  if (lines.length !== 1 || lines[0].text.split(seed.find).length !== 2) throw new Error(`Seed ${at} (${seed.case}) must match exactly once: ${seed.find}`);
  const planted = { ...exercise, turns: exercise.turns.map((turn) => (turn === lines[0] ? { ...turn, text: turn.text.replace(seed.find, seed.replace) } : turn)) };
  for (let read = 0; read < reads; read += 1) cases.push({ id: `${seed.case}/${at}-${seed.fault}/${read}`, document: seed.case, fault: seed.fault, planted: seed.replace, row, exercise: planted });
  if (!documents.has(seed.case)) {
    documents.add(seed.case);
    for (let read = 0; read < cleanReads; read += 1) cases.push({ id: `${seed.case}/clean/${read}`, document: seed.case, fault: "clean", planted: null, row, exercise });
  }
}
console.log(`${seeds.length} seeds on ${documents.size} documents, ${cases.length} reads`);
if (listOnly) process.exit(0);
process.env.FRENCHPREP_BLOCK_AI = "0";
const provider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const fold = (text: string) => text.normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").replace(/\s+/gu, " ");
const results: Record<string, unknown>[] = [];
async function run(item: Case) {
  if (stopReason) return;
  const startedAt = Date.now();
  const document = { kind: "listening" as const, title: item.exercise.title, speakers: item.exercise.speakers, turns: item.exercise.turns };
  const spoken = item.exercise.turns.map((turn) => turn.text).join("\n");
  try {
    const audit = await auditFacts(item.row.source as never, document as never, spoken, async (request) => {
      if (stopReason) throw new Error(stopReason);
      if (sent >= maxCalls) {
        stopReason = `Call budget reached (${sent}/${maxCalls}).`;
        throw new Error(stopReason);
      }
      sent += 1;
      try {
        const result = await provider.complete({ stage: "review", ...request });
        if (result.model !== LIVE_MODEL) stopReason = `A call used ${result.model}.`;
        return result;
      } catch (error) {
        if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
        throw error;
      }
    });
    const wanted = item.planted ? fold(item.planted) : "";
    // A planted word is usually short: the quote holds it, or it holds the quote.
    const onTarget = item.planted ? audit.defects.filter((defect) => { const quote = fold(defect.path ?? ""); return !!quote && (quote.includes(wanted) || wanted.includes(quote)); }) : [];
    results.push({ id: item.id, document: item.document, fault: item.fault, caught: item.planted ? onTarget.length > 0 : null, blocks: audit.defects.length, elsewhere: audit.defects.length - onTarget.length, messages: audit.defects.map((defect) => defect.message), notes: audit.notes.map((note) => note.message), hints: audit.hints, seconds: (Date.now() - startedAt) / 1000 });
    console.log(`${item.id} ${item.planted ? (onTarget.length ? "CAUGHT" : "missed") : "clean"} blocks ${audit.defects.length}`);
  } catch (error) {
    results.push({ id: item.id, document: item.document, fault: item.fault, error: (error as Error).message });
    console.log(`${item.id} ERROR ${(error as Error).message}`);
  }
}
let next = 0;
await Promise.all(Array.from({ length: jobsAtOnce }, async () => { while (next < cases.length) await run(cases[next++]); }));
const rows = results as { fault: string; caught: boolean | null; blocks?: number; elsewhere?: number; error?: string }[];
const summary = {
  sent,
  stopReason,
  byFault: Object.fromEntries(
    [...new Set(rows.map((row) => row.fault))].map((fault) => {
      const mine = rows.filter((row) => row.fault === fault && !row.error);
      return [fault, { reads: mine.length, caught: mine.filter((row) => row.caught).length, anyBlock: mine.filter((row) => (row.blocks ?? 0) > 0).length, errors: rows.filter((row) => row.fault === fault && row.error).length }];
    }),
  ),
};
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `listening-audit-seeded-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log(`Report: ${file}`);
process.exit(0);
