// Chunk 13.6 live run, started by `scripts/live-eval-exam-comprehension.mjs --expression`. Free Luna only.
//   --phase generate --mode engine [--repeats 2]: writing and speaking exams (TCF, TEF) through
//     the real /api/exams/generate. Each shipped task is then read by the recipe's own code checks,
//     on both paths, so the old path's faults are counted the same way.
//   --phase evaluate: a written TCF attempt marked on live Luna with one failure planted before the
//     second task's call, then retried; and one speaking turn the same way.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import "../tests/helpers/server-only-stub";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval-exam-comprehension.mjs --expression with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR!;
const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const phase = arg("--phase") ?? "generate";
const mode = arg("--mode") === "legacy" ? "legacy" : "engine";
if (mode === "legacy") {
  console.error("--mode legacy is not available: the old path was removed in 14.2; there is only the engine now.");
  process.exit(1);
}
const repeats = Number(arg("--repeats") ?? 2);
const MODEL = "gpt-6-luna";

const [{ db }, { onGenerationCall }, generateRoute, evaluateRoute, turnRoute, recipe, competency, providers, config] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/telemetry"),
  import("../src/app/api/exams/generate/route"),
  import("../src/app/api/exams/evaluate/route"),
  import("../src/app/api/exams/turn/route"),
  import("../src/lib/generation/recipes/exam-expression"),
  import("../src/lib/competency-exam"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/config"),
]);
type Config = import("../src/lib/competency-exam").Config;
type Unit = import("../src/lib/competency-exam").Unit;

for (const stage of config.GENERATION_STAGES)
  if (config.resolveGenerationConfig({ provider: "codex-cli", stage }).model !== MODEL) {
    console.error(`Refusing: Codex isn't on ${MODEL} for ${stage}.`);
    process.exit(2);
  }
type Call = { model: string | null; outcome: string; durationMs: number; stage?: string | null; feature?: string };
const calls: Call[] = [];
onGenerationCall((record) => {
  if (record.model && record.model !== MODEL) {
    console.error(`Refusing: a call went to ${record.model}.`);
    process.exit(2);
  }
  calls.push(record as Call);
});
const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const cfg = (exam: "tcf" | "tef", skill: "writing" | "speaking"): Config => ({ exam, skill, scope: "full", level: "B1", theme: "", instructions: "" });

async function generateExam(c: Config) {
  const before = calls.length;
  const started = Date.now();
  const start = (await (await generateRoute.POST(post("/api/exams/generate", { config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  const response = await generateRoute.POST(post("/api/exams/generate", { config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  const body = (await response.json()) as { done?: boolean; id?: string; error?: string };
  const ms = Date.now() - started;
  const mine = calls.slice(before);
  let units: Unit[] = [];
  if (body.id) units = JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id: body.id } })).questionsJson) as Unit[];
  const input = recipe.examExpressionInputSchema.parse({ config: c, plan: competency.blueprint(c) });
  // The recipe's own checks, run on what shipped, whichever path wrote it.
  const faults = units.flatMap((unit) => recipe.checkTask(unit, unit.plan, input).map((fault) => `${unit.id}: ${fault}`));
  return { ok: response.ok && !!body.done, error: body.error, setId: body.id, ms, calls: mine.length, callMs: mine.map((call) => Math.round(call.durationMs)), faults, units };
}

mkdirSync(reportDirectory, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

if (phase === "generate") {
  const file = path.join(reportDirectory, `exam-expression-${mode}-${stamp}.json`);
  const results = [];
  for (let round = 0; round < repeats; round++)
    for (const [exam, skill] of [["tcf", "writing"], ["tef", "writing"], ["tcf", "speaking"], ["tef", "speaking"]] as const) {
      const row = { exam, skill, round, ...(await generateExam(cfg(exam, skill))) };
      results.push(row);
      console.log(`${exam} ${skill} #${round + 1} · ${row.ok ? "ok" : "FAILED"} · ${(row.ms / 1000).toFixed(1)} s · ${row.calls} calls · ${row.faults.length} faults by the checks${row.faults.length ? ` · ${row.faults.join(" | ")}` : ""}${row.error ? ` · ${row.error}` : ""}`);
      writeFileSync(file, JSON.stringify({ mode, results }, null, 2));
    }
  console.log(`report: ${file}`);
  process.exit(0);
}

// ---------- phase: evaluate, with one planted failure ----------

const DRAFTS = [
  "Salut Camille,\nJe viens d’emménager dans un petit appartement près du parc Lafontaine. Le quartier est calme le matin, mais le soir il y a beaucoup de monde dans les cafés. Il y a une boulangerie excellente au coin de ma rue et une bibliothèque où je vais étudier. Est-ce que tu veux venir me voir samedi prochain ? On pourrait faire un pique-nique au parc si il fait beau, puis aller au cinéma. Dis-moi vite !\nÀ bientôt,\nSara",
  "Le mois dernier, j’ai participé à une journée de bénévolat dans la banque alimentaire de mon quartier. Le matin, nous avons trié des boîtes de conserve et des légumes donnés par les épiceries. L’après-midi, j’ai aidé à distribuer des paniers aux familles. C’était fatigant mais très enrichissant, parce que j’ai rencontré des gens de tous les âges. À mon avis, ce genre d’initiative est essentiel dans une grande ville, car beaucoup de familles ont du mal à payer leur épicerie. Je conseille à tout le monde de donner quelques heures par mois.",
  "Les deux documents parlent du télétravail. Le premier explique que travailler à la maison permet de gagner du temps et de mieux concilier la vie familiale et professionnelle. Le second, au contraire, affirme que les employés se sentent isolés et que la communication devient plus difficile. Pour ma part, je pense qu’un mélange des deux est la meilleure solution. Travailler deux jours à la maison réduit la fatigue des transports, mais venir au bureau garde le lien avec les collègues. Donc les entreprises devraient proposer des horaires flexibles plutôt qu’une seule règle pour tous.",
];

if (phase === "evaluate") {
  const file = path.join(reportDirectory, `exam-expression-evaluate-${stamp}.json`);
  const made = await generateExam(cfg("tcf", "writing"));
  if (!made.setId) throw new Error(`No exam: ${made.error}`);
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      status: "completed",
      reference: made.setId,
      questionsJson: "[]",
      metaJson: JSON.stringify({ drafts: Object.fromEntries(made.units.map((unit, index) => [unit.id, DRAFTS[index]])), turns: {}, recordings: {}, interrupted: false }),
    },
  });
  // The planted failure: the second marking call fails before it reaches Luna, as a dropped connection would.
  const codex = providers.GENERATION_PROVIDERS["codex-cli"];
  const real = codex.complete.bind(codex);
  let seen = 0;
  let plant = true;
  codex.complete = async (request) => {
    seen++;
    if (plant && seen === 2) throw new providers.ProviderTransientError("socket hang up (planted)", { provider: "codex-cli", model: MODEL });
    return real(request);
  };
  const run = async () => {
    const before = calls.length;
    const at = Date.now();
    const response = await evaluateRoute.POST(post("/api/exams/evaluate", { sessionId: attempt.id, provider: "codex-cli" }));
    const body = (await response.json()) as Record<string, unknown>;
    const state = JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id: attempt.id } })).metaJson!) as Record<string, unknown>;
    return { status: response.status, body, ms: Date.now() - at, calls: calls.slice(before).length, draftsKept: JSON.stringify(state.drafts) === JSON.stringify(Object.fromEntries(made.units.map((unit, index) => [unit.id, DRAFTS[index]]))), progress: (state.evaluationProgress as { tasks: { id: string }[] } | undefined)?.tasks.map((task) => task.id) ?? null, evaluated: (state.evaluation as { tasks: { id: string; cefr: string }[] } | undefined)?.tasks.map((task) => `${task.id} ${task.cefr}`) ?? null };
  };
  const first = await run();
  console.log(`evaluate #1 · HTTP ${first.status} · ${first.body.code ?? ""} · ${(first.ms / 1000).toFixed(1)} s · ${first.calls} calls · drafts kept ${first.draftsKept} · saved ${first.progress}`);
  plant = false;
  const second = await run();
  console.log(`evaluate #2 · HTTP ${second.status} · ${(second.ms / 1000).toFixed(1)} s · ${second.calls} calls · drafts kept ${second.draftsKept} · ${second.evaluated}`);

  // One examiner turn: a planted failure, then the same turn retried alone.
  const speaking = await generateExam(cfg("tef", "speaking"));
  if (!speaking.setId) throw new Error(`No speaking exam: ${speaking.error}`);
  const unit = speaking.units[0];
  const turns = { [unit.id]: [{ role: "examiner", text: unit.opening, at: 1 }, { role: "candidate", text: "Bonjour, j’appelle au sujet de votre annonce. Quels sont les horaires, s’il vous plaît ?", audioUrl: "/api/exams/assets/planted.webm", at: 2 }] };
  const recordings = { [unit.id]: [{ url: "/api/exams/assets/planted.webm", transcript: turns[unit.id][1].text, status: "ready" }] };
  const live = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", status: "in_progress", reference: speaking.setId, questionsJson: "[]", metaJson: JSON.stringify({ index: 0, phase: "speaking", phaseDeadline: Date.now() + 600_000, mode: "practice", startedAt: 1, drafts: {}, answers: {}, flags: [], consumed: [], turns, recordings, interrupted: false }) },
  });
  seen = 0;
  plant = true;
  codex.complete = async (request) => {
    seen++;
    if (plant && seen === 1) throw new providers.ProviderTransientError("socket hang up (planted)", { provider: "codex-cli", model: MODEL });
    return real(request);
  };
  const turn = async () => {
    const at = Date.now();
    const response = await turnRoute.POST(post("/api/exams/turn", { sessionId: live.id, provider: "codex-cli" }));
    const body = (await response.json()) as Record<string, unknown>;
    const state = JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id: live.id } })).metaJson!) as { turns: Record<string, unknown[]>; recordings: unknown };
    return { status: response.status, body, ms: Date.now() - at, turns: state.turns[unit.id].length, recordingsKept: JSON.stringify(state.recordings) === JSON.stringify(recordings) };
  };
  const turnFailed = await turn();
  plant = false;
  const turnRetried = await turn();
  console.log(`turn #1 · HTTP ${turnFailed.status} · ${turnFailed.body.code} · turns ${turnFailed.turns} · recordings kept ${turnFailed.recordingsKept}`);
  console.log(`turn #2 · HTTP ${turnRetried.status} · ${(turnRetried.ms / 1000).toFixed(1)} s · turns ${turnRetried.turns} · ${JSON.stringify(turnRetried.body.reply)}`);
  writeFileSync(file, JSON.stringify({ exam: made, first, second, speaking: { exam: speaking, turnFailed, turnRetried } }, null, 2));
  console.log(`report: ${file}`);
  process.exit(0);
}
