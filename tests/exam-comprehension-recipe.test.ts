import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { currentFormat } from "../src/lib/exams/formats";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { compileGenerationRecipe, readGenerationResult, validateRecipe, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFlagName, engineFor } from "../src/lib/generation/flags";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  EXAM_COMPREHENSION_RECIPE,
  checkSupports,
  settleGraphCondition,
  routeDocumentFaults,
  keyAsLetter,
  documentsPrompt,
  examComprehensionInputSchema,
  examComprehensionRecipe,
  examDocumentPart,
  examQuestionsPart,
  examUnitsPart,
  type ExamComprehensionInput,
  type ExamComprehensionResult,
} from "../src/lib/generation/recipes/exam-comprehension";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { levelSpread, makeBlueprint, publicExam, taskTypes, validateUnit, type ExamConfig, type UnitPlan } from "../src/lib/reading-exam";
import { closeExamEngine, examComprehensionOn, useExamRecipe } from "../src/lib/server/exam-engine";
import { POST as readingExamRoute } from "../src/app/api/reading/exam/generate/route";

// Chunk 13.5: the comprehension generator for reading exams. Fake provider only; the live run is
// scripts/live-eval-exam-comprehension.mts.

const FLAG = engineFlagName("exam-comprehension");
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

// ---------- a batch the exam's validator accepts ----------

const config = (extra: Partial<ExamConfig> = {}): ExamConfig => ({ exam: "tef", scope: "short", focus: "everyday", level: "B1", theme: "", instructions: "", ...extra });
const plan = (types: UnitPlan["type"][]): UnitPlan[] =>
  types.map((type, order) => ({ id: `u${order + 1}`, type, count: ["text_cloze", "professional", "press"].includes(type) ? 2 : 1, level: "B1", order }));

const POOL = "La piscine municipale ferme le lundi 3 mars pour travaux. Elle rouvrira le samedi 15 mars à 9 heures. Les abonnements seront prolongés de deux semaines.";
const CLOZE = "Chère Lucie, merci pour ton invitation. Je viendrai [1] plaisir samedi soir, mais je partirai tôt [2] je travaille dimanche.";
const ADS = [
  "Cours de guitare pour adultes débutants, le mardi soir, avec prêt d’instrument.",
  "Cours de piano pour enfants le mercredi après-midi, instrument non fourni.",
  "Chorale ouverte à tous le jeudi soir, aucune inscription demandée.",
  "Atelier de batterie le samedi matin pour les adolescents confirmés.",
];

function supports(unit: UnitPlan) {
  const doc = (id: string, title: string, body: string) => ({ id, kind: "notice", title, heading: "", body, rows: [] });
  if (unit.type === "graph")
    return {
      id: unit.id,
      type: unit.type,
      documents: [],
      charts: [
        [10, 30, 5],
        [30, 10, 5],
        [10, 30, 20],
        [5, 10, 30],
      ].map((values, index) => ({ id: `${unit.id}-${"abcd"[index]}`, title: `Ventes ${index + 1}`, labels: ["Janvier", "Février", "Mars"], values, axisLabel: "ventes" })),
      graphCondition: { maximumAt: "Février", minimumAt: "Mars", range: 25 },
    };
  if (unit.type === "comparison")
    return { id: unit.id, type: unit.type, documents: ADS.map((body, index) => doc(`${unit.id}-${"abcd"[index]}`, `Annonce ${index + 1}`, body)), charts: [] };
  if (unit.type === "text_cloze") return { id: unit.id, type: unit.type, documents: [doc(`${unit.id}-a`, "Réponse à Lucie", CLOZE)], charts: [] };
  return { id: unit.id, type: unit.type, documents: [doc(`${unit.id}-a`, "Fermeture de la piscine", POOL)], charts: [] };
}

function questions(unit: UnitPlan) {
  const q = (index: number, extra: Record<string, unknown>) => ({
    id: `${unit.id}q${index}`,
    questionFrench: `Question ${index} de ${unit.id} sur un point précis ?`,
    options: { A: `Bonne réponse ${unit.id}${index}`, B: `Fausse un ${unit.id}${index}`, C: `Fausse deux ${unit.id}${index}`, D: `Fausse trois ${unit.id}${index}` },
    correctOption: "A",
    sourceIds: [`${unit.id}-a`],
    targetSkill: "detail",
    explanation: "Le document le dit clairement.",
    distractorNotes: { A: "Juste.", B: "Faux, le document dit autre chose.", C: "Faux, ce n’est pas dit.", D: "Faux, c’est le contraire." },
    evidence: { sourceId: `${unit.id}-a`, quote: "Les abonnements seront prolongés de deux semaines.", reasoning: "La phrase le dit." },
    ...extra,
  });
  const all = ["a", "b", "c", "d"].map((letter) => `${unit.id}-${letter}`);
  if (unit.type === "graph") return [q(1, { sourceIds: all, evidence: { sourceId: `${unit.id}-c`, quote: "", reasoning: "Février 30, Mars 5." }, correctOption: "C" })];
  if (unit.type === "comparison") return [q(1, { sourceIds: all, evidence: { sourceId: `${unit.id}-a`, quote: ADS[0], reasoning: "Pour adultes, avec prêt." } })];
  if (unit.type === "text_cloze")
    return [
      q(1, { blank: 1, options: { A: "avec", B: "par", C: "pour", D: "de" }, evidence: { sourceId: `${unit.id}-a`, quote: "Je viendrai [1] plaisir", reasoning: "Avec plaisir." } }),
      q(2, { blank: 2, options: { A: "car", B: "donc", C: "mais", D: "ou" }, evidence: { sourceId: `${unit.id}-a`, quote: "je partirai tôt [2] je travaille", reasoning: "Une cause." } }),
    ];
  return Array.from({ length: unit.count }, (_, index) => q(index + 1, {}));
}

test("a document kind outside the exam's list costs no repair", async (t) => {
  const batch = plan(["everyday", "press"]);
  const odd = batch.map(supports).map((unit, index) => ({ ...unit, documents: unit.documents.map((d) => ({ ...d, kind: index ? "chronique" : "lettre" })) }));
  const fake = fakeProvider(batch, { units: () => JSON.stringify({ units: odd }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "questions", "review"]);
  const { units } = await shipped(id);
  assert.deepEqual(units.map((unit) => unit.documents[0].kind), ["notice", "article"]);
});

test("a cloze question's blank is set by code from its position", async (t) => {
  const batch = plan(["text_cloze"]);
  const fake = fakeProvider(batch, { questions: () => JSON.stringify({ questions: questions(batch[0]).map((q) => ({ ...q, blank: undefined })) }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "questions", "review"]);
  assert.deepEqual((await shipped(id)).units[0].questions.map((q) => q.blank), [1, 2]);
});

test("a graph whose stated condition fits no single chart gets its condition from the data, at no repair", async (t) => {
  const batch = plan(["graph"]);
  const off = { ...supports(batch[0]), graphCondition: { maximumAt: "Février", minimumAt: "Mars", range: 99 } };
  const fake = fakeProvider(batch, { units: () => JSON.stringify({ units: [off] }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "review"]);
  const [unit] = (await shipped(id)).units;
  // Chart A is the closest to what was stated (maximum and minimum), and the only one with those extremes.
  assert.deepEqual(unit.graphCondition, { maximumAt: "Février", minimumAt: "Mars", range: 25 });
  assert.equal(unit.questions[0].correctOption, "A");
  // Charts whose extremes are all shared can't be settled: those go back to the model.
  const tied = { ...off, charts: off.charts.map((chart) => ({ ...chart, values: [10, 10, 10] })) };
  assert.equal(settleGraphCondition(tied), tied);
});

test("a table written as objects and a list left out cost no repair", async (t) => {
  const batch = plan(["everyday"]);
  const made = supports(batch[0]) as Record<string, unknown> & { documents: Record<string, unknown>[] };
  const loose = { ...made, charts: undefined, documents: [{ ...made.documents[0], kind: "schedule", rows: [{ jour: "lundi", heure: "9 h" }, { jour: "mardi", heure: "10 h" }] }] };
  const fake = fakeProvider(batch, { units: () => JSON.stringify({ units: [loose] }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "questions", "review"]);
  const [unit] = (await shipped(id)).units;
  assert.deepEqual(unit.documents[0].rows, [["lundi", "9 h"], ["mardi", "10 h"]]);
  assert.deepEqual(unit.charts, []);
});

test("a French error the review quotes from a document goes back to that document, and what's built on it is written again", async (t) => {
  const batch = plan(["everyday", "everyday"]);
  const faulty = batch.map(supports).map((unit) => (unit.id === "u2" ? { ...unit, documents: [{ ...unit.documents[0], body: `${POOL} Une équipe de acousticiens viendra.` }] } : unit));
  const fake = fakeProvider(batch, {
    units: (_request, call) => JSON.stringify({ units: call === 1 ? faulty : [batch.map(supports)[1]] }),
    review: (request, call) =>
      call === 1
        ? JSON.stringify({ solved: asked(request.prompt).map((id) => ({ id, answer: 0, quote: "x" })), findings: [{ id: "u2q1", code: "french_error", severity: "blocking", quote: "une équipe de acousticiens", reason: "Il faut écrire « d’acousticiens »." }] })
        : clean(request.prompt),
  });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.equal(fake.log.units.length, 2, "the document is rewritten");
  assert.match(fake.log.units[1].prompt, /- u2 : everyday/u);
  assert.doesNotMatch(fake.log.units[1].prompt, /- u1 : everyday/u);
  assert.match(fake.log.units[1].prompt, /faute dans le document/u);
  assert.doesNotMatch((await shipped(id)).units[1].documents[0].body, /de acousticiens/u);
  // A fault in the question's own wording stays the question's.
  const own = routeDocumentFaults([{ code: "french_error", severity: "critical", partKey: "questions", path: "u1q1", message: "Faute. (passage : « Question 1 de u1 »)" }], batch.flatMap(questions), faulty);
  assert.equal(own[0].partKey, "questions");
});

test("a key written as the answer's text becomes its letter, and an unclear one doesn't", () => {
  const q = { correctOption: "car", options: { A: "car", B: "mais", C: "donc", D: "ou" } };
  assert.equal((keyAsLetter(q) as { correctOption: string }).correctOption, "A");
  assert.equal((keyAsLetter({ ...q, correctOption: "parce que" }) as { correctOption: string }).correctOption, "parce que");
  assert.equal((keyAsLetter({ ...q, correctOption: "C" }) as { correctOption: string }).correctOption, "C");
});

const isUnits = (request: CompletionRequest) => request.prompt.includes("Écris SEULEMENT les supports");
const isQuestions = (request: CompletionRequest) => request.prompt.includes("Les supports ci-dessous sont définitifs");
const isReview = (request: CompletionRequest) => request.prompt.startsWith("Tu relis");
const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(u\d+q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const clean = (prompt: string) => JSON.stringify({ solved: asked(prompt).map((id) => ({ id, answer: 0, quote: "x" })), findings: [] });
const confirmAll = (prompt: string) =>
  JSON.stringify({ verdicts: [...prompt.matchAll(/^(\d+)\. u\d+q\d+,/gmu)].map((match) => ({ index: Number(match[1]), confirmed: true, reason: "Vérifié." })) });

type Reply = (request: CompletionRequest, call: number) => string;
function fakeProvider(batch: UnitPlan[], replies: { units?: Reply; questions?: Reply; review?: Reply } = {}) {
  const log = { units: [] as CompletionRequest[], questions: [] as CompletionRequest[], reviews: [] as CompletionRequest[], seconds: [] as CompletionRequest[], order: [] as string[] };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      let text: string;
      if (isUnits(request)) {
        log.units.push(request);
        log.order.push("units");
        text = (replies.units ?? (() => JSON.stringify({ units: batch.map(supports) })))(request, log.units.length);
      } else if (isQuestions(request)) {
        log.questions.push(request);
        log.order.push("questions");
        text = (replies.questions ?? (() => JSON.stringify({ questions: batch.flatMap(questions) })))(request, log.questions.length);
      } else if (isSecondLook(request)) {
        log.seconds.push(request);
        log.order.push("second");
        text = confirmAll(request.prompt);
      } else if (isReview(request)) {
        log.reviews.push(request);
        log.order.push("review");
        text = (replies.review ?? ((asking) => clean(asking.prompt)))(request, log.reviews.length);
      } else throw new Error(`unexpected prompt: ${request.prompt.slice(0, 80)}`);
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, log, calls: () => log.units.length + log.questions.length + log.reviews.length + log.seconds.length };
}

const withProvider = (provider: GenerationProvider): GenerationRecipe => ({ ...examComprehensionRecipe, name: `exam-test-${Math.random().toString(36).slice(2)}`, provider });

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: ExamComprehensionInput, expected = "completed") {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.status, expected, row.telemetryJson);
  return id;
}
const shipped = async (id: string) => {
  const result = await readGenerationResult(id);
  assert.ok(result, "the job shipped a result");
  return result.value as ExamComprehensionResult;
};

// ---------- the plan comes from the format data ----------

test("every reading plan is the one the old code made, now read from the format data", () => {
  const golden = JSON.parse(readFileSync("tests/fixtures/reading-blueprint-golden.json", "utf8")) as Record<string, unknown>;
  assert.equal(Object.keys(golden).length, 60);
  for (const [key, expected] of Object.entries(golden)) {
    const [exam, scope, focus, level] = key.split("/");
    const made = (() => {
      try {
        return makeBlueprint({ exam, scope, focus, level, theme: "", instructions: "" } as ExamConfig);
      } catch (error) {
        return { error: (error as Error).message };
      }
    })();
    assert.deepEqual(made, expected, key);
  }
  const source = readFileSync("src/lib/reading-exam.ts", "utf8");
  for (const moved of [/\b3600\b/u, /\? 39\b/u, /\[7, 6, 2, 4, 1, 5, 4\]/u]) assert.doesNotMatch(source, moved);
});

test("a full exam follows the format's parts and the app's rising A1 to C2 spread", () => {
  for (const exam of ["tcf", "tef"] as const) {
    const section = currentFormat(exam).reading;
    const units = makeBlueprint(config({ exam, scope: "full" }));
    assert.equal(units.reduce((sum, unit) => sum + unit.count, 0), section.questionCount);
    assert.equal(publicExam("x", config({ exam, scope: "full" }), []).durationSeconds, section.durationSeconds);
    // Each level holds about a sixth of the units, in rising order.
    const counts = levelSpread.map((level) => units.filter((unit) => unit.level === level).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${exam} ${counts}`);
    assert.deepEqual(units.map((unit) => levelSpread.indexOf(unit.level as never)), [...units.map((unit) => levelSpread.indexOf(unit.level as never))].sort((a, b) => a - b));
  }
});

// ---------- flags and wiring ----------

test("exam comprehension is on the engine by default (user, 2026-11-11), the flag goes back, nothing in the API starts it, and manual keeps the old code", () => {
  assert.equal(engineFor("exam-comprehension", {}), "v2");
  assert.equal(EXAM_COMPREHENSION_RECIPE in apiRecipes({}), false);
  process.env[FLAG] = "legacy";
  assert.equal(examComprehensionOn("codex-cli"), false);
  process.env[FLAG] = "v2";
  assert.equal(examComprehensionOn("codex-cli"), true);
  assert.equal(examComprehensionOn("manual"), false);
  assert.equal(examComprehensionOn("codex-cli", "{}"), false, "a pasted reply keeps the old code");
});

test("the recipe can't compile without the required review", () => {
  assert.throws(() => validateRecipe({ ...examComprehensionRecipe, parts: [examUnitsPart(), examDocumentPart(), examQuestionsPart()] }), /requires the audit "review"/u);
});

test("the documents prompt asks for supports only, with the exam's rules and the titles to avoid", () => {
  const input = examComprehensionInputSchema.parse({ config: config({ theme: "Le sport" }), plan: plan(["everyday", "text_cloze", "graph"]), avoid: ["La fête du quartier"] });
  const prompt = documentsPrompt(input);
  assert.match(prompt, /n’écris aucune question/u);
  assert.match(prompt, /u2 : text_cloze .*2 questions/u);
  assert.match(prompt, /graphCondition/u);
  assert.match(prompt, /La fête du quartier/u);
  assert.match(prompt, /TEF Canada/u);
  // A high level is asked for in the language and the questions, not only in length.
  assert.match(prompt, /C1 : texte dense au registre soutenu/u);
});

test("the documents' own checks: counts, ids, blanks and the graph's single match", () => {
  const [everyday, cloze, graph] = plan(["everyday", "text_cloze", "graph"]);
  assert.deepEqual(checkSupports(supports(everyday), everyday), []);
  assert.deepEqual(checkSupports(supports(cloze), cloze), []);
  assert.deepEqual(checkSupports(supports(graph), graph), []);
  const oneBlank = { ...supports(cloze), documents: [{ ...supports(cloze).documents[0], body: "Je viendrai [1] plaisir." }] };
  assert.match(checkSupports(oneBlank, cloze).join(), /\[1\] et \[2\]/u);
  const tie = supports(graph);
  tie.charts[1].values = [10, 30, 5];
  assert.match(checkSupports(tie, graph).join(), /un seul graphique/u);
  assert.match(checkSupports({ ...supports(everyday), documents: [] }, everyday).join(), /1 document/u);
  assert.match(checkSupports({ ...supports(everyday), documents: [{ ...supports(everyday).documents[0], id: "x-a" }] }, everyday).join(), /préfixés par u1-/u);
});

// ---------- the recipe, end to end ----------

test("a clean batch takes three calls, ships units the exam's validator accepts, and is reviewed", async (t) => {
  const batch = plan(["everyday", "text_cloze", "comparison"]);
  const fake = fakeProvider(batch);
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "questions", "review"]);
  const { units, reviewed } = await shipped(id);
  assert.equal(reviewed, true);
  assert.deepEqual(units.map((unit) => unit.id), ["u1", "u2", "u3"]);
  for (const [index, unit] of units.entries()) assert.doesNotThrow(() => validateUnit(unit, batch[index]));
  assert.equal(units[1].questions.length, 2);
  // Comparison options are the app's, before the review reads them.
  assert.equal(units[2].questions[0].options.A, "Texte A · Annonce 1");
  assert.match(fake.log.reviews[0].prompt, /Texte A · Annonce 1/u);
  // The questions are written from the final documents; the review sees every support and every question.
  assert.ok(fake.log.questions[0].prompt.includes(POOL));
  for (const id_ of ["u1q1", "u2q1", "u2q2", "u3q1"]) assert.match(fake.log.reviews[0].prompt, new RegExp(`^${id_} \\(choice\\)`, "mu"));
  assert.match(fake.log.reviews[0].prompt, /u3q1 · Texte B · u3-b · Annonce 2/u);
});

test("a graph's question is written by code from its data: key, stem, explanation and why each other chart fails", async (t) => {
  const batch = plan(["graph"]);
  const fake = fakeProvider(batch);
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  const [unit] = (await shipped(id)).units;
  assert.equal(unit.questions[0].correctOption, "A");
  assert.equal(unit.questions[0].evidence.sourceId, "u1-a");
  assert.equal(unit.questions[0].questionFrench, "Quel graphique a son maximum pour « Février », son minimum pour « Mars » et un écart de 25 entre ces deux valeurs (ventes) ?");
  assert.match(unit.questions[0].explanation, /Le graphique A est le seul/u);
  assert.match(unit.questions[0].distractorNotes.B, /son maximum est pour « Janvier »/u);
  // No model writes a graph question: the documents and the review are the only calls.
  assert.deepEqual(fake.log.order, ["units", "review"]);
});

test("a unit whose documents break the format is rewritten alone, before any question is written", async (t) => {
  const batch = plan(["everyday", "text_cloze", "everyday"]);
  const good = batch.map(supports);
  const bad = good.map((unit) => (unit.id === "u2" ? { ...unit, documents: [{ ...unit.documents[0], body: "Je viendrai [1] plaisir." }] } : unit));
  const fake = fakeProvider(batch, { units: (_request, call) => JSON.stringify({ units: call === 1 ? bad : [good[1]] }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "units", "questions", "review"]);
  assert.match(fake.log.units[1].prompt, /u2 : text_cloze/u);
  assert.doesNotMatch(fake.log.units[1].prompt, /- u1 : everyday/u, "only the rejected unit is asked for again");
  assert.match(fake.log.units[1].prompt, /SUPPORTS REJETÉS/u);
  assert.equal((await shipped(id)).units[1].documents[0].body, CLOZE);
});

test("a question the exam's validator refuses is replaced alone, and the others don't move", async (t) => {
  const batch = plan(["everyday", "text_cloze"]);
  const all = batch.flatMap(questions);
  const broken = all.map((q) => (q.id === "u1q1" ? { ...q, evidence: { ...q.evidence, quote: "Une phrase qui n’est pas dans le document." } } : q));
  const fake = fakeProvider(batch, { questions: (_request, call) => JSON.stringify({ questions: call === 1 ? broken : [all[0]] }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order, ["units", "questions", "questions", "review"]);
  assert.match(fake.log.questions[1].prompt, /QUESTIONS ATTENDUES : u1q1\n/u);
  assert.match(fake.log.questions[1].prompt, /citation absente du document/u);
  const { units } = await shipped(id);
  assert.equal(units[0].questions[0].evidence.quote, all[0].evidence.quote);
  assert.deepEqual(units[1].questions, validateUnit({ ...supports(batch[1]), questions: all.slice(1) }, batch[1]).questions);
});

test("the review's blind solve is the old solver's rule: a key it can't reach is replaced alone and read again", async (t) => {
  const batch = plan(["everyday", "everyday"]);
  const all = batch.flatMap(questions);
  const fixed = { ...all[1], questionFrench: "Quand la piscine rouvrira-t-elle exactement ?" };
  const fake = fakeProvider(batch, {
    questions: (_request, call) => JSON.stringify({ questions: call === 1 ? all : [fixed] }),
    // First read: the reader lands on another option for u2q1, so its key is wrong.
    review: (request, call) =>
      call === 1
        ? JSON.stringify({ solved: asked(request.prompt).map((id) => ({ id, answer: id === "u2q1" ? 2 : 0, quote: "x" })), findings: [] })
        : clean(request.prompt),
  });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  assert.deepEqual(fake.log.order.slice(0, 3), ["units", "questions", "review"]);
  assert.ok(fake.calls() <= 6, `calls ${fake.calls()}`);
  assert.match(fake.log.questions[1].prompt, /QUESTIONS ATTENDUES : u2q1\n/u);
  // The re-check reads only the changed question.
  assert.deepEqual(asked(fake.log.reviews.at(-1)!.prompt), ["u2q1"]);
  const { units, reviewed } = await shipped(id);
  assert.equal(reviewed, true);
  assert.equal(units[0].questions[0].questionFrench, all[0].questionFrench);
  assert.equal(units[1].questions[0].questionFrench, fixed.questionFrench);
});

test("a question the review keeps blocking fails the job: an exam never ships short", async (t) => {
  const batch = plan(["everyday"]);
  const fake = fakeProvider(batch, {
    review: (request) =>
      JSON.stringify({ solved: asked(request.prompt).map((id) => ({ id, answer: 0, quote: "x" })), findings: asked(request.prompt).map((id) => ({ id, code: "second_answer", severity: "blocking", quote: "Fausse un", reason: "Deux réponses défendables." })) }),
  });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch }, "failed");
  assert.equal(await readGenerationResult(id), null);
});

test("a review that can't be read fails the job, and nothing ships as reviewed", async (t) => {
  const batch = plan(["everyday"]);
  const fake = fakeProvider(batch, { review: () => "pas du JSON" });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch }, "failed");
  assert.equal(await readGenerationResult(id), null);
});

// ---------- the route ----------

const post = (body: unknown) => new Request("http://localhost/api/reading/exam/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("the reading exam route on the engine fills its draft batch by batch, and the finished set opens as before", async () => {
  process.env[FLAG] = "v2";
  const exam = config({ exam: "tcf", scope: "targeted", focus: "everyday" });
  const blueprint = makeBlueprint(exam);
  // TCF targeted is 12 everyday units: four batches of three.
  assert.equal(blueprint.length, 12);
  const bodies = new Map<string, string>();
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      const ids = [...request.prompt.matchAll(/^- (u\d+) :/gmu)].map((match) => match[1]);
      let text: string;
      if (isUnits(request)) {
        const units = blueprint.filter((unit) => ids.includes(unit.id)).map((unit) => {
          const made = supports(unit);
          // Distinct documents across the series, as the route requires.
          made.documents[0] = { ...made.documents[0], title: `Avis ${unit.id}`, body: `${POOL} Avis numéro ${unit.id}.` };
          bodies.set(unit.id, made.documents[0].body);
          return made;
        });
        text = JSON.stringify({ units });
      } else if (isQuestions(request)) {
        const wanted = [...request.prompt.matchAll(/(u\d+)q1 \(/gu)].map((match) => match[1]);
        text = JSON.stringify({ questions: blueprint.filter((unit) => wanted.includes(unit.id)).flatMap(questions) });
      } else text = clean(request.prompt);
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useExamRecipe({ ...examComprehensionRecipe, provider });
  const jobsBefore = await db.generationJob.count({ where: { owner: "exam-generators" } });
  let reply = (await (await readingExamRoute(post({ config: exam, provider: "codex-cli" }))).json()) as { draftId: string; completed: number; total: number; done?: boolean; id?: string };
  assert.equal(reply.completed, 0);
  for (let round = 0; round < 4; round++) {
    const response = await readingExamRoute(post({ config: exam, provider: "codex-cli", draftId: reply.draftId, expectedUnits: reply.completed }));
    assert.equal(response.status, 200, await response.clone().text());
    reply = await response.json();
    assert.equal(reply.completed, Math.min(12, (round + 1) * 3));
  }
  assert.equal(reply.done, true);
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), jobsBefore + 4);
  const draft = await db.practiceSession.findUniqueOrThrow({ where: { id: reply.draftId } });
  assert.equal(draft.kind, "reading_exam_set");
  assert.equal(draft.questionCount, 12);
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: reply.id! } });
  assert.equal(lesson.sourceType, "generated-reading-exam");
  const saved = JSON.parse(draft.questionsJson) as { id: string; difficultyLevel: string; documents: { body: string }[]; questions: { difficultyLevel?: string }[] }[];
  assert.deepEqual(saved.map((unit) => unit.documents[0].body), blueprint.map((unit) => bodies.get(unit.id)));
  // Levels come from the plan: no question carries a level the plan didn't set.
  assert.ok(saved.every((unit) => unit.difficultyLevel === "B1" && unit.questions.every((q) => q.difficultyLevel === undefined)));
});

test("the reading exam route on legacy makes no engine job", async () => {
  process.env[FLAG] = "legacy";
  const before = await db.generationJob.count({ where: { owner: "exam-generators" } });
  const exam = config({ exam: "tcf", scope: "targeted", focus: "everyday" });
  const start = (await (await readingExamRoute(post({ config: exam, provider: "codex-cli" }))).json()) as { draftId: string };
  const legacy = await readingExamRoute(post({ config: exam, provider: "codex-cli", draftId: start.draftId, expectedUnits: 0 }));
  assert.notEqual(legacy.status, 200, "the old generator needs a real provider, which tests don't have");
  assert.equal(await db.generationJob.count({ where: { owner: "exam-generators" } }), before);
  void taskTypes;
});

test("a line break escaped twice by the model becomes a real one before any question quotes it", async (t) => {
  const batch = plan(["everyday"]);
  const made = supports(batch[0]);
  const escaped = { ...made, documents: [{ ...made.documents[0], body: made.documents[0].body.replace(". Elle", ".\\n\\nElle") }] };
  assert.match(escaped.documents[0].body, /\\n\\n/u);
  const fake = fakeProvider(batch, { units: () => JSON.stringify({ units: [escaped] }) });
  const id = await runJob(t, withProvider(fake.provider), { config: config(), plan: batch });
  const body = (await shipped(id)).units[0].documents[0].body;
  assert.doesNotMatch(body, /\\n/u);
  assert.match(body, /\.\n\nElle/u);
  // The prompt holds the supports as JSON, so a real break shows there as \n, never as \\n.
  assert.match(fake.log.questions[0].prompt, /travaux\.\\n\\nElle/u, "the questions are written from the tidied text");
  assert.doesNotMatch(fake.log.questions[0].prompt, /travaux\.\\\\n/u);
});
