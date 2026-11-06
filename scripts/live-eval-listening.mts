// Chunk 6.2 eval: the listening document (source, cast and plan, spoken words) through the
// throwaway database prepared by scripts/live-eval.mjs (run it with --listening). Codex only.
// --max-calls is a hard stop: past it no call leaves the wrapper below, the job in progress
// fails and nothing else starts. So does the first usage-limit error. Writes the documents to the report, for reading.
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
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const only = arg("--only")?.split(",") ?? [];
const repeat = Number(arg("--repeat") ?? 1);
const maxCalls = Number(arg("--max-calls") ?? 12);
// More than one job at once is for quality, calls and repairs. Its times aren't clean.
const jobsAtOnce = Number(arg("--jobs") ?? 1);
type Reasoning = import("../src/lib/generation/config").CodexReasoning;
const reasoning = {
  ...(arg("--plan-reasoning") ? { plan: arg("--plan-reasoning") as Reasoning } : {}),
  ...(arg("--document-reasoning") ? { document: arg("--document-reasoning") as Reasoning } : {}),
};

const [{ db }, { compileGenerationRecipe, readGenerationResult }, { enqueueGenerationJob }, { createGenerationWorker }, recipes, cases, { onGenerationCall }, factual, scenes, ambience, providers, { isLimitError }, { briefFormatRules }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/runner/jobs"),
    import("../src/lib/generation/runner/worker"),
    import("../src/lib/generation/recipes/listening"),
    import("../src/lib/generation/eval/listening-cases"),
    import("../src/lib/ai/telemetry"),
    import("../src/lib/server/listening-factual-source"),
    import("../src/lib/schedule/listening-production"),
    import("../src/lib/server/listening-ambience"),
    import("../src/lib/generation/providers"),
    import("../src/lib/generation/providers/errors"),
    import("../src/lib/schedule/thread-context"),
  ]);

type Exercise = import("../src/lib/schedule/listening-content").ListeningExercise;
type Scene = import("../src/lib/listening-scene").ListeningScene;
const calls: { job?: string | null; durationMs: number; part?: string }[] = [];
onGenerationCall((call) => {
  calls.push(call);
  if (call.durationMs > 90_000) console.log(`  SLOW CALL ${(call.durationMs / 1000).toFixed(0)}s on ${call.part}`);
});

const usedFixture = new Set<string>();
const loadSource: import("../src/lib/generation/recipes/listening").SourceLoader = async (activity, generate) => {
  try {
    return await factual.listeningFactualSource(activity, generate);
  } catch (error) {
    if (activity.listeningPresentation !== "news") throw error;
    usedFixture.add(activity.id);
    console.log(`  real news lookup failed (${(error as Error).message}); using the fixture`);
    return cases.evalNewsSourceFixture;
  }
};
const realProvider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const budgeted: import("../src/lib/generation/providers/types").GenerationProvider = {
  ...realProvider,
  capabilities: (...args) => realProvider.capabilities(...args),
  status: (...args) => realProvider.status(...args),
  async complete(request) {
    if (stopReason) throw new Error(stopReason);
    if (sent >= maxCalls) {
      stopReason = `Call budget reached (${sent}/${maxCalls}).`;
      throw new Error(stopReason);
    }
    sent += 1;
    try {
      return await realProvider.complete(request);
    } catch (error) {
      if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
      throw error;
    }
  },
};
const recipe = { ...recipes.listeningDocumentRecipeFor(loadSource, reasoning), provider: budgeted };
const worker = createGenerationWorker({
  recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
  pollMs: 100,
});

const availableScenes = Object.keys(await ambience.availableListeningAmbience()) as Scene[];
const done = new Map<string, Exercise>();
const results: unknown[] = [];
// In the order asked for, so a budget cuts off what matters least.
const selected = only.length ? only.flatMap((id) => cases.listeningEvalCases.filter((item) => item.id === id)) : cases.listeningEvalCases;

const seconds = (ms: number) => Number((ms / 1000).toFixed(1));
type Case = (typeof selected)[number];
async function runCase(item: Case, round: number) {
  {
    if (stopReason || sent >= maxCalls) {
      console.log(`${stopReason || `Call budget reached (${sent}/${maxCalls}).`} Skipping ${item.id}#${round}.`);
      return;
    }
    const currentCase = `${item.id}#${round}`;
    const earlierId = item.continues ?? item.newVersionOf;
    const earlier = earlierId ? done.get(earlierId) : undefined;
    if (earlierId && !earlier) {
      console.log(`[${currentCase}] skipped: ${earlierId} has no document.`);
      return;
    }
    const startedAt = Date.now();
    const id = await enqueueGenerationJob({
      owner: "eval",
      recipe: recipes.LISTENING_RECIPE,
      provider: "codex-cli",
      input: {
        activity: item.activity,
        requestId: `eval-${currentCase}-${startedAt}`,
        recent: earlier ? [earlier] : [],
        storyVersions: item.continues && earlier ? [earlier] : [],
        availableScenes,
        preferredScenes: scenes.preferredListeningScenes(earlier ? [earlier] : [], availableScenes, currentCase),
        // The day's rules, as `threadContextFor` gives them. No earlier step exists in this eval.
        threadContext: briefFormatRules(item.activity),
        sameDay: [],
      },
      deadlineMs: 10 * 60_000,
    });
    let status = "";
    while (!["completed", "failed"].includes(status)) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
    }
    const completeMs = Date.now() - startedAt;
    const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
    const parts = await db.generationPart.findMany({ where: { jobId: id }, orderBy: { createdAt: "asc" } });
    const tries = parts.map((part) => {
      const receipts = Object.values((JSON.parse(part.timingsJson || "{}") as { calls?: Record<string, { attempts: number }> }).calls ?? {});
      const defects = JSON.parse(part.defectsJson || "[]") as { code: string; severity: string; message: string }[];
      return {
        key: part.key,
        status: part.status,
        endMs: part.updatedAt.getTime() - startedAt,
        spentMs: part.updatedAt.getTime() - part.createdAt.getTime(),
        providerCalls: receipts.reduce((sum, receipt) => sum + receipt.attempts, 0),
        defects: defects.map(({ code, severity, message }) => ({ code, severity, message })),
      };
    });
    // The learner can only hear the document that ships, so this is the "first content" time.
    const lastDocument = tries.filter((attempt) => attempt.key.startsWith("document") && attempt.status === "completed").at(-1);
    const firstUsable = tries.find(
      (row) => row.key.startsWith("document") && row.status === "completed" && !row.defects.some((defect) => defect.severity === "critical"),
    );
    const result = await readGenerationResult(id);
    const value = result?.value as import("../src/lib/generation/recipes/listening").ListeningDocumentResult | undefined;
    if (value && round === 1) done.set(item.id, { ...value.document, questions: [] } as unknown as Exercise);
    const spoken = value?.document.turns.map((turn) => turn.text).join(" ") ?? "";
    const words = item.activity.brief?.targets.words ?? [];
    const row = {
      case: currentCase,
      jobId: id,
      status,
      firstContentS: status === "completed" && lastDocument ? seconds(lastDocument.endMs) : null,
      firstUsableDraftS: firstUsable ? seconds(firstUsable.endMs) : null,
      sameSpeakerInARow: (value?.document.turns ?? []).filter((turn, index, all) => index > 0 && all[index - 1].speakerId === turn.speakerId).length,
      completeS: seconds(completeMs),
      calls: calls.filter((call) => call.job === id).length,
      repairs: tries.filter((attempt) => /~r\d/.test(attempt.key)).length,
      defects: tries.flatMap((attempt) => attempt.defects.map((defect) => `${attempt.key}:${defect.code}:${defect.severity}`)),
      missingWords: words.filter((word) => !spoken.toLocaleLowerCase("fr").includes(word.toLocaleLowerCase("fr"))),
      speakers: value?.document.speakers.length ?? 0,
      turns: value?.document.turns.length ?? 0,
      chars: spoken.length,
      adjustments: value?.adjustments ?? [],
      remarks: value?.remarks ?? [],
      usedFixture: usedFixture.has(item.activity.id),
      error: JSON.parse(job.telemetryJson || "{}").error,
      generationCalls: calls.filter((call) => call.job === id),
      tries,
      result: value,
    };
    results.push(row);
    console.log(
      `[${currentCase}] ${status} first ${row.firstContentS ?? "-"}s (draft ${row.firstUsableDraftS ?? "-"}s), end ${row.completeS}s, ${row.calls} call(s), ${row.repairs} repair(s), ${row.turns} turns, ${row.chars} chars, ${row.sameSpeakerInARow} same-speaker${row.defects.length ? `; ${row.defects.join(", ")}` : ""}${row.missingWords.length ? `; missing words ${row.missingWords.join(", ")}` : ""}${row.remarks.length ? `; remarks ${row.remarks.map((remark) => remark.code).join(", ")}` : ""}${row.usedFixture ? "; FIXTURE SOURCE" : ""}`,
    );
  }
}

/** Runs the list with `jobsAtOnce` at a time. */
async function pool(tasks: (() => Promise<void>)[]) {
  let next = 0;
  await Promise.all(
    Array.from({ length: jobsAtOnce }, async () => {
      while (next < tasks.length) await tasks[next++]();
    }),
  );
}
const rounds = Array.from({ length: repeat }, (_, index) => index + 1);
const tasksOf = (list: Case[]) => rounds.flatMap((round) => list.map((item) => () => runCase(item, round)));
// A new version needs the document it follows, so those come after the rest.
await pool(tasksOf(selected.filter((item) => !item.continues && !item.newVersionOf)));
await pool(tasksOf(selected.filter((item) => item.continues || item.newVersionOf)));
await worker.close();
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `listening-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify(results, null, 2));
console.log(`Total ${sent} call(s) sent, budget ${maxCalls}.${stopReason ? ` Stopped: ${stopReason}` : ""} Report: ${file}`);
process.exit(0);
