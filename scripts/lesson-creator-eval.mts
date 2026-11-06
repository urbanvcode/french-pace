// Chunk 6.7 sample, the part that runs. See lesson-creator-eval.mjs for how to start it.
// Each cell goes through the real route handler, inside a queue row as the app runs it, one at a
// time. It records whether what was written is usable, the calls and repairs it cost (from the
// gateway's own call records), the time, and what the learner would open. No audio.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const only = new Set(option("--only").split(",").filter(Boolean));
const legacy = process.argv.includes("--legacy");
const label = option("--label", "sample");

type Reading = { id: string; skill: "reading"; level: string; exam: "tcf" | "tef" | "general"; length: "standard" | "long" | "intense"; theme: string; questionCount?: number };
type Task = { id: string; skill: "writing" | "speaking"; level: string; exam: "tcf" | "tef" | "general"; task: string; theme: string };
type Cell = Reading | Task;

const cells: Cell[] = (
  [
    { id: "reading-1", skill: "reading", level: "B1", exam: "tcf", length: "standard", theme: "" },
    { id: "reading-2", skill: "reading", level: "B2", exam: "tef", length: "standard", theme: "L’économie du partage dans les grandes villes" },
    { id: "reading-3", skill: "reading", level: "C1", exam: "general", length: "long", theme: "La mémoire des quartiers qui changent" },
    { id: "reading-4", skill: "reading", level: "A2", exam: "tcf", length: "standard", theme: "Les repas à l’école", questionCount: 5 },
    { id: "writing-1", skill: "writing", level: "A2", exam: "tcf", task: "task1", theme: "" },
    { id: "writing-2", skill: "writing", level: "B1", exam: "tcf", task: "task2", theme: "Une sortie en famille" },
    { id: "writing-3", skill: "writing", level: "B2", exam: "tcf", task: "task3", theme: "Le télétravail" },
    { id: "writing-4", skill: "writing", level: "B1", exam: "tef", task: "sectionA", theme: "" },
    { id: "writing-5", skill: "writing", level: "B2", exam: "tef", task: "sectionB", theme: "Les transports gratuits" },
    { id: "writing-6", skill: "writing", level: "B1", exam: "general", task: "opinion", theme: "" },
    { id: "writing-7", skill: "writing", level: "B1", exam: "general", task: "email", theme: "Un voisin bruyant" },
    { id: "writing-8", skill: "writing", level: "B2", exam: "general", task: "summary", theme: "" },
    { id: "speaking-1", skill: "speaking", level: "A2", exam: "tcf", task: "task1", theme: "" },
    { id: "speaking-2", skill: "speaking", level: "B1", exam: "tcf", task: "task2", theme: "Louer un appartement" },
    { id: "speaking-3", skill: "speaking", level: "B2", exam: "tcf", task: "task3", theme: "Les réseaux sociaux" },
    { id: "speaking-4", skill: "speaking", level: "B1", exam: "tef", task: "sectionA", theme: "" },
    { id: "speaking-5", skill: "speaking", level: "B2", exam: "tef", task: "sectionB", theme: "Un week-end de bénévolat" },
    { id: "speaking-6", skill: "speaking", level: "B1", exam: "general", task: "dialogue", theme: "Chez le médecin" },
  ] as Cell[]
).filter((cell) => !only.size || only.has(cell.id));

const [{ db }, { onGenerationCall }, { runAIJob }, { locateEvidence }, { splitWritingDocuments }, { closeLessonEnrichmentWorker }, { closeLessonQuestionsWorker }, { closeLessonCreatorEngine }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/ai/telemetry"),
    import("../src/lib/ai/request-queue"),
    import("../src/lib/generation/recipes/link-questions"),
    import("../src/lib/writing/documents"),
    import("../src/lib/lesson-enrichment"),
    import("../src/lib/lesson-questions"),
    import("../src/lib/server/lesson-creator-engine"),
  ]);
const routes = {
  reading: (await import("../src/app/api/reading/generate/route")).POST,
  writing: (await import("../src/app/api/writing/generate/route")).POST,
  speaking: (await import("../src/app/api/speaking/generate/route")).POST,
};

type Call = { at: string; durationMs: number; queueWaitMs: number; outcome: string; errorKind?: string; part?: string };
const calls: Call[] = [];
onGenerationCall((call) => calls.push(call as Call));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const body = (cell: Cell) =>
  cell.skill === "reading"
    ? { level: cell.level, theme: cell.theme, exam: cell.exam, length: cell.length, provider: "codex-cli", ...(cell.questionCount ? { questionCount: cell.questionCount } : {}) }
    : { exam: cell.exam, task: cell.task, level: cell.level, theme: cell.theme, provider: "codex-cli" };

/** How many documents each writing task carries. */
const documentsFor = (cell: Task) => (cell.exam === "tcf" && cell.task === "task3" ? 2 : cell.exam === "tef" || (cell.exam === "general" && cell.task === "summary") ? 1 : 0);

async function runOne(cell: Cell) {
  const started = Date.now();
  const firstCall = calls.length;
  let lessonSeenAt: number | null = null;
  const lessonsBefore = await db.lesson.count();
  let stopWatching = false;
  const watch = (async () => {
    // For reading, the text is there when the lesson row is: that is its first content.
    while (!stopWatching) {
      if (cell.skill === "reading" && lessonSeenAt === null && (await db.lesson.count()) > lessonsBefore) lessonSeenAt = Date.now() - started;
      await sleep(100);
    }
  })();
  let status = 0;
  let payload: { id?: string; error?: string } = {};
  let thrown = "";
  try {
    const response = await runAIJob("Création de leçon", () =>
      routes[cell.skill](new Request(`http://localhost/api/${cell.skill}/generate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body(cell)) })),
    );
    status = response.status;
    payload = (await response.json()) as typeof payload;
  } catch (error) {
    thrown = error instanceof Error ? error.message : String(error);
  }
  const totalMs = Date.now() - started;
  stopWatching = true;
  await watch;
  const mine = calls.slice(firstCall).filter((call) => call.outcome !== "replayed");
  const base = {
    id: cell.id,
    skill: cell.skill,
    level: cell.level,
    exam: cell.exam,
    variant: "task" in cell ? cell.task : cell.length,
    theme: cell.theme,
    status,
    error: payload.error ?? (thrown || null),
    totalMs,
    firstContentMs: cell.skill === "reading" ? lessonSeenAt : totalMs,
    calls: mine.length,
    repairs: mine.filter((call) => /~r\d|~a\d/u.test(call.part ?? "")).length,
    failedCalls: mine.filter((call) => call.outcome === "error").length,
    queueWaitMs: mine.reduce((sum, call) => sum + call.queueWaitMs, 0),
    slowestCallMs: Math.max(0, ...mine.map((call) => call.durationMs)),
    rateLimited: mine.some((call) => call.errorKind === "rate_limit"),
  };
  if (!payload.id || status !== 200) return { ...base, usable: false, notes: ["no result"], saved: null as unknown };
  if (cell.skill === "reading") {
    const lesson = await db.lesson.findUniqueOrThrow({
      where: { id: payload.id },
      include: { parts: true, sentences: { orderBy: { orderIndex: "asc" } }, quizQuestions: true, vocabularies: true, connectors: true },
    });
    const rows = lesson.sentences.map((sentence) => ({ id: sentence.id, text: sentence.frenchText }));
    const proofs = lesson.quizQuestions.map((q) => locateEvidence(q.explanation.slice(q.explanation.lastIndexOf("\n\n« ") + 4).replace(/ »$/u, ""), rows)?.sentenceId ?? null);
    const words = lesson.rawText.trim().split(/\s+/u).filter(Boolean).length;
    const floor = { standard: 250, long: 400, intense: 600 }[cell.length];
    const notes: string[] = [];
    if (lesson.analysisStatus !== "ready") notes.push(`status ${lesson.analysisStatus}`);
    if (!lesson.sentences.every((sentence) => sentence.englishText.trim())) notes.push("a sentence has no translation");
    if (lesson.quizQuestions.length < 3) notes.push("fewer than 3 questions");
    if (!proofs.every(Boolean)) notes.push("a proof isn't in a row");
    if (words < floor) notes.push(`text of ${words} words, floor ${floor}`);
    return {
      ...base,
      usable: notes.length === 0,
      notes,
      saved: {
        id: lesson.id,
        title: lesson.title,
        words,
        rows: lesson.sentences.length,
        status: lesson.analysisStatus,
        parts: Object.fromEntries(lesson.parts.map((part) => [part.part, part.status])),
        questions: lesson.quizQuestions.length,
        vocabulary: lesson.vocabularies.length,
        connectors: lesson.connectors.length,
        tags: JSON.parse(lesson.tagsJson),
      },
    };
  }
  if (cell.skill === "writing") {
    const row = await db.writingPrompt.findUniqueOrThrow({ where: { id: payload.id } });
    const split = splitWritingDocuments(row.instructions);
    const notes: string[] = [];
    if (row.instructions.trim().length < 20) notes.push("consigne too short");
    if (!row.englishInstructions?.trim()) notes.push("no English help");
    if (split.documents.length !== documentsFor(cell)) notes.push(`${split.documents.length} documents, expected ${documentsFor(cell)}`);
    return {
      ...base,
      usable: notes.length === 0,
      notes,
      saved: { id: row.id, title: row.title, instructions: row.instructions, englishInstructions: row.englishInstructions, bounds: [row.minWords, row.maxWords, row.suggestedWords], tags: JSON.parse(row.tagsJson), documents: split.documents.length },
    };
  }
  const row = await db.speakingPrompt.findUniqueOrThrow({ where: { id: payload.id } });
  const pack = JSON.parse(row.tipsJson) as Record<string, unknown[] | undefined>;
  const notes: string[] = [];
  if ((pack.tips?.length ?? 0) < 2) notes.push("fewer than 2 tips");
  if (pack.continuationTopics?.length !== 3) notes.push("topics not 3");
  if (pack.coachActions?.length !== 5) notes.push("coach actions not 5");
  if (row.scenario.trim().length < 10) notes.push("scenario too short");
  return { ...base, usable: notes.length === 0, notes, saved: { id: row.id, title: row.title, scenario: row.scenario, prep: row.prepMinutes, speak: row.speakMinutes, pack } };
}

const results: Awaited<ReturnType<typeof runOne>>[] = [];
let limited = false;
for (const cell of cells) {
  if (limited) break;
  const result = await runOne(cell);
  results.push(result);
  console.log(
    `${result.id}: ${result.usable ? "usable" : "NOT USABLE"} ${(result.totalMs / 1000).toFixed(1)}s (first content ${((result.firstContentMs ?? 0) / 1000).toFixed(1)}s), ${result.calls} calls, ${result.repairs} repairs, queue wait ${result.queueWaitMs} ms${result.notes?.length ? `, ${result.notes.join("; ")}` : ""}${result.error ? `, error: ${String(result.error).slice(0, 160)}` : ""}`,
  );
  if (result.rateLimited) {
    limited = true;
    console.log("Stopped: a usage-limit error.");
  }
}
await closeLessonCreatorEngine();
await closeLessonEnrichmentWorker();
await closeLessonQuestionsWorker();

const pick = (values: number[], share: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)] : null;
};
const summarize = (list: typeof results) => ({
  cells: list.length,
  usable: list.filter((row) => row.usable).length,
  callsAverage: list.reduce((sum, row) => sum + row.calls, 0) / (list.length || 1),
  callsMost: pick(list.map((row) => row.calls), 1),
  over4Calls: list.filter((row) => row.calls > 4).length,
  repairsMost: pick(list.map((row) => row.repairs), 1),
  over2Repairs: list.filter((row) => row.repairs > 2).length,
  firstContentMs: list.map((row) => row.firstContentMs ?? 0).sort((a, b) => a - b),
  totalMs: list.map((row) => row.totalMs).sort((a, b) => a - b),
  queueWaitMs: list.reduce((sum, row) => sum + row.queueWaitMs, 0),
  failedCalls: list.reduce((sum, row) => sum + row.failedCalls, 0),
});
const summary = {
  label,
  path: legacy ? "legacy" : "recipes",
  reading: summarize(results.filter((row) => row.skill === "reading")),
  writing: summarize(results.filter((row) => row.skill === "writing")),
  speaking: summarize(results.filter((row) => row.skill === "speaking")),
  totalCalls: calls.filter((call) => call.outcome !== "replayed").length,
};
console.log(JSON.stringify(summary, null, 1));
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `lesson-creator-${label}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 1));
console.log(`Report: ${file}`);
process.exit(0);
