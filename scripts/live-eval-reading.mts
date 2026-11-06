// Chunk 6.1 eval: the reading recipe, one job at a time, through the throwaway database
// prepared by scripts/live-eval.mjs (run it with --reading --set tuning|held). Codex only.
// Prints calls, repairs and times per cell, and writes the JSON with the generated content.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { keyLengthCounts } from "../src/lib/generation/eval/key-length";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const set = option("--set", "tuning");
const only = option("--only");
const maxCalls = Number(option("--max-calls", "40"));

const [{ db }, { compileGenerationRecipe, readGenerationResult }, { enqueueGenerationJob }, { createGenerationWorker }, recipes, cells, content, { onGenerationCall }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/runner/jobs"),
    import("../src/lib/generation/runner/worker"),
    import("../src/lib/generation/recipes/reading"),
    import("../src/lib/generation/eval/reading-cells"),
    import("../src/lib/schedule/activity-content"),
    import("../src/lib/ai/telemetry"),
  ]);

type Exercise = import("../src/lib/schedule/activity-content").ActivityExercise;
const calls: { stage?: string; part?: string; durationMs?: number; queueWaitMs?: number; ok?: boolean }[] = [];
onGenerationCall((call) => calls.push(call as (typeof calls)[number]));
const worker = createGenerationWorker({
  recipes: new Map([[recipes.READING_RECIPE, compileGenerationRecipe(recipes.readingRecipe)]]),
  pollMs: 200,
});

const chosen = (set === "fresh" ? cells.readingFreshCells : set === "held" ? cells.readingHeldCells : cells.readingTuningCells).filter((cell) => !only || only.split(",").includes(cell.id));
const done = new Map<string, Exercise>();
/** A chain's versions, oldest first, each with the first two questions marked wrong. */
function versionsOf(id: string | undefined): { exercise: Exercise; verdicts: Record<string, string> }[] {
  const cell = chosen.find((item) => item.id === id);
  const exercise = id ? done.get(id) : undefined;
  if (!cell || !exercise || exercise.format !== "reading") return [];
  const verdicts = Object.fromEntries(exercise.questions.map((question, index) => [question.id, index < 2 ? "incorrect" : "correct"]));
  return [...versionsOf(cell.follows), { exercise, verdicts }];
}

const results = [];
let limited = false;
for (const cell of chosen) {
  if (limited) {
    results.push({ cell, status: "skipped" });
    continue;
  }
  if (calls.length >= maxCalls) {
    console.log(`Stopped: ${calls.length} calls reached the limit of ${maxCalls}.`);
    results.push({ cell, status: "skipped" });
    continue;
  }
  const before = calls.length;
  const practiced = versionsOf(cell.follows);
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({
    owner: "eval",
    recipe: recipes.READING_RECIPE,
    provider: "codex-cli",
    input: {
      activity: cells.readingActivity(cell),
      practiced,
      recent: [...practiced].reverse().map((item) => item.exercise),
      variant: cell.id,
    },
    deadlineMs: 15 * 60_000,
  });
  let status = "";
  let firstContentMs: number | null = null;
  while (!["completed", "failed"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
    if (firstContentMs === null) {
      const rows = await db.generationPart.findMany({ where: { jobId: id, status: "completed" } });
      // First content: a document that passed its checks, so one the questions were asked of.
      const ready = rows.filter((row) => row.key === "document" || row.key.startsWith("document~"));
      if (ready.some((row) => JSON.parse(row.outputJson || "{}")?.value?.found?.length === 0)) firstContentMs = Date.now() - startedAt;
    }
  }
  const completeMs = Date.now() - startedAt;
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const rows = await db.generationPart.findMany({ where: { jobId: id }, orderBy: { createdAt: "asc" } });
  const tries = rows.map((row) => {
    const timings = JSON.parse(row.timingsJson || "{}") as { calls?: Record<string, { attempts: number }> };
    return {
      key: row.key,
      status: row.status,
      defects: JSON.parse(row.defectsJson || "[]"),
      providerCalls: Object.values(timings.calls ?? {}).reduce((sum, receipt) => sum + receipt.attempts, 0),
    };
  });
  // Every quote the recipe corrected, on every try, with its question as it was then.
  const snapped = rows
    .filter((row) => /^questions/u.test(row.key) && row.outputJson)
    .flatMap((row) => {
      const items = (JSON.parse(row.outputJson!)?.value?.items ?? []) as {
        id: string;
        prompt: { text: string };
        options?: string[];
        correctIndex?: number;
        rationale: { evidence: { quote?: string; snappedFrom?: string }[] };
      }[];
      return items.flatMap((item) =>
        item.rationale.evidence.flatMap((entry) =>
          entry.snappedFrom
            ? [{ row: row.key, id: item.id, stem: item.prompt.text, key: item.options?.[item.correctIndex ?? 0], from: entry.snappedFrom, to: entry.quote }]
            : [],
        ),
      );
    });
  // Every schema version the recipe corrected, on every try.
  const versionsFixed = rows
    .filter((row) => /^questions/u.test(row.key) && row.outputJson)
    .flatMap((row) =>
      ((JSON.parse(row.outputJson!)?.value?.items ?? []) as { id: string; versionFrom?: unknown }[]).flatMap((item) =>
        item.versionFrom === undefined ? [] : [{ row: row.key, id: item.id, from: item.versionFrom }],
      ),
    );
  // What the length fit did on every try, later tries last; the last record of an id is what shipped.
  const lengthFit = rows
    .filter((row) => /^questions/u.test(row.key) && row.outputJson)
    .flatMap((row) => ((JSON.parse(row.outputJson!)?.value?.lengthFit ?? []) as { id: string }[]).map((entry) => ({ row: row.key, ...entry })));
  const result = await readGenerationResult(id);
  const value = result?.value as { exercise: Exercise; reviewed: boolean; positions: number[] } | undefined;
  const criticalDefects: string[] = [];
  if (value) {
    try {
      content.validateNewReadingQuiz(content.validateActivityExercise(value.exercise), cell.passages);
      done.set(cell.id, value.exercise);
    } catch (error) {
      criticalDefects.push(error instanceof Error ? error.message.slice(0, 300) : "invalid exercise");
    }
    if (!value.reviewed) criticalDefects.push("not reviewed");
  }
  const made = calls.slice(before);
  const exercise = value?.exercise.format === "reading" ? value.exercise : null;
  const row = {
    cell,
    jobId: id,
    status: status === "completed" && !criticalDefects.length ? "usable" : "failed",
    error: JSON.parse(job.telemetryJson || "{}").error,
    firstContentMs,
    completeMs,
    calls: made.length,
    documentRepairs: tries.filter((t) => /^document~/u.test(t.key)).length,
    questionRepairs: tries.filter((t) => /^questions~/u.test(t.key) && !/~drop$/u.test(t.key)).length,
    reviewCalls: made.filter((call) => call.stage === "review").length,
    dropped: tries.filter((t) => /~drop$/u.test(t.key)).length,
    snapped,
    versionsFixed,
    lengthFit,
    questionCount: exercise?.questions.length ?? 0,
    questionsWithEnglish: exercise?.questions.filter((question) => question.questionEnglish).length ?? 0,
    positions: value?.positions,
    criticalDefects,
    defects: result?.defects ?? [],
    tries,
    generationCalls: made,
    exercise: value?.exercise,
  };
  results.push(row);
  if (made.some((call) => (call as { errorKind?: string }).errorKind === "rate_limit")) {
    limited = true;
    console.log(`Stopped: a usage-limit error in ${cell.id}.`);
  }
  console.log(
    `${cell.id}: ${row.status} first ${firstContentMs === null ? "-" : (firstContentMs / 1000).toFixed(1)}s complete ${(completeMs / 1000).toFixed(1)}s, ${row.calls} calls, repairs doc ${row.documentRepairs} questions ${row.questionRepairs}, dropped ${row.dropped}, ${row.questionCount} questions${row.error ? `, error: ${String(row.error).slice(0, 200)}` : ""}`,
  );
}
await worker.close();

const ran = results.filter((row) => row.status !== "skipped") as Extract<(typeof results)[number], { calls: number }>[];
const pick = (values: number[], share: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] : null;
};
const choices = ran.flatMap((row) => (row.exercise?.format === "reading" ? row.exercise.questions : []));
const summary = {
  set,
  cells: ran.length,
  usable: ran.filter((row) => row.status === "usable").length,
  firstContentP50: pick(ran.flatMap((row) => row.firstContentMs ?? []), 0.5),
  firstContentP90: pick(ran.flatMap((row) => row.firstContentMs ?? []), 0.9),
  firstContentOver40s: ran.filter((row) => (row.firstContentMs ?? Infinity) > 40_000).length,
  completeP50: pick(ran.map((row) => row.completeMs), 0.5),
  completeP90: pick(ran.map((row) => row.completeMs), 0.9),
  completeMax: pick(ran.map((row) => row.completeMs), 1),
  completeOver100s: ran.filter((row) => row.completeMs > 100_000).length,
  callsAverage: ran.reduce((sum, row) => sum + row.calls, 0) / (ran.length || 1),
  callsOver4: ran.filter((row) => row.calls > 4).length,
  repairsAverage: ran.reduce((sum, row) => sum + row.documentRepairs + row.questionRepairs, 0) / (ran.length || 1),
  repairsOver2: ran.filter((row) => row.documentRepairs + row.questionRepairs > 2).length,
  dropped: ran.reduce((sum, row) => sum + row.dropped, 0),
  // By chance a key is the longest option about one time in four.
  snappedQuotes: ran.reduce((sum, row) => sum + new Set(row.snapped.map((entry) => `${entry.id}:${entry.from}`)).size, 0),
  versionsFixed: ran.reduce((sum, row) => sum + row.versionsFixed.length, 0),
  cellsWithVersionsFixed: ran.filter((row) => row.versionsFixed.length).length,
  queueWaitMs: ran.reduce((sum, row) => sum + row.generationCalls.reduce((total, call) => total + (call.queueWaitMs ?? 0), 0), 0),
  questions: choices.length,
  keysLongest: choices.filter((question) => question.options[question.correctIndex].length > Math.max(...question.options.filter((_, index) => index !== question.correctIndex).map((option) => option.length))).length,
  // Reading has only four-option questions, so no question is left out of this count.
  keyLength: keyLengthCounts(choices),
  totalCalls: calls.length,
};
console.log(JSON.stringify(summary, null, 2));
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `reading-${set}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
console.log(`Report: ${file}`);
process.exit(0);
