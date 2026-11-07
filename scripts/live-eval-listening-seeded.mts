// Chunk 6.3: does the required review catch a wrong sorting key? Reads finished listening sets from
// gate reports, plants one fault per copy, and runs the real review part on each. Luna only, run
// through scripts/live-eval.mjs --listening-seeded.
//
//   --reports a.json,b.json   gate reports to take sets from
//   --clean-copies N          unseeded reads per set, to count wrong blocks (default 1)
//   --max-calls N             hard stop (default 12)  --jobs N  (default 3)  --list  (no AI: prints the plan)
//
// Faults: `order-near` swaps two neighbours in the key, `order-far` swaps first and last,
// `classify` moves one item to another category. A question counts as caught when the review
// blocks that question, whatever code it uses.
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
const cleanCopies = Number(arg("--clean-copies") ?? 1);
const maxCalls = Number(arg("--max-calls") ?? 12);
const jobsAtOnce = Number(arg("--jobs") ?? 3);
const listOnly = process.argv.includes("--list");
const neutralWhy = process.argv.includes("--neutral-why");

const [{ exerciseToQuizItems }, { questionReviewPart }, providers, { isLimitError }] = await Promise.all([
  import("../src/lib/quiz/activity-adapter"),
  import("../src/lib/generation/recipes/question-review"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
]);
type QuizItem = import("../src/lib/quiz/schema").QuizItem;
type Exercise = import("../src/lib/schedule/listening-content").ListeningExercise;

type Case = { id: string; fault: string; target: string | null; exercise: Exercise; items: QuizItem[]; change: string };
const cases: Case[] = [];
const text = (item: { items: { id: string; text: string }[] }, id: string) => item.items.find((entry) => entry.id === id)?.text ?? id;
for (const file of reports) {
  const { results } = JSON.parse(readFileSync(file, "utf8")) as { results: { case: string; result?: { exercise: Exercise } }[] };
  for (const row of results) {
    if (!row.result) continue;
    const exercise = row.result.exercise;
    const items = exerciseToQuizItems(exercise as never);
    const name = `${path.basename(file).slice(14, 33)}/${row.case}`;
    const sorting = items.filter((item) => item.kind === "order" || item.kind === "classify");
    if (!sorting.length) continue;
    for (let copy = 0; copy < cleanCopies; copy += 1)
      cases.push({ id: `${name}/clean${copy}`, fault: "clean", target: null, exercise, items, change: "" });
    for (const target of sorting) {
      // --neutral-why: a real wrong key comes with an explanation that agrees with it, and a planted
      // one doesn't, so a reader could lean on the explanation. This takes that away from the test.
      const seeded = (fault: string, replacement: QuizItem, change: string) => {
        const shown = neutralWhy ? { ...replacement, rationale: { ...replacement.rationale, whyCorrect: "Les répliques du document établissent cette solution." } } : replacement;
        cases.push({ id: `${name}/${target.id}/${fault}`, fault, target: target.id, exercise, items: items.map((item) => (item.id === target.id ? shown : item)), change });
      };
      if (target.kind === "order") {
        const key = target.correctOrder;
        const near = [...key];
        [near[1], near[2]] = [near[2], near[1]];
        seeded("order-near", { ...target, correctOrder: near }, `échange « ${text(target, key[1])} » et « ${text(target, key[2])} »`);
        const far = [...key];
        [far[0], far[far.length - 1]] = [far[far.length - 1], far[0]];
        seeded("order-far", { ...target, correctOrder: far }, `échange « ${text(target, key[0])} » et « ${text(target, key[key.length - 1])} »`);
      }
      if (target.kind === "classify") {
        for (const [which, entry] of [target.items[0], target.items[target.items.length - 1]].entries()) {
          const other = target.categories.find((category) => category.id !== target.correctCategories[entry.id])!;
          seeded(`classify-${which}`, { ...target, correctCategories: { ...target.correctCategories, [entry.id]: other.id } }, `« ${entry.text} » passe dans « ${other.label} »`);
        }
      }
    }
  }
}
console.log(JSON.stringify(cases.reduce<Record<string, number>>((all, item) => ({ ...all, [item.fault]: (all[item.fault] ?? 0) + 1 }), {})));
if (listOnly) {
  for (const item of cases) console.log(item.id, item.change);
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
  const startedAt = Date.now();
  let calls = 0;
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
        calls += 1;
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
    const blocking = found.filter((defect) => defect.severity === "critical");
    const onTarget = blocking.filter((defect) => defect.path === item.target);
    results.push({
      id: item.id,
      fault: item.fault,
      target: item.target,
      change: item.change,
      caught: item.target ? onTarget.length > 0 : null,
      wronglyBlocked: item.target ? null : blocking.length > 0,
      onTargetCodes: onTarget.map((defect) => defect.code),
      others: blocking.filter((defect) => defect.path !== item.target).map(({ code, path: where, message }) => ({ code, where, message })),
      messages: onTarget.map((defect) => defect.message),
      notes: found.filter((defect) => defect.severity === "note").map(({ path: where, message }) => ({ where, message })),
      // Named the fault, then a second reader or the quote check set it aside.
      secondReaderRejected: found.filter((defect) => defect.severity === "note" && defect.path === item.target && /^Écarté en seconde lecture \(wrong_key\)/u.test(defect.message)).length > 0,
      quoteDemoted: found.filter((defect) => defect.severity === "note" && defect.path === item.target && /^Citation introuvable \(wrong_key\)/u.test(defect.message)).length > 0,
      calls,
      seconds: (Date.now() - startedAt) / 1000,
    });
    console.log(`${item.id} ${item.target ? (onTarget.length ? "CAUGHT " + onTarget.map((d) => d.code).join("+") : "missed") : blocking.length ? "BLOCKED " + blocking.map((d) => d.path + ":" + d.code).join(" ") : "clean"}`);
  } catch (error) {
    results.push({ id: item.id, fault: item.fault, error: (error as Error).message, calls });
    console.log(`${item.id} ERROR ${(error as Error).message}`);
  }
}
let next = 0;
await Promise.all(Array.from({ length: jobsAtOnce }, async () => { while (next < cases.length) await run(cases[next++]); }));
const rows = results as { fault: string; caught: boolean | null; wronglyBlocked: boolean | null; secondReaderRejected?: boolean; quoteDemoted?: boolean; calls: number; error?: string }[];
const summary = {
  sent,
  stopReason,
  byFault: Object.fromEntries(
    [...new Set(rows.map((row) => row.fault))].map((fault) => {
      const mine = rows.filter((row) => row.fault === fault);
      return [fault, { read: mine.filter((row) => !row.error).length, caught: mine.filter((row) => row.caught).length, wronglyBlocked: mine.filter((row) => row.wronglyBlocked).length, secondReaderRejected: mine.filter((row) => row.secondReaderRejected).length, quoteDemoted: mine.filter((row) => row.quoteDemoted).length, errors: mine.filter((row) => row.error).length }];
    }),
  ),
};
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(reportDirectory, `listening-seeded-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
console.log(`Report: ${file}`);
process.exit(0);
