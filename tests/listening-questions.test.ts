// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { engineFor } from "../src/lib/generation/flags";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  cleanPlanText,
  listeningRecipeFor,
  type ListeningInput,
  type ListeningPlan,
  type ListeningResult,
  type SourceLoader,
} from "../src/lib/generation/recipes/listening";
import {
  factualAuditPrompt,
  factualAuditReplySchema,
  factualHints,
  readFactualAudit,
  FactualReplyError,
} from "../src/lib/generation/recipes/listening-factual";
import { missionForClick } from "../src/lib/generation/recipes/listening-prompts";
import {
  linkEvidence,
  listeningAllowedKinds,
  listeningQuestionRules,
  orderDefects,
  wantsChronology,
  wantsClassification,
  wantsSummary,
  carrySortingEvidence,
  sortingShapeDefects,
} from "../src/lib/generation/recipes/listening-questions";
import { fromActivityQuestion } from "../src/lib/quiz/activity-adapter";
import { needsSecondLook, readReviewReply, reviewPrompt, reviewReplySchema, reviewReplySchemaFor, secondLookPrompt } from "../src/lib/quiz/review";
import { questionRepairPrompt } from "../src/lib/quiz/question-prompt";
import { tidyReply } from "../src/lib/generation/recipes/reading";
import { quizItemSchema, type QuizItem } from "../src/lib/quiz/schema";
import { reviewListeningExercise } from "../src/lib/schedule/listening-quality";
import type { ListeningExercise } from "../src/lib/schedule/listening-content";
import type { Activity } from "../src/lib/schedule/planner";

// Chunk 6.3: listening questions and factual audit. Fake provider only.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const activity: Activity = {
  id: "a1",
  skill: "listening",
  title: "Choisir un cadeau pour un collègue",
  objective: "Comprendre une discussion et repérer la décision prise.",
  cefrLevel: "B1",
  minutes: 20,
  listeningPresentation: "dialogue",
};

const plan: ListeningPlan = {
  listeningType: "details",
  title: "Le cadeau de départ de Malik",
  activityMission: null,
  instructions: "Écoutez la conversation et repérez ce que les deux collègues décident.",
  hints: [],
  scene: { setting: "office", description: "Un bureau partagé en fin de journée." },
  speakers: [
    { id: "ines", name: "Inès", gender: "female", role: "collègue de Malik", channel: "direct" },
    { id: "theo", name: "Théo", gender: "male", role: "collègue chargé de la collecte", channel: "direct" },
  ],
  plan: {
    communicationMode: "in_person",
    listeningPerspective: "On entend les deux collègues de près, dans leur bureau.",
    situation: "Deux collègues doivent choisir un cadeau de départ avec un petit budget.",
    speakerGoals: [
      { speakerId: "ines", personality: "Directe et pratique", baselineEmotion: "calm", intention: "Trouver un cadeau utile" },
      { speakerId: "theo", personality: "Prudent avec l’argent", baselineEmotion: "concerned", intention: "Ne pas dépasser le budget" },
    ],
    beats: [{ purpose: "Théo annonce le budget de la collecte" }, { purpose: "Ils décident ensemble du cadeau" }],
  },
};

const turn = (beat: number, speakerId: string, text: string, intent: string, emotion: string, emotionReason: string | null = null) => ({
  beat,
  speakerId,
  text,
  intent,
  emotion,
  emotionReason,
  channel: null,
  pauseAfterMs: null,
  audioCues: [],
});
const turns = [
  turn(0, "theo", "Bon, j’ai compté la collecte ce matin, on a quatre-vingts euros.", "narrate", "concerned"),
  turn(0, "ines", "Ah bon, seulement ? Je pensais qu’on arrivait à cent cinquante.", "reflect", "surprised", "Le montant est plus bas que prévu."),
  turn(1, "theo", "En fait, le service compta n’a pas encore donné sa part, tu vois.", "reassure", "calm"),
  turn(1, "ines", "Du coup, oublions le vélo. Un bon pour un restaurant, ça lui plairait, non ?", "propose", "curious"),
  turn(1, "theo", "Ouais, c’est une bonne idée, je m’en occupe demain matin.", "decide", "relieved", "Le problème de budget est réglé."),
];

/** One main voice, for a sourced document. */
const newsTurns = [
  ...turns.map((line) => ({ ...line, speakerId: "theo" })),
  turn(1, "ines", "Et la date de la fête ?", "question", "curious"),
];

const choice = (id: string, stem: string, options: string[], quote: string, turnIndex: number, targets: object = { skill: "details" }) => ({
  v: 1,
  id,
  kind: "choice",
  prompt: { text: stem },
  options,
  correctIndex: 0,
  rationale: {
    whyCorrect: "Le document le dit clairement.",
    perOption: options.map((answer) => ({ answer, why: "Cette option est expliquée par le document." })),
    evidence: [{ quote, turnIndex }],
  },
  targets,
});
const choices = () => [
  choice("q1", "Combien la collecte rapporte-t-elle pour l’instant ?", ["Quatre-vingts euros", "Cent cinquante euros", "Deux cents euros", "Trente euros"], "on a quatre-vingts euros", 0),
  choice("q2", "Quel montant Inès imaginait-elle ?", ["Cent cinquante euros", "Quatre-vingts euros", "Soixante euros", "Mille euros"], "on arrivait à cent cinquante", 1),
  choice("q3", "Pourquoi manque-t-il de l’argent ?", ["Un service n’a pas encore payé", "Le patron a refusé", "La caisse a disparu", "Malik a tout dépensé"], "le service compta n’a pas encore donné sa part", 2),
  choice("q4", "Quel cadeau choisissent-ils ?", ["Un bon pour un restaurant", "Un vélo de ville tout neuf", "Un voyage en train à la mer", "Un livre de cuisine du monde"], "Un bon pour un restaurant", 3),
];
const orderQuestion = (overrides: object = {}) => ({
  v: 1,
  id: "q5",
  kind: "order",
  prompt: { text: "Remettez ces étapes dans l’ordre." },
  items: [
    { id: "a", text: "Théo compte la collecte." },
    { id: "b", text: "Inès propose un bon pour un restaurant." },
    { id: "c", text: "Théo se charge de l’acheter." },
  ],
  correctOrder: ["a", "b", "c"],
  rationale: {
    whyCorrect: "Les répliques suivent cet ordre.",
    perOption: [],
    evidence: [
      { itemId: "a", quote: "j’ai compté la collecte ce matin", turnIndex: 0 },
      { itemId: "b", quote: "Un bon pour un restaurant", turnIndex: 3 },
      { itemId: "c", quote: "je m’en occupe demain matin", turnIndex: 4 },
    ],
  },
  targets: { skill: "chronology" },
  ...overrides,
});

const cleanReview = (request: CompletionRequest) => {
  const ids = [...request.prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => match[1]);
  return JSON.stringify({ solved: ids.map((id) => ({ id, answer: id === "q5" ? null : 0, quote: "x" })), findings: [] });
};

type Replies = {
  questions?: (request: CompletionRequest, call: number) => string;
  review?: (request: CompletionRequest, call: number) => string;
  audit?: (request: CompletionRequest, call: number) => string;
  edits?: () => string;
};

function fakeProvider(replies: Replies = {}) {
  const requests: CompletionRequest[] = [];
  const counts: Record<string, number> = {};
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      requests.push(request);
      const format = request.responseFormat;
      const name = format?.type === "json-schema" ? format.name : "questions";
      counts[name] = (counts[name] ?? 0) + 1;
      const call = counts[name];
      const text =
        name === "listening_plan"
          ? JSON.stringify({ ...plan, listeningType: request.prompt.match(/TYPE CHOISI : (\w+)/u)?.[1] ?? plan.listeningType })
          : name === "listening_document"
            ? JSON.stringify({ turns: /VOIX PRINCIPALE OBLIGATOIRE/u.test(request.prompt) ? newsTurns : turns })
            : name === "listening_document_edits"
              ? (replies.edits?.() ?? JSON.stringify({ edits: [] }))
              : name === "listening_factual_audit"
                ? (replies.audit?.(request, call) ?? JSON.stringify({ supported: true, findings: [] }))
                : name === "question_review"
                  ? (replies.review?.(request, call) ?? cleanReview(request))
                  : name === "question_review_second_look"
                    ? JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "réel" }] })
                    : (replies.questions?.(request, call) ?? JSON.stringify(choices()));
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, requests, counts };
}

const recipeWith = (provider: GenerationProvider, loadSource?: SourceLoader): GenerationRecipe => ({
  ...listeningRecipeFor(loadSource),
  name: `listening-q-test-${Math.random().toString(36).slice(2)}`,
  provider,
});
const input = (overrides: Partial<ListeningInput> = {}): ListeningInput => ({
  activity,
  requestId: "r1",
  availableScenes: ["office"],
  preferredScenes: ["office"],
  ...overrides,
});
async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, jobInput: ListeningInput) {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input: jobInput });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  return id;
}
const statusOf = async (id: string) => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
const resultOf = async (id: string) => (await readGenerationResult(id))!.value as ListeningResult;
const keysOf = async (id: string) => (await db.generationPart.findMany({ where: { jobId: id }, orderBy: { createdAt: "asc" } })).map((row) => row.key);

const source = {
  source: { title: "La piscine rouvre", url: "https://example.org/p", publishedAt: "2026-11-02T08:00:00.000Z" },
  sources: [{ title: "La piscine rouvre", url: "https://example.org/p", publishedAt: "2026-11-02T08:00:00.000Z" }],
  text: "La collecte a réuni quatre-vingts euros ce matin. Un bon pour un restaurant coûterait moins que le vélo. Fait réel de la source.",
};
const news: Activity = { ...activity, listeningPresentation: "news", brief: { theme: "t" } as Activity["brief"] };

// ---- The job, whole ----------------------------------------------------------------------------

test("a misnumbered schema version costs no repair and doesn't fail the job (6.5b)", async (t) => {
  const numbered = choices().map((item, index) => ({ ...item, v: index + 2 }));
  const { provider, counts } = fakeProvider({ questions: () => JSON.stringify(numbered) });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 1, "no repair for it");
  assert.doesNotMatch(JSON.stringify((await resultOf(id)).exercise), /versionFrom/u);
});

test("a clean dialogue is 4 calls: plan, document, questions, review; no audit without a source", async (t) => {
  const { provider, counts } = fakeProvider();
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.deepEqual(counts, { listening_plan: 1, listening_document: 1, questions: 1, question_review: 1 });
  const result = await resultOf(id);
  assert.equal(result.reviewed, true);
  assert.equal(result.factual.ran, false);
  assert.equal(result.exercise.questions.length, 4);
  assert.equal(result.exercise.positionsBalanced, true);
  assert.equal(result.positions.reduce((sum, count) => sum + count, 0), 4);
  assert.equal(result.exercise.format, "listening");
  assert.ok(!("kind" in result.exercise) && !("checks" in result.exercise) && !("factual" in result.exercise));
});

test("the questions part runs on this job's input: the shared stage gets the document from its dependency", async (t) => {
  const { provider, requests } = fakeProvider();
  await runJob(t, recipeWith(provider), input());
  const written = requests.find((request) => request.responseFormat?.type === "json")!.prompt;
  assert.match(written, /quatre-vingts euros/u);
  assert.match(written, /\[0\] Théo : /u);
  assert.match(written, /RÈGLES DE L’ÉCOUTE/u);
});

test("the order question ships in the player's clickable shape and the review reads it as clicked", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const { provider, requests } = fakeProvider({ questions: () => JSON.stringify([...choices(), orderQuestion()]) });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  const { exercise } = await resultOf(id);
  const sorted = exercise.questions.find((question) => question.task)!;
  assert.equal(sorted.task!.kind, "chronology");
  assert.equal(sorted.practiceFormat, "typed_gap");
  assert.equal(sorted.listeningObjective, "chronology");
  assert.equal(sorted.task!.items[0].evidenceTurnIndex, 0);
  // Old reviewer's trap: it read this storage as a typed answer. The new one never sees it.
  const review = requests.find((request) => request.responseFormat?.type === "json-schema" && request.responseFormat.name === "question_review")!.prompt;
  assert.doesNotMatch(review, /typed_gap|practiceFormat|responseType|expectedAnswer/u);
  assert.match(review, /q5 \(order\)/u);
  assert.match(review, /clic uniquement \(choice, order, classify\)/u);
});

test("the review never shows a sorting list in the key's order before the key", () => {
  const item = quizItemSchema.parse(orderQuestion());
  const prompt = reviewPrompt({ document: { kind: "listening", title: "T", speakers: [], turns: [] }, items: [item], allowedKinds: ["order"] });
  const blind = prompt.slice(prompt.indexOf("QUESTIONS"), prompt.indexOf("ÉTAPE 2"));
  assert.ok(blind.indexOf("Inès propose") < blind.indexOf("Théo compte"));
});

test("a mission that needs a chronology gets a whole-set repair when the set has none", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const { provider, counts, requests } = fakeProvider({
    questions: (_request, call) => JSON.stringify(call === 1 ? choices() : [...choices(), orderQuestion()]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 2);
  const again = requests.filter((request) => request.responseFormat?.type === "json")[1].prompt;
  assert.match(again, /mission_not_covered/u);
  assert.match(again, /véritable exercice de remise en ordre/u);
});

test("mcq mode: only choices are allowed, and an order question is refused", async () => {
  assert.deepEqual(listeningAllowedKinds({ ...activity, listeningQuestionMode: "mcq" }), ["choice"]);
  assert.deepEqual(listeningAllowedKinds({ ...activity, listeningQuestionMode: "mixed" }), ["choice", "classify"]);
  assert.deepEqual(listeningAllowedKinds(activity), ["choice", "classify"]);
  assert.deepEqual(listeningAllowedKinds({ ...activity, listeningType: "chronology" }), ["choice", "order", "classify"]);
  assert.equal(orderDefects([orderQuestion({ prompt: { text: "Remettez les étapes dans l’ordre où elles sont racontées." } })])[0].code, "order_as_told");
  assert.equal(orderDefects([orderQuestion({ prompt: { text: "Remettez dans l’ordre les étapes évoquées, dans l’ordre d’apparition." } })])[0].code, "order_as_told");
  // The order events happened in is what the question should ask.
  assert.deepEqual(orderDefects([orderQuestion({ prompt: { text: "Remettez les étapes dans l’ordre dans lequel elles se sont déroulées." } })]), []);
  assert.deepEqual(orderDefects([orderQuestion({ prompt: { text: "Remettez dans l’ordre où elles auront lieu les étapes annoncées." } })]).length, 1);
  assert.deepEqual(orderDefects([orderQuestion()]), []);
});

test("a single-question repair can't lose what the mission asked for", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  // The review faults q5. The first repair turns it into a choice, which loses the ordering.
  const faulted = (request: CompletionRequest) => {
    const ids = [...request.prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => match[1]);
    return JSON.stringify({
      solved: ids.map((id) => ({ id, answer: id === "q5" ? null : 0, quote: "x" })),
      findings: ids.includes("q5") && request.prompt.includes("q5 (order)") && !request.prompt.includes("DÉJÀ RELUES")
        ? [{ id: "q5", code: "bad_explanation", severity: "blocking", quote: "Les répliques suivent cet ordre.", reason: "Faux." }]
        : [],
    });
  };
  const { provider, counts } = fakeProvider({
    review: faulted,
    questions: (request, call) =>
      call === 1
        ? JSON.stringify([...choices(), orderQuestion()])
        : call === 2
          ? JSON.stringify([choice("q5", "Quelle est la dernière étape ?", ["L’achat du bon", "Le vélo", "Le dîner", "La fête"], "je m’en occupe demain matin", 4)])
          : JSON.stringify([orderQuestion({ rationale: { ...orderQuestion().rationale, whyCorrect: "Théo compte, Inès propose, Théo achète." } })]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 3);
  const { exercise, missionGaps } = await resultOf(id);
  assert.ok(exercise.questions.some((question) => question.task?.kind === "chronology"));
  assert.deepEqual(missionGaps, []);
});

test("targets the schema has no slot for stay out; a summary becomes the purpose the old rules look for", async (t) => {
  const summary = choice("q6", "Quelle synthèse est fidèle ?", ["Ils choisissent un bon faute d’argent", "Ils achètent quand même le vélo", "Ils annulent la fête de départ", "Ils attendent Malik pour décider"], "oublions le vélo", 3, { skill: "detail", questionType: "summary" });
  const planned: Activity = { ...activity, deliverable: "Choisir le résumé fidèle de la discussion." };
  const { provider } = fakeProvider({ questions: () => JSON.stringify([...choices(), summary]) });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  const shipped = (await resultOf(id)).exercise.questions.find((question) => question.id === "q6")!;
  assert.equal(shipped.purpose, "summary");
  assert.equal(shipped.listeningObjective, undefined);
  assert.equal((shipped as { questionType?: string }).questionType, undefined);
});

test("a dictation answer must be copied from the document", async (t) => {
  const planned: Activity = { ...activity, listeningType: "details", listeningObjectives: ["details", "dictation"] };
  const tagged = choices().map((question) => ({ ...question, targets: { skill: "details" } }));
  const dictated = (answer: string) =>
    choice("q5", "Quelle transcription est exacte ?", [answer, "on a quatre-vingts écus", "on a quatre-vingt-dix euros", "ont quatre-vingts euros"], "on a quatre-vingts euros", 0, { skill: "dictation" });
  const { provider, counts } = fakeProvider({
    questions: (_request, call) => JSON.stringify(call === 1 ? [...tagged, dictated("on avait quatre-vingts euros")] : [dictated("on a quatre-vingts euros")]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 2);
});

// ---- Answer positions ---------------------------------------------------------------------------

test("positions are chosen once from the final document and stay the same on replay", async (t) => {
  const first = fakeProvider();
  const second = fakeProvider();
  const one = await resultOf(await runJob(t, recipeWith(first.provider), input()));
  const two = await resultOf(await runJob(t, recipeWith(second.provider), input()));
  assert.deepEqual(one.exercise.questions.map((question) => question.correctIndex), two.exercise.questions.map((question) => question.correctIndex));
  assert.ok(one.exercise.questions.some((question) => question.correctIndex !== 0));
});

// ---- Review replies -----------------------------------------------------------------------------

test("a review with defects as plain strings is not a pass: it is asked again, and its findings count", async (t) => {
  const { provider, counts } = fakeProvider({
    review: (request, call) =>
      call === 1 ? JSON.stringify({ solved: [{ id: "q1", answer: 0, quote: "x" }], findings: ["q2 : la réponse est fausse"] }) : cleanReview(request),
  });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.question_review, 2);
});

test("a review whose findings stay objects it can't read fails the job rather than shipping as reviewed", async (t) => {
  const { provider, counts } = fakeProvider({ review: () => JSON.stringify({ findings: [{ id: "q1", passage: "x", raisonnement: "y" }] }) });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "failed");
  assert.equal(counts.question_review, 3);
  assert.equal(await readGenerationResult(id), null);
});

test("a planted fault reaches the review's row and is repaired; a note ships: the wiring discards nothing", async (t) => {
  const { provider, counts, requests } = fakeProvider({
    review: (request, call) =>
      call > 1
        ? cleanReview(request)
        : JSON.stringify({
            solved: [...request.prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => ({ id: match[1], answer: 0, quote: "x" })),
            findings: [
              { id: "q2", code: "second_answer", severity: "blocking", quote: "Quatre-vingts euros", reason: "Défendable aussi." },
              { id: "q3", code: "note", severity: "note", quote: "", reason: "Un peu facile." },
            ],
          }),
    questions: (_request, call) =>
      JSON.stringify(call === 1 ? choices() : [choice("q2", "Quelle somme Inès attendait-elle ?", ["Cent cinquante euros", "Deux mille euros", "Soixante euros", "Mille euros"], "on arrivait à cent cinquante", 1)]),
  });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  const row = await db.generationPart.findFirstOrThrow({ where: { jobId: id, key: "review" } });
  const saved = JSON.parse(row.defectsJson) as { code: string; severity: string; path: string }[];
  assert.ok(saved.some((defect) => defect.code === "second_answer" && defect.severity === "critical" && defect.path === "q2"), row.defectsJson);
  assert.ok(saved.some((defect) => defect.severity === "note" && defect.path === "q3"), row.defectsJson);
  assert.equal(counts.question_review_second_look, 1);
  assert.equal(counts.questions, 2);
  const repair = requests.filter((request) => request.responseFormat?.type === "json")[1].prompt;
  assert.match(repair, /second_answer/u);
  const shipped = await readGenerationResult(id);
  assert.ok(shipped!.defects.some((defect) => defect.severity === "note" && defect.path === "q3"));
  assert.match((await resultOf(id)).exercise.questions.find((question) => question.id === "q2")!.question, /attendait/u);
});

// ---- A wrong sorting key ---------------------------------------------------------------------------

const reviewDocument = { kind: "listening" as const, title: "T", speakers: [{ id: "a", name: "A" }], turns: [{ speakerId: "a", text: "Bon, on a quatre-vingts euros." }] };
const classifyQuestion = () => ({
  ...orderQuestion(),
  kind: "classify",
  correctOrder: undefined,
  categories: [{ id: "x", label: "X" }, { id: "y", label: "Y" }],
  correctCategories: { a: "x", b: "x", c: "y" },
});
const readWrongKey = (raw: object, quote: string, answer: number | null = null) => {
  const item = quizItemSchema.parse(raw);
  return {
    item,
    verdict: readReviewReply({
      reply: JSON.stringify({
        solved: [{ id: item.id, answer, quote: "x" }],
        findings: [{ id: item.id, code: "wrong_key", severity: "blocking", quote, reason: "L’ordre est faux." }],
      }),
      document: reviewDocument,
      items: [item],
    }),
  };
};

test("a wrong sorting key quoted as JSON blocks, and only through the second reader", () => {
  for (const [raw, quote] of [
    [orderQuestion(), '{"correctOrder":["c","b","a"]}'],
    [orderQuestion(), '["c","b","a"]'],
    [classifyQuestion(), '"a":"y"'],
  ] as const) {
    const { item, verdict } = readWrongKey(raw, quote);
    assert.equal(verdict.findings[0].severity, "blocking", quote);
    assert.equal(verdict.findings[0].code, "wrong_key");
    assert.equal(needsSecondLook(verdict.findings[0], verdict, [item]), true, quote);
  }
});

test("a sorting question's solved entry can't become a block with no second opinion", () => {
  // Even when the reader writes an answer number for it: a sorting question has no index to compare.
  for (const raw of [orderQuestion(), classifyQuestion()]) {
    const { item, verdict } = readWrongKey(raw, "pas dans le texte", 2);
    assert.equal(verdict.solved[0].matchesKey, null);
    assert.equal(needsSecondLook(verdict.findings[0], verdict, [item]), true);
  }
  // And with no finding at all, a written answer number alone blocks nothing.
  const item = quizItemSchema.parse(orderQuestion());
  const quiet = readReviewReply({ reply: JSON.stringify({ solved: [{ id: item.id, answer: 2, quote: "x" }], findings: [] }), document: reviewDocument, items: [item] });
  assert.deepEqual(quiet.findings.filter((finding) => finding.severity === "blocking"), []);
});

test("only wrong_key on sorting skips the quote check: choice and every other code stay demoted", () => {
  const picked = choices()[0];
  const chosen = quizItemSchema.parse(picked);
  // answer 0 is the key, so this tests the quote rule alone.
  const { verdict } = readWrongKey(picked, "introuvable", 0);
  assert.equal(verdict.findings[0].severity, "note");
  assert.match(verdict.findings[0].reason, /Citation introuvable \(wrong_key\)/u);
  assert.equal(chosen.kind, "choice");
  for (const code of ["second_answer", "no_support", "bad_explanation", "french_error", "forbidden_format"]) {
    const item = quizItemSchema.parse(orderQuestion());
    const read = readReviewReply({
      reply: JSON.stringify({ solved: [{ id: item.id, answer: null, quote: "x" }], findings: [{ id: item.id, code, severity: "blocking", quote: "introuvable", reason: "Faux." }] }),
      document: reviewDocument,
      items: [item],
    });
    assert.equal(read.findings[0].severity, "note", code);
  }
});

// ---- Factual audit ------------------------------------------------------------------------------

test("a sourced document is audited before any question is written, and 6 calls are its clean cost", async (t) => {
  const { provider, requests, counts } = fakeProvider();
  const id = await runJob(t, recipeWith(provider, async (_activity, generate) => {
    await generate("Choisis une source");
    return source;
  }), input({ activity: news }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  const names = requests.map((request) => (request.responseFormat?.type === "json-schema" ? request.responseFormat.name : "json"));
  assert.ok(names.indexOf("listening_factual_audit") < names.lastIndexOf("json"));
  assert.equal(counts.listening_factual_audit, 1);
  assert.equal(requests.length, 6);
  assert.equal((await resultOf(id)).factual.ran, true);
  const audit = requests.find((request) => request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_factual_audit")!;
  assert.equal(audit.reasoning, "medium");
  assert.equal(audit.stage, "review");
  assert.match(audit.prompt, /Fait réel de la source/u);
  assert.match(audit.prompt, /\[0\] Théo : Bon/u);
});

test("the audit's finding repairs only the lines, is read again, and questions come after", async (t) => {
  const { provider, requests, counts } = fakeProvider({
    audit: (_request, call) =>
      call === 1
        ? JSON.stringify({ supported: false, findings: [{ quote: "ce matin", reason: "La source ne donne pas ce moment.", correction: "Supprimer.", severity: "blocking" }] })
        : JSON.stringify({ supported: true, findings: [] }),
    edits: () => JSON.stringify({ edits: [{ action: "replace", index: 0, turn: turn(0, "theo", "Bon, j’ai compté la collecte, on a quatre-vingts euros.", "narrate", "concerned") }] }),
  });
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: news }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  assert.equal(counts.listening_factual_audit, 2);
  assert.equal(counts.listening_document, 1);
  assert.equal(counts.listening_document_edits, 1);
  assert.equal(counts.questions, 1);
  const repair = requests.find((request) => request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_document_edits")!;
  assert.match(repair.prompt, /factual_unsupported/u);
  assert.match(repair.prompt, /La source ne donne pas ce moment/u);
  const { exercise } = await resultOf(id);
  assert.doesNotMatch(exercise.turns[0].text, /ce matin/u);
  assert.ok(await keysOf(id).then((keys) => keys.includes("document~r1")));
});

test("a re-read only blocks on lines the repair wrote: the target doesn't move", async (t) => {
  const { provider, requests, counts } = fakeProvider({
    audit: (_request, call) =>
      JSON.stringify(
        call === 1
          ? { supported: false, findings: [{ quote: "ce matin", reason: "La source ne donne pas ce moment.", correction: "Supprimer.", severity: "blocking" }] }
          : // A new complaint about a line it has already read, as the live audit did.
            { supported: false, findings: [{ quote: "cent cinquante", reason: "Chiffre absent.", correction: "Supprimer.", severity: "blocking" }] },
      ),
    edits: () => JSON.stringify({ edits: [{ action: "replace", index: 0, turn: turn(0, "theo", "Bon, j’ai compté la collecte, on a quatre-vingts euros.", "narrate", "concerned") }] }),
  });
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: news }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  assert.equal(counts.listening_factual_audit, 2);
  const second = requests.filter((request) => request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_factual_audit")[1];
  assert.match(second.prompt, /VERSION CORRIGÉE APRÈS AUDIT/u);
  assert.match(second.prompt, /- Bon, j’ai compté la collecte, on a quatre-vingts euros\./u);
  const { remarks } = await resultOf(id);
  assert.ok(remarks.some((remark) => remark.code === "factual_note" && /Chiffre absent/u.test(remark.message)));
});

test("a repair that leaves the faulted passage in place doesn't pass, and costs no second read", async (t) => {
  const { provider, counts } = fakeProvider({
    audit: () => JSON.stringify({ supported: false, findings: [{ quote: "ce matin", reason: "La source ne donne pas ce moment.", correction: "Supprimer.", severity: "blocking" }] }),
    edits: () => JSON.stringify({ edits: [] }),
  });
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: news }));
  assert.equal(await statusOf(id), "failed");
  assert.equal(counts.listening_factual_audit, 1);
  assert.equal(counts.questions, undefined);
});

test("a document the audit keeps refusing fails the job: real facts never ship unsupported", async (t) => {
  const { provider, counts } = fakeProvider({
    audit: () => JSON.stringify({ supported: false, findings: [{ quote: "cent cinquante", reason: "Inventé.", correction: "Supprimer.", severity: "blocking" }] }),
  });
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: news }));
  assert.equal(await statusOf(id), "failed");
  assert.equal(counts.questions, undefined);
  assert.equal(await readGenerationResult(id), null);
});

test("an unreadable audit reply is asked again and never read as a pass", async (t) => {
  const { provider, counts } = fakeProvider({
    audit: (_request, call) => (call === 1 ? "Je ne peux pas" : JSON.stringify({ supported: true, findings: [] })),
  });
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: news }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.listening_factual_audit, 2);
});

test("a draft with a critical defect isn't audited: the repair would change it anyway", async (t) => {
  const stilted = turns.map((line) => ({ ...line, text: line.text.replace(/^(Bon, |Ah bon, |En fait, |Du coup, |Ouais, )/u, "") }));
  const requests: string[] = [];
  const base = fakeProvider();
  const provider: GenerationProvider = {
    ...base.provider,
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      const name = request.responseFormat?.type === "json-schema" ? request.responseFormat.name : "json";
      requests.push(name);
      const reply = await base.provider.complete(request);
      if (name === "listening_document") return { ...reply, text: JSON.stringify({ turns: stilted }) };
      if (name === "listening_document_edits") return { ...reply, text: JSON.stringify({ edits: turns.map((line, index) => ({ action: "replace", index, turn: line })) }) };
      return reply;
    },
  };
  const dialogueWithSource: Activity = { ...activity, listeningPresentation: "dialogue" };
  const loaded: SourceLoader = async () => source;
  const recipe = recipeWith(provider, loaded);
  const parts = recipe.parts.map((part) =>
    part.key === "source" ? { ...part, run: async () => ({ activity: dialogueWithSource, source }) } : part,
  );
  await runJob(t, { ...recipe, parts }, input({ activity: dialogueWithSource }));
  assert.ok(requests.indexOf("listening_document_edits") >= 0, requests.join(","));
  assert.ok(requests.indexOf("listening_factual_audit") > requests.indexOf("listening_document_edits"));
});

test("reading the audit's reply", () => {
  const spoken = "La piscine a rouvert lundi.";
  assert.deepEqual(readFactualAudit(JSON.stringify({ supported: true, findings: [] }), spoken), { defects: [], notes: [] });
  // Defects as strings or with fields missing still count: a negative verdict never vanishes.
  assert.equal(readFactualAudit(JSON.stringify({ supported: false, findings: ["Le chiffre est faux, à retirer."] }), spoken).defects.length, 1);
  assert.equal(readFactualAudit(JSON.stringify({ supported: false, findings: [{ reason: "Le chiffre est faux." }] }), spoken).defects[0].code, "factual_unsupported");
  // supported true doesn't erase a blocking finding.
  assert.equal(readFactualAudit(JSON.stringify({ supported: true, findings: [{ quote: "lundi", reason: "Mauvais jour.", severity: "blocking" }] }), spoken).defects.length, 1);
  // A quote found nowhere can't block; a note never does.
  const unverifiable = readFactualAudit(JSON.stringify({ supported: true, findings: [{ quote: "mardi matin", reason: "Mauvais jour.", severity: "blocking" }] }), spoken);
  assert.equal(unverifiable.defects.length, 0);
  assert.equal(unverifiable.notes.length, 1);
  assert.equal(readFactualAudit(JSON.stringify({ supported: true, findings: [{ quote: "lundi", reason: "Style lourd.", severity: "note" }] }), spoken).defects.length, 0);
  // On a re-read only the changed lines can block; a finding with no quote always does.
  assert.equal(readFactualAudit(JSON.stringify({ supported: false, findings: [{ quote: "lundi", reason: "Mauvais jour.", severity: "blocking" }] }), spoken, "autre ligne").defects.length, 0);
  assert.equal(readFactualAudit(JSON.stringify({ supported: false, findings: [{ quote: "lundi", reason: "Mauvais jour.", severity: "blocking" }] }), spoken, "rouvert lundi").defects.length, 1);
  assert.equal(readFactualAudit(JSON.stringify({ supported: false, findings: ["Le chiffre est faux, à retirer."] }), spoken, "autre ligne").defects.length, 1);
  // No verdict at all is refused.
  assert.throws(() => readFactualAudit("pas du json", spoken), FactualReplyError);
  assert.throws(() => readFactualAudit(JSON.stringify({ findings: [] }), spoken), FactualReplyError);
  assert.throws(() => readFactualAudit(JSON.stringify({ supported: false, findings: [] }), spoken), FactualReplyError);
});

test("the audit's reply schema is one Codex accepts, and its hints only point", () => {
  assert.equal(isStrictSchema(factualAuditReplySchema), true);
  const hints = factualHints("En 2019, Paris comptait 1 200 vélos, dit Marie Curie. Bon, voilà.", "En 2019, la ville de Paris comptait 900 vélos.");
  assert.ok(hints.some((hint) => hint.includes("1 200")));
  assert.ok(hints.some((hint) => hint.includes("Marie Curie")));
  assert.ok(!hints.some((hint) => hint.includes("2019") || hint.includes("Paris")));
  const prompt = factualAuditPrompt(source, { kind: "listening", title: "T", speakers: [], turns: [{ speakerId: "a", text: "x" }] }, hints);
  assert.match(prompt, /peut-être à tort/u);
  assert.match(prompt, /Un fait omis n’est jamais une erreur/u);
  assert.match(prompt, /19 % → « presque un sur cinq »/u);
});

// ---- Evidence linked to the line ---------------------------------------------------------------

const document = { turns: [{ text: "Le train part à midi, quai six." }, { text: "L’autre part à quatorze heures." }] };

test("evidence: turnIndex ends up on the line that holds the quote", () => {
  const relink = (entry: object) =>
    (JSON.parse(linkEvidence(JSON.stringify([{ kind: "choice", rationale: { evidence: [entry] } }]), document)) as { rationale: { evidence: { quote: string; turnIndex?: number }[] } }[])[0].rationale.evidence[0];
  assert.deepEqual(relink({ quote: "quai six", turnIndex: 0 }), { quote: "quai six", turnIndex: 0 });
  assert.deepEqual(relink({ quote: "quatorze heures", turnIndex: 0 }), { quote: "quatorze heures", turnIndex: 1 });
  assert.deepEqual(relink({ quote: "quatorze heures" }), { quote: "quatorze heures", turnIndex: 1 });
  assert.deepEqual(relink({ quote: "quai six", turnIndex: 99 }), { quote: "quai six", turnIndex: 0 });
  // Only its typography, case or end differs: the real text replaces it.
  assert.deepEqual(relink({ quote: "L'autre part à quatorze heures.", turnIndex: 1 }), { quote: "L’autre part à quatorze heures", turnIndex: 1 });
  assert.deepEqual(relink({ quote: "Le train … quai six", turnIndex: 0 }), { quote: "Le train", turnIndex: 0 });
  // Not there: left for the check to refuse. A false index isn't kept.
  assert.deepEqual(relink({ quote: "le bus de nuit", turnIndex: 99 }), { quote: "le bus de nuit" });
  assert.deepEqual(relink({ quote: "le bus de nuit", turnIndex: 1 }), { quote: "le bus de nuit", turnIndex: 1 });
  assert.equal(linkEvidence("pas du json", document), "pas du json");
});

test("evidence: a sorting question gets its question-level proof, which the shared format leaves out", () => {
  const reply = JSON.stringify([orderQuestion({ rationale: { whyCorrect: "x", perOption: [], evidence: [{ itemId: "a", quote: "quai six", turnIndex: 0 }] } })]);
  const { rationale } = (JSON.parse(linkEvidence(reply, document)) as { rationale: { evidence: { itemId?: string; quote: string }[] } }[])[0];
  assert.equal(rationale.evidence[0].itemId, undefined);
  assert.equal(rationale.evidence[0].quote, "quai six");
  assert.equal(rationale.evidence[1].itemId, "a");
});

// ---- Mission text ----------------------------------------------------------------------------

test("mission text never asks for what a click format can't take", async (t) => {
  const saved: Activity = {
    ...activity,
    deliverable: "Rédigez une note de synthèse en cinq phrases.",
    steps: ["Écoutez", "Notez les horaires dans un paragraphe", "Écrivez un résumé"],
    guidance: "Document : une conversation entre collègues. Rédigez ensuite un message à votre responsable.",
    brief: { theme: "t", dayRole: "input", mission: { topic: "x", task: "Écrivez à l’agence pour réclamer." }, targets: { words: [] } } as unknown as Activity["brief"],
  };
  const clean = missionForClick(saved);
  assert.doesNotMatch(JSON.stringify(clean), /Rédigez|Notez|Écrivez/u);
  assert.match(clean.guidance!, /une conversation entre collègues/u);
  const { provider, requests } = fakeProvider({
    questions: () =>
      JSON.stringify([
        ...choices(),
        choice("q5", "Quelle synthèse est fidèle ?", ["Ils optent pour un bon", "Ils achètent le vélo", "Ils annulent tout", "Ils attendent"], "Un bon pour un restaurant", 3, { skill: "details", questionType: "summary" }),
      ]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: saved }));
  assert.equal(await statusOf(id), "completed", (await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson ?? "");
  for (const request of requests) assert.doesNotMatch(request.prompt, /Rédigez une note|Écrivez à l’agence|Écrivez un résumé/u);
  // A written "synthèse" becomes a summary to choose, in the words of the click format.
  const written = requests.find((request) => request.responseFormat?.type === "json")!.prompt;
  assert.match(written, /fait choisir la synthèse fidèle/u);
  assert.match(written, /Rien à rédiger/u);
});

test("what the learner reads from the plan doesn't ask for writing either", () => {
  const { plan: clean, cleaned } = cleanPlanText({
    ...plan,
    instructions: "Écoutez puis rédigez une note sur la décision.",
    hints: ["Notez les chiffres.", "Écoutez la fin."],
    activityMission: "Écoutez le document et écrivez ce que vous en retenez.",
  });
  assert.deepEqual(cleaned, ["hints", "instructions", "activityMission"]);
  assert.deepEqual(clean.hints, ["Écoutez la fin."]);
  assert.match(clean.instructions, /en cliquant/u);
  assert.match(clean.activityMission!, /rien à rédiger/u);
  assert.deepEqual(cleanPlanText(plan).cleaned, []);
});

// ---- The rules carried over ---------------------------------------------------------------------

test("question rules: each old rule arrives only when the mission calls for it", () => {
  const plain = listeningQuestionRules(activity, true);
  assert.match(plain, /QUESTIONS ET INFÉRENCES ÉTAYÉES/u);
  assert.match(plain, /Ne force aucun format/u);
  assert.doesNotMatch(plain, /REMISE EN ORDRE|CLASSEMENT OBLIGATOIRE|DICTÉE|RÉSUMÉ :|MANIÈRE DE PARLER/u);

  const chronology = listeningQuestionRules({ ...activity, listeningType: "chronology" }, true);
  assert.match(chronology, /REMISE EN ORDRE OBLIGATOIRE/u);
  assert.match(chronology, /Ne force aucun ordre entre des tâches simultanées/u);
  assert.match(chronology, /pas la place des citations/u);
  assert.match(chronology, /jamais l’ordre où on les raconte/u);

  const classification = listeningQuestionRules({ ...activity, guidance: "Distinguer les obligations et les recommandations." }, true);
  assert.match(classification, /"id":"obligation"/u);
  assert.match(classification, /"id":"recommendation"/u);

  const mcq = listeningQuestionRules({ ...activity, listeningQuestionMode: "mcq", listeningType: "chronology" }, true);
  assert.match(mcq, /bonne séquence d’événements parmi quatre/u);
  assert.doesNotMatch(mcq, /kind order/u);

  assert.match(listeningQuestionRules({ ...activity, deliverable: "Choisir le résumé fidèle." }, true), /questionType "summary"/u);
  assert.match(listeningQuestionRules({ ...activity, listeningObjectives: ["details", "dictation"] }, true), /sans faute d’orthographe/u);
  assert.match(listeningQuestionRules({ ...activity, listeningPresentation: "argument" }, true), /MANIÈRE DE PARLER/u);
  // A repair of single questions doesn't plan a set.
  assert.doesNotMatch(listeningQuestionRules({ ...activity, listeningType: "chronology" }, false), /OBLIGATOIRE/u);
});

test("the prompt asks for what the check will want", async () => {
  const check = async (planned: Activity) => {
    const { checkListeningExercise } = await import("../src/lib/quiz/checks");
    const found = await checkListeningExercise(
      { format: "listening", turns: [{ speakerId: "a", text: "x".repeat(200) }], speakers: [{ id: "a", name: "A" }], questions: [] } as unknown as ListeningExercise,
      { mode: "new", activity: planned },
    );
    return found.some((defect) => defect.code === "mission_not_covered");
  };
  for (const planned of [
    { ...activity, listeningType: "chronology" as const },
    { ...activity, objective: "Remettre les étapes dans l’ordre." },
    { ...activity, guidance: "Distinguer obligations et recommandations." },
    { ...activity, deliverable: "Choisir le résumé fidèle." },
    activity,
  ]) {
    assert.equal(wantsChronology(planned) || wantsClassification(planned) || wantsSummary(planned), await check(planned), planned.objective);
  }
});

test("still behind its flag: not on the allowlist, and listening stays legacy", () => {
  assert.ok(!Object.keys(apiRecipes).includes("listening"));
  assert.equal(engineFor("listening"), "legacy");
});

// ---- The old reviewer, as the measure uses it ------------------------------------------------------

test("the old reviewer's prompt, used only to measure, tells it a sorting task is clicked", async () => {
  const item = quizItemSchema.parse(orderQuestion()) as QuizItem;
  assert.equal(fromActivityQuestion({ id: "x", question: "q", options: ["a", "b"], correctIndex: 0, explanation: "e" } as never).kind, "choice");
  let prompt = "";
  await reviewListeningExercise(
    { format: "listening", turns: [], speakers: [], questions: [], instructions: "x" } as unknown as ListeningExercise,
    activity,
    [],
    async (sent) => {
      prompt = sent;
      return JSON.stringify({ missionFit: true, answerSupport: true, levelFit: true, freshSituation: true, deliveryFit: true, issues: [], textFixes: [] });
    },
  );
  assert.match(prompt, /est cliquée même si son practiceFormat vaut typed_gap/u);
  assert.equal(item.kind, "order");
});

// ---- 6.5c: the listening fix round -------------------------------------------------------------

const solving = (raw: object, solution: object) => {
  const item = quizItemSchema.parse(raw);
  return {
    item,
    verdict: readReviewReply({ reply: JSON.stringify({ solved: [{ id: item.id, answer: null, quote: "x", ...solution }], findings: [] }), document: reviewDocument, items: [item] }),
  };
};

test("the first reader of a sorting question never sees its key; the second reader does", () => {
  const item = quizItemSchema.parse(orderQuestion());
  const classed = quizItemSchema.parse(classifyQuestion());
  const prompt = reviewPrompt({ document: reviewDocument, items: [item, classed], allowedKinds: ["choice", "order", "classify"] });
  assert.doesNotMatch(prompt, /correctOrder|correctCategories/u);
  assert.match(prompt, /q5 corrigé : non montré/u);
  // The proofs come in the key's order when written, so they mustn't here.
  const quotes = JSON.parse(prompt.match(/preuve citée : (\[.*\])/u)![1]) as string[];
  assert.deepEqual(quotes, [...quotes].sort((a, b) => a.localeCompare(b, "fr")));
  const finding = { id: item.id, code: "wrong_key" as const, severity: "blocking" as const, quote: "x", reason: "Faux." };
  const second = secondLookPrompt({ document: reviewDocument, items: [item], findings: [finding] });
  assert.match(second, /correctOrder/u);
});

test("a set with no sorting question reads exactly as before, with the same reply schema", () => {
  const item = quizItemSchema.parse(choices()[0]);
  const prompt = reviewPrompt({ document: reviewDocument, items: [item], allowedKinds: ["choice"] });
  assert.doesNotMatch(prompt, /question de tri|non montré|order, les id/u);
  assert.equal(reviewReplySchemaFor([item]), reviewReplySchema);
  const sorting = reviewReplySchemaFor([quizItemSchema.parse(orderQuestion())]);
  assert.match(JSON.stringify(sorting), /"order"/u);
  assert.ok(isStrictSchema(sorting), "Codex must accept it");
});

test("a blind solution differing from the key blocks by itself, like a choice: no second reader", () => {
  const swapped = solving(orderQuestion(), { order: ["a", "c", "b"] });
  assert.equal(swapped.verdict.findings[0].code, "wrong_key");
  assert.equal(swapped.verdict.findings[0].severity, "blocking");
  assert.match(swapped.verdict.findings[0].reason, /le corrigé dit/u);
  assert.equal(swapped.verdict.solved[0].matchesKey, false);
  assert.equal(needsSecondLook(swapped.verdict.findings[0], swapped.verdict, [swapped.item]), false);
  assert.deepEqual(solving(orderQuestion(), { order: ["a", "b", "c"] }).verdict.findings, []);
  // Classified by id or by label; one item moved is enough.
  const moved = solving(classifyQuestion(), { categories: [{ item: "a", category: "x" }, { item: "b", category: "y" }, { item: "c", category: "y" }] });
  assert.equal(moved.verdict.findings[0].code, "wrong_key");
  assert.deepEqual(solving(classifyQuestion(), { categories: [{ item: "a", category: "X" }, { item: "b", category: "x" }, { item: "c", category: "Y" }] }).verdict.findings, []);
});

test("a blind solution that isn't one blocks nothing and is noted, never read as agreeing", () => {
  for (const solution of [{}, { order: null }, { order: ["a", "b"] }, { order: ["a", "a", "b"] }, { order: ["a", "b", "z"] }]) {
    const { verdict } = solving(orderQuestion(), solution);
    assert.equal(verdict.findings[0].severity, "note", JSON.stringify(solution));
    assert.match(verdict.findings[0].reason, /non résolu/u);
  }
  assert.equal(solving(classifyQuestion(), { categories: [{ item: "a", category: "x" }] }).verdict.findings[0].severity, "note");
  assert.equal(solving(classifyQuestion(), { categories: [{ item: "a", category: "z" }, { item: "b", category: "x" }, { item: "c", category: "y" }] }).verdict.findings[0].severity, "note");
});

const solvedWith = (order: string[]) => (request: CompletionRequest) => {
  const ids = [...request.prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => match[1]);
  return JSON.stringify({ solved: ids.map((id) => ({ id, answer: id === "q5" ? null : 0, quote: "x", order: id === "q5" ? order : null, categories: null })), findings: [] });
};

test("a clean sorting set costs no call for the blind solve: still 4", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const { provider, requests } = fakeProvider({ questions: () => JSON.stringify([...choices(), orderQuestion()]), review: solvedWith(["a", "b", "c"]) });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(requests.length, 4);
  const review = requests.find((request) => request.responseFormat?.type === "json-schema" && request.responseFormat.name === "question_review")!;
  assert.match(JSON.stringify(review.responseFormat), /"order"/u, "the part asks for the solution");
});

test("a wrong sorting key found blind costs no second reader, and its repair replaces that question alone", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const wrong = orderQuestion({ correctOrder: ["a", "c", "b"] });
  const { provider, counts } = fakeProvider({
    questions: (_request, call) => JSON.stringify(call === 1 ? [...choices(), wrong] : [orderQuestion()]),
    review: solvedWith(["a", "b", "c"]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.question_review_second_look, undefined);
  assert.equal(counts.questions, 2);
  const shipped = (await resultOf(id)).exercise.questions.find((question) => question.task?.kind === "chronology")!;
  assert.deepEqual((shipped.task as { correctOrder: string[] }).correctOrder, ["a", "b", "c"]);
});

const twoItems = () =>
  orderQuestion({
    items: orderQuestion().items.slice(0, 2),
    correctOrder: ["a", "b"],
    rationale: { ...orderQuestion().rationale, evidence: orderQuestion().rationale.evidence.slice(0, 2) },
  });

test("an ordering of 2 is repaired alone, and no longer fails the whole job at assembly (6.5a)", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  assert.equal(sortingShapeDefects([twoItems()])[0].code, "sorting_shape");
  assert.equal(sortingShapeDefects([twoItems()])[0].questionId, "q5");
  assert.deepEqual(sortingShapeDefects([orderQuestion(), ...choices()]), []);
  const { provider, counts, requests } = fakeProvider({
    questions: (_request, call) => JSON.stringify(call === 1 ? [...choices(), twoItems()] : [orderQuestion()]),
  });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 2);
  assert.match(requests.filter((request) => request.responseFormat?.type === "json")[1].prompt, /Tu remplaces UNIQUEMENT/u);
  assert.equal((await resultOf(id)).exercise.questions.find((question) => question.task)!.task!.items.length, 3);
});

test("an ordering of 2 that repairs can't fix is dropped, and the job ships with the gap named", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const { provider } = fakeProvider({ questions: (_request, call) => JSON.stringify(call === 1 ? [...choices(), twoItems()] : [twoItems()]) });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  const { exercise, missionGaps } = await resultOf(id);
  assert.equal(exercise.questions.length, 4);
  assert.ok(missionGaps.length > 0);
});

test("a name the document never has is repaired alone, at the cost of that repair (6.5f)", async (t) => {
  const madeUp = choice("q2", "Quel montant Lina imaginait-elle ?", ["Cent cinquante euros", "Quatre-vingts euros", "Soixante euros", "Mille euros"], "on arrivait à cent cinquante", 1);
  const { provider, counts, requests } = fakeProvider({
    questions: (_request, call) => JSON.stringify(call === 1 ? choices().map((item) => (item.id === "q2" ? madeUp : item)) : [choices()[1]]),
  });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 2);
  const repair = requests.filter((request) => request.responseFormat?.type === "json")[1].prompt;
  assert.match(repair, /Tu remplaces UNIQUEMENT/u);
  assert.match(repair, /Nom absent du document : « Lina »/u);
  assert.ok(!JSON.stringify((await resultOf(id)).exercise.questions).includes("Lina"));
});

test("the fixture's own names pass: no repair on the clean set", async (t) => {
  const { provider, counts } = fakeProvider({ questions: () => JSON.stringify(choices()) });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 1);
});

test("shapes the player refuses are found per question: sizes, unused categories, a broken key", () => {
  const eight = Array.from({ length: 8 }, (_, at) => ({ id: `i${at}`, text: `Élément ${at}` }));
  assert.match(sortingShapeDefects([orderQuestion({ items: eight, correctOrder: eight.map((entry) => entry.id) })])[0].message, /de 3 à 7/u);
  assert.match(sortingShapeDefects([orderQuestion({ correctOrder: ["a", "b", "b"] })])[0].message, /une seule fois/u);
  assert.match(sortingShapeDefects([{ ...classifyQuestion(), correctCategories: { a: "x", b: "x", c: "x" } }])[0].message, /au moins un élément/u);
  assert.match(sortingShapeDefects([{ ...classifyQuestion(), correctCategories: { a: "x", b: "z", c: "y" } }])[0].message, /catégorie existante/u);
  assert.deepEqual(sortingShapeDefects([classifyQuestion()]), []);
});

test("a repair of a sorting question that drops its proofs keeps them, with no further repair (6.5a)", async (t) => {
  const planned: Activity = { ...activity, listeningType: "chronology" };
  const faulted = (request: CompletionRequest) => {
    const ids = [...request.prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => match[1]);
    return JSON.stringify({
      solved: ids.map((id) => ({ id, answer: id === "q5" ? null : 0, quote: "x", order: id === "q5" ? ["a", "b", "c"] : null, categories: null })),
      findings: ids.includes("q5") && !request.prompt.includes("DÉJÀ RELUES") ? [{ id: "q5", code: "bad_explanation", severity: "blocking", quote: "Les répliques suivent cet ordre.", reason: "Faux." }] : [],
    });
  };
  const noProofs = orderQuestion({ rationale: { whyCorrect: "Théo compte, Inès propose, Théo achète.", perOption: [], evidence: [{ quote: "j’ai compté la collecte ce matin", turnIndex: 0 }] } });
  const { provider, counts } = fakeProvider({ review: faulted, questions: (_request, call) => JSON.stringify(call === 1 ? [...choices(), orderQuestion()] : [noProofs]) });
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 2, "one repair, none for the proofs");
  const shipped = (await resultOf(id)).exercise.questions.find((question) => question.task)!.task! as unknown as { items: { evidence: string }[] };
  assert.deepEqual(shipped.items.map((entry) => entry.evidence), ["j’ai compté la collecte ce matin", "Un bon pour un restaurant", "je m’en occupe demain matin"]);
});

test("carried proofs: only for an item with the same words, and what the repair wrote stands", () => {
  const before = [orderQuestion()];
  const changedWords = orderQuestion({ items: [{ id: "a", text: "Autre chose." }, orderQuestion().items[1], orderQuestion().items[2]], rationale: { whyCorrect: "x", perOption: [], evidence: [{ itemId: "b", quote: "neuve", turnIndex: 3 }] } });
  const carried = JSON.parse(carrySortingEvidence(JSON.stringify([changedWords]), before))[0];
  const proofs = carried.rationale.evidence as { itemId: string; quote: string }[];
  assert.equal(proofs.find((entry) => entry.itemId === "a"), undefined, "new words need their own proof");
  assert.deepEqual(proofs.filter((entry) => entry.itemId === "b").map((entry) => entry.quote), ["neuve"], "what the repair wrote stands alone");
  assert.equal(proofs.find((entry) => entry.itemId === "c")!.quote, "je m’en occupe demain matin");
  // A choice, a reply that can't be read, or no earlier try: left alone.
  assert.equal(carrySortingEvidence("pas du json", before), "pas du json");
  assert.deepEqual(JSON.parse(carrySortingEvidence(JSON.stringify([choices()[0]]), before)), [choices()[0]]);
  assert.equal(carrySortingEvidence(JSON.stringify([changedWords]), null), JSON.stringify([changedWords]));
});

test("the repair prompt repeats the sorting format only when a sorting question is rejected", () => {
  const document = { kind: "listening" as const, title: "t", speakers: [{ id: "s", name: "S" }], turns: [{ speakerId: "s", text: "Bonjour." }] };
  const spec = { min: 4, max: 8, allowedKinds: ["choice", "order", "classify"] as const };
  const sorting = questionRepairPrompt({ document, level: "B1", spec, rejected: [{ item: orderQuestion(), defects: [] }], keptStems: [] });
  assert.match(sorting, /Garde une entrée d’evidence par élément/u);
  assert.match(sorting, /3 à 7 éléments/u);
  assert.doesNotMatch(questionRepairPrompt({ document, level: "B1", spec, rejected: [{ item: choices()[0], defects: [] }], keptStems: [] }), /Garde une entrée d’evidence/u);
});

test("{\"v\":\"q4\"} in place of an id costs no repair, in listening and in reading", async (t) => {
  const slipped = choices().map((item) => {
    if (item.id !== "q4") return item;
    const { id: _id, ...rest } = item;
    return { ...rest, v: "q4" };
  });
  const { provider, counts } = fakeProvider({ questions: () => JSON.stringify(slipped) });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 1);
  assert.deepEqual((await resultOf(id)).exercise.questions.map((question) => question.id).sort(), ["q1", "q2", "q3", "q4"]);
  const read = JSON.parse(tidyReply(JSON.stringify([{ v: "q4", kind: "choice" }, { v: "q5", id: "q9", kind: "choice" }]), "texte"));
  assert.equal(read[0].id, "q4");
  assert.equal(read[0].v, 1);
  assert.equal(read[0].versionFrom, "q4");
  assert.equal(read[1].id, "q9", "a real id stays");
});

test("the day's words: a missing one is a remark, at no call and no repair", async (t) => {
  const planned: Activity = { ...activity, brief: { version: "brief-v1", dayRole: "input", theme: "t", targets: { words: ["la collecte", "compter", "une piste cyclable"] }, operation: "recognise", sourceActivityIds: [], successEvidence: "x", threadId: "t", mission: { task: "x" } } as unknown as Activity["brief"] };
  const { provider, requests } = fakeProvider();
  const id = await runJob(t, recipeWith(provider), input({ activity: planned }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(requests.length, 4);
  const remark = (await resultOf(id)).remarks.find((entry) => entry.code === "day_word_missing");
  assert.match(remark!.message, /une piste cyclable/u);
  assert.doesNotMatch(remark!.message, /collecte|compter/u);
});

test("a plan with the wrong listening type is set right by code: no repair that could undo another fix", async (t) => {
  const asked: Activity = { ...activity, listeningType: "inference" };
  const { provider, counts } = fakeProvider();
  const id = await runJob(t, recipeWith({ ...provider, complete: (request) => provider.complete({ ...request, prompt: request.prompt.replace(/TYPE CHOISI : \w+/u, "TYPE CHOISI : details") }) }), input({ activity: asked }));
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.listening_plan, 1);
  assert.equal((await resultOf(id)).exercise.listeningType, "inference");
});

test("a question with no id or a numeric id costs no repair: code names it", async (t) => {
  const named = choices().map((item, at) => {
    if (at !== 1) return item;
    const { id: _id, ...rest } = item;
    return rest;
  });
  const { provider, counts } = fakeProvider({ questions: () => JSON.stringify(named) });
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal(await statusOf(id), "completed");
  assert.equal(counts.questions, 1);
  assert.deepEqual((await resultOf(id)).exercise.questions.map((question) => question.id).sort(), ["q1", "q2", "q3", "q4"]);
  const read = JSON.parse(tidyReply(JSON.stringify([{ v: 1, kind: "choice" }, { v: 1, id: "q1", kind: "choice" }, { v: 1, id: 3, kind: "choice" }]), "texte"));
  assert.deepEqual(read.map((item: { id: string }) => item.id), ["q2", "q1", "3"], "the first free name, and a real id stays");
});
