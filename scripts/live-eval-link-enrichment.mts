// Chunk 7.4 live run: link lessons made from real pages, enriched by the three parts through
// `enrichLesson` and the real codex-cli provider (Luna). Started by live-eval-link-enrichment.mjs.
// --max-calls is a hard stop; the first usage-limit error stops everything.
//   --sources <json>   pages saved by link-enrichment-sources.mts
//   --set tune|gate    which pages (fixed by id below, written before any run)
//   --only <id>        one lesson;  --lessons N  at most N
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const sourcesFile = arg("--sources");
const set = arg("--set") ?? "tune";
const only = arg("--only");
const limit = Number(arg("--lessons") ?? 1000);
const maxCalls = Number(arg("--max-calls") ?? 60);
if (!sourcesFile) throw new Error("--sources <file> is required.");

isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [{ db }, enrichment, recipes, providers, { isLimitError }, { onGenerationCall }, { percentile }] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/lesson-enrichment"),
  import("../src/lib/generation/recipes/link-enrichment"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/generation/eval/report"),
]);

type Source = { id: string; kind: string; from: string; title: string; text: string; words: number; paragraphs: number };
const all = JSON.parse(readFileSync(sourcesFile, "utf8")) as Source[];

// Fixed before any run. `tune` is looked at and tuned on; `gate` is run once on frozen code, and a
// change after reading its results makes those pages tuning data. The gate also holds lessons
// made from SENTENCE_ROWS pages, split into one row per sentence, which is what a YouTube caption
// lesson looks like (no caption was available here, so these are a stand-in). The rest of the
// pages are `spare` and are not used by either set.
const TUNE = ["f00", "f07", "f14", "f21", "f28", "a42", "a46", "a63"];
const SENTENCE_ROWS = ["f05", "f10", "f19", "f25", "f33", "a45", "a53", "a55"];
const rest = all.filter((source) => !TUNE.includes(source.id) && !SENTENCE_ROWS.includes(source.id));
const GATE = rest.filter((_, index) => index % 2 === 0).map((source) => source.id);
// `gate2`: after the first gate showed a fault (a date line counted as copied French) and the code was
// fixed, the pages the first gate left unused, on the fixed code. Every fifth becomes a sentence-row lesson.
const SPARE = rest.filter((_, index) => index % 2 === 1).map((source) => source.id);
const SPARE_SENTENCES = SPARE.filter((_, index) => index % 5 === 0);

type Lesson = { id: string; source: Source; rows: string[]; rowStyle: "paragraphs" | "sentences" };
const sentencesOf = (text: string) =>
  text
    .split(/\n\s*\n+/)
    .flatMap((paragraph) => paragraph.match(/[^.!?…]+(?:[.!?…]+["»”)\]]*|$)\s*/gu) ?? [paragraph])
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter((sentence) => sentence.length > 1);
const paragraphsOf = (text: string) => text.split(/\n\s*\n+/).map((paragraph) => paragraph.trim()).filter(Boolean);
const lessons: Lesson[] = [];
// `gate3`: pages collected later (sources3.json, none seen by any earlier set), every second one, every
// fifth of those as a sentence-row lesson. Run once on the code as fixed after gate 2.
const GATE3 = all.filter((_, index) => index % 2 === 0).map((source) => source.id);
const GATE3_SENTENCES = GATE3.filter((_, index) => index % 5 === 0);
const wanted = set === "gate3" ? GATE3.filter((id) => !GATE3_SENTENCES.includes(id)) : set === "tune" ? TUNE : set === "gate" ? GATE : set === "gate2" ? SPARE.filter((id) => !SPARE_SENTENCES.includes(id)) : [];
for (const source of all.filter((item) => wanted.includes(item.id))) lessons.push({ id: source.id, source, rows: paragraphsOf(source.text), rowStyle: "paragraphs" });
if (set === "gate")
  for (const source of all.filter((item) => SENTENCE_ROWS.includes(item.id))) lessons.push({ id: `${source.id}s`, source, rows: sentencesOf(source.text), rowStyle: "sentences" });
if (set === "gate3")
  for (const source of all.filter((item) => GATE3_SENTENCES.includes(item.id))) lessons.push({ id: `${source.id}s`, source, rows: sentencesOf(source.text), rowStyle: "sentences" });
if (set === "gate2")
  for (const source of all.filter((item) => SPARE_SENTENCES.includes(item.id))) lessons.push({ id: `${source.id}s`, source, rows: sentencesOf(source.text), rowStyle: "sentences" });
// Tuning also looks at one sentence-row lesson, taken from a tuning page.
if (set === "tune") {
  const source = all.find((item) => item.id === "f00")!;
  lessons.push({ id: "f00s", source, rows: sentencesOf(source.text), rowStyle: "sentences" });
}
const chosen = lessons.filter((lesson) => !only || lesson.id === only).slice(0, limit);
console.log(`${chosen.length} lesson(s) in set "${set}": ${chosen.map((lesson) => `${lesson.id}(${lesson.rows.length} rows)`).join(" ")}`);
if (flag("--dry-run")) process.exit(0);

type Call = { queueWaitMs?: number; job?: string | null; part?: string; stage?: string | null; reasoning?: string | null; durationMs: number; outcome: string; promptChars: number; outputChars?: number; model?: string | null };
const calls: Call[] = [];
onGenerationCall((call) => void calls.push(call as Call));

const real = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const budgeted: import("../src/lib/generation/providers/types").GenerationProvider = {
  ...real,
  capabilities: (...input) => real.capabilities(...input),
  status: (...input) => real.status(...input),
  async complete(request) {
    if (stopReason) throw new Error(stopReason);
    if (sent >= maxCalls) {
      stopReason = `Call budget reached (${sent}/${maxCalls}).`;
      throw new Error(stopReason);
    }
    sent += 1;
    try {
      return await real.complete(request);
    } catch (error) {
      if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
      throw error;
    }
  },
};
enrichment.useLessonEnrichmentRecipe("translations", { ...recipes.linkTranslationsRecipe, provider: budgeted });
enrichment.useLessonEnrichmentRecipe("vocabulary", { ...recipes.linkVocabularyRecipe, provider: budgeted });
enrichment.useLessonEnrichmentRecipe("connectors", { ...recipes.linkConnectorsRecipe, provider: budgeted });

type Result = {
  id: string;
  kind: string;
  rowStyle: string;
  words: number;
  rows: number;
  /** All three parts done and every sentence translated. */
  usable: boolean;
  completeMs: number;
  partMs: Record<string, number>;
  parts: Record<string, string>;
  calls: Call[];
  repairCalls: number;
  notes: { code: string; path: string; message: string }[];
  dropped: number;
  error?: string;
  translations: { id: string; french: string; english: string }[];
  vocabulary: Record<string, unknown>[];
  connectors: Record<string, unknown>[];
};

const results: Result[] = [];
for (const lesson of chosen) {
  if (stopReason || sent >= maxCalls) {
    console.log(`Skipped ${lesson.id}: ${stopReason || `Call budget reached (${sent}/${maxCalls}).`}`);
    continue;
  }
  const created = await db.lesson.create({
    data: {
      title: lesson.source.title,
      sourceType: lesson.source.kind === "rfi" ? "rfi" : "text",
      sourceUrl: lesson.source.from,
      rawText: lesson.rows.join("\n\n"),
      cefrLevel: "B1",
      sentences: { create: lesson.rows.map((text, orderIndex) => ({ orderIndex, frenchText: text, englishText: "" })) },
    },
  });
  const startedAt = Date.now();
  let outcomes: Awaited<ReturnType<typeof enrichment.enrichLesson>> = [];
  let error: string | undefined;
  try {
    outcomes = await enrichment.enrichLesson({ lessonId: created.id, provider: "codex-cli" });
  } catch (caught) {
    error = caught instanceof Error ? caught.message.slice(0, 400) : String(caught);
  }
  const completeMs = Date.now() - startedAt;
  const jobs = outcomes.flatMap((outcome) => (outcome.jobId ? [outcome.jobId] : []));
  const mine = calls.filter((call) => call.job && jobs.includes(call.job));
  const partMs: Record<string, number> = {};
  for (const outcome of outcomes)
    if (outcome.jobId) {
      const job = await db.generationJob.findUniqueOrThrow({ where: { id: outcome.jobId } });
      partMs[outcome.part] = job.updatedAt.getTime() - job.createdAt.getTime();
    }
  const state = await db.lesson.findUniqueOrThrow({
    where: { id: created.id },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, vocabularies: true, connectors: true, parts: true },
  });
  const status = Object.fromEntries(outcomes.map((outcome) => [outcome.part, outcome.status]));
  const translated = state.sentences.every((sentence) => sentence.englishText.trim());
  const notes = outcomes.flatMap((outcome) => outcome.notes);
  const failures = outcomes.filter((outcome) => outcome.error).map((outcome) => `${outcome.part}: ${outcome.error}`);
  const result: Result = {
    id: lesson.id,
    kind: lesson.source.kind,
    rowStyle: lesson.rowStyle,
    words: lesson.source.words,
    rows: lesson.rows.length,
    usable: outcomes.length === 3 && outcomes.every((outcome) => outcome.status === "done") && translated,
    completeMs,
    partMs,
    parts: status,
    calls: mine,
    repairCalls: mine.filter((call) => /~(r|a)\d/u.test(call.part ?? "")).length,
    notes,
    dropped: notes.filter((note) => /dropped|not_in_text|category|register|duplicate|empty|no_|out_of_range/u.test(note.code)).length,
    ...(error || failures.length ? { error: error ?? failures.join(" | ") } : {}),
    translations: state.sentences.map((sentence) => ({ id: sentence.id, french: sentence.frenchText, english: sentence.englishText })),
    vocabulary: state.vocabularies.map((word) => ({ french: word.french, english: word.english, partOfSpeech: word.partOfSpeech, cefrLevel: word.cefrLevel, contextSentence: word.contextSentence, definitionFrench: word.definitionFrench })),
    connectors: state.connectors.map((connector) => ({ connector: connector.connector, category: connector.category, register: connector.register, explanation: connector.explanation })),
  };
  results.push(result);
  console.log(`[${results.length}/${chosen.length}] ${result.id} ${lesson.rowStyle} ${result.rows} rows ${result.words}w: ${result.usable ? "usable" : "NOT usable"} in ${(completeMs / 1000).toFixed(1)}s, ${mine.length} call(s) (${result.repairCalls} repair), ${state.vocabularies.length} words, ${state.connectors.length} connectors, ${notes.length} note(s)${result.error ? ` — ${result.error.slice(0, 300)}` : ""}`);
}
await enrichment.closeLessonEnrichmentWorker();

const usable = results.filter((result) => result.usable);
const allCalls = results.flatMap((result) => result.calls);
const spread = (list: number[]) => ({ p50: percentile(list, 0.5), p90: percentile(list, 0.9), max: list.length ? Math.max(...list) : null });
const noteCount: Record<string, number> = {};
for (const result of results) for (const note of result.notes) noteCount[note.code] = (noteCount[note.code] ?? 0) + 1;
const partOutcomes = (part: string) => results.filter((result) => result.parts[part]).map((result) => result.parts[part]);
const summary = {
  set,
  lessonsAsked: chosen.length,
  lessonsRun: results.length,
  usable: usable.length,
  notUsable: results.filter((result) => !result.usable).map((result) => `${result.id}: ${result.error?.slice(0, 200) ?? "a part is not done"}`),
  partsDone: Object.fromEntries(["translations", "vocabulary", "connectors"].map((part) => [part, `${partOutcomes(part).filter((status) => status === "done").length}/${partOutcomes(part).length}`])),
  calls: allCalls.length,
  callsFailed: allCalls.filter((call) => call.outcome !== "ok").length,
  callsPerLesson: results.length ? allCalls.length / results.length : 0,
  callsPerLessonRange: spread(results.map((result) => result.calls.length)),
  repairCalls: results.reduce((sum, result) => sum + result.repairCalls, 0),
  lessonsWithRepair: results.filter((result) => result.repairCalls).length,
  rowsDropped: results.reduce((sum, result) => sum + result.dropped, 0),
  lessonMs: spread(results.map((result) => result.completeMs)),
  partMs: Object.fromEntries(["translations", "vocabulary", "connectors"].map((part) => [part, spread(results.flatMap((result) => (result.partMs[part] ? [result.partMs[part]] : [])))])),
  callMs: spread(allCalls.map((call) => call.durationMs)),
  promptChars: spread(allCalls.map((call) => call.promptChars)),
  queueWaitMs: { total: allCalls.reduce((sum, call) => sum + (call.queueWaitMs ?? 0), 0), max: Math.max(0, ...allCalls.map((call) => call.queueWaitMs ?? 0)) },
  notes: noteCount,
  stopReason,
};
console.log(JSON.stringify(summary, null, 2));

mkdirSync(reportDirectory, { recursive: true });
const stem = path.join(reportDirectory, `link-enrichment-${set}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
writeFileSync(`${stem}.json`, JSON.stringify({ finishedAt: new Date().toISOString(), summary, results }, null, 2));
const reading = results.map((result) =>
  [
    `## ${result.id} (${result.kind}, ${result.rowStyle}, ${result.rows} rows, ${result.words} words) — ${result.usable ? "usable" : "NOT usable"} — ${(result.completeMs / 1000).toFixed(1)}s, ${result.calls.length} call(s), ${result.repairCalls} repair`,
    result.error ? `Error: ${result.error}` : "",
    result.notes.length ? `Notes:\n${result.notes.map((note) => `- ${note.code} [${note.path}] ${note.message}`).join("\n")}` : "",
    `### Translations\n${result.translations.map((row, at) => `${at + 1}. FR: ${row.french}\n   EN: ${row.english}`).join("\n")}`,
    `### Vocabulary\n${result.vocabulary.map((word) => `- ${word.french} (${word.partOfSpeech}, ${word.cefrLevel}) = ${word.english} :: ${word.contextSentence}`).join("\n")}`,
    `### Connectors\n${result.connectors.map((connector) => `- ${connector.connector} (${connector.category}, ${connector.register}): ${connector.explanation}`).join("\n")}`,
    "",
  ]
    .filter(Boolean)
    .join("\n"),
);
writeFileSync(`${stem}.md`, `# Link enrichment live run (${set})\n\n${reading.join("\n")}`);
console.log(`${sent} call(s) sent. Report: ${stem}.json\nReading copy: ${stem}.md`);
process.exit(0);
