// Chunk 11.2 live run. Started by scripts/live-eval-answer-analysis.mjs, which prepares the copy.
// Every finished attempt is opened and read without AI; a spread of questions then goes through the
// real click, job and provider. Replies are written to --out for reading by hand.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

const args = process.argv.slice(2);
const value = (name: string, fallback: number) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const dryRun = args.includes("--dry-run");
const wanted = value("--questions", 30);
const perKind = value("--per-kind", 4);
const maxCalls = value("--max-calls", 80);
/** A later run takes other questions, so a change isn't measured on what it was tuned on. */
const offset = value("--offset", 0);

isolatedTestEnvironment();
const out = process.env.FRENCHPREP_EVAL_OUT;
if (!out) throw new Error("FRENCHPREP_EVAL_OUT is required.");
if (!dryRun && process.env.FRENCHPREP_LIVE_EVAL !== "1") throw new Error("FRENCHPREP_LIVE_EVAL=1 is required.");

const [{ db }, attempts, server, diagnosis, config] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/server/answer-analysis"),
  import("../src/lib/server/quiz-diagnosis"),
  import("../src/lib/quiz-diagnosis"),
  import("../src/lib/generation/config"),
]);
type Source = Parameters<typeof attempts.loadAnswerAnalysis>[0];
type Attempt = Awaited<ReturnType<typeof attempts.loadAnswerAnalysis>>;
type Question = Attempt["questions"][number];

if (!dryRun) {
  const model = process.env.FRENCHPREP_CODEX_MODEL ?? config.PROVIDER_DEFAULTS["codex-cli"].base.model;
  if (!/luna/iu.test(String(model))) throw new Error(`Luna only; this run would use ${model}.`);
}

const opened: { source: Source; attempt: Attempt }[] = [];
const open = async (source: Source, ids: { id: string }[]) => {
  let refused = 0;
  for (const { id } of ids) {
    try {
      const attempt = await attempts.loadAnswerAnalysis(source, id);
      // An old quiz row opens as its exam, already counted.
      if (!opened.some((entry) => entry.attempt.source === attempt.source && entry.attempt.id === attempt.id)) opened.push({ source: attempt.source, attempt });
    } catch {
      refused++;
    }
  }
  console.log(`${source}: ${ids.length} rows, ${ids.length - refused} open`);
};
await open("activity", await db.scheduledActivityAttempt.findMany({ select: { id: true } }));
await open("practice", await db.practiceSession.findMany({ where: { kind: { in: ["grammar", "vocabulary", "revision", "flashcards", "essentials"] } }, select: { id: true } }));
await open("reading_exam", await db.practiceSession.findMany({ where: { kind: "reading_exam_attempt" }, select: { id: true } }));
await open("competency_exam", await db.practiceSession.findMany({ where: { kind: "competency_exam_attempt" }, select: { id: true } }));
await open("quiz", await db.quizAttempt.findMany({ select: { id: true } }));

// Every question: can it be read without AI, and what would it cost? Nothing calls a model here.
const tally: Record<string, Record<string, number>> = {};
let promptChars = 0;
let prompts = 0;
const pool: { source: Source; attempt: Attempt; question: Question; bucket: string }[] = [];
for (const { source, attempt } of opened) {
  const view = await server.readAttemptAnalysis(source, attempt.id);
  for (const question of attempt.questions) {
    const state = view.questions.find((entry) => entry.questionId === question.id)!.state;
    const name = `${source}/${question.body.kind}`;
    tally[name] ??= {};
    tally[name][state] = (tally[name][state] ?? 0) + 1;
    if (state === "idle") {
      const documents = attempt.documents.filter((document) => question.documentIds.includes(document.id));
      promptChars += diagnosis.answerAnalysisPrompt(question, documents).length;
      prompts++;
      pool.push({ source, attempt, question, bucket: `${name}/${question.verdict === "correct" ? "right" : "wrong"}` });
    }
  }
}
console.table(tally);
console.log(`Prompts built: ${prompts}, average ${Math.round(promptChars / Math.max(prompts, 1))} characters.`);
if (dryRun) {
  await db.$disconnect();
  process.exit(0);
}

// Chunk 11.3: what one real attempt does, end to end. Each scenario prints what it saw and saves it to --out.
const scenarioAt = args.indexOf("--scenario");
if (scenarioAt >= 0) {
  const scenario = args[scenarioAt + 1];
  const provider = "codex-cli";
  const stamp = new Date().toISOString().replaceAll(":", "-").slice(0, 19);
  const telemetryPath = path.join(process.env.FRENCHPREP_TEST_ROOT!, "data", "telemetry", "generation-calls.jsonl");
  const calls = () =>
    existsSync(telemetryPath)
      ? readFileSync(telemetryPath, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>).filter((line) => line.feature === "recipe:answer-analysis")
      : [];
  const seconds = () => calls().map((line) => Number(line.totalMs ?? line.durationMs ?? 0) / 1000).filter(Boolean).sort((a, b) => a - b);
  const startedAt = Date.now();
  const log: unknown[] = [];
  const note = (what: string, extra: unknown = {}) => {
    const line = { at: Math.round((Date.now() - startedAt) / 1000), what, ...(extra as object) };
    log.push(line);
    console.log(JSON.stringify(line));
  };
  type View = Awaited<ReturnType<typeof server.readAttemptAnalysis>>;
  const brief = (view: View) => ({ working: view.working, ended: view.ended, counts: view.counts, calls: calls().length });
  const until = async (source: Source, id: string, done: (view: View) => boolean, capMs: number) => {
    let last = "";
    for (const begun = Date.now(); ; ) {
      const view = await server.readAttemptAnalysis(source, id);
      const now = JSON.stringify(view.counts);
      if (now !== last) note("progress", brief(view));
      last = now;
      if (done(view) || Date.now() - begun > capMs) return view;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  };
  const biggest = (source: Source) =>
    opened
      .filter((entry) => entry.source === source)
      .sort((a, b) => b.attempt.questions.length - a.attempt.questions.length)[0];
  const stats = (view: View) => {
    const all = seconds();
    return {
      ...brief(view),
      callSeconds: all.length ? { median: all[Math.floor(all.length / 2)], max: all.at(-1) } : null,
      needsReview: view.questions.filter((question) => question.analysis?.status === "question_needs_review").length,
      quotesShown: view.questions.reduce((sum, question) => sum + (question.analysis?.evidence.length ?? 0), 0),
      quotesHeldBack: view.questions.reduce((sum, question) => sum + (question.analysis?.quotesHeldBack ?? 0), 0),
    };
  };
  const out_ = { scenario, log } as Record<string, unknown>;
  const reopen = async (source: Source, id: string) => {
    const before = calls().length;
    const begun = Date.now();
    await server.readAttemptAnalysis(source, id);
    return { ms: Date.now() - begun, newCalls: calls().length - before };
  };

  if (scenario === "exam") {
    const { attempt, source } = biggest("reading_exam");
    note("start", { questions: attempt.questions.length, attempt: attempt.id });
    await server.startAttemptAnalysis(source, attempt.id, provider);
    const view = await until(source, attempt.id, (current) => !current.working, 25 * 60_000);
    out_.seconds = Math.round((Date.now() - startedAt) / 1000);
    out_.stats = stats(view);
    out_.reopen = await reopen(source, attempt.id);
    out_.jobs = (await db.generationJob.findMany({ where: { recipe: "answer-analysis" }, select: { status: true, createdAt: true, updatedAt: true } })).map((job) => ({ status: job.status, ms: job.updatedAt.getTime() - job.createdAt.getTime() }));
    out_.replies = view.questions;
  } else if (scenario === "heard") {
    // Every real question that keeps a heard sentence, at the plan's level, or at --level on the copy only.
    const level = args.includes("--level") ? args[args.indexOf("--level") + 1] : null;
    if (level) await db.studySchedule.updateMany({ where: { active: true, track: { not: "on_demand" } }, data: { currentLevel: level } });
    const heard = pool.filter((entry) => entry.question.heardText);
    const limitTo = value("--questions", heard.length);
    const chosen = heard.slice(0, limitTo);
    note("start", { questions: chosen.length, of: heard.length, level });
    const attemptsOf = new Map(chosen.map((entry) => [entry.attempt.id, entry]));
    for (const entry of attemptsOf.values())
      await server.startAttemptAnalysis(entry.source, entry.attempt.id, provider, chosen.filter((other) => other.attempt.id === entry.attempt.id).map((other) => other.question.id));
    const views: View[] = [];
    for (const entry of attemptsOf.values()) views.push(await until(entry.source, entry.attempt.id, (current) => !current.working, 10 * 60_000));
    const inputs = await db.generationJob.findMany({ where: { recipe: "answer-analysis" }, select: { telemetryJson: true } });
    out_.levels = inputs.map((job) => (JSON.parse(job.telemetryJson) as { input?: { learnerLevel?: string } }).input?.learnerLevel ?? null);
    out_.results = chosen.map((entry) => {
      const state = views.find((view) => view.id === entry.attempt.id)?.questions.find((question) => question.questionId === entry.question.id);
      return { kind: entry.question.body.kind, source: entry.source, responseType: entry.bucket, verdict: entry.question.verdict, heard: entry.question.heardText, state: state?.state, status: state?.analysis?.status ?? null, reviewReason: state?.analysis?.reviewReason ?? null, analysis: state?.analysis ?? null };
    });
    out_.seconds = Math.round((Date.now() - startedAt) / 1000);
    out_.calls = calls().length;
    out_.needsReview = (out_.results as { status: string | null }[]).filter((row) => row.status === "question_needs_review").length;
  } else if (scenario === "stop") {
    const { attempt, source } = biggest("activity");
    const stopAfter = value("--stop-after", 3);
    note("start", { questions: attempt.questions.length, stopAfter });
    await server.startAttemptAnalysis(source, attempt.id, provider);
    await until(source, attempt.id, (current) => current.counts.ready >= stopAfter || !current.working, 5 * 60_000);
    const callsAtStop = calls().length;
    const stopAt = Date.now();
    const stopped = await server.stopAttemptAnalysis(source, attempt.id);
    const answerMs = Date.now() - stopAt;
    note("stop answered", { ms: answerMs, ...brief(stopped) });
    const settled = await until(source, attempt.id, (current) => !current.working, 60_000);
    note("not working", { ms: Date.now() - stopAt, ...brief(settled) });
    await new Promise((resolve) => setTimeout(resolve, 45_000));
    const later = await server.readAttemptAnalysis(source, attempt.id);
    note("45 s after stop", brief(later));
    out_.stop = { readyAtEnd: later.counts.ready, idleAtEnd: later.counts.idle, callsAtStop, callsLater: calls().length, answerMs };
    // A second click pays only for what's left: one question here.
    const one = later.questions.find((question) => question.state === "idle");
    if (one) {
      const before = calls().length;
      await server.startAttemptAnalysis(source, attempt.id, provider, [one.questionId]);
      const again = await until(source, attempt.id, (current) => !current.working, 3 * 60_000);
      out_.again = { state: again.questions.find((question) => question.questionId === one.questionId)?.state, newCalls: calls().length - before, ready: again.counts.ready };
    }
  } else if (scenario === "die") {
    // A real child process killed in mid-call, on one question of a real job (see codex-shim.js).
    const entries = opened.filter((entry) => entry.source === "activity" && entry.attempt.documents.length).sort((a, b) => a.attempt.questions.length - b.attempt.questions.length);
    const { attempt, source } = entries.find((entry) => entry.attempt.questions.length >= 5) ?? entries[0];
    const asked = attempt.questions.filter((question) => !diagnosis.noAnalysisReason(question)).slice(0, 5);
    const victim = asked[1];
    process.env.SHIM_DIE_ON = victim.prompt.replace(/["\\]/gu, "").slice(0, 30);
    note("start", { questions: asked.length, victim: victim.number });
    await server.startAttemptAnalysis(source, attempt.id, provider, asked.map((question) => question.id));
    const view = await until(source, attempt.id, (current) => !current.working, 8 * 60_000);
    const failed = view.questions.filter((question) => question.state === "failed");
    out_.first = { ...brief(view), failed: failed.map((question) => ({ number: question.number, message: question.message })), jobStatuses: (await db.generationJob.findMany({ where: { recipe: "answer-analysis" }, select: { status: true } })).map((job) => job.status) };
    delete process.env.SHIM_DIE_ON;
    const before = calls().length;
    await server.startAttemptAnalysis(source, attempt.id, provider, asked.map((question) => question.id));
    const after = await until(source, attempt.id, (current) => !current.working, 3 * 60_000);
    out_.retry = { state: after.questions.find((question) => question.questionId === victim.id)?.state, newCalls: calls().length - before, counts: after.counts };
  } else if (scenario === "limit") {
    const { attempt, source } = biggest("activity");
    process.env.SHIM_LIMIT_AFTER = String(value("--limit-after", 2));
    note("start", { questions: attempt.questions.length, limitAfter: process.env.SHIM_LIMIT_AFTER });
    await server.startAttemptAnalysis(source, attempt.id, provider);
    const view = await until(source, attempt.id, (current) => !current.working, 8 * 60_000);
    const job = (await db.generationJob.findMany({ where: { recipe: "answer-analysis" }, orderBy: { createdAt: "desc" }, select: { status: true, telemetryJson: true } }))[0];
    out_.first = { seconds: Math.round((Date.now() - startedAt) / 1000), ...brief(view), jobStatus: job.status, jobError: (JSON.parse(job.telemetryJson) as { error?: unknown }).error, message: view.questions.find((question) => question.state === "failed")?.message };
    // The account is still at its limit: a click.
    const second = Date.now();
    await server.startAttemptAnalysis(source, attempt.id, provider);
    const again = await until(source, attempt.id, (current) => !current.working, 3 * 60_000);
    out_.clickStillAtLimit = { seconds: Math.round((Date.now() - second) / 1000), ...brief(again) };
    // The account has room again: one question comes through.
    delete process.env.SHIM_LIMIT_AFTER;
    const target = again.questions.find((question) => question.state === "failed");
    if (target) {
      const third = Date.now();
      await server.startAttemptAnalysis(source, attempt.id, provider, [target.questionId]);
      const recovered = await until(source, attempt.id, (current) => !current.working, 5 * 60_000);
      out_.afterLimit = { seconds: Math.round((Date.now() - third) / 1000), state: recovered.questions.find((question) => question.questionId === target.questionId)?.state, ...brief(recovered) };
    }
  } else throw new Error(`Unknown scenario ${scenario}.`);
  out_.allCalls = calls().length;
  out_.models = [...new Set(calls().map((line) => String(line.model)))];
  const file = path.join(out, `scenario-${scenario}-${stamp}.json`);
  writeFileSync(file, JSON.stringify(out_, null, 2));
  const { replies: _replies, results: _results, ...printed } = out_;
  console.log(JSON.stringify({ ...printed, log: undefined }, null, 1));
  console.log(file);
  await server.closeAnswerAnalysisWorker();
  await db.$disconnect();
  process.exit(0);
}

// A spread: each format, right and wrong, each attempt once before any twice. Seeded by order, not chance.
const buckets = new Map<string, typeof pool>();
for (const entry of pool) buckets.set(entry.bucket, [...(buckets.get(entry.bucket) ?? []), entry]);
const chosen: typeof pool = [];
for (let round = 0; round < perKind && chosen.length < wanted; round++)
  for (const list of buckets.values()) {
    const step = Math.max(1, Math.floor(list.length / perKind));
    const entry = list[(round * step + offset) % list.length];
    if (entry && chosen.length < wanted && !chosen.includes(entry)) chosen.push(entry);
  }

const started = Date.now();
const byAttempt = new Map<string, typeof pool>();
for (const entry of chosen) byAttempt.set(`${entry.source}:${entry.attempt.id}`, [...(byAttempt.get(`${entry.source}:${entry.attempt.id}`) ?? []), entry]);
console.log(`Sample: ${chosen.length} questions in ${byAttempt.size} attempts.`);
const provider = "codex-cli";
const savedChoice = await (await import("../src/lib/server/ai-provider-setting")).savedAIProvider();
if (savedChoice && savedChoice !== provider) throw new Error(`Codex only; the copy would use ${savedChoice}.`);
for (const list of byAttempt.values()) await server.startAttemptAnalysis(list[0].source, list[0].attempt.id, provider, list.map((entry) => entry.question.id));

const views = new Map<string, Awaited<ReturnType<typeof server.readAttemptAnalysis>>>();
const telemetryFile = path.join(process.env.FRENCHPREP_TEST_ROOT!, "data", "telemetry", "generation-calls.jsonl");
const telemetry = () =>
  existsSync(telemetryFile)
    ? readFileSync(telemetryFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>).filter((line) => line.feature === "recipe:answer-analysis")
    : [];
for (;;) {
  let working = 0;
  for (const list of byAttempt.values()) {
    const view = await server.readAttemptAnalysis(list[0].source, list[0].attempt.id);
    views.set(list[0].attempt.id, view);
    if (view.working) working++;
  }
  if (!working) break;
  if (telemetry().length > maxCalls) {
    console.error(`Stopping at the call budget of ${maxCalls}.`);
    for (const list of byAttempt.values()) await server.stopAttemptAnalysis(list[0].source, list[0].attempt.id);
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 1_000));
}
const elapsedMs = Date.now() - started;

// Reopening: every chosen question, timed, with no new call.
const callsBefore = telemetry().length;
const reopenStart = Date.now();
for (const list of byAttempt.values()) await server.readAttemptAnalysis(list[0].source, list[0].attempt.id);
const reopenMs = Date.now() - reopenStart;

// First-try quotes against the source, from the saved rows: what the model really got right before any repair.
const rows = await db.generationPart.findMany({
  where: { job: { recipe: "answer-analysis" } },
  select: { key: true, jobId: true, status: true, outputJson: true },
});
type Saved = { ok?: boolean; value?: { evidence?: { quote: string }[] } };
const results = [];
let firstQuotes = 0;
let firstFound = 0;
let shownQuotes = 0;
let heldBack = 0;
for (const entry of chosen) {
  const view = views.get(entry.attempt.id)!.questions.find((question) => question.questionId === entry.question.id)!;
  const job = await db.generationJob.findMany({ where: { owner: `answer-analysis:${entry.source}:${entry.attempt.id}` } });
  const documents = entry.attempt.documents.filter((document) => entry.question.documentIds.includes(document.id));
  let firstTry: unknown = null;
  for (const row of job) {
    const input = (JSON.parse(row.telemetryJson) as { input?: { questionIds?: string[] } }).input;
    const at = input?.questionIds?.indexOf(entry.question.id) ?? -1;
    const part = rows.find((candidate) => candidate.jobId === row.id && candidate.key === `q${at}.analysis`);
    if (part?.outputJson) firstTry = JSON.parse(part.outputJson) as Saved;
  }
  const quotes = (firstTry as Saved | null)?.value?.evidence ?? [];
  firstQuotes += quotes.length;
  firstFound += quotes.filter(({ quote }) => diagnosis.locateQuote(quote, entry.question, documents)).length;
  shownQuotes += view.analysis?.evidence.length ?? 0;
  heldBack += view.analysis?.quotesHeldBack ?? 0;
  results.push({
    source: entry.source,
    attempt: entry.attempt.id,
    bucket: entry.bucket,
    verdict: entry.question.verdict,
    prompt: entry.question.prompt,
    sourceText: entry.question.sourceText,
    body: entry.question.body,
    explanation: entry.question.explanation,
    hasDocuments: documents.length > 0,
    state: view.state,
    message: view.message,
    analysis: view.analysis,
    firstTryQuotes: quotes,
  });
}
const calls = telemetry();
const seconds = calls.map((line) => Number(line.totalMs ?? line.durationMs ?? 0) / 1000).filter(Boolean).sort((a, b) => a - b);
const ready = results.filter((entry) => entry.state === "ready");
const summary = {
  questions: chosen.length,
  attempts: byAttempt.size,
  states: results.reduce<Record<string, number>>((sum, entry) => ({ ...sum, [entry.state]: (sum[entry.state] ?? 0) + 1 }), {}),
  needsReview: ready.filter((entry) => entry.analysis?.status === "question_needs_review").length,
  minimalChanges: ready.filter((entry) => entry.analysis?.minimalChange).length,
  firstTryQuotes: { total: firstQuotes, foundInSource: firstFound },
  shipped: { quotesShown: shownQuotes, quotesHeldBack: heldBack },
  questionsWithDocsAndNoShownQuote: ready.filter((entry) => entry.hasDocuments && !entry.analysis?.evidence.length).length,
  calls: calls.length,
  callsPerQuestion: Number((calls.length / Math.max(chosen.length, 1)).toFixed(2)),
  wallClockSeconds: Math.round(elapsedMs / 1000),
  callSeconds: seconds.length ? { median: seconds[Math.floor(seconds.length / 2)], max: seconds.at(-1) } : null,
  models: [...new Set(calls.map((line) => String(line.model)))],
  reopen: { ms: reopenMs, newCalls: telemetry().length - callsBefore },
  busy: "Shared connection with about 11 other sessions running: times are busy, not clean.",
};
console.log(summary);
const stamp = new Date().toISOString().replaceAll(":", "-").slice(0, 19);
writeFileSync(path.join(out, `report-${stamp}.json`), JSON.stringify({ summary, tally, results, calls }, null, 2));
console.log(path.join(out, `report-${stamp}.json`));
await server.closeAnswerAnalysisWorker();
await db.$disconnect();
process.exit(0);
