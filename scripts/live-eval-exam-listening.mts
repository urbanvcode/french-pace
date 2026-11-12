// Chunk 13.5, listening side: numbers for the user's flag decision, started by
// `scripts/live-eval-exam-comprehension.mjs --listening`. Free Luna only, and never any audio.
//   --mode engine: listening series through the real /api/exams/generate, text steps only.
//     After each text batch the throwaway draft gets a placeholder audio entry, so the route goes on
//     to the next text batch instead of rendering sound. Each shipped batch is then read again by
//     the 5.9 review as a check, on both paths.
//   --mode reportage: the engine alone on TEF two-question reportages (only in a full exam).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import "../tests/helpers/server-only-stub";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-exam-comprehension.mjs --listening with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR!;
const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const mode = arg("--mode") ?? "engine";
if (mode === "legacy") {
  console.error("--mode legacy is not available: the old path was removed in 14.2; there is only the engine now.");
  process.exit(1);
}
const MODEL = "gpt-6-luna";

const [{ db }, { onGenerationCall }, generateRoute, recipe, competency, providers, config, engine] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/telemetry"),
  import("../src/app/api/exams/generate/route"),
  import("../src/lib/generation/recipes/exam-listening"),
  import("../src/lib/competency-exam"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/config"),
  import("../src/lib/server/exam-engine"),
]);
type Config = import("../src/lib/competency-exam").Config;
type Unit = import("../src/lib/competency-exam").Unit;
type Plan = import("../src/lib/competency-exam").Plan;

for (const stage of config.GENERATION_STAGES)
  if (config.resolveGenerationConfig({ provider: "codex-cli", stage }).model !== MODEL) {
    console.error(`Refusing: Codex isn't on ${MODEL} for ${stage}.`);
    process.exit(2);
  }
type Call = { model: string | null; outcome: string; durationMs: number; stage?: string | null; feature?: string };
const calls: Call[] = [];
onGenerationCall((record) => {
  if (record.model && record.model !== MODEL) {
    console.error(`Refusing: a call went to ${record.model}.`);
    process.exit(2);
  }
  calls.push(record as Call);
});
const luna = providers.GENERATION_PROVIDERS["codex-cli"];
// Nothing here may render sound: any audio import would be a mistake, so the audio module is never called.
const post = (body: unknown) => new Request("http://localhost/api/exams/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** The 5.9 review as it ships, on a finished listening batch. */
async function reviewBatch(units: Unit[], plan: Plan[], c: Config) {
  const part = recipe.examListeningReviewPart();
  const questions = units.flatMap((unit) => unit.questions);
  const document = recipe.listeningReviewDocument(units, plan, questions);
  return (await part.run({
    input: null,
    deps: { document, questions: { items: questions, found: [] } },
    jobInput: { config: c, plan },
    signal: new AbortController().signal,
    repair: null,
    complete: async (request) => {
      const result = await luna.complete({ ...request, stage: "review" });
      if (result.model !== MODEL) process.exit(2);
      return result;
    },
  })) as { code: string; severity: string; path?: string; message: string }[];
}

const placeholder = { url: "/api/exams/assets/eval-placeholder.wav", duration: 1, segments: [] };

async function series(id: string, c: Config) {
  const plan = competency.blueprint(c);
  const start = (await (await generateRoute.POST(post({ config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  let completed = 0;
  const batches = [];
  let failures = 0;
  while (completed < plan.length && failures < 3) {
    const before = calls.length;
    const at = Date.now();
    const response = await generateRoute.POST(post({ config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: completed }));
    const body = (await response.json()) as { completed?: number; error?: string };
    const mine = calls.slice(before);
    const unitIds = plan.slice(completed, completed + 3).map((unit) => unit.id);
    const row: Record<string, unknown> = { units: unitIds, ok: response.ok, error: response.ok ? undefined : body.error, ms: Date.now() - at, calls: mine.length, stages: mine.map((call) => call.stage ?? call.feature ?? "?"), callMs: mine.map((call) => Math.round(call.durationMs)) };
    batches.push(row);
    console.log(`${id} ${unitIds} · ${response.ok ? "ok" : "FAILED"} · ${((row.ms as number) / 1000).toFixed(1)} s · ${mine.length} calls${response.ok ? "" : ` · ${body.error}`}`);
    if (!response.ok) {
      failures++;
      continue;
    }
    const draft = await db.practiceSession.findUniqueOrThrow({ where: { id: start.draftId } });
    const units = JSON.parse(draft.questionsJson) as Unit[];
    const shipped = units.filter((unit) => unitIds.includes(unit.id));
    try {
      row.check = await reviewBatch(shipped, plan.filter((unit) => unitIds.includes(unit.id)), c);
    } catch (error) {
      row.check = { error: String(error) };
    }
    row.shipped = shipped;
    // A placeholder in the throwaway draft, so the route's next step is text, never sound.
    await db.practiceSession.update({
      where: { id: start.draftId },
      data: { questionsJson: JSON.stringify(units.map((unit) => ({ ...unit, audio: unit.audio ?? placeholder, ...(unit.visualOptions.length ? { visualUrls: unit.visualUrls ?? ["placeholder"] } : {}) }))) },
    });
    completed = units.length;
  }
  return { cell: id, config: c, mode, batches };
}

mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `exam-listening-${mode}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
const cfg = (exam: "tcf" | "tef", level: Config["level"]): Config => ({ exam, skill: "listening", scope: "short", level, theme: "", instructions: "" });
const results = [];
if (mode === "reportage") {
  // TEF two-question reportages and the miscellaneous part exist only in a full exam: the engine alone, by job.
  const c: Config = { exam: "tef", skill: "listening", scope: "full", level: "B1", theme: "", instructions: "" };
  const plan = competency.blueprint(c).filter((unit) => unit.type === "reportage").slice(0, 6);
  const batches = [];
  for (let at = 0; at < plan.length; at += 3) {
    const slice = plan.slice(at, at + 3);
    const before = calls.length;
    const started = Date.now();
    let units: Unit[] = [];
    let error = "";
    try {
      units = await engine.listeningBatchOnEngine(c, slice, [], "codex-cli");
    } catch (e) {
      error = String(e);
    }
    const mine = calls.slice(before);
    const row: Record<string, unknown> = { units: slice.map((unit) => unit.id), ok: !error, error, ms: Date.now() - started, calls: mine.length, stages: mine.map((call) => call.stage ?? "?") };
    if (units.length) row.check = await reviewBatch(units, slice, c).catch((e) => ({ error: String(e) }));
    row.shipped = units;
    batches.push(row);
    console.log(`tef-reportage ${row.units} · ${error ? `FAILED · ${error}` : "ok"} · ${((row.ms as number) / 1000).toFixed(1)} s · ${mine.length} calls`);
  }
  results.push({ cell: "tef-reportage-full", config: c, mode, batches });
} else
  for (const [id, c] of [["tcf-short-B1", cfg("tcf", "B1")], ["tef-short-B1", cfg("tef", "B1")]] as const) {
    results.push(await series(id, c));
    writeFileSync(file, JSON.stringify({ mode, results }, null, 2));
  }
writeFileSync(file, JSON.stringify({ mode, results }, null, 2));
console.log(`report: ${file}`);
await engine.closeExamEngine();
process.exit(0);
