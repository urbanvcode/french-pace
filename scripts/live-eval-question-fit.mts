// Chunk 6.5e: re-reads saved sets, with no new generation. A measure only: its replies change nothing.
// Run it through scripts/live-eval.mjs with --question-fit. Codex on Luna only.
//
//   --reader fit       the candidate reader (default)
//   --reader review    the real blind review prompt, for the order test: counts its findings
//   --reader write     the questions stage's prompt with the listening rules, for the order rule: saves the questions it writes
//   --old-order-rule   with --reader write: the sentence the order rule replaced, as the other side of the test
//   --from label=file[,label=file]   JSON reports: { results: [{ case, result: { exercise, activity } }] }
//   --rounds a,a,b,...               one entry per round, in order: every set under that label once
//   --only-shared      keep only the cases present under every label
//   --only case,case   keep only these cases
//   --jobs N  --max-calls N  --max-minutes N  --out file
//
// Each read is added to --out as one JSON line as soon as it ends, raw reply included, so a stopped
// run keeps its reads. At the time limit, the call budget or the first usage-limit error no new read
// starts. An unreadable reply gets one more try and is otherwise counted as unreadable.
import { appendFileSync, readFileSync } from "node:fs";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
process.env.FRENCHPREP_BLOCK_AI = "0";
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const reader = arg("--reader") ?? "fit";
const from = (arg("--from") ?? "").split(",").filter(Boolean).map((entry) => entry.split(/=(.*)/su));
const rounds = (arg("--rounds") ?? "").split(",").filter(Boolean);
const only = new Set((arg("--only") ?? "").split(",").filter(Boolean));
const jobs = Number(arg("--jobs") ?? 3);
const maxCalls = Number(arg("--max-calls") ?? 0);
const deadline = Date.now() + Number(arg("--max-minutes") ?? 0) * 60_000;
const out = arg("--out");
if (!from.length || !rounds.length || !maxCalls || !out || deadline <= Date.now()) throw new Error("--from, --rounds, --max-calls, --max-minutes and --out are required.");

const [{ generate }, fit, review, { exerciseToQuizItems }, { listeningAllowedKinds, listeningQuestionRules, QUESTION_MIN, QUESTION_MAX }, { missionForClick }, { isLimitError }, { onGenerationCall }, { questionsPrompt }, { parseGeneratedJson }] = await Promise.all([
  import("../src/lib/ai/client"),
  import("../src/lib/generation/eval/question-fit-reader"),
  import("../src/lib/quiz/review"),
  import("../src/lib/quiz/activity-adapter"),
  import("../src/lib/generation/recipes/listening-questions"),
  import("../src/lib/generation/recipes/listening-prompts"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/quiz/question-prompt"),
  import("../src/lib/ai/parse-generated-json"),
]);

type Saved = { case: string; result?: { exercise?: unknown; activity?: unknown } };
const allSets = new Map(
  from.map(([label, file]) => {
    const { results } = JSON.parse(readFileSync(file, "utf8")) as { results: Saved[] };
    return [label, results.filter((row) => row.result?.exercise && row.result?.activity && (!only.size || only.has(row.case)))] as const;
  }),
);
for (const label of rounds) if (!allSets.has(label)) throw new Error(`No --from for ${label}.`);
const shared = process.argv.includes("--only-shared")
  ? new Set([...allSets.values()][0].map((row) => row.case).filter((name) => [...allSets.values()].every((rows) => rows.some((row) => row.case === name))))
  : null;
const sets = new Map([...allSets].map(([label, rows]) => [label, shared ? rows.filter((row) => shared.has(row.case)) : rows] as const));

const queue = rounds.flatMap((label, round) => sets.get(label)!.map((row) => ({ label, round, row })));
console.log(`Planned ${queue.length} reads with the ${reader} reader, ${[...sets].map(([label, rows]) => `${label}: ${rows.length} sets`).join(", ")}.`);

let lastModel = "";
let sent = 0;
let done = 0;
let stopReason = "";
onGenerationCall((call) => {
  const model = (call as { model?: string }).model;
  if (!model) return;
  lastModel = model;
  if (model !== LIVE_MODEL) stopReason = `A call used ${model}, not ${LIVE_MODEL}.`;
});
const stopped = () => {
  if (!stopReason && sent >= maxCalls) stopReason = `Call budget reached (${sent}/${maxCalls}).`;
  if (!stopReason && Date.now() >= deadline) stopReason = "Time limit reached.";
  return stopReason;
};

async function ask(prompt: string) {
  sent += 1;
  try {
    return await generate("codex-cli", prompt, { feature: "activity-review", task: "assessment" });
  } catch (error) {
    if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
    return "";
  }
}

type Row = NonNullable<Saved["result"]>;

function fitRead(row: Row) {
  const exercise = row.exercise as never;
  const prompt = fit.questionFitPrompt(exercise, missionForClick(row.activity as never));
  return { prompt, read: (reply: string) => fit.readQuestionFit(reply, exercise) };
}

function reviewRead(row: Row) {
  const exercise = row.exercise as { title: string; speakers: { id: string; name: string }[]; turns: { speakerId: string; text: string }[] };
  const document = { kind: "listening" as const, title: exercise.title, speakers: exercise.speakers, turns: exercise.turns };
  const items = exerciseToQuizItems(row.exercise as never);
  const prompt = review.reviewPrompt({ document, items, allowedKinds: listeningAllowedKinds(row.activity as never) });
  return {
    prompt,
    read: (reply: string) => {
      try {
        const verdict = review.readReviewReply({ reply, document, items });
        return { readable: true, findings: verdict.findings.filter((finding) => finding.severity === "blocking"), solved: verdict.solved };
      } catch (error) {
        return { readable: false, reason: (error as Error).message.slice(0, 160) };
      }
    },
  };
}

/** The order rule before 6.5e, word for word, only to compare writing with it and without it. */
const NEW_ORDER_RULE = "seulement ceux dont le document marque l’ordre par un mot de temps ou d’enchaînement (d’abord, puis, ensuite, après, avant, une fois que), une date ou une heure. Jamais pour des habitudes, des définitions ou l’ordre des phrases : ces éléments n’ont pas d’ordre, même racontés l’un après l’autre.";
const OLD_ORDER_RULE = "seulement ceux dont le document établit l’ordre par des mots de temps ou de cause (avant, après, puis, une fois que).";

function writeRead(row: Row) {
  const exercise = row.exercise as { title: string; speakers: { id: string; name: string }[]; turns: { speakerId: string; text: string }[] };
  const activity = row.activity as never;
  const document = { kind: "listening" as const, title: exercise.title, speakers: exercise.speakers, turns: exercise.turns };
  const mission = missionForClick(activity) as { objective?: string; deliverable?: string; cefrLevel?: string };
  const rules = listeningQuestionRules(activity, true);
  if (!rules.includes(NEW_ORDER_RULE)) throw new Error("The order rule isn't in the prompt: this test would measure nothing.");
  const prompt =
    questionsPrompt({ document, level: mission.cefrLevel || "B1", mission: [mission.objective, mission.deliverable ? `Livrable : ${mission.deliverable}` : ""].filter(Boolean).join(" "), spec: { min: QUESTION_MIN, max: QUESTION_MAX, allowedKinds: listeningAllowedKinds(activity) } }) +
    (process.argv.includes("--old-order-rule") ? rules.replace(NEW_ORDER_RULE, OLD_ORDER_RULE) : rules);
  return {
    prompt,
    read: (reply: string) => {
      try {
        const parsed = parseGeneratedJson(reply) as unknown;
        const list = (Array.isArray(parsed) ? parsed : (parsed as { questions?: unknown[] }).questions) as { id: string; kind: string; prompt?: { text?: string }; items?: unknown; correctOrder?: unknown; rationale?: { evidence?: unknown } }[];
        return { readable: true, side: process.argv.includes("--old-order-rule") ? "old" : "new", kinds: list.map((item) => item.kind), orders: list.filter((item) => item.kind === "order").map((item) => ({ id: item.id, stem: item.prompt?.text, items: item.items, correctOrder: item.correctOrder, evidence: item.rationale?.evidence })) };
      } catch (error) {
        return { readable: false, reason: (error as Error).message.slice(0, 160) };
      }
    },
  };
}

async function worker() {
  while (queue.length && !stopped()) {
    const { label, round, row } = queue.shift()!;
    const { prompt, read } = reader === "review" ? reviewRead(row.result!) : reader === "write" ? writeRead(row.result!) : fitRead(row.result!);
    const startedAt = Date.now();
    let reply = await ask(prompt);
    let verdict = read(reply) as { readable: boolean };
    let calls = 1;
    if (!verdict.readable && !stopped()) {
      reply = await ask(prompt);
      verdict = read(reply) as { readable: boolean };
      calls = 2;
    }
    appendFileSync(out!, `${JSON.stringify({ label, round, case: row.case, reader, model: lastModel, promptChars: prompt.length, seconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)), calls, ...verdict, reply })}\n`);
    done += 1;
    if (done === 1 || done % 10 === 0) console.log(`[${new Date().toISOString().slice(11, 19)}] ${done} reads, ${sent} calls, last model ${lastModel}, last ${label}/${row.case}, readable ${verdict.readable}`);
  }
}
await Promise.all(Array.from({ length: jobs }, worker));
console.log(`Finished: ${done} reads, ${sent} calls, ${queue.length} left${stopReason ? `; ${stopReason}` : ""}`);
process.exit(0);
