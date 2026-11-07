// Chunk 6.5d: the old listening reviewer re-reads sets a gate already saved, unchanged, with no new
// generation. A measure only: its replies change nothing. Run it through scripts/live-eval.mjs with
// --listening-reread. Codex on Luna only.
//
//   --from label=file[,label=file]   gate reports to read from
//   --rounds on,on,off,...           one entry per round, in order: every set under that label once
//   --jobs N  --max-calls N  --max-minutes N  --out file
//
// Each read is added to --out as one JSON line as soon as it ends, so a stopped run keeps its reads.
// At the time limit, the call budget or the first usage-limit error no new read starts.
import { appendFileSync, readFileSync } from "node:fs";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL, classifyCall, readReview } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
process.env.FRENCHPREP_BLOCK_AI = "0";
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const from = (arg("--from") ?? "").split(",").filter(Boolean).map((entry) => entry.split(/=(.*)/su));
const rounds = (arg("--rounds") ?? "").split(",").filter(Boolean);
const jobs = Number(arg("--jobs") ?? 3);
const maxCalls = Number(arg("--max-calls") ?? 0);
const deadline = Date.now() + Number(arg("--max-minutes") ?? 0) * 60_000;
const out = arg("--out");
if (!from.length || !rounds.length || !maxCalls || !out || deadline <= Date.now()) throw new Error("--from, --rounds, --max-calls, --max-minutes and --out are required.");

const [{ generate }, { reviewListeningExercise }, { missionForPrompt }, { isLimitError }, { onGenerationCall }] = await Promise.all([
  import("../src/lib/ai/client"),
  import("../src/lib/schedule/listening-quality"),
  import("../src/lib/schedule/format-contract"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/ai/telemetry"),
]);

type Saved = { case: string; result?: { exercise?: unknown; activity: never } };
const sets = new Map(
  from.map(([label, file]) => {
    const { results } = JSON.parse(readFileSync(file, "utf8")) as { results: Saved[] };
    return [label, results.filter((row) => row.result?.exercise)] as const;
  }),
);
for (const label of rounds) if (!sets.has(label)) throw new Error(`No --from for ${label}.`);

const queue = rounds.flatMap((label, round) => sets.get(label)!.map((row) => ({ label, round, row })));
let lastModel = "";
onGenerationCall((call) => {
  const model = (call as { model?: string }).model;
  if (!model) return;
  lastModel = model;
  if (model !== LIVE_MODEL) stopReason = `A call used ${model}, not ${LIVE_MODEL}.`;
});

let sent = 0;
let done = 0;
let stopReason = "";
const stopped = () => {
  if (!stopReason && sent >= maxCalls) stopReason = `Call budget reached (${sent}/${maxCalls}).`;
  if (!stopReason && Date.now() >= deadline) stopReason = "Time limit reached.";
  return stopReason;
};

async function readOnce(row: Saved) {
  const replies: string[] = [];
  const startedAt = Date.now();
  try {
    await reviewListeningExercise(structuredClone(row.result!.exercise) as never, missionForPrompt(row.result!.activity), [], async (prompt) => {
      sent += 1;
      const kind = classifyCall(prompt, 0);
      try {
        const reply = await generate("codex-cli", prompt, { feature: kind.feature as never, task: kind.task as never });
        replies.push(reply);
        return reply;
      } catch (error) {
        if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
        throw error;
      }
    });
  } catch {
    // A rejection throws. The replies are what is counted.
  }
  const verdicts = replies.map(readReview);
  const check = verdicts.find((verdict) => verdict.readable);
  return {
    seconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    calls: replies.length,
    readable: Boolean(check?.readable),
    pass: check?.readable ? check.pass : null,
    keysFalse: check?.readable ? check.keysFalse : [],
    issues: check?.readable ? check.issues : [],
  };
}

async function worker() {
  while (queue.length && !stopped()) {
    const { label, round, row } = queue.shift()!;
    const read = await readOnce(row);
    appendFileSync(out!, `${JSON.stringify({ label, round, case: row.case, model: lastModel, ...read })}\n`);
    done += 1;
    if (done === 1 || done % 20 === 0) console.log(`[${new Date().toISOString().slice(11, 19)}] ${done} reads, ${sent} calls, last model ${lastModel}, last ${label}/${row.case}: ${read.keysFalse.join("+") || (read.readable ? "pass" : "unread")}`);
  }
}
await Promise.all(Array.from({ length: jobs }, worker));
console.log(`Finished: ${done} reads, ${sent} calls, ${queue.length} left${stopReason ? `; ${stopReason}` : ""}`);
process.exit(0);
