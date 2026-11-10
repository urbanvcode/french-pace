// Chunk M.2: reads M.1's pack through the four writing screens as they now are, all on the one judgement.
// A measure only: its replies change nothing. M.1's runner (live-eval-writing-marking.mts) is kept as the
// baseline. Run it through scripts/live-eval.mjs with --writing-judgement. Codex on Luna only.
//
//   --pack file       pack.json: { texts, jobs }  (M.2 uses a subset of M.1's jobs, same ids)
//   --out file        one JSON line per read, raw replies included. Jobs already there are skipped.
//   --jobs N  --max-calls N  --max-minutes N
//
// Exam: each task through `judgeExamTask` and the estimate through `estimateExpression`, exactly as the
// route now does them; the route's own plumbing is covered by tests/exam-evaluate-judgement.test.ts.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL } from "./missionfit-measure-lib";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
process.env.FRENCHPREP_BLOCK_AI = "0";
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const packFile = arg("--pack");
const out = arg("--out");
const parallel = Number(arg("--jobs") ?? 3);
const maxCalls = Number(arg("--max-calls") ?? 0);
const deadline = Date.now() + Number(arg("--max-minutes") ?? 0) * 60_000;
if (!packFile || !out || !maxCalls || deadline <= Date.now()) throw new Error("--pack, --out, --max-calls and --max-minutes are required.");

const [{ generate }, judgement, activity, { estimateExpression }, { isLimitError }, { onGenerationCall }, { codexReasoningFor }] = await Promise.all([
  import("../src/lib/ai/client"),
  import("../src/lib/writing/judgement/server"),
  import("../src/lib/writing/activity-evaluation"),
  import("../src/lib/exam-scoring"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/ai/generation-policy"),
]);

type PackText = { task: string; consigne: string; documents: { title: string; body: string }[]; min: number | null; max: number | null; text: string };
type Job = { job: string; marker: "practice" | "free" | "activity" | "exam"; ids: string[]; read: number; target?: string };
const { texts, jobs } = JSON.parse(readFileSync(packFile, "utf8")) as { texts: Record<string, PackText>; jobs: Job[] };
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((line) => (JSON.parse(line) as { job: string }).job) : []);
const queue = jobs.filter((job) => !done.has(job.job));
console.log(`Planned ${queue.length} reads, ${done.size} already saved.`);

let sent = 0;
let finished = 0;
let stopReason = "";
const stopped = () => {
  if (!stopReason && sent >= maxCalls) stopReason = `Call budget reached (${sent}/${maxCalls}).`;
  if (!stopReason && Date.now() >= deadline) stopReason = "Time limit reached.";
  return stopReason;
};
const calls: { model?: string; reasoning?: unknown; task?: unknown }[] = [];
onGenerationCall((call) => {
  const record = call as { model?: string; reasoning?: unknown; task?: unknown };
  if (!record.model) return;
  calls.push({ model: record.model, reasoning: record.reasoning, task: record.task });
  if (record.model !== LIVE_MODEL) stopReason = `A call used ${record.model}, not ${LIVE_MODEL}.`;
});

/** M.1's mission, word for word, with its level: the judgement must leave the level out by itself. */
const mission = {
  id: "m1-grammar",
  skill: "grammar",
  title: "Accords et temps dans un texte suivi",
  objective: "Employer correctement les accords et les temps dans un texte suivi",
  cefrLevel: "B1",
  minutes: 20,
  deliverable: "Un court texte qui répond à la consigne",
  focusItems: ["accords sujet-verbe et nom-adjectif", "choix des temps", "genre des noms", "accents"],
};

function consigneOf(text: PackText) {
  return text.documents.length ? `${text.consigne}\n${text.documents.map((doc) => `${doc.title} : ${doc.body}`).join("\n")}` : text.consigne;
}

type Ask = (prompt: string, feature: "writing-correction" | "exam-marking", task: "writing-correction" | "answer-grading") => Promise<string>;

async function readOne(job: Job, ask: Ask) {
  if (job.marker === "exam") return readExam(job, ask);
  const text = texts[job.ids[0]];
  const generator = (prompt: string) => ask(prompt, "writing-correction", "writing-correction");
  if (job.marker === "practice") {
    const task = {
      instructions: consigneOf(text),
      targetCefr: job.target ?? "B2",
      examType: text.task === "delf" ? "general" : "tcf",
      promptType: text.task === "delf" ? "free" : `tcf_${text.task}`,
      minWords: text.min,
      maxWords: text.max,
    };
    return judgement.judgePractice(text.text, task, generator);
  }
  if (job.marker === "free") return judgement.judgeFree(text.text, generator);
  return judgement.judgeActivity(text.text, consigneOf(text), activity.activityJudgementExtension(mission as never), generator);
}

async function readExam(job: Job, ask: Ask) {
  const tasks = [];
  for (const [index, id] of job.ids.entries()) {
    const text = texts[id];
    const unit = { id: `u${index + 1}`, type: text.task === "delf" ? "task2" : text.task, instructions: text.consigne, documents: text.documents, min: text.min, max: text.max };
    tasks.push(await judgement.judgeExamTask("tcf", unit, text.text, (prompt) => ask(prompt, "exam-marking", "answer-grading")));
  }
  const estimate = estimateExpression("tcf", "writing", tasks.map((task) => task.cefr), true);
  return { units: job.ids, routeRefusals: 0, evaluation: { tasks, audioAssessed: false }, result: { estimate } };
}

async function worker() {
  while (queue.length && !stopped()) {
    const job = queue.shift()!;
    const raw: string[] = [];
    const started = Date.now();
    const ask: Ask = async (prompt, feature, task) => {
      sent += 1;
      if (sent > maxCalls) throw new Error("Call budget reached.");
      const reply = await generate("codex-cli", prompt, { feature, task });
      raw.push(reply);
      return reply;
    };
    let line: Record<string, unknown>;
    try {
      const result = await readOne(job, ask);
      line = { ...job, ok: true, calls: raw.length, result };
    } catch (error) {
      if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
      line = { ...job, ok: false, calls: raw.length, error: (error as Error).message?.slice(0, 2000) };
      if ((error as Error).message === "Call budget reached.") {
        console.log(`Not saved, budget reached: ${job.job}`);
        continue;
      }
    }
    if (stopReason.startsWith("Usage-limit") && !line.ok) {
      console.log(`Not saved, usage limit: ${job.job}`);
      continue;
    }
    appendFileSync(out!, `${JSON.stringify({ ...line, raw, ms: Date.now() - started, at: new Date(started).toISOString() })}\n`);
    finished += 1;
    console.log(`${finished} ${line.ok ? "ok" : "FAILED"} ${job.job} calls=${raw.length} ${Math.round((Date.now() - started) / 1000)}s total=${sent}`);
  }
}

await Promise.all(Array.from({ length: parallel }, worker));
const models = [...new Set(calls.map((call) => `${call.model}/${String(call.reasoning)}/${String(call.task)}`))];
console.log(`Sent ${sent} calls. Settings seen: ${models.join(", ")}. Reasoning asked: writing-correction=${codexReasoningFor("writing-correction")}, answer-grading=${codexReasoningFor("answer-grading")}.`);
console.log(stopReason ? `Stopped: ${stopReason}` : `Queue empty, ${queue.length} left.`);
process.exit(0);
