// Chunk 5.3 eval: the questions recipe on one reading and one listening document, through
// the throwaway database prepared by scripts/live-eval.mjs (run it with --questions).
// Codex only. Prints calls, tries, time and defects per part, and writes the JSON.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : "";

const [{ db }, { compileGenerationRecipe, readGenerationResult }, { enqueueGenerationJob }, { createGenerationWorker }, recipes, documents, { onGenerationCall }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/runner/jobs"),
    import("../src/lib/generation/runner/worker"),
    import("../src/lib/generation/recipes/questions"),
    import("../src/lib/generation/eval/question-documents"),
    import("../src/lib/ai/telemetry"),
  ]);

const calls: unknown[] = [];
onGenerationCall((call) => calls.push(call));
const worker = createGenerationWorker({
  recipes: new Map([[recipes.QUESTIONS_RECIPE, compileGenerationRecipe(recipes.questionsRecipe)]]),
  pollMs: 500,
});

const cases = [
  { id: "reading", input: documents.evalReadingInput },
  { id: "listening", input: documents.evalListeningInput },
].filter((item) => !only || item.id === only);

const results = [];
for (const item of cases) {
  const before = calls.length;
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({
    owner: "eval",
    recipe: recipes.QUESTIONS_RECIPE,
    provider: "codex-cli",
    input: item.input,
    deadlineMs: 15 * 60_000,
  });
  console.log(`[${item.id}] job ${id}`);
  let status = "";
  while (!["completed", "failed"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
  }
  const completeMs = Date.now() - startedAt;
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const parts = await db.generationPart.findMany({ where: { jobId: id }, orderBy: { createdAt: "asc" } });
  const tries = parts.map((part) => {
    const timings = JSON.parse(part.timingsJson || "{}") as {
      calls?: Record<string, { attempts: number; state: string }>;
    };
    const receipts = Object.values(timings.calls ?? {});
    return {
      key: part.key,
      status: part.status,
      defects: JSON.parse(part.defectsJson || "[]"),
      providerCalls: receipts.reduce((sum, receipt) => sum + receipt.attempts, 0),
      repeatedCalls: receipts.filter((receipt) => receipt.attempts > 1).length,
    };
  });
  const result = await readGenerationResult(id);
  results.push({
    case: item.id,
    jobId: id,
    status,
    completeMs,
    error: JSON.parse(job.telemetryJson || "{}").error,
    generationCalls: calls.slice(before),
    tries,
    result,
  });
  console.log(
    `  ${status} in ${(completeMs / 1000).toFixed(1)}s; rows: ${tries.map((t) => `${t.key}[${t.status}, ${t.providerCalls} call(s)]`).join(", ")}`,
  );
}
await worker.close();
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `questions-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify(results, null, 2));
console.log(`Report: ${file}`);
process.exit(0);
