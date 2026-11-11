// Chunk 13.6: the expression generator (writing and speaking tasks on the engine) and the exam's
// marking and turns with typed errors and partial results. Fake providers only.
import "./helpers/server-only-stub";
import test, { after, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { blueprint, validateUnit, type Config } from "../src/lib/competency-exam";
import type { AttemptState } from "../src/lib/exam-attempt";
import { examServiceCode } from "../src/lib/exams/service-failure";
import { InvalidGenerationError } from "../src/lib/ai/validated-json";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { engineFlagName, engineFor } from "../src/lib/generation/flags";
import { GENERATION_PROVIDERS, ProviderAuthError, ProviderRateLimitedError, ProviderTransientError } from "../src/lib/generation/providers";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { EXAM_EXPRESSION_RECIPE, checkTask, examExpressionInputSchema, examExpressionRecipe, tasksPrompt, type ExamExpressionInput, type ExamExpressionResult } from "../src/lib/generation/recipes/exam-expression";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { closeExamEngine, examExpressionOn, useExamRecipe } from "../src/lib/server/exam-engine";
import { POST as generateRoute } from "../src/app/api/exams/generate/route";
import { POST as evaluateRoute } from "../src/app/api/exams/evaluate/route";
import { POST as turnRoute } from "../src/app/api/exams/turn/route";

const FLAG = engineFlagName("exam-expression");
afterEach(() => {
  delete process.env[FLAG];
  resetCallLimits();
});
after(async () => {
  await closeExamEngine();
});
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const config = (skill: "writing" | "speaking", exam: "tcf" | "tef" = "tcf"): Config => ({ exam, skill, scope: "full", level: "B1", theme: "", instructions: "" });
const words = (n: number, seed = "mot") => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(" ");

function writingUnits(exam: "tcf" | "tef") {
  return blueprint(config("writing", exam)).map((plan) => ({
    id: plan.id,
    title: `Sujet ${plan.id}`,
    instructions: `Écrivez un texte pour ${plan.id}. ${plan.max === null ? `Au moins ${plan.min} mots.` : `De ${plan.min} à ${plan.max} mots.`}`,
    documents:
      exam === "tef"
        ? [{ title: "Le document", body: words(70, "fait") }]
        : plan.type === "task3"
          ? [
              { title: "Pour", body: words(70, "pour") },
              { title: "Contre", body: words(70, "contre") },
            ]
          : [],
    opening: "",
    facts: [],
  }));
}
function speakingUnits(exam: "tcf" | "tef") {
  return blueprint(config("speaking", exam)).map((plan) => ({
    id: plan.id,
    title: `Situation ${plan.id}`,
    instructions: `Parlez avec l’examinateur pour ${plan.id}.`,
    documents: exam === "tef" ? [{ title: "Annonce", body: words(60, "annonce") }] : [],
    opening: "Bonjour, je vous écoute.",
    facts: ["Ouvert du lundi au vendredi.", "Le prix est de 20 dollars.", "L’adresse est rue Principale."],
  }));
}

type Reply = (request: CompletionRequest, call: number) => string;
function fakeProvider(reply: Reply) {
  const prompts: string[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      prompts.push(request.prompt);
      return { text: reply(request, prompts.length), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, prompts };
}
const withProvider = (provider: GenerationProvider): GenerationRecipe => ({ ...examExpressionRecipe, name: `exam-expression-test-${Math.random().toString(36).slice(2)}`, provider });
async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: ExamExpressionInput, expected = "completed") {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, expected, row.telemetryJson);
  return id;
}

// ---------- the recipe ----------

test("exam expression is on the engine by default (user, 2026-11-11), the flag goes back, nothing in the API starts it, and manual keeps the old code", () => {
  assert.equal(engineFor("exam-expression", {}), "v2");
  assert.equal(EXAM_EXPRESSION_RECIPE in apiRecipes({}), false);
  process.env[FLAG] = "legacy";
  assert.equal(examExpressionOn("codex-cli"), false);
  process.env[FLAG] = "v2";
  assert.equal(examExpressionOn("codex-cli"), true);
  assert.equal(examExpressionOn("manual"), false);
  assert.equal(examExpressionOn("codex-cli", "{}"), false);
  assert.throws(() => examExpressionInputSchema.parse({ config: { ...config("writing"), skill: "listening" }, plan: blueprint(config("writing")) }));
});

test("the prompt is built from the task catalogue and the format's limits", () => {
  const tcf = tasksPrompt(examExpressionInputSchema.parse({ config: config("writing"), plan: blueprint(config("writing")) }));
  assert.match(tcf, /u1 : Tâche 1 · Message .* aucun document ; la consigne dit « 60 à 120 mots »/u);
  assert.match(tcf, /u3 : Tâche 3 · Deux documents .* exactement 2 documents ; la consigne dit « 120 à 180 mots »/u);
  assert.doesNotMatch(tcf, /Oral :/u);
  const tef = tasksPrompt(examExpressionInputSchema.parse({ config: config("speaking", "tef"), plan: blueprint(config("speaking", "tef")) }));
  assert.match(tef, /u1 : Section A · Obtenir des informations .* exactement 1 document, 5 min/u);
  assert.match(tef, /facts liste au moins trois faits stables/u);
  assert.doesNotMatch(tef, /Écrit :/u);
});

test("each task's checks: the validator, the word limits in the consigne, document lengths", () => {
  const input = examExpressionInputSchema.parse({ config: config("writing"), plan: blueprint(config("writing")) });
  const [one, , three] = input.plan;
  const units = writingUnits("tcf");
  assert.deepEqual(checkTask(units[0], one, input), []);
  assert.deepEqual(checkTask(units[2], three, input), []);
  assert.match(checkTask({ ...units[0], instructions: "Écrivez à un ami." }, one, input).join(), /60 à 120 mots/u);
  assert.match(checkTask({ ...units[0], instructions: "Écrivez à un ami, au moins 60 mots." }, one, input).join(), /60 à 120 mots/u, "both limits are named");
  assert.match(checkTask({ ...units[2], documents: units[2].documents.slice(0, 1) }, three, input).join(), /2 document/u);
  assert.match(checkTask({ ...units[2], documents: [units[2].documents[0], { title: "Court", body: "Trop court." }] }, three, input).join(), /fait 2 mots/u);
  const speaking = examExpressionInputSchema.parse({ config: config("speaking", "tef"), plan: blueprint(config("speaking", "tef")) });
  assert.deepEqual(checkTask(speakingUnits("tef")[0], speaking.plan[0], speaking), []);
  assert.match(checkTask({ ...speakingUnits("tef")[0], facts: ["Un seul fait."] }, speaking.plan[0], speaking).join(), /faits/u);
});

test("a clean exam takes one call and ships tasks the exam's validator accepts", async (t) => {
  for (const [skill, exam] of [["writing", "tcf"], ["writing", "tef"], ["speaking", "tcf"], ["speaking", "tef"]] as const) {
    const units = skill === "writing" ? writingUnits(exam) : speakingUnits(exam);
    const fake = fakeProvider(() => JSON.stringify({ units }));
    const plan = blueprint(config(skill, exam));
    const id = await runJob(t, withProvider(fake.provider), { config: config(skill, exam), plan });
    assert.equal(fake.prompts.length, 1, `${skill} ${exam}`);
    const made = (await readGenerationResult(id))!.value as ExamExpressionResult;
    made.units.forEach((unit, index) => assert.doesNotThrow(() => validateUnit(unit, plan[index], config(skill, exam))));
  }
});

test("a task that breaks the format is rewritten alone, and the others don't move", async (t) => {
  const units = writingUnits("tcf");
  const bad = units.map((unit) => (unit.id === "u3" ? { ...unit, documents: unit.documents.slice(0, 1) } : unit));
  const fake = fakeProvider((_request, call) => JSON.stringify({ units: call === 1 ? bad : [units[2]] }));
  const id = await runJob(t, withProvider(fake.provider), { config: config("writing"), plan: blueprint(config("writing")) });
  assert.equal(fake.prompts.length, 2);
  assert.match(fake.prompts[1], /- u3 : Tâche 3/u);
  assert.doesNotMatch(fake.prompts[1], /- u1 :/u, "only the rejected task is asked for again");
  assert.match(fake.prompts[1], /TÂCHES REJETÉES/u);
  const made = (await readGenerationResult(id))!.value as ExamExpressionResult;
  assert.equal(made.units[0].instructions, units[0].instructions);
  assert.equal(made.units[2].documents.length, 2);
});

test("an exam that keeps failing its checks fails the job rather than ship a broken task", async (t) => {
  const units = writingUnits("tcf").map((unit) => ({ ...unit, instructions: "Écrivez un texte." }));
  const fake = fakeProvider(() => JSON.stringify({ units }));
  await runJob(t, withProvider(fake.provider), { config: config("writing"), plan: blueprint(config("writing")) }, "failed");
  assert.ok(fake.prompts.length <= 4, `calls ${fake.prompts.length}`);
});

const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("/api/exams/generate on the engine writes a writing exam in one batch and saves the set as before", async () => {
  process.env[FLAG] = "v2";
  const fake = fakeProvider(() => JSON.stringify({ units: writingUnits("tef") }));
  useExamRecipe({ ...examExpressionRecipe, provider: fake.provider });
  const c = config("writing", "tef");
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const start = (await (await generateRoute(post("/api/exams/generate", { config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  const response = await generateRoute(post("/api/exams/generate", { config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  assert.equal(response.status, 200, await response.clone().text());
  const body = (await response.json()) as { done: boolean; id: string };
  assert.equal(body.done, true);
  assert.equal(fake.prompts.length, 1);
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before + 1);
  const set = await db.practiceSession.findUniqueOrThrow({ where: { id: body.id } });
  assert.equal(set.kind, "competency_exam_set");
  const units = JSON.parse(set.questionsJson) as { plan: { type: string }; documents: unknown[] }[];
  assert.deepEqual(units.map((unit) => unit.plan.type), ["sectionA", "sectionB"]);
  assert.ok(units.every((unit) => unit.documents.length === 1));
});

test("/api/exams/generate on legacy makes no engine job for writing", async () => {
  process.env[FLAG] = "legacy";
  const c = config("writing");
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const start = (await (await generateRoute(post("/api/exams/generate", { config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  const legacy = await generateRoute(post("/api/exams/generate", { config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  assert.notEqual(legacy.status, 200, "the old generator needs a real provider, which tests don't have");
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before);
});

// ---------- marking and turns: typed errors, partial results ----------

test("provider failures become typed codes; anything else is left to the plain failure", () => {
  const context = { provider: "codex-cli" as const, model: null };
  assert.equal(examServiceCode(new ProviderRateLimitedError(context)), "limit");
  assert.equal(examServiceCode(new ProviderAuthError("no", context)), "auth");
  assert.equal(examServiceCode(new ProviderTransientError("socket hang up", context)), "busy");
  assert.equal(examServiceCode(new ProviderTransientError("Request timed out", context)), "timeout");
  assert.equal(examServiceCode(new InvalidGenerationError("trois essais")), "invalid_reply");
  assert.equal(examServiceCode(new Error("Terminez l'épreuve avant l'évaluation.")), null);
});

const codex = GENERATION_PROVIDERS["codex-cli"];
const original = codex.complete;
const savedBlock = process.env.FRENCHPREP_BLOCK_AI;
let replyTo: (prompt: string, call: number) => string = () => "{}";
let stubCalls: string[] = [];
beforeEach(() => {
  stubCalls = [];
  process.env.FRENCHPREP_BLOCK_AI = "0";
  codex.complete = async (request: CompletionRequest) => {
    stubCalls.push(request.prompt);
    return { text: replyTo(request.prompt, stubCalls.length), finish: "stop" as const, model: "stub-model", usage: null, timing: { totalMs: 1, attempts: 1, slow: false } };
  };
});
afterEach(() => {
  codex.complete = original;
  process.env.FRENCHPREP_BLOCK_AI = savedBlock;
});

const drafts: Record<string, string> = {
  u1: "Bonjour Paul, je te propose un déjeuner samedi au marché du quartier.",
  u2: "Hier, j'ai aidé à la banque alimentaire de mon quartier avec des amis.",
  u3: "Le premier document défend le télétravail, le second le critique. Pour ma part, je préfère un mélange.",
};
const crit = (score: number, band: string) => ({ score, band, explanation: "Explication claire.", evidence: "Bonjour" });
const judgement = (text: string) => ({
  onTopic: { verdict: "on_topic", reason: "Le texte répond." },
  level: { cefr: "B1", evidence: "Phrases simples et liées." },
  criteria: { task: crit(14, "B1"), register: crit(13, "B1"), coherence: crit(12, "B1"), vocabulary: crit(12, "B1"), accuracy: crit(10, "A2") },
  requirements: [{ requirement: "Répondre", status: "met", evidence: text.slice(0, 12) }],
  corrections: [],
  connectorAudit: "Contrôlé.",
  taskAchievement: "Réussi.",
  summary: "Clair.",
  nextSteps: ["Relisez les participes."],
  rewrite: text,
});
const draftIn = (prompt: string) => Object.entries(drafts).find(([, text]) => prompt.includes(JSON.stringify(text)))!;

async function writtenAttempt() {
  const units = ["task1", "task2", "task3"].map((type, index) => ({ id: `u${index + 1}`, title: `Tâche ${index + 1}`, instructions: `Consigne ${index + 1}`, documents: [], plan: { id: `u${index + 1}`, type, min: 60, max: 120 } }));
  const set = await db.practiceSession.create({ data: { kind: "m2_exam_set", questionsJson: JSON.stringify(units), metaJson: JSON.stringify({ config: config("writing") }) } });
  const row = await db.practiceSession.create({
    data: { kind: "competency_exam_attempt", status: "completed", reference: set.id, questionsJson: "[]", metaJson: JSON.stringify({ drafts, turns: {}, recordings: {}, interrupted: false }) },
  });
  return row.id;
}
const evaluate = async (sessionId: string) => {
  const response = await evaluateRoute(post("/api/exams/evaluate", { sessionId, provider: "codex-cli" }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};
const stateOf = async (id: string) => JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id } })).metaJson!) as AttemptState;

test("a marking that fails on one task keeps the learner's texts and the tasks already marked, and a retry marks only the rest", async () => {
  const id = await writtenAttempt();
  let failOn = "u2";
  codex.complete = async (request: CompletionRequest) => {
    const [unitId, text] = draftIn(request.prompt);
    stubCalls.push(unitId);
    if (unitId === failOn) throw new ProviderTransientError("socket hang up", { provider: "codex-cli", model: null });
    return { text: JSON.stringify(judgement(text)), finish: "stop" as const, model: "stub-model", usage: null, timing: { totalMs: 1, attempts: 1, slow: false } };
  };
  const first = await evaluate(id);
  assert.equal(first.status, 503, JSON.stringify(first.body));
  assert.equal(first.body.code, "busy");
  assert.equal(first.body.retryable, true);
  assert.deepEqual(first.body.evaluatedTasks, ["u1"]);
  assert.match(String(first.body.kept), /seules les tâches pas encore corrigées/u);
  assert.doesNotMatch(String(first.body.error), /socket|codex/iu, "no provider text reaches the learner");
  let saved = await stateOf(id);
  assert.deepEqual(saved.drafts, drafts, "the texts are untouched");
  assert.equal(saved.evaluation, undefined);
  assert.deepEqual(saved.evaluationProgress!.tasks.map((task) => task.id), ["u1"]);
  // The retry sends only u2 and u3.
  failOn = "";
  stubCalls = [];
  const second = await evaluate(id);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.deepEqual(stubCalls, ["u2", "u3"]);
  saved = await stateOf(id);
  assert.deepEqual(saved.evaluation!.tasks.map((task) => task.id), ["u1", "u2", "u3"]);
  assert.equal(saved.evaluationProgress, undefined, "the progress goes once the evaluation is stored");
  assert.deepEqual(saved.drafts, drafts);
  // Asked again, the stored evaluation is returned with no call.
  stubCalls = [];
  assert.equal((await evaluate(id)).status, 200);
  assert.deepEqual(stubCalls, []);
});

test("a marking whose replies can't be read after the repair rounds is typed and keeps everything", async () => {
  const id = await writtenAttempt();
  replyTo = () => "pas du JSON";
  const failed = await evaluate(id);
  assert.equal(failed.status, 502, JSON.stringify(failed.body));
  assert.equal(failed.body.code, "invalid_reply");
  assert.equal(failed.body.retryable, true);
  assert.deepEqual((await stateOf(id)).drafts, drafts);
});

test("a usage limit is typed as not worth retrying at once", async () => {
  const id = await writtenAttempt();
  codex.complete = async () => {
    throw new ProviderRateLimitedError({ provider: "codex-cli", model: null });
  };
  const failed = await evaluate(id);
  assert.equal(failed.status, 429, JSON.stringify(failed.body));
  assert.equal(failed.body.code, "limit");
  assert.equal(failed.body.retryable, false);
  assert.deepEqual((await stateOf(id)).drafts, drafts);
});

test("a request that isn't the service's fault keeps its plain message", async () => {
  const missing = await evaluateRoute(post("/api/exams/evaluate", { sessionId: "nothing", provider: "codex-cli" }));
  assert.equal(missing.status, 400);
  assert.match(((await missing.json()) as { error: string }).error, /Terminez l'épreuve/u);
  const bad = await evaluateRoute(post("/api/exams/evaluate", { provider: "codex-cli" }));
  assert.equal(bad.status, 400);
});

async function speakingAttempt() {
  const units = speakingUnits("tcf").map((unit, index) => ({ ...unit, plan: blueprint(config("speaking"))[index] }));
  const set = await db.practiceSession.create({ data: { kind: "m2_exam_set", questionsJson: JSON.stringify(units), metaJson: JSON.stringify({ config: config("speaking") }) } });
  const turns = { u1: [{ role: "examiner", text: "Bonjour, je vous écoute.", at: 1 }, { role: "candidate", text: "Je m’appelle Ana.", audioUrl: "/api/exams/assets/x.webm", at: 2 }] };
  const recordings = { u1: [{ url: "/api/exams/assets/x.webm", transcript: "Je m’appelle Ana.", status: "ready" }] };
  const row = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      status: "in_progress",
      reference: set.id,
      questionsJson: "[]",
      metaJson: JSON.stringify({ index: 0, phase: "speaking", phaseDeadline: Date.now() + 600_000, mode: "practice", startedAt: 1, drafts: {}, answers: {}, flags: [], consumed: [], turns, recordings, interrupted: false }),
    },
  });
  return { id: row.id, turns, recordings };
}

test("an examiner turn that fails is typed, and the conversation and recordings stay as they were", async () => {
  const { id, turns, recordings } = await speakingAttempt();
  codex.complete = async () => {
    throw new ProviderTransientError("Request timed out", { provider: "codex-cli", model: null });
  };
  const response = await turnRoute(post("/api/exams/turn", { sessionId: id, provider: "codex-cli" }));
  assert.equal(response.status, 504);
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(body.code, "timeout");
  assert.equal(body.retryable, true);
  assert.match(String(body.kept), /enregistrements et la conversation sont conservés/u);
  const saved = await stateOf(id);
  assert.deepEqual(saved.turns, turns);
  assert.deepEqual(saved.recordings, recordings);
  // The same turn, retried alone, adds the reply.
  codex.complete = original;
  replyTo = () => JSON.stringify({ reply: "Et que faites-vous dans la vie ?" });
  codex.complete = async (request: CompletionRequest) => ({ text: replyTo(request.prompt, 1), finish: "stop" as const, model: "stub-model", usage: null, timing: { totalMs: 1, attempts: 1, slow: false } });
  const retried = await turnRoute(post("/api/exams/turn", { sessionId: id, provider: "codex-cli" }));
  assert.equal(retried.status, 200, await retried.clone().text());
  const after_ = await stateOf(id);
  assert.equal(after_.turns.u1.length, 3);
  assert.deepEqual(after_.recordings, recordings);
});

test("a line break escaped twice in a task becomes a real one", async (t) => {
  const units = writingUnits("tcf").map((unit, index) => (index === 0 ? { ...unit, instructions: `Bonjour.\\n\\n${unit.instructions}` } : unit));
  const fake = fakeProvider(() => JSON.stringify({ units }));
  const id = await runJob(t, withProvider(fake.provider), { config: config("writing"), plan: blueprint(config("writing")) });
  const made = (await readGenerationResult(id))!.value as ExamExpressionResult;
  assert.match(made.units[0].instructions, /^Bonjour\.\n\nÉcrivez/u);
});
