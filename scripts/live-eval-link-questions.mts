// Chunk 7.3 gate: a link lesson's first part on real sources, through the same function the route
// calls, on the throwaway database scripts/live-eval.mjs prepares. Codex only. Run with
//   FRENCHPREP_LIVE_EVAL=1 node scripts/live-eval.mjs --link-questions --sources <file> [--only a,b] [--parallel 3] [--max-calls 200] [--label name]
// The sources file comes from scripts/link-questions-sources.mts. Each row's questions and proofs
// go in the report, so a person can read them against the source.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const only = new Set(option("--only").split(",").filter(Boolean));
const parallel = Number(option("--parallel", "1"));
const maxCalls = Number(option("--max-calls", "200"));
const label = option("--label", "run");

const [{ db }, { makeLessonQuestions, closeLessonQuestionsWorker }, { createLessonFromSource }, { locateEvidence, questionCountFor }, { readGenerationResult }, { onGenerationCall }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/lesson-questions"),
    import("../src/lib/ingestion/lesson-from-source"),
    import("../src/lib/generation/recipes/link-questions"),
    import("../src/lib/generation/engine"),
    import("../src/lib/ai/telemetry"),
  ]);

type Source = { id: string; kind: "listening" | "reading"; level: string; from: string; title: string; text: string; words: number; fetchMs: number; clip: boolean };
const sources = (JSON.parse(readFileSync(option("--sources"), "utf8")) as Source[]).filter((source) => !only.size || only.has(source.id));

const allCalls: { errorKind?: string }[] = [];
onGenerationCall((call) => allCalls.push(call as (typeof allCalls)[number]));

let limited = false;
async function runOne(source: Source) {
  const lesson = await createLessonFromSource(
    { kind: "text", title: source.title, text: source.text, segments: [], audio: null, warnings: [], sourceType: source.kind === "listening" ? "rfi" : "article" },
    { level: source.level, skill: source.kind },
  );
  const before = await db.sentence.findMany({ where: { lessonId: lesson.id }, orderBy: { orderIndex: "asc" } });
  const startedAt = Date.now();
  const outcome = await makeLessonQuestions({ lessonId: lesson.id, provider: "codex-cli" });
  const questionsMs = Date.now() - startedAt;
  const rows = outcome.jobId ? await db.generationPart.findMany({ where: { jobId: outcome.jobId }, orderBy: { createdAt: "asc" } }) : [];
  const tries = rows.map((row) => {
    const timings = JSON.parse(row.timingsJson || "{}") as { calls?: Record<string, { attempts: number }> };
    return { key: row.key, status: row.status, defects: JSON.parse(row.defectsJson || "[]"), calls: Object.values(timings.calls ?? {}).reduce((sum, receipt) => sum + receipt.attempts, 0) };
  });
  const job = outcome.jobId ? await db.generationJob.findUniqueOrThrow({ where: { id: outcome.jobId } }) : null;
  const result = outcome.jobId ? await readGenerationResult(outcome.jobId).catch(() => null) : null;
  const saved = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id }, include: { quizQuestions: true, sentences: { orderBy: { orderIndex: "asc" } }, parts: true } });
  const sentences = saved.sentences.map((sentence) => ({ id: sentence.id, text: sentence.frenchText }));
  // Every saved question, proof looked up afresh in the saved sentence rows.
  const questions = saved.quizQuestions.map((question) => {
    // The save joins the proof after the explanation, which may hold guillemets of its own.
    const quote = question.explanation.slice(question.explanation.lastIndexOf("\n\n« ") + 4).replace(/ »$/u, "");
    const options = [question.optionA, question.optionB, question.optionC, question.optionD];
    const keyIndex = "ABCD".indexOf(question.correctOption);
    return {
      stem: question.questionFrench,
      english: question.questionEnglish,
      options,
      key: question.correctOption,
      skill: question.targetSkill,
      explanation: question.explanation,
      notes: question.distractorNotes,
      quote,
      sentenceId: locateEvidence(quote, sentences)?.sentenceId ?? null,
      keyLongest: options[keyIndex].length > Math.max(...options.filter((_, index) => index !== keyIndex).map((option) => option.length)),
    };
  });
  const repairs = tries.filter((t) => /^questions~/u.test(t.key) && !/~drop$/u.test(t.key)).length;
  const row = {
    id: source.id,
    kind: source.kind,
    level: source.level,
    words: source.words,
    clip: source.clip,
    from: source.from,
    title: source.title,
    outcome: outcome.status,
    jobStatus: job?.status,
    error: job ? JSON.parse(job.telemetryJson || "{}").error : undefined,
    partRow: saved.parts.find((part) => part.part === "questions"),
    lessonStatus: saved.analysisStatus,
    firstContentMs: source.fetchMs,
    questionsMs,
    calls: tries.reduce((sum, t) => sum + t.calls, 0),
    questionRepairs: repairs,
    reviewCalls: tries.filter((t) => /^review/u.test(t.key)).reduce((sum, t) => sum + t.calls, 0),
    dropped: tries.filter((t) => /~drop$/u.test(t.key)).length,
    wanted: questionCountFor(source.text),
    written: questions.length,
    evidenceMissing: questions.filter((question) => !question.sentenceId).length,
    sentenceIdsKept: before.every((sentence, index) => saved.sentences[index]?.id === sentence.id && saved.sentences[index]?.frenchText === sentence.frenchText) && before.length === saved.sentences.length,
    keysLongest: questions.filter((question) => question.keyLongest).length,
    usable: outcome.status === "done" && questions.length > 0 && questions.every((question) => question.sentenceId) && !!(result?.value as { reviewed?: boolean } | undefined)?.reviewed,
    defects: result?.defects ?? [],
    tries,
    questions,
  };
  console.log(
    `${source.id} ${source.kind} ${source.words}w: ${row.usable ? "usable" : "FAILED"} ${(questionsMs / 1000).toFixed(1)}s, ${row.calls} calls, repairs ${repairs}, dropped ${row.dropped}, ${row.written} questions (wanted ${row.wanted.min}-${row.wanted.max}), longest keys ${row.keysLongest}${row.error ? `, error: ${String(row.error.message ?? row.error).slice(0, 180)}` : ""}`,
  );
  return row;
}

const results: Awaited<ReturnType<typeof runOne>>[] = [];
const queue = [...sources];
await Promise.all(
  Array.from({ length: parallel }, async () => {
    for (let source = queue.shift(); source; source = queue.shift()) {
      if (limited) continue;
      if (allCalls.length >= maxCalls) {
        console.log(`Stopped: ${allCalls.length} calls reached the limit of ${maxCalls}.`);
        return;
      }
      results.push(await runOne(source));
      if (allCalls.some((call) => call.errorKind === "rate_limit")) {
        limited = true;
        console.log("Stopped: a usage-limit error.");
      }
    }
  }),
);
await closeLessonQuestionsWorker();

/** Exact (Clopper-Pearson) 95% range of a share, from the binomial tail, by bisection. */
function range(successes: number, total: number) {
  if (!total) return null;
  const tail = (p: number, from: number) => {
    let sum = 0;
    let term = (1 - p) ** total;
    for (let k = 0; k <= total; k += 1) {
      if (k >= from) sum += term;
      term = (term * (total - k) * p) / ((k + 1) * (1 - p));
    }
    return sum;
  };
  const solve = (test: (p: number) => boolean) => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 60; i += 1) {
      const mid = (low + high) / 2;
      if (test(mid)) high = mid;
      else low = mid;
    }
    return (low + high) / 2;
  };
  const lower = successes === 0 ? 0 : solve((p) => tail(p, successes) >= 0.025);
  const upper = successes === total ? 1 : solve((p) => 1 - tail(p, successes + 1) <= 0.025);
  return { successes, total, share: successes / total, lower, upper };
}
const pick = (values: number[], share: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] : null;
};
function summarize(rows: typeof results) {
  const total = rows.length;
  const questions = rows.reduce((sum, row) => sum + row.written, 0);
  return {
    sources: total,
    usable: range(rows.filter((row) => row.usable).length, total),
    fullCount: range(rows.filter((row) => row.written >= row.wanted.min).length, total),
    callsAverage: rows.reduce((sum, row) => sum + row.calls, 0) / (total || 1),
    callsAtMost4: range(rows.filter((row) => row.calls <= 4).length, total),
    repairsAverage: rows.reduce((sum, row) => sum + row.questionRepairs, 0) / (total || 1),
    repairsAtMost2: range(rows.filter((row) => row.questionRepairs <= 2).length, total),
    dropped: rows.reduce((sum, row) => sum + row.dropped, 0),
    firstContentMaxMs: pick(rows.map((row) => row.firstContentMs), 1),
    firstContentAtMost10s: range(rows.filter((row) => row.firstContentMs <= 10_000).length, total),
    questionsP50Ms: pick(rows.map((row) => row.questionsMs), 0.5),
    questionsP90Ms: pick(rows.map((row) => row.questionsMs), 0.9),
    questionsMaxMs: pick(rows.map((row) => row.questionsMs), 1),
    questionsWithin3Min: range(rows.filter((row) => row.questionsMs <= 180_000).length, total),
    questions,
    keysLongest: range(rows.reduce((sum, row) => sum + row.keysLongest, 0), questions),
    evidenceMissing: rows.reduce((sum, row) => sum + row.evidenceMissing, 0),
    sentenceIdsChanged: rows.filter((row) => !row.sentenceIdsKept).length,
  };
}
const summary = {
  label,
  skipped: sources.length - results.length,
  all: summarize(results),
  reading: summarize(results.filter((row) => row.kind === "reading")),
  listening: summarize(results.filter((row) => row.kind === "listening")),
  totalCalls: allCalls.length,
};
console.log(JSON.stringify(summary, null, 1));
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `link-questions-${label}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 1));
console.log(`Report: ${file}`);
process.exit(0);
