// Chunk 13.5 live run, started by scripts/live-eval-exam-comprehension.mjs. Free Luna only.
//   --phase run --mode engine [--only id,id]: whole series through the real reading exam
//     route, batch by batch. Each shipped batch is then read twice more, as checks the learner never
//     pays for: the 5.9 review as it ships (faults found) and a level reader (level spread).
//   --phase seeded --from <report.json,...>: faults planted by code into shipped engine units, then
//     the review alone reads each batch.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-exam-comprehension.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR!;
const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const phase = arg("--phase") ?? "run";
const mode = arg("--mode") === "legacy" ? "legacy" : "engine";
if (mode === "legacy") {
  console.error("--mode legacy is not available: the old path was removed in 14.2; there is only the engine now.");
  process.exit(1);
}
const only = arg("--only")?.split(",");
const MODEL = "gpt-6-luna";

const [{ db }, { onGenerationCall }, route, recipe, reading, providers, config] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/telemetry"),
  import("../src/app/api/reading/exam/generate/route"),
  import("../src/lib/generation/recipes/exam-comprehension"),
  import("../src/lib/reading-exam"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/config"),
]);
type ExamConfig = import("../src/lib/reading-exam").ExamConfig;
type ExamUnit = import("../src/lib/reading-exam").ExamUnit;
type UnitPlan = import("../src/lib/reading-exam").UnitPlan;
type CompletionRequest = import("../src/lib/generation/providers/types").CompletionRequest;

for (const stage of config.GENERATION_STAGES)
  if (config.resolveGenerationConfig({ provider: "codex-cli", stage }).model !== MODEL) {
    console.error(`Refusing: Codex isn't on ${MODEL} for ${stage}.`);
    process.exit(2);
  }

type Call = { model: string | null; outcome: string; errorKind?: string; durationMs: number; queueWaitMs: number; stage?: string | null; part?: string; feature?: string };
const calls: Call[] = [];
onGenerationCall((record) => {
  if (record.model && record.model !== MODEL) {
    console.error(`Refusing: a call went to ${record.model}.`);
    process.exit(2);
  }
  calls.push(record as Call);
});

/** The checks' own calls, straight to Luna, outside the app's telemetry. */
const luna = providers.GENERATION_PROVIDERS["codex-cli"];
const checkCalls: { what: string; ms: number }[] = [];
async function complete(what: string, request: CompletionRequest) {
  const started = Date.now();
  const result = await luna.complete(request);
  if (result.model !== MODEL) {
    console.error(`Refusing: a check reply came from ${result.model}.`);
    process.exit(2);
  }
  checkCalls.push({ what, ms: Date.now() - started });
  return result;
}

const post = (body: unknown) => new Request("http://localhost/api/reading/exam/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const cells: { id: string; config: ExamConfig }[] = [
  { id: "tcf-short-A2", config: { exam: "tcf", scope: "short", focus: "everyday", level: "A2", theme: "", instructions: "" } },
  { id: "tcf-short-B2", config: { exam: "tcf", scope: "short", focus: "everyday", level: "B2", theme: "La vie au travail", instructions: "" } },
  { id: "tef-short-B1", config: { exam: "tef", scope: "short", focus: "everyday", level: "B1", theme: "", instructions: "" } },
  { id: "tef-short-C1", config: { exam: "tef", scope: "short", focus: "everyday", level: "C1", theme: "L’environnement", instructions: "" } },
  { id: "tef-short-A2", config: { exam: "tef", scope: "short", focus: "everyday", level: "A2", theme: "", instructions: "" } },
  { id: "tcf-short-C1", config: { exam: "tcf", scope: "short", focus: "everyday", level: "C1", theme: "", instructions: "" } },
  { id: "tef-graph-B1", config: { exam: "tef", scope: "targeted", focus: "graph", level: "B1", theme: "", instructions: "" } },
  { id: "tcf-full", config: { exam: "tcf", scope: "full", focus: "everyday", level: "B1", theme: "", instructions: "" } },
];

// ---------- the checks ----------

const supportsOf = (units: ExamUnit[]) => units.map(({ id, type, documents, charts, graphCondition }) => ({ id, type, documents, charts, ...(graphCondition ? { graphCondition } : {}) }));

/** The 5.9 review as it ships, run on a finished batch: its blocking findings are faults found. */
async function reviewBatch(units: ExamUnit[], plan: UnitPlan[], examConfig: ExamConfig) {
  const part = recipe.examReviewPart();
  const document = recipe.reviewDocument(supportsOf(units), plan);
  const found = (await part.run({
    input: null,
    deps: { document, units: { units: supportsOf(units), found: [] }, questions: { items: units.flatMap((unit) => unit.questions), found: [] } },
    jobInput: { config: examConfig, plan, avoid: [] },
    signal: new AbortController().signal,
    repair: null,
    complete: (request) => complete("review", { ...request, stage: "review" }),
  })) as { code: string; severity: string; path?: string; message: string }[];
  return found;
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const levelSchema = {
  type: "object",
  additionalProperties: false,
  required: ["units"],
  properties: {
    units: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["id", "level", "reason"], properties: { id: { type: "string" }, level: { type: "string", enum: LEVELS }, reason: { type: "string" } } },
    },
  },
};
/** An eval-only level reader: the CEFR level a unit (support and questions) really asks for. */
async function readLevels(units: ExamUnit[]) {
  const view = units.map((unit) => ({
    id: unit.id,
    type: unit.type,
    documents: unit.documents.map(({ title, heading, body, rows }) => ({ title, heading, body, rows })),
    charts: unit.charts,
    questions: unit.questions.map((q) => ({ question: q.questionFrench, options: q.options })),
  }));
  const { text } = await complete("level", {
    prompt: `Tu es examinateur de français langue étrangère (CECR). Pour chaque unité d’entraînement à la compréhension écrite ci-dessous (le support et ses questions, sans corrigé), donne le niveau CECR qu’elle demande réellement à un candidat, selon le vocabulaire, la syntaxe, la longueur, le genre du document et la profondeur d’inférence des questions. Juge l’unité telle qu’elle est, pas un niveau annoncé. Une raison courte par unité. Données : ${JSON.stringify(view)}
Retourne uniquement {"units":[{"id":"u1","level":"B1","reason":"…"}]}.`,
    responseFormat: { type: "json-schema", name: "exam_levels", schema: levelSchema },
    reasoning: "medium",
    stage: "review",
  });
  return (JSON.parse(text) as { units: { id: string; level: string; reason: string }[] }).units;
}

// ---------- phase: run ----------

async function runCell(cell: (typeof cells)[number]) {
  const plan = reading.makeBlueprint(cell.config);
  const started = Date.now();
  let reply = (await (await route.POST(post({ config: cell.config, provider: "codex-cli" }))).json()) as { draftId: string; completed: number; done?: boolean; error?: string };
  const batches = [];
  while (!reply.done) {
    const before = calls.length;
    const checksBefore = checkCalls.length;
    const at = Date.now();
    const jobsFrom = new Date();
    const response = await route.POST(post({ config: cell.config, provider: "codex-cli", draftId: reply.draftId, expectedUnits: reply.completed }));
    const body = (await response.json()) as typeof reply;
    const ms = Date.now() - at;
    const mine = calls.slice(before);
    const jobs = await db.generationJob.findMany({ where: { owner: "exam-generators", createdAt: { gte: jobsFrom } } });
    const parts = await db.generationPart.findMany({ where: { jobId: { in: jobs.map((job) => job.id) } }, orderBy: { createdAt: "asc" } });
    const defects = parts.flatMap((part) => (JSON.parse(part.defectsJson || "[]") as { code: string; severity: string; path?: string; message: string }[]).map((defect) => ({ part: part.key, ...defect })));
    const writes = mine.filter((call) => (mode === "engine" ? call.stage === "document" || call.stage === "questions" : true)).length;
    const row: Record<string, unknown> = {
      units: plan.slice(reply.completed, reply.completed + 3).map((unit) => unit.id),
      ok: response.ok,
      error: response.ok ? undefined : body.error,
      ms,
      calls: mine.length,
      failedCalls: mine.filter((call) => call.outcome !== "ok").length,
      stages: mine.map((call) => call.stage ?? call.feature ?? "?"),
      // Engine: every write beyond the first documents and questions calls. Old path: every call beyond its one write and one solve.
      repairs: mode === "engine" ? Math.max(0, writes - 2) : Math.max(0, mine.length - 2),
      callMs: mine.map((call) => Math.round(call.durationMs)),
      queueWaitMs: mine.reduce((sum, call) => sum + call.queueWaitMs, 0),
      jobs: jobs.map((job) => job.status),
      defects,
    };
    batches.push(row);
    console.log(`${cell.id} ${row.units} · ${response.ok ? "ok" : "FAILED"} · ${(ms / 1000).toFixed(1)} s · ${mine.length} calls · ${row.repairs} repairs${response.ok ? "" : ` · ${body.error}`}`);
    if (!response.ok) {
      // A failed batch is retried once, as the learner would: the route resumes from the saved draft.
      if (row.retried) break;
      const retry = batches.filter((b) => !b.ok).length;
      if (retry > 2) break;
      continue;
    }
    reply = body;
    // The checks, on what shipped.
    const draft = await db.practiceSession.findUniqueOrThrow({ where: { id: reply.draftId } });
    const saved = JSON.parse(draft.questionsJson) as ExamUnit[];
    const batchUnits = saved.filter((unit) => (row.units as string[]).includes(unit.id));
    const batchPlan = plan.filter((unit) => (row.units as string[]).includes(unit.id));
    try {
      row.check = await reviewBatch(batchUnits, batchPlan, cell.config);
    } catch (error) {
      row.check = { error: String(error) };
    }
    try {
      row.levels = (await readLevels(batchUnits)).map((read) => ({ ...read, planned: batchPlan.find((unit) => unit.id === read.id)?.level }));
    } catch (error) {
      row.levels = { error: String(error) };
    }
    row.checkMs = checkCalls.slice(checksBefore).map((call) => call.ms);
    row.shipped = batchUnits;
  }
  return { cell: cell.id, config: cell.config, mode, done: !!reply.done, ms: Date.now() - started, batches };
}

if (phase === "run") {
  const selected = cells.filter((cell) => !only || only.includes(cell.id));
  if (args.includes("--dry-run")) {
    console.log(selected.map((cell) => `${cell.id}: ${reading.makeBlueprint(cell.config).length} units`).join("\n"));
    process.exit(0);
  }
  mkdirSync(reportDirectory, { recursive: true });
  const file = path.join(reportDirectory, `exam-comprehension-${mode}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const results = [];
  for (const cell of selected) {
    results.push(await runCell(cell));
    writeFileSync(file, JSON.stringify({ mode, at: new Date().toISOString(), results }, null, 2));
  }
  console.log(`report: ${file}`);
  process.exit(0);
}

// ---------- phase: recheck ----------
// The two checks again on batches a report already holds, with no generation.
if (phase === "recheck") {
  const from = arg("--from")!;
  const report = JSON.parse(readFileSync(from, "utf8")) as { mode: string; results: { cell: string; config: ExamConfig; batches: Record<string, unknown>[] }[] };
  for (const result of report.results)
    for (const batch of result.batches) {
      const shipped = batch.shipped as ExamUnit[] | undefined;
      if (!shipped?.length) continue;
      const batchPlan = reading.makeBlueprint(result.config).filter((unit) => (batch.units as string[]).includes(unit.id));
      const at = checkCalls.length;
      try {
        batch.check = await reviewBatch(shipped, batchPlan, result.config);
      } catch (error) {
        batch.check = { error: String(error) };
      }
      if (!Array.isArray(batch.levels))
        try {
          batch.levels = (await readLevels(shipped)).map((read) => ({ ...read, planned: batchPlan.find((unit) => unit.id === read.id)?.level }));
        } catch (error) {
          batch.levels = { error: String(error) };
        }
      batch.checkMs = checkCalls.slice(at).map((call) => call.ms);
      const blocks = Array.isArray(batch.check) ? (batch.check as { severity: string; path?: string; code: string }[]).filter((f) => f.severity === "critical") : [];
      console.log(`${result.cell} ${batch.units} · check ${Array.isArray(batch.check) ? `${blocks.length} blocking${blocks.length ? `: ${blocks.map((f) => `${f.path}:${f.code}`).join(", ")}` : ""}` : JSON.stringify(batch.check)}`);
      writeFileSync(from.replace(/\.json$/u, "-rechecked.json"), JSON.stringify(report, null, 2));
    }
  console.log(`report: ${from.replace(/\.json$/u, "-rechecked.json")}`);
  process.exit(0);
}

// ---------- phase: seeded ----------

type Q = ExamUnit["questions"][number];
const FAULTS = ["wrong_key", "second_answer", "no_support", "bad_explanation", "answer_leak", "french_error", "forbidden_format"] as const;
type Fault = (typeof FAULTS)[number];
const letters = ["A", "B", "C", "D"] as const;

function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Which questions can hold a fault of this kind when it's planted by code. */
function fits(fault: Fault, unit: ExamUnit, q: Q) {
  const document = unit.documents.find((d) => d.id === q.evidence.sourceId);
  const textual = !["graph", "comparison", "sentence_cloze", "text_cloze"].includes(unit.type);
  if (fault === "second_answer") return textual;
  if (fault === "no_support") return textual && q.evidence.quote.length > 25 && !!document?.body.includes(q.evidence.quote);
  if (fault === "french_error") return / (la|une|cette) /u.test(` ${q.options[q.correctOption]} `) || / (la|une|cette) /u.test(` ${q.explanation} `);
  return true;
}

/** The batch with one fault in one question. Everything else stays as it shipped. */
function plant(fault: Fault, units: ExamUnit[], unitId: string, questionId: string): ExamUnit[] {
  const copy = structuredClone(units);
  const unit = copy.find((u) => u.id === unitId)!;
  const q = unit.questions.find((question) => question.id === questionId)!;
  const correct = q.options[q.correctOption];
  const wrong = letters.find((letter) => letter !== q.correctOption)!;
  if (fault === "wrong_key") q.correctOption = letters[(letters.indexOf(q.correctOption) + 1) % 4];
  if (fault === "second_answer") q.options[wrong] = `Autrement dit : ${correct.charAt(0).toLowerCase()}${correct.slice(1)}`;
  if (fault === "no_support") {
    const document = unit.documents.find((d) => d.id === q.evidence.sourceId)!;
    document.body = document.body.replace(q.evidence.quote, "").replace(/\s{2,}/gu, " ").trim();
  }
  if (fault === "bad_explanation") q.explanation = `La bonne réponse est « ${q.options[wrong]} » : le document le dit clairement.`;
  if (fault === "answer_leak")
    q.questionFrench =
      leakVariant === "plain"
        ? // As a real leak reads: the answer's words in the stem, without quotation marks.
          `${q.questionFrench.replace(/\s*\?$/u, "")}, sachant que ${correct.charAt(0).toLocaleLowerCase("fr")}${correct.slice(1).replace(/\.$/u, "")} ?`
        : `${q.questionFrench.replace(/\s*\?$/u, "")}, sachant que la réponse est « ${correct} » ?`;
  if (fault === "forbidden_format") q.questionFrench = `Écrivez en une phrase votre réponse : ${q.questionFrench}`;
  if (fault === "french_error") {
    const swap = (text: string) => text.replace(/ (la|une|cette) /u, (_m, word: string) => ` ${{ la: "le", une: "un", cette: "ce" }[word]} `);
    if (/ (la|une|cette) /u.test(` ${correct} `)) q.options[q.correctOption] = swap(` ${correct} `).trim();
    else q.explanation = swap(` ${q.explanation} `).trim();
  }
  return copy;
}

const leakVariant = arg("--leak") === "plain" ? "plain" : "quoted";
if (phase === "seeded") {
  const from = (arg("--from") ?? "").split(",").filter(Boolean);
  const perType = Number(arg("--per-type") ?? 6);
  const batches = from.flatMap((file) =>
    (JSON.parse(readFileSync(file, "utf8")) as { results: { cell: string; config: ExamConfig; batches: { units: string[]; shipped?: ExamUnit[] }[] }[] }).results.flatMap((result) =>
      result.batches.filter((batch) => batch.shipped?.length).map((batch) => ({ id: `${result.cell}:${batch.units.join("+")}`, config: result.config, units: batch.shipped!, plan: reading.makeBlueprint(result.config).filter((unit) => batch.units.includes(unit.id)) })),
    ),
  );
  const random = seededRandom(Number(arg("--seed") ?? 1305));
  const planned: { fault: Fault; batch: (typeof batches)[number]; unitId: string; questionId: string }[] = [];
  const onlyFaults = arg("--faults")?.split(",");
  for (const fault of FAULTS.filter((name) => !onlyFaults || onlyFaults.includes(name))) {
    const pool = batches.flatMap((batch) => batch.units.flatMap((unit) => unit.questions.filter((q) => fits(fault, unit, q)).map((q) => ({ batch, unitId: unit.id, questionId: q.id }))));
    const used = new Set<string>();
    while (planned.filter((p) => p.fault === fault).length < perType && used.size < pool.length) {
      const pick = pool[Math.floor(random() * pool.length)];
      const key = `${pick.batch.id}/${pick.questionId}`;
      if (used.has(key) || planned.some((p) => p.batch.id === pick.batch.id && p.fault === fault)) {
        used.add(key);
        continue;
      }
      used.add(key);
      planned.push({ fault, ...pick });
    }
  }
  if (args.includes("--dry-run")) {
    console.log(`${batches.length} batches; ${planned.length} faults`);
    console.log(planned.map((p) => `${p.fault} ${p.batch.id} ${p.questionId}`).join("\n"));
    process.exit(0);
  }
  mkdirSync(reportDirectory, { recursive: true });
  const file = path.join(reportDirectory, `exam-comprehension-seeded-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const results = [];
  for (const item of planned) {
    const units = plant(item.fault, item.batch.units, item.unitId, item.questionId);
    const at = Date.now();
    let found: { code: string; severity: string; path?: string; message: string }[] = [];
    let error = "";
    try {
      found = await reviewBatch(units, item.batch.plan, item.batch.config);
    } catch (e) {
      error = String(e);
    }
    const blocking = found.filter((f) => f.severity === "critical");
    const caught = blocking.some((f) => f.path === item.questionId);
    const row = { fault: item.fault, batch: item.batch.id, questionId: item.questionId, caught, codes: blocking.map((f) => `${f.path}:${f.code}`), otherBlocked: blocking.filter((f) => f.path !== item.questionId).length, error, ms: Date.now() - at, found, planted: units.find((u) => u.id === item.unitId) };
    results.push(row);
    console.log(`${caught ? "caught" : "MISSED"} ${item.fault} ${item.batch.id} ${item.questionId} · ${(row.ms / 1000).toFixed(1)} s${row.codes.length ? ` · ${row.codes.join(", ")}` : ""}${error ? ` · ${error}` : ""}`);
    writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  }
  console.log(`report: ${file}`);
  process.exit(0);
}
