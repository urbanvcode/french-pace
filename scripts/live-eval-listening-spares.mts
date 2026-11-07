// Chunk 6.5c: do 6.5a's spare wrong options create second defensible answers? Takes finished sets
// from gate reports and reads each one twice over: as shipped, and with every spare put back to the
// wrong option the model first wrote. Same document, same stems, only that option differs, so the
// pair needs no second generation. The reader varies from read to read (V.2), so each form is read
// --reads times. Luna only, run through scripts/live-eval.mjs --listening-spares.
//
//   --reports a.json,b.json   --reads N (default 3)  --max-sets N  --max-calls N  --jobs N  --list
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const reports = (arg("--reports") ?? "").split(",").filter(Boolean);
const reads = Number(arg("--reads") ?? 3);
const maxSets = Number(arg("--max-sets") ?? 15);
const maxCalls = Number(arg("--max-calls") ?? 120);
const jobsAtOnce = Number(arg("--jobs") ?? 3);
const listOnly = process.argv.includes("--list");

const [{ exerciseToQuizItems }, { questionReviewPart }, providers, { isLimitError }] = await Promise.all([
  import("../src/lib/quiz/activity-adapter"),
  import("../src/lib/generation/recipes/question-review"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
]);
type QuizItem = import("../src/lib/quiz/schema").QuizItem;
type Exercise = import("../src/lib/schedule/listening-content").ListeningExercise;
type Fit = { id: string; row: string; droppedOption?: string; droppedWhy?: string; spareShipped?: string };
type Row = { case: string; result?: { exercise: Exercise }; lengthFit?: Fit[] };

/** The same set with each spare back to the option it replaced. Only questions where the spare really shipped count. */
function withoutSpares(items: QuizItem[], fits: Fit[]) {
  const touched: { id: string; spare: string; dropped: string }[] = [];
  const reverted = items.map((item) => {
    if (item.kind !== "choice") return item;
    const fit = fits.filter((entry) => entry.id === item.id && entry.spareShipped).at(-1);
    if (!fit?.spareShipped || !fit.droppedOption || !item.options.includes(fit.spareShipped)) return item;
    touched.push({ id: item.id, spare: fit.spareShipped, dropped: fit.droppedOption });
    return {
      ...item,
      options: item.options.map((option) => (option === fit.spareShipped ? fit.droppedOption! : option)),
      rationale: {
        ...item.rationale,
        perOption: item.rationale.perOption.map((entry) => (entry.answer === fit.spareShipped ? { answer: fit.droppedOption!, why: fit.droppedWhy || "Cette option ne correspond pas au document." } : entry)),
      },
    };
  });
  return { reverted, touched };
}

type Case = { id: string; set: string; form: "with" | "without"; read: number; exercise: Exercise; items: QuizItem[]; touched: { id: string; spare: string; dropped: string }[] };
const cases: Case[] = [];
const sets: string[] = [];
for (const file of reports) {
  const { results } = JSON.parse(readFileSync(file, "utf8")) as { results: Row[] };
  for (const row of results) {
    if (!row.result || sets.length >= maxSets) continue;
    const items = exerciseToQuizItems(row.result.exercise as never);
    const { reverted, touched } = withoutSpares(items, row.lengthFit ?? []);
    if (!touched.length) continue;
    const set = `${path.basename(file).slice(14, 33)}/${row.case}`;
    sets.push(set);
    for (let read = 0; read < reads; read += 1) {
      cases.push({ id: `${set}/with/${read}`, set, form: "with", read, exercise: row.result.exercise, items, touched });
      cases.push({ id: `${set}/without/${read}`, set, form: "without", read, exercise: row.result.exercise, items: reverted, touched });
    }
  }
}
console.log(`${sets.length} sets, ${cases.length} reads`);
if (listOnly) {
  for (const set of sets) console.log(set);
  process.exit(0);
}
process.env.FRENCHPREP_BLOCK_AI = "0";
const provider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const part = questionReviewPart({ read: (output) => (output as { items: unknown }).items, allowedKinds: () => ["choice", "order", "classify"] });
const results: Record<string, unknown>[] = [];
async function run(item: Case) {
  if (stopReason) return;
  try {
    const found = (await part.run({
      input: {},
      deps: { document: { kind: "listening", title: item.exercise.title, speakers: item.exercise.speakers, turns: item.exercise.turns }, questions: { items: item.items } },
      jobInput: {},
      signal: new AbortController().signal,
      repair: null,
      async complete(request) {
        if (stopReason) throw new Error(stopReason);
        if (sent >= maxCalls) {
          stopReason = `Call budget reached (${sent}/${maxCalls}).`;
          throw new Error(stopReason);
        }
        sent += 1;
        try {
          const result = await provider.complete({ stage: "review", ...request });
          if (result.model !== LIVE_MODEL) stopReason = `A call used ${result.model}.`;
          return result;
        } catch (error) {
          if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
          throw error;
        }
      },
    })) as { code: string; severity: string; path: string; message: string }[];
    const touchedIds = item.touched.map((entry) => entry.id);
    const namesTheOption = (message: string) => item.touched.some((entry) => message.includes(item.form === "with" ? entry.spare : entry.dropped));
    const blocks = found.filter((defect) => defect.severity === "critical");
    results.push({
      id: item.id,
      set: item.set,
      form: item.form,
      read: item.read,
      questionsTouched: touchedIds.length,
      secondAnswers: blocks.filter((defect) => defect.code === "second_answer").map(({ path: where, message }) => ({ where, message, touched: touchedIds.includes(where), namesOption: namesTheOption(message) })),
      setAsideSecondAnswers: found.filter((defect) => defect.severity === "note" && /seconde lecture \(second_answer\)/u.test(defect.message)).map(({ path: where, message }) => ({ where, message, touched: touchedIds.includes(where), namesOption: namesTheOption(message) })),
      wrongKeys: blocks.filter((defect) => defect.code === "wrong_key").map(({ path: where, message }) => ({ where, touched: touchedIds.includes(where), message })),
      otherBlocks: blocks.filter((defect) => !["second_answer", "wrong_key"].includes(defect.code)).map(({ code, path: where, message }) => ({ code, where, touched: touchedIds.includes(where), message })),
    });
    console.log(`${item.id} second ${blocks.filter((defect) => defect.code === "second_answer").map((defect) => defect.path).join(",") || "-"} key ${blocks.filter((defect) => defect.code === "wrong_key").map((defect) => defect.path).join(",") || "-"} other ${blocks.filter((defect) => !["second_answer", "wrong_key"].includes(defect.code)).map((defect) => `${defect.path}:${defect.code}`).join(",") || "-"}`);
  } catch (error) {
    results.push({ id: item.id, set: item.set, form: item.form, read: item.read, error: (error as Error).message });
    console.log(`${item.id} ERROR ${(error as Error).message}`);
  }
}
// Each pair side by side, so a change in load falls on both forms.
let next = 0;
await Promise.all(Array.from({ length: jobsAtOnce }, async () => { while (next < cases.length) await run(cases[next++]); }));
type Result = { set: string; form: string; error?: string; questionsTouched: number; secondAnswers: { touched: boolean; namesOption: boolean }[]; wrongKeys: { touched: boolean }[]; otherBlocks: unknown[] };
const rows = results as unknown as Result[];
const tally = (form: string) => {
  const mine = rows.filter((row) => row.form === form && !row.error);
  const hit = (row: Result) => row.secondAnswers.filter((finding) => finding.touched).length;
  return {
    reads: mine.length,
    errors: rows.filter((row) => row.form === form && row.error).length,
    questionReadsTouched: mine.reduce((sum, row) => sum + row.questionsTouched, 0),
    secondAnswerOnTouched: mine.reduce((sum, row) => sum + hit(row), 0),
    secondAnswerNamingTheOption: mine.reduce((sum, row) => sum + row.secondAnswers.filter((finding) => finding.touched && finding.namesOption).length, 0),
    secondAnswerAnywhere: mine.reduce((sum, row) => sum + row.secondAnswers.length, 0),
    readsWithASecondAnswer: mine.filter((row) => row.secondAnswers.length).length,
    setsFlaggedAtLeastOnce: new Set(mine.filter(hit).map((row) => row.set)).size,
    wrongKeyOnTouched: mine.reduce((sum, row) => sum + row.wrongKeys.filter((finding) => finding.touched).length, 0),
  };
};
const summary = { sets: sets.length, readsPerForm: reads, sent, stopReason, with: tally("with"), without: tally("without") };
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `listening-spares-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log(`Report: ${file}`);
process.exit(0);
