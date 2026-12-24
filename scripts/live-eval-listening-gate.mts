// Chunk 6.3 gate: whole listening activities on the real recipe, through the throwaway database
// prepared by scripts/live-eval.mjs (run it with --listening-gate). Codex on Luna only.
//
//   --set tuning|held         the cases in src/lib/generation/eval/listening-cases.ts
//   --plan <file>             activities from a real plan (missionfit-measure --plan-only)
//   --only a,b  --repeat N  --jobs N  --max-calls N  --first N
//   --no-old-check            leave out the old reviewer, for a clean timing sample
//   --plain-off               6.5c: take the plainer-question rule out of every prompt, the same cells otherwise
//   --also-set held           with --plan: the plan's activities and these cases, as one gate
//   --old-check-reads N       6.5c: the old reviewer reads each shipped set N times; the first is the measure
//
// After each finished job the old listening quality check reads the shipped exercise once, as a
// measuring instrument only: its reply changes nothing. Those calls aren't counted as the job's.
// --max-calls is a hard stop and counts them too: past it no call leaves, the job in progress
// fails and nothing else starts. So does the first usage-limit error.
import { questionWordingRule } from "../src/lib/quiz/question-prompt";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { keyLengthCounts } from "../src/lib/generation/eval/key-length";
import { missingDayWords } from "../src/lib/generation/recipes/document-checks";
import { CHECK_KEYS, LIVE_MODEL, classifyCall, readReview } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
process.env.FRENCHPREP_BLOCK_AI = "0";
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const only = arg("--only")?.split(",") ?? [];
const repeat = Number(arg("--repeat") ?? 1);
const first = Number(arg("--first") ?? 0);
const maxCalls = Number(arg("--max-calls") ?? 12);
const jobsAtOnce = Number(arg("--jobs") ?? 1);
const oldCheck = !process.argv.includes("--no-old-check");
const setName = arg("--set") ?? "tuning";
const planFile = arg("--plan");
const plainOff = process.argv.includes("--plain-off");
const oldCheckReads = Number(arg("--old-check-reads") ?? 1);
let plainRemoved = 0;
const extraPlan = arg("--also-set");

const [{ db }, { compileGenerationRecipe, readGenerationResult }, { enqueueGenerationJob }, { createGenerationWorker }, recipes, cases, { onGenerationCall }, factual, scenes, ambience, providers, { isLimitError }, { briefFormatRules }, { generate }, { reviewListeningExercise }, { missionForPrompt }] =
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
    import("../src/lib/ai/client"),
    import("../src/lib/schedule/listening-quality"),
    import("../src/lib/schedule/format-contract"),
  ]);

type Activity = import("../src/lib/schedule/planner").Activity;
type Scene = import("../src/lib/listening-scene").ListeningScene;
type Result = import("../src/lib/generation/recipes/listening").ListeningResult;
type Case = { id: string; activity: Activity };

const calls: { job?: string | null; durationMs: number; queueWaitMs?: number; part?: string; stage?: string; outcome?: string; reasoning?: string }[] = [];
onGenerationCall((call) => calls.push(call as (typeof calls)[number]));

const usedFixture = new Set<string>();
const sourceTexts = new Map<string, unknown>();
const loadSource: import("../src/lib/generation/recipes/listening").SourceLoader = async (activity, ask) => {
  let source;
  try {
    source = await factual.listeningFactualSource(activity, ask);
  } catch (error) {
    if (activity.listeningPresentation !== "news") throw error;
    usedFixture.add(activity.id);
    console.log(`  real news lookup failed (${(error as Error).message}); using the fixture`);
    source = cases.evalNewsSourceFixture;
  }
  sourceTexts.set(activity.id, source);
  return source;
};

const realProvider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
function spend() {
  if (stopReason) throw new Error(stopReason);
  if (sent >= maxCalls) {
    stopReason = `Call budget reached (${sent}/${maxCalls}).`;
    throw new Error(stopReason);
  }
  sent += 1;
}
const note = (error: unknown) => {
  if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
};
const budgeted: import("../src/lib/generation/providers/types").GenerationProvider = {
  ...realProvider,
  capabilities: (...args) => realProvider.capabilities(...args),
  status: (...args) => realProvider.status(...args),
  async complete(asked) {
    spend();
    // The plainer-question rule off, for the on/off comparison only: the same prompt without it.
    const request = plainOff ? { ...asked, prompt: asked.prompt.replace(`${questionWordingRule}\n`, "") } : asked;
    if (plainOff && request.prompt !== asked.prompt) plainRemoved += 1;
    try {
      const result = await realProvider.complete(request);
      if (result.model !== LIVE_MODEL) stopReason = `A call used ${result.model}, not ${LIVE_MODEL}.`;
      return result;
    } catch (error) {
      note(error);
      throw error;
    }
  },
};
const recipe = { ...recipes.listeningRecipeFor(loadSource), provider: budgeted };
const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), pollMs: 100 });
const availableScenes = Object.keys(await ambience.availableListeningAmbience()) as Scene[];

let selected: Case[];
if (planFile) {
  const planned = JSON.parse(readFileSync(planFile, "utf8")) as { activities: Activity[] };
  selected = planned.activities.map((activity) => ({ id: `plan-${activity.id}`, activity }));
  if (extraPlan === "held") selected = [...selected, ...cases.listeningHeldBackCases];
} else selected = setName === "fresh" ? cases.listeningFreshCases : setName === "held" ? cases.listeningHeldBackCases : cases.listeningQuestionCases;
// A case named more than once gets its own label each time.
if (only.length) selected = only.flatMap((id, at) => selected.filter((item) => item.id === id).map((item) => ({ ...item, id: only.indexOf(id) === at ? id : `${id}.${at}` })));
if (first) selected = selected.slice(0, first);

const seconds = (ms: number) => Number((ms / 1000).toFixed(1));

/** The old reviewer on what shipped. Only the replies are read; nothing is changed by it. */
async function readWithOldCheck(activity: Activity, exercise: Result["exercise"]) {
  const replies: string[] = [];
  const startedAt = Date.now();
  try {
    await reviewListeningExercise(structuredClone(exercise), activity, [], async (prompt) => {
      spend();
      const kind = classifyCall(prompt, 0);
      try {
        const reply = await generate("codex-cli", prompt, { feature: kind.feature as never, task: kind.task as never });
        replies.push(reply);
        return reply;
      } catch (error) {
        note(error);
        throw error;
      }
    });
  } catch {
    // A rejection throws. The replies below are what is counted.
  }
  const verdicts = replies.map(readReview);
  const readable = verdicts.filter((verdict) => verdict.readable);
  const check = readable[0];
  return {
    seconds: seconds(Date.now() - startedAt),
    unreadableReplies: verdicts.length - readable.length,
    pass: check?.readable ? check.pass : null,
    keysFalse: check?.readable ? check.keysFalse : [],
    issues: check?.readable ? check.issues : [],
    textFixes: check?.readable ? check.textFixes : 0,
    replyShapeProblem: verdicts.find((verdict) => !verdict.readable),
  };
}

const results: Record<string, unknown>[] = [];
async function runCase(item: Case, round: number) {
  if (stopReason || sent >= maxCalls) {
    console.log(`${stopReason || `Call budget reached (${sent}/${maxCalls}).`} Skipping ${item.id}#${round}.`);
    return;
  }
  const label = `${item.id}#${round}`;
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({
    owner: "eval",
    recipe: recipes.LISTENING_RECIPE,
    provider: "codex-cli",
    input: {
      activity: item.activity,
      requestId: `eval-${label}-${startedAt}`,
      recent: [],
      storyVersions: [],
      availableScenes,
      preferredScenes: scenes.preferredListeningScenes([], availableScenes, label),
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
  const tries = parts.map((part) => ({
    key: part.key,
    status: part.status,
    endS: seconds(part.updatedAt.getTime() - startedAt),
    spentS: seconds(part.updatedAt.getTime() - part.createdAt.getTime()),
    defects: (JSON.parse(part.defectsJson || "[]") as { code: string; severity: string; message: string; path?: string }[]).map(({ code, severity, message, path }) => ({ code, severity, message, path })),
  }));
  // The document the questions were written from: the learner can't hear anything earlier.
  const lastDocument = tries.filter((attempt) => attempt.key.startsWith("document") && attempt.status === "completed").at(-1);
  const result = (await readGenerationResult(id))?.value as Result | undefined;
  const jobCalls = calls.filter((call) => call.job === id);
  const exercise = result?.exercise;
  const choices = (exercise?.questions ?? []).filter((question) => !question.task);
  const row = {
    case: label,
    jobId: id,
    status,
    level: item.activity.cefrLevel,
    presentation: item.activity.listeningPresentation ?? "dialogue",
    mode: item.activity.listeningQuestionMode ?? "default",
    firstContentS: status === "completed" && lastDocument ? lastDocument.endS : null,
    completeS: seconds(completeMs),
    calls: jobCalls.length,
    callsByPart: jobCalls.reduce<Record<string, number>>((all, call) => {
      const key = `${call.part ?? "?"}${call.stage === "review" && call.part?.startsWith("document") ? ":audit" : ""}`;
      all[key] = (all[key] ?? 0) + 1;
      return all;
    }, {}),
    repairs: tries.filter((attempt) => /~(r|a)\d/.test(attempt.key)).length,
    defects: tries.flatMap((attempt) => attempt.defects.filter((defect) => defect.severity !== "note").map((defect) => `${attempt.key}:${defect.code}:${defect.severity}${defect.path ? `:${defect.path}` : ""}`)),
    reviewFindings: tries.filter((attempt) => attempt.key.startsWith("review")).flatMap((attempt) => attempt.defects.map((defect) => ({ at: attempt.key, ...defect }))),
    reviewRows: parts.filter((part) => part.key.startsWith("review")).map((part) => ({ key: part.key, attempts: part.attempts, output: part.outputJson?.slice(0, 4000) ?? null })),
    dropped: (await readGenerationResult(id))?.defects.filter((defect) => defect.code === "item_dropped").map((defect) => defect.message) ?? [],
    questions: exercise?.questions.length ?? 0,
    kinds: (exercise?.questions ?? []).reduce<Record<string, number>>((all, question) => {
      const kind = question.task?.kind ?? "choice";
      all[kind] = (all[kind] ?? 0) + 1;
      return all;
    }, {}),
    summaryQuestions: (exercise?.questions ?? []).filter((question) => question.purpose === "summary").length,
    dictationQuestions: (exercise?.questions ?? []).filter((question) => question.listeningObjective === "dictation").length,
    choiceQuestions: choices.length,
    keysLongest: choices.filter((question) => question.options[question.correctIndex].length > Math.max(...question.options.filter((_, index) => index !== question.correctIndex).map((option) => option.length))).length,
    choiceOptions: choices.map(({ options, correctIndex }) => ({ options, correctIndex })),
    // What the length fit did on every try, later tries last; the last record of an id is what shipped.
    lengthFit: parts
      .filter((part) => /^questions/u.test(part.key) && part.outputJson)
      .flatMap((part) => ((JSON.parse(part.outputJson!)?.value?.lengthFit ?? []) as { id: string }[]).map((entry) => ({ row: part.key, ...entry }))),
    positions: result?.positions ?? [],
    missionGaps: result?.missionGaps ?? [],
    adjustments: result?.adjustments ?? [],
    remarks: result?.remarks ?? [],
    reviewed: result?.reviewed ?? false,
    factual: result?.factual ?? null,
    usedFixture: usedFixture.has(item.activity.id),
    error: (JSON.parse(job.telemetryJson || "{}") as { error?: unknown }).error,
    generationCalls: jobCalls,
    tries,
    activity: item.activity,
    source: sourceTexts.get(item.activity.id) ?? null,
    result,
    oldCheck: exercise && result && oldCheck && !stopReason ? await readWithOldCheck(missionForPrompt(result.activity), exercise) : null,
    // Later reads of the same set, to show how much the one read above could differ.
    oldCheckAgain: exercise && result && oldCheck
      ? await Promise.all(Array.from({ length: Math.max(0, oldCheckReads - 1) }, () => (stopReason ? null : readWithOldCheck(missionForPrompt(result.activity), exercise))))
      : [],
    stemWords: (exercise?.questions ?? []).map((question) => question.question.trim().split(/\s+/u).length),
    missingDayWords: exercise ? await missingDayWords(exercise, item.activity) : [],
  };
  results.push(row);
  console.log(
    `[${label}] ${status} first ${row.firstContentS ?? "-"}s, end ${row.completeS}s, ${row.calls} call(s), ${row.repairs} repair(s), q ${row.questions} ${JSON.stringify(row.kinds)}, longest ${row.keysLongest}/${row.choiceQuestions}${row.factual?.ran ? ", audited" : ""}${row.defects.length ? `; ${row.defects.join(", ")}` : ""}${row.dropped.length ? `; dropped ${row.dropped.length}` : ""}${row.missionGaps.length ? "; MISSION GAP" : ""}${row.usedFixture ? "; FIXTURE SOURCE" : ""}${row.oldCheck ? `; old check ${row.oldCheck.pass === null ? "unread" : row.oldCheck.pass ? "pass" : row.oldCheck.keysFalse.join("+") || "issues"}` : ""}${status === "failed" ? `; ERROR ${JSON.stringify(row.error).slice(0, 300)}` : ""}`,
  );
}

const tasks = Array.from({ length: repeat }, (_, index) => index + 1).flatMap((round) => selected.map((item) => () => runCase(item, round)));
let next = 0;
await Promise.all(
  Array.from({ length: jobsAtOnce }, async () => {
    while (next < tasks.length) await tasks[next++]();
  }),
);
await worker.close();

// ---- Summary, in the units the plan and the missionFit target use ---------------------------------
type Row = (typeof results)[number] & Record<string, never>;
const rows = results as unknown as {
  status: string;
  case: string;
  calls: number;
  repairs: number;
  keysLongest: number;
  choiceQuestions: number;
  firstContentS: number | null;
  completeS: number;
  factual: { ran: boolean; hints: string[] } | null;
  oldCheck: Awaited<ReturnType<typeof readWithOldCheck>> | null;
  reviewFindings: { code: string; severity: string }[];
  defects: string[];
  kinds: Record<string, number>;
  usedFixture: boolean;
}[];
void (0 as unknown as Row);
const done = rows.filter((row) => row.status === "completed");
const quantile = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))] ?? null;
const count = <T,>(list: T[], key: (item: T) => string) =>
  list.reduce<Record<string, number>>((all, item) => {
    all[key(item)] = (all[key(item)] ?? 0) + 1;
    return all;
  }, {});
const checks = rows.flatMap((row) => (row.oldCheck?.pass === null || !row.oldCheck ? [] : [row.oldCheck]));
const extra = results as unknown as { level: string; status: string; stemWords: number[]; missingDayWords: string[]; activity: Activity; oldCheck: { keysFalse: string[]; pass: boolean | null } | null; oldCheckAgain: ({ keysFalse: string[]; pass: boolean | null } | null)[]; lengthFit: { droppedOption?: string; keyFrom?: string; refused: string[] }[] }[];
const mean = (values: number[]) => (values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : null);
const summary = {
  plainRule: plainOff ? "off" : "on",
  plainRemovedFromPrompts: plainRemoved,
  stemWordsByLevel: Object.fromEntries(
    [...new Set(extra.map((row) => row.level))].sort().map((level) => {
      const stems = extra.filter((row) => row.level === level).flatMap((row) => row.stemWords);
      return [level, { questions: stems.length, mean: mean(stems), median: quantile(stems, 0.5), p90: quantile(stems, 0.9) }];
    }),
  ),
  dayWords: {
    jobsAsked: extra.filter((row) => row.status === "completed" && row.activity.brief?.dayRole === "input").length,
    jobsMissingOne: extra.filter((row) => row.missingDayWords.length).length,
    wordsMissing: extra.reduce((sum, row) => sum + row.missingDayWords.length, 0),
    wordsAsked: extra.filter((row) => row.status === "completed" && row.activity.brief?.dayRole === "input").reduce((sum, row) => sum + (row.activity.brief?.targets?.words?.length ?? 0), 0),
  },
  refusedExtras: count(extra.flatMap((row) => row.lengthFit.flatMap((fit) => fit.refused)), (reason) => reason),
  missionFitAgain: {
    sets: extra.filter((row) => row.oldCheckAgain?.length).length,
    firstReadRejected: extra.filter((row) => row.oldCheckAgain?.length && row.oldCheck?.keysFalse.includes("missionFit")).length,
    anyReadRejected: extra.filter((row) => row.oldCheckAgain?.length && [row.oldCheck, ...row.oldCheckAgain].some((check) => check?.keysFalse.includes("missionFit"))).length,
    allReadsRejected: extra.filter((row) => row.oldCheckAgain?.length && [row.oldCheck, ...row.oldCheckAgain].every((check) => check?.keysFalse.includes("missionFit"))).length,
  },
  jobs: rows.length,
  completed: done.length,
  failed: rows.filter((row) => row.status === "failed").map((row) => row.case),
  // It shipped, but without what the mission asked for: a failure of the mission, counted apart.
  missionGaps: (results as unknown as { case: string; missionGaps: string[] }[]).filter((row) => row.missionGaps.length).map((row) => row.case),
  fixtureSource: rows.filter((row) => row.usedFixture).length,
  calls: {
    total: rows.reduce((sum, row) => sum + row.calls, 0),
    distribution: count(rows, (row) => String(row.calls)),
    overFour: rows.filter((row) => row.calls > 4).length,
    median: quantile(rows.map((row) => row.calls), 0.5),
  },
  repairs: { distribution: count(rows, (row) => String(row.repairs)), overTwo: rows.filter((row) => row.repairs > 2).length },
  seconds: {
    firstContent: { median: quantile(done.flatMap((row) => row.firstContentS ?? []), 0.5), p90: quantile(done.flatMap((row) => row.firstContentS ?? []), 0.9) },
    complete: { median: quantile(done.map((row) => row.completeS), 0.5), p90: quantile(done.map((row) => row.completeS), 0.9), max: quantile(done.map((row) => row.completeS), 1) },
  },
  // The stall fix's first live test: time calls spent waiting for a turn, not working.
  queueWait: {
    calls: calls.length,
    medianS: seconds(quantile(calls.map((call) => call.queueWaitMs ?? 0), 0.5) ?? 0),
    p90S: seconds(quantile(calls.map((call) => call.queueWaitMs ?? 0), 0.9) ?? 0),
    maxS: seconds(quantile(calls.map((call) => call.queueWaitMs ?? 0), 1) ?? 0),
    over10s: calls.filter((call) => (call.queueWaitMs ?? 0) > 10_000).length,
    callSeconds: { medianS: seconds(quantile(calls.map((call) => call.durationMs), 0.5) ?? 0), maxS: seconds(quantile(calls.map((call) => call.durationMs), 1) ?? 0) },
  },
  keyLength: {
    ...keyLengthCounts((results as unknown as { choiceOptions: { options: string[]; correctIndex: number }[] }[]).flatMap((row) => row.choiceOptions)),
    // Sorting questions have no options, so they are not in the counts above.
    questionsWithoutOptions: rows.reduce((sum, row) => sum + Object.entries(row.kinds).reduce((total, [kind, value]) => total + (kind === "choice" ? 0 : value), 0), 0),
  },
  keysLongest: {
    longest: rows.reduce((sum, row) => sum + row.keysLongest, 0),
    of: rows.reduce((sum, row) => sum + row.choiceQuestions, 0),
  },
  kinds: rows.reduce<Record<string, number>>((all, row) => {
    for (const [kind, value] of Object.entries(row.kinds)) all[kind] = (all[kind] ?? 0) + value;
    return all;
  }, {}),
  defectCodes: count(rows.flatMap((row) => row.defects), (defect) => defect.split(":").slice(0, 2).map((part, index) => (index ? part : part.replace(/~.*/, ""))).join(":")),
  reviewFindings: count(rows.flatMap((row) => row.reviewFindings), (finding) => `${finding.code}:${finding.severity}`),
  factual: { audited: rows.filter((row) => row.factual?.ran).length, withNoHint: rows.filter((row) => row.factual?.ran && !row.factual.hints.length).length },
  oldCheck: {
    checks: checks.length,
    unreadableReplies: rows.reduce((sum, row) => sum + (row.oldCheck?.unreadableReplies ?? 0), 0),
    passes: checks.filter((check) => check.pass).length,
    perKey: Object.fromEntries(CHECK_KEYS.map((key) => [key, `${checks.filter((check) => check.keysFalse.includes(key)).length}/${checks.length}`])),
    issuesOnly: checks.filter((check) => !check.pass && !check.keysFalse.length).length,
  },
};
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `listening-gate-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log(`Total ${sent} call(s) sent, budget ${maxCalls}.${stopReason ? ` Stopped: ${stopReason}` : ""} Report: ${file}`);
process.exit(0);
