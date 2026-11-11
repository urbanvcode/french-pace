// Chunk 13.5, listening side: the exam listening recipe and its routes, behind `exam-listening`.
// Fake providers only; nothing renders audio.
import "./helpers/server-only-stub";
import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { blueprint, validateUnit, type Config, type Plan } from "../src/lib/competency-exam";
import { compileGenerationRecipe, readGenerationResult, validateRecipe, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFlagName, engineFor } from "../src/lib/generation/flags";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  checkScript,
  examListeningDocumentPart,
  examListeningQuestionsPart,
  examListeningRecipe,
  examScriptsPart,
  listeningReviewDocument,
  type ExamListeningInput,
  type ExamListeningResult,
} from "../src/lib/generation/recipes/exam-listening";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { closeExamEngine, examComprehensionOn, examListeningOn, useExamRecipe } from "../src/lib/server/exam-engine";
import { POST as generateRoute } from "../src/app/api/exams/generate/route";

const FLAG = engineFlagName("exam-listening");
afterEach(() => {
  delete process.env[FLAG];
  delete process.env[engineFlagName("exam-comprehension")];
  resetCallLimits();
});
after(async () => {
  await closeExamEngine();
});
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error("Timed out");
}

const config = (exam: "tcf" | "tef" = "tcf"): Config => ({ exam, skill: "listening", scope: "short", level: "B1", theme: "", instructions: "" });
const drawing = (shift: number) => [
  { icon: "person" as const, x: 20 + shift * 30, y: 40 },
  { icon: "house" as const, x: 200, y: 100 - shift * 10 },
];
const images = () => ["un café", "une gare", "un parc", "une école"].map((label, index) => ({ label, description: `Une personne devant ${label}.`, drawing: drawing(index) }));

function script(plan: Plan) {
  const base = { id: plan.id, title: `Enregistrement ${plan.id}`, instructions: "Écoutez puis répondez.", spokenPrompt: "", visualOptions: [] as ReturnType<typeof images> };
  if (plan.type === "spoken_propositions")
    return { ...base, turns: ["Elle attend devant un café.", "Elle attend devant une gare.", "Elle attend devant un parc.", "Elle attend devant une école."].map((text) => ({ speaker: "a", text })), visualOptions: images() };
  if (plan.type === "spoken_responses") return { ...base, turns: [{ speaker: "a", text: "Le train pour Québec part à huit heures." }], spokenPrompt: "À quelle heure part le train pour Québec ?" };
  if (plan.type === "picture_dialogue") return { ...base, turns: [{ speaker: "a", text: "On se retrouve où ?" }, { speaker: "b", text: "Devant le café, à midi." }], visualOptions: images() };
  return { ...base, turns: [{ speaker: "a", text: "Le cours de yoga commence à dix-huit heures." }, { speaker: "b", text: "Parfait, j’arriverai un peu avant." }] };
}
function questions(plan: Plan) {
  const evidence = plan.type === "spoken_propositions" ? "Elle attend devant un café." : plan.type === "picture_dialogue" ? "Devant le café, à midi." : plan.type === "spoken_responses" ? "Le train pour Québec part à huit heures." : "Le cours de yoga commence à dix-huit heures.";
  return Array.from({ length: plan.count }, (_, index) => ({
    id: `${plan.id}q${index + 1}`,
    prompt: `Question ${index + 1} de ${plan.id} ?`,
    options: plan.type === "spoken_propositions" ? ["Elle attend devant un café.", "Elle attend devant une gare.", "Elle attend devant un parc.", "Elle attend devant une école."] : [`Bonne ${plan.id}`, `Fausse un ${plan.id}`, `Fausse deux ${plan.id}`, `Fausse trois ${plan.id}`],
    answer: 0,
    evidence,
    explanation: "Le document le dit.",
    distractors: ["Juste.", "Faux.", "Faux.", "Faux."],
  }));
}

const isScripts = (request: CompletionRequest) => request.prompt.includes("Écris SEULEMENT les enregistrements");
const isQuestions = (request: CompletionRequest) => request.prompt.includes("Les enregistrements ci-dessous sont définitifs");
const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(u\d+q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const clean = (prompt: string) => JSON.stringify({ solved: asked(prompt).map((id) => ({ id, answer: 0, quote: "x" })), findings: [] });

type Reply = (request: CompletionRequest, call: number) => string;
function fakeProvider(batch: Plan[], replies: { scripts?: Reply; questions?: Reply } = {}) {
  const order: string[] = [];
  const prompts: Record<string, string[]> = { scripts: [], questions: [], review: [] };
  let calls = { scripts: 0, questions: 0 };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      let text: string;
      if (isScripts(request)) {
        order.push("scripts");
        prompts.scripts.push(request.prompt);
        text = (replies.scripts ?? (() => JSON.stringify({ units: batch.map(script) })))(request, ++calls.scripts);
      } else if (isQuestions(request)) {
        order.push("questions");
        prompts.questions.push(request.prompt);
        text = (replies.questions ?? (() => JSON.stringify({ questions: batch.flatMap(questions) })))(request, ++calls.questions);
      } else if (isSecondLook(request)) {
        order.push("second");
        text = JSON.stringify({ verdicts: [] });
      } else {
        order.push("review");
        prompts.review.push(request.prompt);
        text = clean(request.prompt);
      }
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  void calls;
  return { provider, order, prompts };
}
const withProvider = (provider: GenerationProvider): GenerationRecipe => ({ ...examListeningRecipe, name: `exam-listening-test-${Math.random().toString(36).slice(2)}`, provider });
async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: ExamListeningInput) {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor(async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, "completed", row.telemetryJson);
  return (await readGenerationResult(id))!.value as ExamListeningResult;
}

test("exam listening has its own flag, on the engine by default (user, 2026-11-11), apart from reading's", () => {
  assert.equal(engineFor("exam-listening", {}), "v2");
  process.env[FLAG] = "legacy";
  assert.equal(examListeningOn("codex-cli"), false);
  process.env[engineFlagName("exam-comprehension")] = "v2";
  assert.equal(examComprehensionOn("codex-cli"), true);
  assert.equal(examListeningOn("codex-cli"), false, "moving reading leaves listening where it is");
  process.env[FLAG] = "v2";
  assert.equal(examListeningOn("codex-cli"), true);
  assert.equal(examListeningOn("manual"), false);
  assert.equal(examListeningOn("codex-cli", "{}"), false);
});

test("the recipe can't compile without the review", () => {
  assert.throws(() => validateRecipe({ ...examListeningRecipe, parts: [examScriptsPart(), examListeningQuestionsPart(), examListeningDocumentPart()] }), /requires the audit "review"/u);
});

test("a script's checks: four images that differ, the spoken question, four propositions", () => {
  const [propositions] = blueprint(config());
  assert.deepEqual(checkScript(script(propositions), propositions), []);
  assert.match(checkScript({ ...script(propositions), visualOptions: images().slice(0, 3) }, propositions).join(), /quatre images/u);
  assert.match(checkScript({ ...script(propositions), visualOptions: images().map((image) => ({ ...image, drawing: drawing(0) })) }, propositions).join(), /différents/u);
  const responses = blueprint(config()).find((plan) => plan.type === "spoken_responses")!;
  assert.match(checkScript({ ...script(responses), spokenPrompt: "" }, responses).join(), /question orale/u);
});

test("a clean TCF batch takes three calls, passes the exam's validator, and the review sees only the image shown", async (t) => {
  const plan = blueprint(config());
  const batch = [plan[0], plan.find((p) => p.type === "spoken_responses")!, plan.find((p) => p.type === "conversation")!].map((p, index) => ({ ...p, id: `u${index + 1}` }));
  const fake = fakeProvider(batch);
  const made = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.order, ["scripts", "questions", "review"]);
  assert.equal(made.reviewed, true);
  made.units.forEach((unit, index) => assert.doesNotThrow(() => validateUnit(unit, batch[index], config())));
  assert.match(fake.prompts.review[0], /Image montrée : Une personne devant un café\./u);
  assert.doesNotMatch(fake.prompts.review[0], /Une personne devant une gare/u, "the other images aren't what the learner sees");
  assert.match(fake.prompts.review[0], /Question orale : À quelle heure part le train/u);
  assert.match(fake.prompts.scripts[0], /au plus 40 mots parlés/u);
});

test("a TEF picture dialogue's options are its four image labels, set by code", async (t) => {
  const batch = blueprint(config("tef")).slice(0, 1);
  const fake = fakeProvider(batch);
  const made = await runJob(t, withProvider(fake.provider), { config: config("tef"), plan: batch });
  assert.deepEqual(made.units[0].questions[0].options, ["un café", "une gare", "un parc", "une école"]);
  assert.match(fake.prompts.review[0], /Image A : un café\./u);
});

test("a question whose quote isn't in the script is replaced alone", async (t) => {
  const plan = blueprint(config());
  const batch = [plan.find((p) => p.type === "conversation")!, ...plan.filter((p) => p.type === "conversation").slice(1)].slice(0, 2).map((p, index) => ({ ...p, id: `u${index + 1}` }));
  const good = batch.flatMap(questions);
  const bad = good.map((q) => (q.id === "u2q1" ? { ...q, evidence: "Une phrase qu’on n’entend pas." } : q));
  const fake = fakeProvider(batch, { questions: (_request, call) => JSON.stringify({ questions: call === 1 ? bad : [good[1]] }) });
  const made = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.order, ["scripts", "questions", "questions", "review"]);
  assert.match(fake.prompts.questions[1], /QUESTIONS ATTENDUES : u2q1\n/u);
  assert.equal(made.units[1].questions[0].evidence, good[1].evidence);
});

test("an authentic extract: its transcript is the script, so only the questions are written and reviewed", async (t) => {
  const plan: Plan = { id: "u1", type: "source_clip", level: "B1", count: 2, prep: 0, seconds: 0, min: null, max: null, preview: 20, response: 60, presentation: "written" };
  const transcript = "Le maire annonce que la piscine rouvrira en mars. Les travaux ont coûté deux millions de dollars.";
  const source = { id: "u1", title: "RFI", instructions: "Écoutez cet extrait.", documents: [], turns: [{ speaker: "a", text: transcript }], spokenPrompt: "", visualOptions: [], questions: [], opening: "", facts: [] };
  const two = [
    { ...questions(plan)[0], evidence: "la piscine rouvrira en mars" },
    { ...questions(plan)[1], evidence: "deux millions de dollars" },
  ];
  const fake = fakeProvider([plan], { questions: () => JSON.stringify({ questions: two }) });
  const made = await runJob(t, withProvider(fake.provider), { config: { ...config(), scope: "source" }, plan: [plan], source });
  assert.deepEqual(fake.order, ["questions", "review"]);
  assert.equal(made.units[0].turns[0].text, transcript);
  assert.equal(made.units[0].questions.length, 2);
});

test("the review document shows each script with its questions", () => {
  const batch = blueprint(config()).slice(0, 1);
  const document = listeningReviewDocument([{ ...script(batch[0]), documents: [], questions: [], opening: "", facts: [] } as never], batch, questions(batch[0]));
  assert.equal(document.kind, "reading");
  assert.match(document.kind === "reading" ? document.passages[0].title : "", /^u1q1 · enregistrement u1/u);
  assert.match(document.kind === "reading" ? document.passages[0].text : "", /^Proposition A : Elle attend devant un café\./u);
});

const post = (body: unknown) => new Request("http://localhost/api/exams/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("/api/exams/generate for listening on the engine saves the units without audio, as the old path does before its audio step", async () => {
  process.env[FLAG] = "v2";
  const c = config();
  const plan = blueprint(c);
  const fake = fakeProvider(plan, {
    scripts: (request) => JSON.stringify({ units: plan.filter((p) => request.prompt.includes(`- ${p.id} :`)).map(script) }),
    questions: (request) => JSON.stringify({ questions: plan.filter((p) => request.prompt.includes(`${p.id}q1 (`)).flatMap(questions) }),
  });
  useExamRecipe({ ...examListeningRecipe, provider: fake.provider });
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const start = (await (await generateRoute(post({ config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  const response = await generateRoute(post({ config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  assert.equal(response.status, 200, await response.clone().text());
  const body = (await response.json()) as { completed: number; done: boolean; audioReady: number };
  assert.equal(body.completed, 3);
  assert.equal(body.done, false);
  assert.equal(body.audioReady, 0, "no audio is rendered in the text step");
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before + 1);
  const draft = await db.practiceSession.findUniqueOrThrow({ where: { id: start.draftId } });
  const units = JSON.parse(draft.questionsJson) as { audio?: unknown; questions: unknown[] }[];
  assert.equal(units.length, 3);
  assert.ok(units.every((unit) => !unit.audio && unit.questions.length === 1));
});

test("/api/exams/generate for listening on legacy makes no engine job", async () => {
  process.env[FLAG] = "legacy";
  const c = config();
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const start = (await (await generateRoute(post({ config: c, provider: "codex-cli" }))).json()) as { draftId: string };
  const legacy = await generateRoute(post({ config: c, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  assert.notEqual(legacy.status, 200);
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before);
});

test("/api/exams/from-source on the engine writes the extract's two questions and finishes the set; on legacy it makes no job", async () => {
  const { POST: fromSource } = await import("../src/app/api/exams/from-source/route");
  const body = { url: "https://www.rfi.fr/fr/podcasts/x", start: 10, end: 70, exam: "tcf" as const, level: "B1" as const };
  const transcript = "Le maire annonce que la piscine rouvrira en mars. Les travaux ont coûté deux millions de dollars.";
  const plan: Plan = { id: "u1", type: "source_clip", level: "B1", count: 2, prep: 0, seconds: 0, min: null, max: null, preview: 20, response: 60, presentation: "written" };
  const unit = { id: "u1", title: "RFI", instructions: "Écoutez cet extrait.", documents: [], turns: [{ speaker: "a", text: transcript }], spokenPrompt: "", visualOptions: [], questions: [], opening: "", facts: [], plan, audio: { url: "/api/exams/assets/x.wav", duration: 60, segments: [] } };
  const makeDraft = () =>
    db.practiceSession.create({
      data: {
        kind: "competency_exam_draft",
        questionsJson: JSON.stringify([unit]),
        metaJson: JSON.stringify({ config: { ...config(), scope: "source" }, title: "RFI", sourceSignature: JSON.stringify(body) }),
      },
    });
  const two = [
    { ...questions(plan)[0], evidence: "la piscine rouvrira en mars" },
    { ...questions(plan)[1], evidence: "deux millions de dollars" },
  ];
  const request = (draftId: string) => new Request("http://localhost/api/exams/from-source", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, provider: "codex-cli", draftId }) });
  process.env[FLAG] = "legacy";
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const legacyDraft = await makeDraft();
  assert.notEqual((await fromSource(request(legacyDraft.id))).status, 200);
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before);
  process.env[FLAG] = "v2";
  const fake = fakeProvider([plan], { questions: () => JSON.stringify({ questions: two }) });
  useExamRecipe({ ...examListeningRecipe, provider: fake.provider });
  const draft = await makeDraft();
  const response = await fromSource(request(draft.id));
  assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(fake.order, ["questions", "review"]);
  const set = await db.practiceSession.findUniqueOrThrow({ where: { id: draft.id } });
  assert.equal(set.kind, "competency_exam_set");
  const saved = JSON.parse(set.questionsJson) as { turns: { text: string }[]; questions: unknown[]; audio: unknown }[];
  assert.equal(saved[0].questions.length, 2);
  assert.equal(saved[0].turns[0].text, transcript);
  assert.deepEqual(saved[0].audio, unit.audio, "the extract's audio is kept");
});
