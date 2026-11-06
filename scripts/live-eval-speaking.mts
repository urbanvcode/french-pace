// Chunk 6.5 live run: the speaking recipe on every task of the catalogue. Started by
// scripts/live-eval-speaking.mjs, which prepares the throwaway database. Codex only.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { learnerQuestions, phraseBankOverlap, phraseBankShape, speakingCells, speakingInterviewCells } from "../src/lib/generation/eval/speaking-cells";
import { percentile } from "../src/lib/generation/eval/report";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string, fallback: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const text = (name: string, fallback: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const maxCells = value("--cells", 24);
const maxCalls = value("--max-calls", 110);
const only = text("--only", "");
// Per part, as situation/turns/notes: "low/medium/low". Empty leaves the stage's setting.
const reasoningFlag = text("--reasoning", "");

// Comma-separated: a cell runs if its id contains any of them.
const all = (flag("--interview-fresh") ? speakingInterviewCells() : speakingCells()).filter((cell) => !only || only.split(",").some((piece) => cell.id.includes(piece)));
const cells = all.length <= maxCells ? all : Array.from({ length: maxCells }, (_, at) => all[Math.floor((at * all.length) / maxCells)]);
if (flag("--dry-run")) {
  console.log(`${all.length} cells; ${cells.length} selected:`);
  for (const cell of cells) console.log(`  ${cell.id}`);
  process.exit(0);
}
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-speaking.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [{ db }, engine, { enqueueGenerationJob }, { createGenerationWorker }, recipes, { onGenerationCall }, content] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/generation/engine"),
  import("../src/lib/generation/runner/jobs"),
  import("../src/lib/generation/runner/worker"),
  import("../src/lib/generation/recipes/speaking"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/schedule/speaking-content"),
]);

type Call = { job?: string | null; part?: string; reasoning?: string | null; durationMs: number; queueWaitMs?: number; outcome: string; errorKind?: string; promptChars: number; outputChars: number; model?: string };
// By job, since up to --parallel cells run at once. Times from a parallel run aren't clean.
const callsByJob = new Map<string, Call[]>();
const jobOfCell = new Map<string, string>();
const callsOf = (cellId: string) => callsByJob.get(jobOfCell.get(cellId) ?? "") ?? [];
const parallel = value("--parallel", 1);
let totalCalls = 0;
let limitHit = false;
onGenerationCall((call: Call) => {
  callsByJob.set(call.job ?? "", [...(callsByJob.get(call.job ?? "") ?? []), call]);
  totalCalls++;
  if (call.outcome === "error" && /limit|rate|quota/iu.test(call.errorKind ?? "")) limitHit = true;
});

type CellResult = {
  id: string;
  input: unknown;
  status: "usable" | "failed";
  completeMs: number | null;
  firstContentMs: number | null;
  calls: Call[];
  repairs: number;
  critical: string[];
  notes: string[];
  error?: string;
  result?: { exercise: any; trapPositions: number[]; remarks: string[] };
};

/** What must hold whatever the model wrote: the saved shape, the rule, and the four stages' data. */
function inspect(exercise: any, input: { exam: string; task: string }) {
  const critical: string[] = [];
  const parsed = content.speakingExerciseSchema.safeParse(exercise);
  if (!parsed.success) critical.push("does not read back as a saved activity");
  else
    try {
      content.validateSpeakingExercise(parsed.data);
      const progress = content.emptySpeakingProgress(parsed.data);
      content.checkedSpeakingProgress(parsed.data, progress);
      content.scoreSpeakingExercise(parsed.data, progress);
      if (content.speakingScript(parsed.data).length < parsed.data.turns.length) critical.push("script is short");
    } catch (error) {
      critical.push((error as Error).message);
    }
  if (exercise.task?.exam !== input.exam || exercise.task?.task !== input.task) critical.push(`task ${JSON.stringify(exercise.task)}`);
  return critical;
}

async function runCell(cell: (typeof cells)[number]): Promise<CellResult> {
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({ owner: "eval", recipe: recipes.SPEAKING_RECIPE, provider: "codex-cli", input: cell.input, deadlineMs: 10 * 60_000 });
  jobOfCell.set(cell.id, id);
  let status = "";
  while (!["completed", "failed"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
    // A hard stop, inside a cell too. Closing the worker at the end stops the job.
    if (totalCalls >= maxCalls && !["completed", "failed"].includes(status)) throw new Error(`Stopped at the call budget of ${maxCalls}.`);
    if (limitHit) throw new Error("Stopped at a usage-limit error.");
  }
  const completeMs = Date.now() - startedAt;
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  const repairs = rows.filter((row) => /~(r|a)\d/.test(row.key)).length;
  const result = await engine.readGenerationResult(id);
  const base = { id: cell.id, input: cell.input, completeMs, calls: callsOf(cell.id), repairs };
  // Every defect any try reported, including those a repair then fixed.
  const defects: string[] = rows.flatMap((row) => JSON.parse(row.defectsJson || "[]").map((defect: { code: string; path: string; message: string }) => `${row.key}: ${defect.code} ${defect.path} ${defect.message}`.slice(0, 300)));
  if (!result) {
    const raw = JSON.parse(job.telemetryJson || "{}").error as unknown;
    const error = typeof raw === "string" ? raw : JSON.stringify(raw ?? "no result");
    return { ...base, status: "failed", firstContentMs: null, critical: [error], notes: defects };
  }
  const value = result.value as NonNullable<CellResult["result"]>;
  const critical = inspect(value.exercise, cell.input as { exam: string; task: string });
  // The scene is the first thing a learner can read.
  const scene = rows.filter((row) => row.key === "situation" || row.key.startsWith("situation~")).filter((row) => row.status === "completed");
  const firstContentMs = scene.length ? Math.max(...scene.map((row) => row.updatedAt.getTime())) - job.createdAt.getTime() : completeMs;
  return {
    ...base,
    status: critical.length ? "failed" : "usable",
    firstContentMs,
    critical,
    notes: [...defects, ...result.defects.map((defect) => `${defect.severity} ${defect.code}${defect.path ? `[${defect.path}]` : ""}`), ...value.remarks],
    result: value,
  };
}

const [situation, turns, notes] = reasoningFlag.split("/") as ("low" | "medium" | "high" | undefined)[];
const recipe = recipes.speakingRecipeOf({ situation, turns, notes });
const worker = createGenerationWorker({ recipes: new Map([[recipes.SPEAKING_RECIPE, engine.compileGenerationRecipe(recipe)]]), pollMs: 250 });
const startedAt = new Date().toISOString();
const results: CellResult[] = [];
let stoppedEarly: string | undefined;
let next = 0;
async function runner() {
  while (next < cells.length) {
    const at = next++;
    const cell = cells[at];
    if (limitHit || totalCalls >= maxCalls) {
      stoppedEarly ??= `${limitHit ? "Usage-limit error" : `Call budget of ${maxCalls}`} reached before ${cell.id}.`;
      return;
    }
    let result: CellResult;
    try {
      result = await runCell(cell);
    } catch (error) {
      result = { id: cell.id, input: cell.input, status: "failed", completeMs: null, firstContentMs: null, calls: callsOf(cell.id), repairs: 0, critical: [], notes: [], error: error instanceof Error ? error.message.slice(0, 400) : "failed" };
    }
    const seconds = (ms: number | null) => (ms === null ? "n/a" : `${(ms / 1000).toFixed(1)}s`);
    console.log(`[${at + 1}/${cells.length}] ${cell.id}: ${result.status} in ${seconds(result.completeMs)} (first ${seconds(result.firstContentMs)}), ${result.calls.length} call(s) [${result.calls.map((call) => `${call.part}:${(call.durationMs / 1000).toFixed(0)}s`).join(" ")}], ${result.repairs} repair row(s)${result.critical.length || result.error ? ` — ${[...result.critical, result.error ?? ""].filter(Boolean).join("; ")}` : ""}`);
    results.push(result);
  }
}
await Promise.all(Array.from({ length: parallel }, () => runner()));
await worker.close();
results.sort((a, b) => cells.findIndex((cell) => cell.id === a.id) - cells.findIndex((cell) => cell.id === b.id));

const usable = results.filter((result) => result.status === "usable");
const complete = usable.flatMap((result) => (result.completeMs === null ? [] : [result.completeMs]));
const first = usable.flatMap((result) => (result.firstContentMs === null ? [] : [result.firstContentMs]));
const mean = (list: number[]) => (list.length ? list.reduce((sum, item) => sum + item, 0) / list.length : 0);
const overlaps = results.flatMap((result) => (result.result ? [phraseBankOverlap(result.result.exercise)] : []));
const summary = {
  reasoning: reasoningFlag || "stage default",
  phraseBankUsed: { used: overlaps.reduce((sum, item) => sum + item.used, 0), total: overlaps.reduce((sum, item) => sum + item.total, 0) },
  perCell: results.flatMap((result) =>
    result.result
      ? [
          {
            id: result.id,
            moments: result.result.exercise.turns.length,
            learnerQuestions: learnerQuestions(result.result.exercise),
            bank: phraseBankShape(result.result.exercise),
            turnsChars: result.calls.find((call) => call.part === "turns")?.outputChars,
            completeMs: result.completeMs,
            firstContentMs: result.firstContentMs,
            callMs: Object.fromEntries(result.calls.map((call) => [call.part, call.durationMs])),
            queueWaitMs: Object.fromEntries(result.calls.map((call) => [call.part, call.queueWaitMs ?? 0])),
            remarks: result.result.remarks,
          },
        ]
      : [],
  ),
  cells: results.length,
  usable: usable.length,
  criticalDefects: results.reduce((sum, result) => sum + result.critical.length, 0),
  completeMs: { p50: percentile(complete, 0.5), p90: percentile(complete, 0.9), max: complete.length ? Math.max(...complete) : null, over90s: complete.filter((ms) => ms > 90_000).length },
  firstContentMs: { p50: percentile(first, 0.5), p90: percentile(first, 0.9), max: first.length ? Math.max(...first) : null, over40s: first.filter((ms) => ms > 40_000).length },
  callsPerCell: mean(results.map((result) => result.calls.length)),
  maxCalls: Math.max(0, ...results.map((result) => result.calls.length)),
  repairRowsPerCell: mean(results.map((result) => result.repairs)),
  maxRepairRows: Math.max(0, ...results.map((result) => result.repairs)),
  callsFailed: results.flatMap((result) => result.calls).filter((call) => call.outcome !== "ok").length,
  models: [...new Set(results.flatMap((result) => result.calls.map((call) => call.model)))],
  stoppedEarly,
};
console.log(JSON.stringify(summary, null, 2));

mkdirSync(reportDirectory, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const stem = path.join(reportDirectory, `speaking-recipe-${stamp}`);
writeFileSync(`${stem}.json`, JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), summary, results }, null, 2));
// For a person to read: the content of every cell, with fit marked.
const reading = results.map((result) => {
  const exercise = result.result?.exercise;
  return [
    `## ${result.id} — ${result.status} — ${result.completeMs === null ? "n/a" : `${(result.completeMs / 1000).toFixed(1)}s`}, ${result.calls.length} call(s)`,
    result.critical.length || result.error ? `Problems: ${[...result.critical, result.error ?? ""].filter(Boolean).join("; ")}` : "",
    result.notes.length ? `Notes: ${result.notes.join("; ")}` : "",
    exercise
      ? [
          `**${exercise.title}**`,
          `Mission: ${exercise.activityMission}`,
          `Consigne: ${exercise.instructions}`,
          `Situation: ${exercise.situation}`,
          `Role: ${exercise.role} Goal: ${exercise.goal}${exercise.partner ? ` Partner: ${JSON.stringify(exercise.partner)}` : ""}`,
          ...exercise.turns.flatMap((turn: any, at: number) => [
            `${at + 1}. [${turn.intent}]${turn.partnerFrench ? ` P: ${turn.partnerFrench}` : ""} (cue: ${turn.cueEnglish})`,
            ...turn.options.map((option: any) => `   ${option.fits ? "+" : "x"} ${option.french} — ${option.note}`),
            `   key: ${turn.keyPhrase.french} | extra: ${turn.keyPhrase.distractors.join(", ")} | say: ${turn.sayIt ?? ""}`,
            ...(turn.followUp ? [`   follow-up: ${turn.followUp.french} → ${turn.followUp.answerFrench}`] : []),
          ]),
          `Phrases: ${exercise.phraseBank.map((item: any) => item.french).join(" | ")}`,
          `Checklist: ${exercise.checklist.join(" | ")}`,
        ].join("\n")
      : "",
    "",
  ].join("\n");
});
writeFileSync(`${stem}.md`, `# Speaking live run\n\n${reading.join("\n")}`);
console.log(`Report: ${stem}.json\nReading copy: ${stem}.md`);
process.exit(0);
