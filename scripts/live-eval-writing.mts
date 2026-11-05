// Chunk 6.4 live run: the writing recipe on every task of the catalogue (or, with --legacy,
// the same cells through the old path, for a same-day comparison). Started by
// scripts/live-eval-writing.mjs, which prepares the throwaway database. Codex only.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { writingCells } from "../src/lib/generation/eval/writing-cells";
import { percentile } from "../src/lib/generation/eval/report";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string, fallback: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const legacy = flag("--legacy");
const maxCells = value("--cells", 24);
const maxCalls = value("--max-calls", 90);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : "";

const all = writingCells().filter((cell) => !only || cell.id.includes(only));
const cells = all.length <= maxCells ? all : Array.from({ length: maxCells }, (_, at) => all[Math.floor((at * all.length) / maxCells)]);
if (flag("--dry-run")) {
  console.log(`${all.length} cells; ${cells.length} selected (${legacy ? "legacy path" : "recipe"}):`);
  for (const cell of cells) console.log(`  ${cell.id}  ${JSON.stringify(cell.input)}`);
  process.exit(0);
}
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-writing.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [{ db }, engine, { enqueueGenerationJob }, { createGenerationWorker }, recipes, { onGenerationCall }, { wordCount }, { activityExerciseSchema }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/runner/jobs"),
    import("../src/lib/generation/runner/worker"),
    import("../src/lib/generation/recipes/writing"),
    import("../src/lib/ai/telemetry"),
    import("../src/lib/schemas"),
    import("../src/lib/schedule/activity-content"),
  ]);

type Call = { queueWaitMs: number; task: string; stage?: string | null; part?: string; reasoning: string | null; durationMs: number; outcome: string; promptChars: number; outputChars: number };
let current: Call[] = [];
let totalCalls = 0;
onGenerationCall((call) => {
  current.push(call);
  totalCalls++;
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
  exercise?: unknown;
};

/** What a person would flag without reading: the length, the documents and the shape. */
function inspect(exercise: any, input: { exam: string; task: string }) {
  const spec = recipes.writingTaskOf(input as never);
  const critical: string[] = [];
  const parsed = activityExerciseSchema.safeParse(exercise);
  if (!parsed.success) critical.push("does not read back as a saved activity");
  if (exercise.documents.length !== spec.documents) critical.push(`documents: ${exercise.documents.length}, expected ${spec.documents}`);
  for (const [at, doc] of exercise.documents.entries()) {
    const words = wordCount(doc.text);
    const range = spec.documentWords!;
    if (words < range.min * 0.75 || words > range.max * 1.3) critical.push(`document ${at + 1}: ${words} words`);
  }
  for (const number of [spec.min, ...(spec.max ? [spec.max] : [])])
    if (!new RegExp(`(?<![\\d])${number}(?![\\d])`).test(exercise.instructions)) critical.push(`length ${number} not in the consigne`);
  return { critical, words: exercise.documents.map((doc: { text: string }) => wordCount(doc.text)) };
}

async function runRecipe(cell: (typeof cells)[number], worker: unknown): Promise<CellResult> {
  void worker;
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({ owner: "eval", recipe: recipes.WRITING_RECIPE, provider: "codex-cli", input: cell.input, deadlineMs: 10 * 60_000 });
  let status = "";
  while (!["completed", "failed"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
  }
  const completeMs = Date.now() - startedAt;
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  const repairs = rows.filter((row) => /~(r|a)\d/.test(row.key)).length;
  const result = await engine.readGenerationResult(id);
  const base = { id: cell.id, input: cell.input, completeMs, calls: current, repairs };
  if (!result) {
    const error = JSON.parse(job.telemetryJson || "{}").error as string | undefined;
    return { ...base, status: "failed", firstContentMs: null, critical: [error ?? "no result"], notes: [], error };
  }
  const value = result.value as { exercise: any };
  const checked = inspect(value.exercise, cell.input as { exam: string; task: string });
  // The documents are the first thing a learner can read; with none, the consigne is.
  const documentRows = rows.filter((row) => row.key === "documents" || row.key.startsWith("documents~"));
  const hasDocuments = value.exercise.documents.length > 0;
  const firstContentMs = hasDocuments && documentRows.length
    ? Math.max(...documentRows.filter((row) => row.status === "completed").map((row) => row.updatedAt.getTime())) - job.createdAt.getTime()
    : completeMs;
  return {
    ...base,
    status: checked.critical.length ? "failed" : "usable",
    firstContentMs,
    critical: checked.critical,
    notes: [...result.defects.map((defect) => `${defect.severity} ${defect.code}${defect.path ? `[${defect.path}]` : ""}`), `words ${checked.words.join("/") || "-"}`],
    exercise: value.exercise,
  };
}

async function runLegacy(cell: (typeof cells)[number]): Promise<CellResult> {
  const [{ providerStatus }, { runAIJob }, { generateActivityAttempt }, { activityPreparationSnapshot }, onDemandRoute, { requireExercise }] = await Promise.all([
    import("../src/lib/ai/client"),
    import("../src/lib/ai/request-queue"),
    import("../src/lib/server/scheduled-activities"),
    import("../src/lib/server/activity-preparation"),
    import("../src/app/api/scheduled-activities/on-demand/route"),
    import("../src/lib/schedule/read-exercise"),
  ]);
  void providerStatus;
  const input = cell.input as { exam: string; task: string; level: string; topic?: string };
  const response = await onDemandRoute.POST(
    new Request("http://live-eval.invalid/api/scheduled-activities/on-demand", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        requestId: randomUUID(),
        dateKey: new Date().toISOString().slice(0, 10),
        skill: "writing",
        format: "writing",
        writingExam: input.exam,
        writingTask: input.task,
        level: input.level,
        topic: input.topic,
        minutes: 20,
      }),
    }),
  );
  const body = (await response.json()) as { scheduleId: string; activityId: string; error?: string };
  if (!response.ok) throw new Error(`Could not create the activity: ${body.error}`);
  const startedAt = Date.now();
  const requestId = randomUUID();
  const { attempt } = await runAIJob(`Live eval legacy ${cell.id}`, () =>
    generateActivityAttempt({ scheduleId: body.scheduleId, activityId: body.activityId, requestId, provider: "codex-cli" }),
  );
  const completeMs = Date.now() - startedAt;
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: (attempt as { id: string }).id } });
  const exercise = requireExercise(row) as any;
  const checked = inspect(exercise, input);
  const round = activityPreparationSnapshot(requestId)?.round;
  return {
    id: cell.id,
    input: cell.input,
    status: checked.critical.length ? "failed" : "usable",
    completeMs,
    firstContentMs: completeMs,
    calls: current,
    repairs: round ? round - 1 : 0,
    critical: checked.critical,
    notes: [`words ${checked.words.join("/") || "-"}`],
    exercise,
  };
}

const worker = legacy ? null : createGenerationWorker({ recipes: new Map([[recipes.WRITING_RECIPE, engine.compileGenerationRecipe(recipes.writingRecipe)]]), pollMs: 250 });
const startedAt = new Date().toISOString();
const results: CellResult[] = [];
let stoppedEarly: string | undefined;
for (const [at, cell] of cells.entries()) {
  if (totalCalls >= maxCalls) {
    stoppedEarly = `Call budget of ${maxCalls} reached before ${cell.id}.`;
    break;
  }
  current = [];
  console.log(`[${at + 1}/${cells.length}] ${cell.id}`);
  let result: CellResult;
  try {
    result = legacy ? await runLegacy(cell) : await runRecipe(cell, worker);
  } catch (error) {
    result = { id: cell.id, input: cell.input, status: "failed", completeMs: null, firstContentMs: null, calls: current, repairs: 0, critical: [], notes: [], error: error instanceof Error ? error.message.slice(0, 400) : "failed" };
  }
  console.log(`  ${result.status}${result.completeMs === null ? "" : ` in ${(result.completeMs / 1000).toFixed(1)}s`} (first content ${result.firstContentMs === null ? "n/a" : `${(result.firstContentMs / 1000).toFixed(1)}s`}), ${result.calls.length} call(s), ${result.repairs} repair row(s)${result.critical.length || result.error ? ` — ${[...result.critical, result.error ?? ""].filter(Boolean).join("; ")}` : ""}`);
  results.push(result);
}
await worker?.close();

const usable = results.filter((result) => result.status === "usable");
const complete = usable.flatMap((result) => (result.completeMs === null ? [] : [result.completeMs]));
const first = usable.flatMap((result) => (result.firstContentMs === null ? [] : [result.firstContentMs]));
const seconds = (ms: number | null) => (ms === null ? "n/a" : `${(ms / 1000).toFixed(1)}s`);
const mean = (list: number[]) => (list.length ? list.reduce((sum, item) => sum + item, 0) / list.length : 0);
const waitOf = (result: CellResult) => result.calls.reduce((sum, call) => sum + (call.queueWaitMs ?? 0), 0);
const callMsOf = (result: CellResult) => result.calls.reduce((sum, call) => sum + call.durationMs, 0);
const withoutWait = usable.flatMap((result) => (result.completeMs === null ? [] : [result.completeMs - waitOf(result)]));
const summary = {
  queueWait: {
    totalMs: results.reduce((sum, result) => sum + waitOf(result), 0),
    maxMsOneCell: Math.max(0, ...results.map(waitOf)),
    callsThatWaited: results.flatMap((result) => result.calls).filter((call) => (call.queueWaitMs ?? 0) > 500).length,
  },
  callMsPerCell: { p50: percentile(results.map(callMsOf), 0.5), p90: percentile(results.map(callMsOf), 0.9), max: Math.max(0, ...results.map(callMsOf)) },
  completeMinusQueueWaitMs: { p50: percentile(withoutWait, 0.5), p90: percentile(withoutWait, 0.9), max: withoutWait.length ? Math.max(...withoutWait) : null },
  path: legacy ? "legacy" : "recipe",
  cells: results.length,
  usable: usable.length,
  criticalDefects: results.reduce((sum, result) => sum + result.critical.length, 0),
  completeMs: { p50: percentile(complete, 0.5), p90: percentile(complete, 0.9), max: complete.length ? Math.max(...complete) : null, over45s: complete.filter((ms) => ms > 45_000).length },
  firstContentMs: { p50: percentile(first, 0.5), p90: percentile(first, 0.9), max: first.length ? Math.max(...first) : null, over30s: first.filter((ms) => ms > 30_000).length },
  callsPerCell: mean(results.map((result) => result.calls.length)),
  maxCalls: Math.max(0, ...results.map((result) => result.calls.length)),
  repairRowsPerCell: mean(results.map((result) => result.repairs)),
  maxRepairRows: Math.max(0, ...results.map((result) => result.repairs)),
  callsFailed: results.flatMap((result) => result.calls).filter((call) => call.outcome !== "ok").length,
  stoppedEarly,
};
console.log(JSON.stringify(summary, null, 2));

mkdirSync(reportDirectory, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const stem = path.join(reportDirectory, `writing-${legacy ? "legacy" : "recipe"}-${stamp}`);
writeFileSync(`${stem}.json`, JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), summary, results }, null, 2));
// For a person to read: the content of every cell.
const reading = results.map((result) => {
  const exercise = result.exercise as { title: string; activityMission?: string; instructions: string; instructionsEnglish?: string; documents: { title?: string; text: string }[]; hints: string[]; suggestedWords: number } | undefined;
  return [
    `## ${result.id} — ${result.status} — ${seconds(result.completeMs)}, ${result.calls.length} call(s)`,
    `Input: ${JSON.stringify(result.input)}`,
    result.critical.length || result.error ? `Problems: ${[...result.critical, result.error ?? ""].filter(Boolean).join("; ")}` : "",
    exercise
      ? [
          `**${exercise.title}**`,
          `Mission: ${exercise.activityMission ?? ""}`,
          `Consigne: ${exercise.instructions}`,
          `English: ${exercise.instructionsEnglish ?? ""}`,
          ...exercise.documents.map((doc, at) => `Document ${at + 1} — ${doc.title ?? ""} (${wordCount(doc.text)} mots)\n${doc.text}`),
          `Hints: ${exercise.hints.join(" | ")}`,
          `Suggested words: ${exercise.suggestedWords}. Notes: ${result.notes.join("; ")}`,
        ].join("\n")
      : "",
    "",
  ].join("\n");
});
writeFileSync(`${stem}.md`, `# Writing live run (${summary.path})\n\n${reading.join("\n")}`);
console.log(`Report: ${stem}.json\nReading copy: ${stem}.md`);
process.exit(0);
