// Chunk 7.6 gate, the part that runs. See live-eval-link-lesson.mjs for how to start it.
// Each row of the urls file is { id, kind: "rfi" | "article" | "youtube", url, skill }. With --fake a
// row also carries `text`, which the stub reader returns in place of the network.
// What it measures per lesson: the time until the lesson row exists, until its text is there (first
// content), until each part is done, the whole time, the calls and repairs the lesson's jobs
// cost, and whether it ended usable. A part that failed is asked again once, alone.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

isolatedTestEnvironment();
const fake = process.argv.includes("--fake");
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const only = new Set(option("--only").split(",").filter(Boolean));
const parallel = Math.min(3, Number(option("--parallel", "1")));
const maxCalls = Number(option("--max-calls", "400"));
const label = option("--label", fake ? "fake" : "run");

type Row = { id: string; kind: "rfi" | "article" | "youtube"; url: string; skill: "listening" | "reading"; text?: string };
const rows = (JSON.parse(readFileSync(option("--urls"), "utf8")) as Row[]).filter((row) => !only.size || only.has(row.id));

const [{ db }, build, { onGenerationCall }, { locateEvidence }, { closeLessonEnrichmentWorker }, { closeLessonQuestionsWorker }] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/lesson-build"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/generation/recipes/link-questions"),
  import("../src/lib/lesson-enrichment"),
  import("../src/lib/lesson-questions"),
]);

if (fake) {
  const { installFakeLinkLesson } = await import("./link-lesson-fake.mts");
  installFakeLinkLesson(new Map(rows.map((row) => [row.url, row.text ?? ""])));
}

const allCalls: { errorKind?: string }[] = [];
onGenerationCall((call) => allCalls.push(call as (typeof allCalls)[number]));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function jobCost(jobIds: string[]) {
  const parts = jobIds.length ? await db.generationPart.findMany({ where: { jobId: { in: jobIds } } }) : [];
  let calls = 0;
  let repairs = 0;
  let reviews = 0;
  let dropped = 0;
  let questionCalls = 0;
  let questionSets: unknown[] = [];
  for (const part of parts) {
    const timings = JSON.parse(part.timingsJson || "{}") as { calls?: Record<string, { attempts: number }> };
    const attempts = Object.values(timings.calls ?? {}).reduce((sum, receipt) => sum + receipt.attempts, 0);
    calls += attempts;
    if (part.key.startsWith("questions")) questionCalls += attempts;
    // 7.7: how the set's calls went (sections, asked again, lost), from the saved result.
    if (part.key === "assemble" && part.outputJson) {
      const saved = JSON.parse(part.outputJson) as { value?: { result?: { calls?: unknown } } };
      if (saved.value?.result?.calls) questionSets = [...questionSets, saved.value.result.calls];
    }
    if (/~drop$/u.test(part.key)) dropped += 1;
    else if (/^review/u.test(part.key)) reviews += attempts;
    else if (part.key.includes("~")) repairs += 1;
  }
  return { calls, repairs, reviews, dropped, jobs: jobIds.length, questionCalls, questionSets };
}

let limited = false;
async function runOne(row: Row) {
  const startedAt = Date.now();
  const id = await build.startLessonBuild(
    { kind: "link", source: row.kind === "article" ? "article" : row.kind, url: row.url },
    { level: "B1", skill: row.skill },
    { provider: "codex-cli" },
  );
  const openMs = Date.now() - startedAt;
  const seen: Record<string, number> = {};
  const watch = async () => {
    while (build.isBuilding(id)) {
      const lesson = await db.lesson.findUnique({ where: { id }, select: { rawText: true, parts: { select: { part: true, status: true } } } });
      if (lesson?.rawText.trim() && seen.firstContent === undefined) seen.firstContent = Date.now() - startedAt;
      for (const part of lesson?.parts ?? []) if ((part.status === "done" || part.status === "too_short") && seen[part.part] === undefined) seen[part.part] = Date.now() - startedAt;
      await sleep(100);
    }
  };
  await Promise.all([watch(), build.waitForLessonBuild(id)]);
  const first = await db.lesson.findUniqueOrThrow({ where: { id }, include: { parts: true } });
  const failed = first.parts.filter((part) => part.status === "failed" && part.part !== "source").map((part) => part.part);
  const firstCost = await jobCost(build.jobsOfLastBuild(id));
  // The punctuation pass (caption text with almost no punctuation) is a call outside the jobs.
  const punctuation = build.punctuationOfLastBuild(id);
  firstCost.calls += punctuation?.calls ?? 0;
  // A part that failed is asked again once, alone: the others must not be touched.
  let retry: { parts: string[]; ok: boolean; untouched: boolean; calls: number } | null = null;
  if (failed.length && !limited) {
    const before = Object.fromEntries((await db.lessonPart.findMany({ where: { lessonId: id } })).map((part) => [part.part, part.updatedAt.getTime()]));
    let retryCalls = 0;
    for (const part of failed) {
      build.startBuild(id, { provider: "codex-cli" }, [part as never]);
      await build.waitForLessonBuild(id);
      retryCalls += (await jobCost(build.jobsOfLastBuild(id))).calls;
    }
    const after = await db.lessonPart.findMany({ where: { lessonId: id } });
    retry = {
      parts: failed,
      ok: failed.every((part) => after.find((p) => p.part === part)?.status === "done"),
      untouched: after.filter((part) => !failed.includes(part.part)).every((part) => before[part.part] === part.updatedAt.getTime()),
      calls: retryCalls,
    };
  }
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id }, include: { parts: true, sentences: { orderBy: { orderIndex: "asc" } }, quizQuestions: true, vocabularies: true, connectors: true } });
  const sentences = lesson.sentences.map((sentence) => ({ id: sentence.id, text: sentence.frenchText }));
  const proofs = lesson.quizQuestions.map((q) => locateEvidence(q.explanation.slice(q.explanation.lastIndexOf("\n\n« ") + 4).replace(/ »$/u, ""), sentences)?.sentenceId ?? null);
  // FRENCHPREP_EVAL_DUMP_DIR: the lesson as saved (text, timed sentences, questions, words), to be read by a person.
  if (process.env.FRENCHPREP_EVAL_DUMP_DIR) {
    mkdirSync(process.env.FRENCHPREP_EVAL_DUMP_DIR, { recursive: true });
    writeFileSync(
      path.join(process.env.FRENCHPREP_EVAL_DUMP_DIR, `${label}-${row.id}.json`),
      JSON.stringify(
        {
          id: row.id,
          url: row.url,
          title: lesson.title,
          sourceType: lesson.sourceType,
          audioUrl: lesson.audioUrl,
          rawText: lesson.rawText,
          parts: lesson.parts.map((p) => ({ part: p.part, status: p.status, error: p.error })),
          sentences: lesson.sentences.map((s) => ({ i: s.orderIndex, fr: s.frenchText, en: s.englishText, startMs: s.startTimeMs, endMs: s.endTimeMs })),
          questions: lesson.quizQuestions.map((q) => ({ q: q.questionFrench, options: [q.optionA, q.optionB, q.optionC, q.optionD], correct: q.correctOption, skill: q.targetSkill, explanation: q.explanation })),
          vocabulary: lesson.vocabularies.map((v) => ({ fr: v.french, en: v.english, context: v.contextSentence })),
          connectors: lesson.connectors,
        },
        null,
        1,
      ),
    );
  }
  const part = (name: string) => lesson.parts.find((p) => p.part === name)?.status;
  const complete = (name: string) => part(name) === "done" || part(name) === "too_short";
  const usable =
    complete("source") && lesson.rawText.trim().length > 0 && complete("questions") && complete("translations") && complete("vocabulary") && complete("connectors") &&
    lesson.sentences.every((sentence) => sentence.englishText.trim()) && proofs.every(Boolean) && lesson.analysisStatus === "ready";
  const firstRunUsable = failed.length === 0 && usable;
  const out = {
    id: row.id,
    kind: row.kind,
    url: row.url,
    skill: row.skill,
    title: lesson.title,
    words: lesson.rawText.trim().split(/\s+/).filter(Boolean).length,
    sentences: lesson.sentences.length,
    status: lesson.analysisStatus,
    punctuation,
    rowsAtSentenceEnd: lesson.sentences.filter((sentence) => /[.!?…]["»”’)\]]*\s*$/u.test(sentence.frenchText)).length,
    parts: Object.fromEntries(lesson.parts.map((p) => [p.part, p.status])),
    sourceError: lesson.parts.find((p) => p.part === "source")?.error ?? null,
    openMs,
    firstContentMs: seen.firstContent ?? null,
    doneAtMs: { questions: seen.questions ?? null, translations: seen.translations ?? null, vocabulary: seen.vocabulary ?? null, connectors: seen.connectors ?? null },
    totalMs: Date.now() - startedAt,
    ...firstCost,
    failedFirstRun: failed,
    retry,
    usable,
    firstRunUsable,
    questions: lesson.quizQuestions.length,
    wordsSaved: lesson.vocabularies.length,
    connectorsSaved: lesson.connectors.length,
    proofsMissing: proofs.filter((proof) => !proof).length,
  };
  console.log(
    `${row.id} ${row.kind}/${row.skill} ${out.words}w: ${usable ? "usable" : "NOT USABLE"}${firstRunUsable ? "" : " (first run not)"} open ${openMs}ms, content ${out.firstContentMs ?? "-"}ms, total ${(out.totalMs / 1000).toFixed(1)}s, ${out.calls} calls, ${out.repairs} repairs, ${out.questions} questions${failed.length ? `, failed first: ${failed.join(",")}${retry ? ` -> retry ${retry.ok ? "ok" : "FAILED"}, others ${retry.untouched ? "untouched" : "TOUCHED"}` : ""}` : ""}${out.sourceError ? `, source: ${out.sourceError.slice(0, 120)}` : ""}`,
  );
  return out;
}

const results: Awaited<ReturnType<typeof runOne>>[] = [];
const queue = [...rows];
await Promise.all(
  Array.from({ length: parallel }, async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      if (limited) continue;
      if (allCalls.length >= maxCalls) {
        console.log(`Stopped: ${allCalls.length} calls reached the limit of ${maxCalls}.`);
        limited = true;
        return;
      }
      results.push(await runOne(row));
      if (allCalls.some((call) => call.errorKind === "rate_limit")) {
        limited = true;
        console.log("Stopped: a usage-limit error.");
      }
    }
  }),
);
await closeLessonEnrichmentWorker();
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
function summarize(list: typeof results) {
  const total = list.length;
  const content = list.map((row) => row.firstContentMs).filter((value): value is number => value !== null);
  return {
    lessons: total,
    usable: range(list.filter((row) => row.usable).length, total),
    usableFirstRun: range(list.filter((row) => row.firstRunUsable).length, total),
    sourceReadable: range(list.filter((row) => row.firstContentMs !== null).length, total),
    callsAverage: list.reduce((sum, row) => sum + row.calls, 0) / (total || 1),
    callsMax: pick(list.map((row) => row.calls), 1),
    repairsAverage: list.reduce((sum, row) => sum + row.repairs, 0) / (total || 1),
    repairsMax: pick(list.map((row) => row.repairs), 1),
    firstContentP50Ms: pick(content, 0.5),
    firstContentMaxMs: pick(content, 1),
    firstContentAtMost10s: range(content.filter((value) => value <= 10_000).length, content.length),
    openP50Ms: pick(list.map((row) => row.openMs), 0.5),
    openMaxMs: pick(list.map((row) => row.openMs), 1),
    totalP50Ms: pick(list.map((row) => row.totalMs), 0.5),
    totalP90Ms: pick(list.map((row) => row.totalMs), 0.9),
    totalMaxMs: pick(list.map((row) => row.totalMs), 1),
    totalWithin3Min: range(list.filter((row) => row.totalMs <= 180_000).length, total),
    retried: list.filter((row) => row.retry).length,
    retriesFixed: list.filter((row) => row.retry?.ok).length,
    retriesTouchedOthers: list.filter((row) => row.retry && !row.retry.untouched).length,
    proofsMissing: list.reduce((sum, row) => sum + row.proofsMissing, 0),
  };
}
const summary = {
  label,
  fake,
  skipped: rows.length - results.length,
  all: summarize(results),
  reading: summarize(results.filter((row) => row.skill === "reading")),
  listening: summarize(results.filter((row) => row.skill === "listening")),
  byKind: Object.fromEntries(["rfi", "article", "youtube"].map((kind) => [kind, summarize(results.filter((row) => row.kind === kind))])),
  totalCalls: allCalls.length,
};
console.log(JSON.stringify(summary, null, 1));
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `link-lesson-${label}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 1));
console.log(`Report: ${file}`);
process.exit(0);
