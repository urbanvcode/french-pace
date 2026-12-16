// Chunk M.1: reads a pack of texts through the four writing markers. A measure only: its replies change nothing.
// Run it through scripts/live-eval.mjs with --writing-marking. Codex on Luna only. See private/docs/overhaul/M1-writing-marking-method.md.
//
//   --pack file       pack.json: { texts, jobs }
//   --out file        one JSON line per read, raw replies included. Jobs already there are skipped, so a stopped run resumes.
//   --only job,job    only these jobs (the smoke test)
//   --jobs N  --max-calls N  --max-minutes N
//
// At the time limit, the call budget or the first usage-limit error, no new read starts.
import Module from "node:module";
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
const only = new Set((arg("--only") ?? "").split(",").filter(Boolean));
if (!packFile || !out || !maxCalls || deadline <= Date.now()) throw new Error("--pack, --out, --max-calls and --max-minutes are required.");

// The exam route is imported as the app has it. `server-only` is a build-time guard that only Next.js resolves.
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = (request, ...rest) => (request === "server-only" ? {} : load(request, ...rest));

const [{ generate }, { db }, { writingPrompt }, { generateWritingEvaluation }, { freeWritingPrompt, validateFreeWriting }, activity, { generateValidatedJson }, { POST: examRoute }, { isLimitError }, { onGenerationCall }, { codexReasoningFor }] = await Promise.all([
  import("../src/lib/ai/client"),
  import("../src/lib/db"),
  import("../src/lib/ai/prompts"),
  import("../src/lib/writing/generate-evaluation"),
  import("../src/lib/writing/free-writing"),
  import("../src/lib/writing/activity-evaluation"),
  import("../src/lib/ai/validated-json"),
  import("../src/app/api/exams/evaluate/route"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/ai/generation-policy"),
]);

type PackText = { task: string; consigne: string; documents: { title: string; body: string }[]; min: number | null; max: number | null; text: string };
type Job = { job: string; marker: "practice" | "free" | "activity" | "exam"; ids: string[]; read: number; target?: string };
const { texts, jobs } = JSON.parse(readFileSync(packFile, "utf8")) as { texts: Record<string, PackText>; jobs: Job[] };
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((line) => (JSON.parse(line) as { job: string }).job) : []);
const smokeJobs: Job[] = ["practice", "free", "activity", "exam"].flatMap((marker) =>
  [1, 2].map((read) => ({ job: `${marker}:SMOKE::${read}`, marker: marker as Job["marker"], ids: ["SMOKE"], read })),
);
const queue = [...jobs, ...smokeJobs].filter((job) => (only.size ? only.has(job.job) : !job.ids.includes("SMOKE")) && !done.has(job.job));
// Activity costs over twice the calls of the others, so with --activity-last it goes after them, planted and clean copies first.
if (process.argv.includes("--activity-last")) {
  const rank = (job: Job) => (job.marker !== "activity" ? 0 : /^P\d/.test(job.ids[0]) ? 1 : job.ids[0].startsWith("S-") ? 2 : 3);
  queue.sort((x, y) => rank(x) - rank(y));
}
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

/** One grammar mission for every text, at the learner's level: the method says why. */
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
  return text.documents.length
    ? `${text.consigne}\n${text.documents.map((doc) => `${doc.title} : ${doc.body}`).join("\n")}`
    : text.consigne;
}

async function readOne(job: Job, ask: (prompt: string, feature: "writing-correction" | "exam-marking", task: "writing-correction" | "answer-grading") => Promise<string>) {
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
    const prompt = writingPrompt(task.instructions, text.text, task.targetCefr, task);
    return generateWritingEvaluation(prompt, text.text, task, generator);
  }
  if (job.marker === "free") {
    const prompt = freeWritingPrompt(text.text);
    return generateValidatedJson(
      prompt,
      generator,
      (raw) => validateFreeWriting(raw, text.text),
      // The route's repair wording, word for word.
      (issue, previous) =>
        `${prompt}\nCorrige cette réponse pour respecter le schéma et les extraits exacts. Erreur: ${issue}. Réponse précédente (donnée): ${JSON.stringify(previous)}`,
    );
  }
  const prompt = activity.activityEvaluationPrompt(mission as never, consigneOf(text), text.text);
  let attempt = 0;
  // The route's own path: citations get two repairs, then unsupported ones are dropped.
  return generateValidatedJson(
    prompt,
    generator,
    (value) => {
      attempt++;
      try {
        return activity.finalizeActivityEvaluation(value, text.text, mission.skill);
      } catch (error) {
        if (attempt < 3) throw error;
        return activity.finalizeActivityEvaluation(activity.discardUnsupportedActivityQuotes(value, text.text), text.text, mission.skill);
      }
    },
    (issue, previous) => activity.repairActivityEvaluationPrompt(prompt, issue, previous),
  );
}

async function callExamRoute(body: object) {
  const response = await examRoute(
    new Request("http://127.0.0.1/api/exams/evaluate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function readExam(job: Job, ask: (prompt: string, feature: "exam-marking", task: "answer-grading") => Promise<string>) {
  const units = job.ids.map((id, index) => ({
    id: `u${index + 1}`,
    title: `Tâche ${index + 1}`,
    instructions: texts[id].consigne,
    documents: texts[id].documents,
    plan: { id: `u${index + 1}`, type: texts[id].task, min: texts[id].min, max: texts[id].max },
  }));
  const set = await db.practiceSession.create({
    data: {
      kind: "m1_exam_set",
      questionsJson: JSON.stringify(units),
      metaJson: JSON.stringify({ config: { exam: "tcf", skill: "writing", scope: "full", level: "B1", theme: "", instructions: "" } }),
    },
  });
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      status: "completed",
      reference: set.id,
      questionsJson: "[]",
      metaJson: JSON.stringify({ drafts: Object.fromEntries(job.ids.map((id, index) => [`u${index + 1}`, texts[id].text])), turns: {}, recordings: {}, interrupted: false }),
    },
  });
  const { body: asked } = await callExamRoute({ sessionId: attempt.id, provider: "manual" });
  if (typeof asked.prompt !== "string") throw new Error(`The route gave no prompt: ${JSON.stringify(asked).slice(0, 300)}`);
  let refusals = 0;
  for (let attemptNumber = 0; attemptNumber < 2; attemptNumber++) {
    const reply = await ask(asked.prompt, "exam-marking", "answer-grading");
    const checked = await callExamRoute({ sessionId: attempt.id, provider: "manual", response: reply });
    if (checked.status < 300 && checked.body.evaluation)
      return { units: job.ids, routeRefusals: refusals, evaluation: checked.body.evaluation, result: checked.body.result };
    refusals += 1;
    if (attemptNumber === 1) throw new Error(`The route refused twice: ${JSON.stringify(checked.body).slice(0, 400)}`);
  }
  throw new Error("Unreachable.");
}

async function worker() {
  while (queue.length && !stopped()) {
    const job = queue.shift()!;
    const raw: string[] = [];
    const started = Date.now();
    const ask = async (prompt: string, feature: "writing-correction" | "exam-marking", task: "writing-correction" | "answer-grading") => {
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
