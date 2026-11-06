// Chunk 6.8 live run: the five quiz generators, on the engine (--mode engine) or on the old code
// (--mode legacy), through their real routes and functions, one cell at a time. Started by
// scripts/live-eval-quiz-generators.mjs. Prints usable or not, calls, time and queue wait per
// cell, and writes every question to a JSON report so a person can read them.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-quiz-generators.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const mode = arg("--mode") === "legacy" ? "legacy" : "engine";
const only = arg("--only")?.split(",");
process.env.FRENCHPREP_ENGINE_QUIZ = mode === "engine" ? "v2" : "legacy";

const [{ db }, { onGenerationCall }, lessonRoute, wordQuizRoute, exerciseRoute, revision, essentials, topics] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/telemetry"),
  import("../src/app/api/quiz/generate/route"),
  import("../src/app/api/vocabulary/quiz/route"),
  import("../src/app/api/vocabulary/exercise/route"),
  import("../src/lib/revision"),
  import("../src/lib/vocabulary-essentials"),
  import("../src/lib/grammar-topics"),
]);

type Call = { outcome: string; errorKind?: string; durationMs: number; queueWaitMs: number; stage?: string | null; part?: string };
const calls: Call[] = [];
onGenerationCall((record) => calls.push(record as Call));

const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const provider = "codex-cli";

type Cell = { group: string; id: string; run: () => Promise<{ usable: boolean; note?: string; questions: unknown[] }> };
const cells: Cell[] = [];

// ----- a lesson's new quiz: 4 real lessons of different length and level -----
for (const [id, count] of [["sample-city", 6], ["cmuwulumf004lk6v4e61e2r96", 6], ["cmvjfb64w003wk6bc6xyqdt27", 6], ["cmv0pcn4n0001k6q0ukkkww3f", 8]] as const)
  cells.push({
    group: "lesson-quiz",
    id: `${id.slice(0, 12)}-${count}`,
    async run() {
      const response = await lessonRoute.POST(post("/api/quiz/generate", { lessonId: id, provider, questionCount: count }));
      const body = (await response.json()) as { sessionId?: string; questions?: unknown[]; error?: string };
      if (!response.ok || !body.sessionId) return { usable: false, note: body.error, questions: [] };
      const session = await db.practiceSession.findUniqueOrThrow({ where: { id: body.sessionId } });
      const saved = JSON.parse(session.questionsJson) as Record<string, string>[];
      const usable = saved.length === count && saved.every((row) => row.optionA && row.optionB && row.optionC && row.optionD && "ABCD".includes(row.correctOption));
      return { usable, questions: saved };
    },
  });

// ----- Essentials, on the AI path -----
for (const [at, count] of [[0, 5], [3, 5], [6, 10]] as const)
  cells.push({
    group: "essentials",
    id: `${essentials.ESSENTIAL_TOPICS[at].id}-${count}`,
    async run() {
      const made = await essentials.createEssentialQuestions(essentials.ESSENTIAL_TOPICS[at], count, provider);
      if (!("questions" in made)) return { usable: false, note: "prompt", questions: [] };
      return { usable: made.questions.length === count && made.questions.every((q) => q.options.length === 4 && q.correctIndex >= 0 && q.correctIndex < 4), questions: made.questions };
    },
  });

// ----- Révision, plain choice -----
const topicIds = topics.GRAMMAR_TOPICS.filter((topic) => topic.level === "B1").slice(0, 2).map((topic) => topic.id);
for (const [id, mode_, value] of [["vocabulary-5", "vocabulary", 5], ["grammar-5", "grammar", 5], ["mixed-10", "mixed", 10]] as const)
  cells.push({
    group: "revision",
    id,
    async run() {
      await db.practiceSession.deleteMany({ where: { reference: revision.revisionReference, status: "in_progress" } });
      const result = await revision.startRevision({
        mode: mode_,
        targetMode: "count",
        targetValue: value,
        includeOtherSaved: true,
        randomVocabulary: mode_ !== "grammar",
        topicIds: mode_ === "vocabulary" ? [] : topicIds,
        provider,
        practiceFormat: "choice",
      });
      if (!("session" in result)) return { usable: false, note: "prompt", questions: [] };
      const questions = (await db.practiceSession.findUniqueOrThrow({ where: { id: result.session.id } })).questionsJson;
      await db.practiceSession.deleteMany({ where: { reference: revision.revisionReference, status: "in_progress" } });
      const list = JSON.parse(questions) as { options: string[]; correctIndex: number }[];
      return { usable: list.length === value && list.every((q) => q.options.length === 4), questions: list };
    },
  });

// ----- a word's quiz: 5 saved words -----
const words = await db.vocabularyItem.findMany({ where: { saved: true, cefrLevel: { in: ["A2", "B1"] } }, orderBy: { id: "asc" }, take: 400 });
const pick = (n: number, offset: number) => words.filter((_, at) => at % Math.floor(words.length / n) === offset).slice(0, n);
for (const word of pick(5, 3))
  cells.push({
    group: "word-quiz",
    id: word.french,
    async run() {
      const response = await wordQuizRoute.POST(post("/api/vocabulary/quiz", { word: word.french, level: word.cefrLevel, provider }));
      const body = (await response.json()) as { quiz?: { options: string[]; correctIndex: number }; error?: string };
      return { usable: !!body.quiz && body.quiz.options.length === 4, note: body.error, questions: body.quiz ? [body.quiz] : [] };
    },
  });

// ----- one vocabulary exercise of each one-of-four type -----
for (const type of ["blank", "collocation", "connector", "paraphrase", "register", "dialogue_choice"])
  cells.push({
    group: "exercise",
    id: type,
    async run() {
      const response = await exerciseRoute.POST(post("/api/vocabulary/exercise", { action: "generate", provider, type, source: "saved", level: "B1", previous: [] }));
      const body = (await response.json()) as { exercise?: { choices: { french: string; english: string }[]; answer: string; questionEnglish: string }; error?: string };
      const e = body.exercise;
      return {
        usable: !!e && e.choices.length === 4 && e.choices.filter((c) => c.french === e.answer).length === 1 && !!e.questionEnglish,
        note: body.error,
        questions: e ? [e] : [],
      };
    },
  });

const selected = cells.filter((cell) => !only || only.includes(cell.group));
if (args.includes("--dry-run")) {
  console.log(selected.map((cell) => `${cell.group}/${cell.id}`).join("\n"));
  process.exit(0);
}

const results = [];
for (const cell of selected) {
  const before = calls.length;
  const started = Date.now();
  const jobsBefore = new Date();
  let outcome: Awaited<ReturnType<Cell["run"]>> = { usable: false, questions: [] };
  let threw = "";
  try {
    outcome = await cell.run();
  } catch (error) {
    threw = error instanceof Error ? error.message : String(error);
  }
  const ms = Date.now() - started;
  const mine = calls.slice(before);
  const jobs = await db.generationJob.findMany({ where: { owner: "quiz-generators", createdAt: { gte: jobsBefore } } });
  const parts = await db.generationPart.findMany({ where: { jobId: { in: jobs.map((job) => job.id) } }, orderBy: { createdAt: "asc" } });
  const defects = parts.flatMap((part) => (JSON.parse(part.defectsJson || "[]") as { code: string; severity: string; path?: string; message: string }[]).map((defect) => ({ part: part.key, ...defect })));
  const row = {
    cell: `${cell.group}/${cell.id}`,
    usable: outcome.usable && !threw,
    note: threw || outcome.note,
    ms,
    calls: mine.length,
    failedCalls: mine.filter((call) => call.outcome !== "ok").length,
    errorKinds: [...new Set(mine.map((call) => call.errorKind).filter(Boolean))],
    queueWaitMs: mine.reduce((sum, call) => sum + call.queueWaitMs, 0),
    callMs: mine.map((call) => Math.round(call.durationMs)),
    jobs: jobs.map((job) => ({ id: job.id, status: job.status })),
    defectCodes: defects.map((defect) => `${defect.part}:${defect.code}:${defect.severity}`),
    defects,
    questions: outcome.questions,
  };
  results.push(row);
  console.log(`${row.usable ? "usable" : "NOT USABLE"} ${row.cell} · ${(ms / 1000).toFixed(1)} s · ${row.calls} call(s)${row.failedCalls ? ` (${row.failedCalls} failed)` : ""} · wait ${(row.queueWaitMs / 1000).toFixed(1)} s${row.defectCodes.length ? ` · ${row.defectCodes.join(", ")}` : ""}${row.note ? ` · ${row.note}` : ""}`);
}

mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `quiz-generators-${mode}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ mode, at: new Date().toISOString(), results }, null, 2));
console.log(`report: ${file}`);
process.exit(0);
