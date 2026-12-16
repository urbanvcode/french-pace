// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { engineFor } from "../src/lib/generation/flags";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob, RunnerInterrupt } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  buildListeningDocument,
  checkListeningDocument,
  checkListeningPlan,
  peopleSpeakingLive,
  applyDocumentEdits,
  documentEditsReplySchema,
  documentReplySchema,
  listeningDocumentRecipeFor,
  listeningSourcePart,
  needsFactualSource,
  planReplySchema,
  type ListeningDocument,
  type ListeningDocumentResult,
  type ListeningInput,
  type ListeningPlan,
  type SourceLoader,
} from "../src/lib/generation/recipes/listening";
import {
  listeningDocumentPrompt,
  listeningDocumentRepairPrompt,
  listeningPlanPrompt,
  type ListeningPromptContext,
} from "../src/lib/generation/recipes/listening-prompts";
import { documentText, questionsPrompt } from "../src/lib/quiz/question-prompt";
import {
  listeningExerciseSchema,
  spokenDialogueGuidance,
  spokenMonologueGuidance,
  type ListeningExercise,
} from "../src/lib/schedule/listening-content";
import { validateNewListeningExercise } from "../src/lib/schedule/listening-quality";
import type { Activity } from "../src/lib/schedule/planner";

// Chunk 6.2: the listening document. Fake provider only; the live eval is a separate command.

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

const spokenTurns = () => [
  { beat: 0, speakerId: "theo", text: "Bon, j’ai compté la collecte ce matin, on a quatre-vingts euros.", intent: "narrate", emotion: "concerned", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 0, speakerId: "ines", text: "Ah bon, seulement ? Je pensais qu’on arrivait à cent cinquante.", intent: "reflect", emotion: "surprised", emotionReason: "Le montant est plus bas que prévu.", channel: null, pauseAfterMs: 300, audioCues: [] },
  { beat: 1, speakerId: "theo", text: "En fait, le service compta n’a pas encore donné sa part, tu vois.", intent: "reassure", emotion: "calm", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "ines", text: "Du coup, oublions le vélo. Un bon pour un restaurant, ça lui plairait, non ?", intent: "propose", emotion: "curious", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "theo", text: "Ouais, c’est une bonne idée, je m’en occupe demain matin.", intent: "decide", emotion: "relieved", emotionReason: "Le problème de budget est réglé.", channel: null, pauseAfterMs: null, audioCues: [] },
];
const goodDocument = () => JSON.stringify({ turns: spokenTurns() });

function fakeProvider(reply: (request: CompletionRequest, call: number) => string) {
  const requests: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      requests.push(request);
      return {
        text: reply(request, requests.length),
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  return { provider, requests };
}

/** Answers by what is being asked, so a test only states what differs. */
const byStage = (replies: { plan?: () => string; document?: () => string; edits?: () => string } = {}) => (request: CompletionRequest) => {
  const format = request.responseFormat;
  const name = format?.type === "json-schema" ? format.name : "";
  if (name === "listening_plan") return replies.plan?.() ?? JSON.stringify(plan);
  if (name === "listening_document") return replies.document?.() ?? goodDocument();
  if (name === "listening_document_edits") return replies.edits?.() ?? JSON.stringify({ edits: [] });
  return JSON.stringify({ id: "s1", secondId: null });
};

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: ListeningInput) {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  return id;
}

const recipeWith = (provider: GenerationProvider, loadSource?: SourceLoader): GenerationRecipe => ({
  ...listeningDocumentRecipeFor(loadSource),
  name: `listening-test-${Math.random().toString(36).slice(2)}`,
  provider,
});

const input = (overrides: Partial<ListeningInput> = {}): ListeningInput => ({
  activity,
  requestId: "r1",
  availableScenes: ["office", "cafe"],
  preferredScenes: ["office"],
  ...overrides,
});

const resultOf = async (id: string) => (await readGenerationResult(id))!.value as ListeningDocumentResult;
const partRows = (jobId: string) => db.generationPart.findMany({ where: { jobId }, orderBy: { createdAt: "asc" } });
const keysOf = async (jobId: string) => (await partRows(jobId)).map((row) => row.key);
const schemaName = (request: CompletionRequest) =>
  request.responseFormat?.type === "json-schema" ? request.responseFormat.name : "";

const context = (overrides: Partial<ListeningPromptContext> = {}): ListeningPromptContext => ({
  activity,
  requestId: "r1",
  recent: [],
  storyVersions: [],
  threadContext: "",
  sameDay: [],
  availableScenes: ["office"],
  preferredScenes: ["office"],
  source: null,
  ...overrides,
});

const fullExercise = (document: object, turnCount: number): ListeningExercise =>
  listeningExerciseSchema.parse({
    ...document,
    questions: Array.from({ length: 4 }, (_, index) => ({
      id: `q${index + 1}`,
      question: `Question ${index + 1} ?`,
      options: ["Réponse A", "Réponse B", "Réponse C", "Réponse D"],
      correctIndex: 0,
      explanation: "Le document le dit clairement à ce moment.",
      practiceFormat: "choice",
      responseType: "choice",
      evidence: "quatre-vingts euros",
      evidenceTurnIndex: Math.min(index, turnCount - 1),
    })),
  });

test("the flag stays on legacy and nothing in the app can start the recipe", () => {
  assert.equal(engineFor("listening", {}), "legacy");
  assert.deepEqual(Object.keys(apiRecipes({})), []);
});

test("both replies go through strict schemas that Codex accepts", () => {
  assert.ok(isStrictSchema(planReplySchema));
  assert.ok(isStrictSchema(documentReplySchema));
  assert.ok(isStrictSchema(documentEditsReplySchema));
});

test("the plan prompt asks for cast and plan only; the document prompt has the kept rules", () => {
  const planned = listeningPlanPrompt(context());
  assert.match(planned, /sans aucune réplique/u);
  assert.match(planned, /N’invente aucun identifiant de voix/u);
  assert.match(planned, /listeningPerspective/u);
  assert.match(planned, /catalogue de décors enregistrés/u);
  assert.doesNotMatch(planned, /correctIndex|QCM/u);
  const written = listeningDocumentPrompt(context(), plan);
  assert.ok(written.includes(spokenDialogueGuidance));
  assert.ok(written.includes(plan.plan.situation));
  assert.match(written, /"beat":0,"purpose":"Théo annonce/u);
  assert.match(written, /au moins quatre marques de l’oral/u);
  assert.match(written, /garde la langue d’une annonce/u);
  assert.match(written, /assez de faits distincts pour quatre à huit questions/u);
  assert.match(written, /Ne rédige aucune question/u);
  assert.doesNotMatch(written, /correctIndex|evidenceTurnIndex/u);
  const news: Activity = { ...activity, listeningPresentation: "news" };
  const sourced = { source: { text: "Un fait de la source." } };
  const written2 = listeningDocumentPrompt(context({ activity: news, ...sourced }), plan);
  assert.ok(written2.includes(spokenMonologueGuidance));
  assert.ok(!written2.includes(spokenDialogueGuidance));
  assert.match(written2, /SOURCES FOURNIES/u);
  assert.match(written2, /Un fait de la source/u);
  assert.match(listeningPlanPrompt(context({ activity: news, ...sourced })), /VOIX PRINCIPALE OBLIGATOIRE : news/u);
});

test("a clean run is two calls and a document the player can read once it has questions", async (t) => {
  const { provider, requests } = fakeProvider(byStage());
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_document"]);
  assert.deepEqual(requests.map((request) => request.stage), ["plan", "document"]);
  const result = await resultOf(id);
  const { document } = result;
  assert.equal(document.kind, "listening");
  assert.deepEqual(document.dialoguePlan!.beats.map((beat) => beat.turnIndexes), [[0, 1], [2, 3, 4]]);
  assert.equal(document.turns[1].pauseAfterMs, 300);
  assert.equal(document.turns[0].emotionReason, undefined);
  assert.ok(!("checks" in document));
  assert.equal(result.activity.id, activity.id);
  // Every document rule of the old validator passes on the same object once questions join it.
  const exercise = fullExercise(document, document.turns.length);
  validateNewListeningExercise(exercise, activity, []);
});

test("the document part's output is what the questions stage reads (the 6.3 seam)", async (t) => {
  const { provider } = fakeProvider(byStage());
  const id = await runJob(t, recipeWith(provider), input());
  const { document } = await resultOf(id);
  assert.ok(documentText(document).includes("quatre-vingts euros"));
  const prompt = questionsPrompt({ document, level: "B1" });
  assert.match(prompt, /\[0\] Théo : Bon, j’ai compté/u);
});

test("a plan rule costs one short plan repair and the document is written once, from the repaired plan", async (t) => {
  let plans = 0;
  const { provider, requests } = fakeProvider(
    byStage({
      plan: () => JSON.stringify(++plans === 1 ? { ...plan, speakers: plan.speakers.map((speaker) => ({ ...speaker, name: "Inès" })) } : plan),
    }),
  );
  const id = await runJob(t, recipeWith(provider), input({ activity: { ...activity, listeningType: "details" } }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_plan", "listening_document"]);
  assert.match(requests[1].prompt, /RÉPARATION CIBLÉE D’UN PLAN/u);
  assert.match(requests[1].prompt, /speaker_mismatch/u);
  assert.equal(requests[1].reasoning, "low");
  assert.ok((await keysOf(id)).includes("plan~r1"));
  assert.ok(!requests[2].prompt.includes('"checks"'));
});

test("a spoken-style defect sends back only the changed lines, in the old rule's words, with the guidance", async (t) => {
  const flat = spokenTurns().map((turn) => ({ ...turn, text: turn.text.replace(/\b(Bon|En fait|Du coup|Ouais|tu vois),? ?/giu, "") }));
  const { provider, requests } = fakeProvider(
    byStage({
      document: () => JSON.stringify({ turns: flat }),
      edits: () =>
        JSON.stringify({
          edits: [0, 2, 4].map((index) => ({ action: "replace", index, turn: spokenTurns()[index] })),
        }),
    }),
  );
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_document", "listening_document_edits"]);
  assert.match(requests[2].prompt, /RÉPARATION CIBLÉE D’UN DOCUMENT/u);
  assert.match(requests[2].prompt, /spoken_dialogue/u);
  assert.match(requests[2].prompt, /marque\(s\) de l’oral/u);
  assert.ok(requests[2].prompt.includes(spokenDialogueGuidance));
  assert.ok(requests[2].prompt.length < requests[1].prompt.length, "a repair must be shorter than the first prompt");
  const { document } = await resultOf(id);
  assert.equal(document.turns[0].text, spokenTurns()[0].text);
  assert.equal(document.turns[1].text, flat[1].text);
  assert.deepEqual(document.dialoguePlan!.beats.map((beat) => beat.turnIndexes), [[0, 1], [2, 3, 4]]);
});

test("edits touch only what they name, and a cue follows the line that caused it", () => {
  const cue = { before: "Je pensais", tag: "softly", reason: "Une raison valable.", triggerTurn: 2 };
  const gone = { ...cue, triggerTurn: 0 };
  const turns = spokenTurns().map((turn, index) => (index === 4 ? { ...turn, audioCues: [cue, gone] } : turn)) as Parameters<typeof applyDocumentEdits>[0];
  const fresh = { ...turns[1], text: "Une nouvelle réplique." };
  const edited = applyDocumentEdits(turns, [
    { action: "delete", index: 0 },
    { action: "replace", index: 3, turn: fresh },
    { action: "insert_after", index: 1, turn: fresh },
    { action: "replace", index: 99, turn: fresh },
    { action: "delete", index: -1 },
  ]);
  assert.deepEqual(edited.map((turn) => turn.text), [turns[1].text, fresh.text, turns[2].text, fresh.text, turns[4].text]);
  assert.deepEqual(edited[4].audioCues, [{ ...cue, triggerTurn: 2 }]);
  assert.equal(applyDocumentEdits(turns, [{ action: "insert_after", index: -1, turn: fresh }])[0].text, fresh.text);
});

test("a document that stays broken fails after low and high, with nothing to read", async (t) => {
  const bad = JSON.stringify({ turns: spokenTurns().map((turn) => ({ ...turn, speakerId: "personne" })) });
  const { provider, requests } = fakeProvider(byStage({ document: () => bad }));
  const id = await runJob(t, recipeWith(provider), input());
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  assert.equal(job.status, "failed");
  assert.deepEqual(requests.map((request) => request.reasoning), [undefined, undefined, "low", "high"]);
  assert.deepEqual(requests.slice(2).map(schemaName), ["listening_document_edits", "listening_document_edits"]);
  assert.equal(await readGenerationResult(id), null);
});

test("listeningSimilarity still blocks a document too close to a recent version", async (t) => {
  const recent = [{ ...plan, turns: spokenTurns().map(({ speakerId, text }) => ({ speakerId, text })), questions: [] }] as unknown as ListeningExercise[];
  const { provider, requests } = fakeProvider(byStage());
  const id = await runJob(t, recipeWith(provider), input({ recent }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "failed");
  assert.match(requests[2].prompt, /repeated_document/u);
  assert.match(requests[2].prompt, /trop de formulations/u);
});

test("recent versions are compact in the plan prompt, and the variant is passed on", () => {
  const recent = [{ format: "listening", ...plan, turns: spokenTurns().map(({ speakerId, text }) => ({ speakerId, text })), questions: [] }] as unknown as ListeningExercise[];
  const prompt = listeningPlanPrompt(context({ recent, requestId: "variante-42" }));
  assert.match(prompt, /variante-42/u);
  assert.match(prompt, /PRATIQUES RÉCENTES À NE PAS RÉPÉTER/u);
  assert.match(prompt, /"opening"/u);
});

test("a story continues with the same people: the plan is checked before any line is written", async (t) => {
  const earlier = [{ title: "Avant", speakers: [{ id: "sara", name: "Sara", gender: "female" }], turns: [{ speakerId: "sara", text: "Bonjour à tous." }], questions: [] }] as unknown as ListeningExercise[];
  const withSara: ListeningPlan = {
    ...plan,
    speakers: [{ ...plan.speakers[0], id: "sara", name: "Sara" }, plan.speakers[1]],
    plan: {
      ...plan.plan,
      speakerGoals: [{ ...plan.plan.speakerGoals[0], speakerId: "sara" }, plan.plan.speakerGoals[1]],
    },
  };
  let plans = 0;
  const turns = spokenTurns().map((turn) => ({ ...turn, speakerId: turn.speakerId === "ines" ? "sara" : turn.speakerId }));
  const { provider, requests } = fakeProvider(
    byStage({
      plan: () => JSON.stringify(++plans === 1 ? plan : withSara),
      document: () => JSON.stringify({ turns }),
    }),
  );
  const id = await runJob(t, recipeWith(provider), input({ storyVersions: earlier }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.match(requests[0].prompt, /SUITE DE L’HISTOIRE \(épisode 2\)/u);
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_plan", "listening_document"]);
  assert.match(requests[1].prompt, /story_continuity/u);
  assert.match(requests[1].prompt, /PERSONNAGES DE L’HISTOIRE/u);
  const { document } = await resultOf(id);
  assert.equal(document.speakers[0].id, "sara");
});

test("two people on a recording are refused at the plan", () => {
  const recorded: ListeningPlan = { ...plan, speakers: plan.speakers.map((speaker) => ({ ...speaker, channel: "voicemail" })) };
  const codes = checkListeningPlan(recorded, activity, []).map((defect) => defect.code);
  assert.deepEqual(codes, ["conversation_channels"]);
  assert.deepEqual(checkListeningPlan(plan, activity, []), []);
});

test("other plan rules: requested type, custom mission, goals, voices, a dialogue mission", () => {
  const codes = (value: ListeningPlan, on: Activity = activity) => checkListeningPlan(value, on, []).map((defect) => defect.code);
  assert.deepEqual(codes(plan, { ...activity, customTopic: "un cadeau" }), ["mission_missing"]);
  assert.deepEqual(codes(plan, { ...activity, listeningType: "inference" }), ["listening_type"]);
  assert.deepEqual(codes({ ...plan, plan: { ...plan.plan, speakerGoals: plan.plan.speakerGoals.slice(0, 1) } }), ["plan_incomplete"]);
  const third = { ...plan.speakers[0], id: "zoe", name: "Zoé" };
  assert.ok(codes({ ...plan, speakers: [...plan.speakers, third] }, { ...activity, listeningPresentation: "news" }).includes("speaker_mismatch"));
  const alone = { ...plan, speakers: plan.speakers.slice(0, 1), plan: { ...plan.plan, speakerGoals: plan.plan.speakerGoals.slice(0, 1) } };
  assert.deepEqual(codes(alone, { ...activity, objective: "Comprendre un document et repérer la décision prise." }), []);
  assert.deepEqual(codes(alone), ["voices_mission"], "6.5b: this activity's objective says « une discussion »");
  assert.deepEqual(codes(alone, { ...activity, objective: "Comprendre une conversation." }), ["speaker_mismatch"]);
});

test("a main-speaker rule on a news document comes from the old check", async (t) => {
  const source = { source: { title: "S", url: "https://example.org/s", publishedAt: null }, sources: [{ title: "S", url: "https://example.org/s", publishedAt: null }], text: "Fait." };
  const { provider, requests } = fakeProvider(byStage());
  const id = await runJob(t, recipeWith(provider, async () => source), input({ activity: { ...activity, listeningPresentation: "news" } }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "failed");
  assert.match(requests[2].prompt, /trois quarts des paroles/u);
});

const oneVoiceTurns = () => [
  { beat: 0, speakerId: "ines", text: "Bonjour. Hier soir, la ville a voté la réouverture de la piscine du centre après deux ans de travaux. Les habitants attendaient cette décision depuis longtemps.", intent: "narrate", emotion: "neutral" },
  { beat: 1, speakerId: "ines", text: "La mairie annonce une ouverture au printemps, mais elle précise que la date reste à confirmer selon la fin du chantier. Ce point reste donc incertain pour le moment.", intent: "narrate", emotion: "calm" },
];
const onePlan: ListeningPlan = {
  ...plan,
  speakers: plan.speakers.slice(0, 1),
  plan: { ...plan.plan, speakerGoals: plan.plan.speakerGoals.slice(0, 1) },
};

test("news: the source comes first, its call is made through the part and its list reaches the document", async (t) => {
  const source = { source: { title: "S", url: "https://example.org/s", publishedAt: "2026-11-01" }, sources: [{ title: "S", url: "https://example.org/s", publishedAt: "2026-11-01" }], text: "La piscine rouvre." };
  const seen: Activity[] = [];
  const load: SourceLoader = async (on, generate) => {
    seen.push(on);
    await generate("Choisis une source");
    return source;
  };
  const { provider, requests } = fakeProvider(byStage({ plan: () => JSON.stringify(onePlan), document: () => JSON.stringify({ turns: oneVoiceTurns() }) }));
  const news: Activity = { ...activity, listeningPresentation: "news", brief: { theme: "La ville" } as Activity["brief"] };
  const id = await runJob(t, recipeWith(provider, load), input({ activity: news }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.equal(seen.length, 1);
  assert.deepEqual(requests.map(schemaName), ["", "listening_plan", "listening_document"]);
  assert.match(requests[1].prompt, /La piscine rouvre/u);
  assert.match(requests[2].prompt, /La piscine rouvre/u);
  const { document } = await resultOf(id);
  assert.deepEqual(document.sources, source.sources);
  assert.equal(document.speakers.length, 1);
});

test("who needs a real source is the same as on the old path", () => {
  const brief = { theme: "t" } as Activity["brief"];
  const on = (overrides: Partial<Activity>) => needsFactualSource({ ...activity, ...overrides });
  assert.equal(on({ listeningPresentation: "dialogue" }), false);
  assert.equal(on({ listeningPresentation: undefined }), false);
  assert.equal(on({ listeningPresentation: "argument" }), true);
  assert.equal(on({ listeningPresentation: "argument", brief }), false);
  assert.equal(on({ listeningPresentation: "explainer", brief }), false);
  assert.equal(on({ listeningPresentation: "news", brief }), true);
});

test("a planned news with no source becomes a dialogue; a custom one fails with its message", async (t) => {
  const none: SourceLoader = async () => {
    throw new Error("Aucune source réelle accessible pour cet exposé.");
  };
  const brief = { theme: "La ville", mission: { topic: "La piscine" } } as Activity["brief"];
  const planned: Activity = { ...activity, listeningPresentation: "news", listeningReferenceDate: "2026-11-01", brief, guidance: "Document : un bulletin. Écoutez bien." };
  const first = fakeProvider(byStage());
  const plannedId = await runJob(t, recipeWith(first.provider, none), input({ activity: planned }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id: plannedId } })).status, "completed");
  const result = await resultOf(plannedId);
  assert.equal(result.activity.listeningPresentation, "dialogue");
  assert.equal(result.activity.listeningReferenceDate, undefined);
  assert.match(result.activity.guidance!, /conversation entre deux ou trois personnes au sujet de « La piscine »/u);
  assert.ok(first.requests[1].prompt.includes(spokenDialogueGuidance));

  const second = fakeProvider(byStage());
  const customId = await runJob(t, recipeWith(second.provider, none), input({ activity: { ...activity, listeningPresentation: "argument", customTopic: "le télétravail" } }));
  const job = await db.generationJob.findUniqueOrThrow({ where: { id: customId } });
  assert.equal(job.status, "failed");
  assert.match(job.telemetryJson, /Aucune source réelle/u);
  assert.equal(second.requests.length, 0);
});

test("a stop during the source lookup is passed on, never read as a missing source", async () => {
  const interrupted = new RunnerInterrupt("stopped");
  const part = listeningSourcePart(async () => {
    throw interrupted;
  });
  const brief = { theme: "t" } as Activity["brief"];
  await assert.rejects(
    part.run({
      input: {},
      deps: {},
      jobInput: input({ activity: { ...activity, listeningPresentation: "news", brief } }),
      signal: new AbortController().signal,
      repair: null,
      complete: async () => {
        throw new Error("no call expected");
      },
    }),
    (error) => error === interrupted,
  );
});

const sentenceTwice = "Selon la mairie, les travaux de la piscine municipale coûteront très cher aux habitants.";
const repeatedTurns = (first: string) => {
  const [one, two] = oneVoiceTurns();
  return [
    { ...one, text: first },
    { ...two, text: "Entre-temps, le club de natation cherche un autre bassin pour ses entraînements du soir." },
    { ...two, text: sentenceTwice, emotion: "calm" },
  ];
};
const explainerSource = { source: { title: "S", url: "https://example.org/s", publishedAt: null }, sources: [], text: "Fait." };

test("too many figures get one repair and then ship; a repeat alone goes with it but isn't a reason", async (t) => {
  const turns = repeatedTurns(`${sentenceTwice} Cinq millions en 2026, huit millions en 2027, 12 % de plus, 40 % de moins.`);
  const { provider, requests } = fakeProvider(
    byStage({ plan: () => JSON.stringify(onePlan), document: () => JSON.stringify({ turns }) }),
  );
  const id = await runJob(t, recipeWith(provider, async () => explainerSource), input({ activity: { ...activity, listeningPresentation: "explainer" } }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_document", "listening_document_edits"]);
  assert.match(requests[2].prompt, /too_many_figures/u);
  assert.doesNotMatch(requests[2].prompt, /repeated_point/u);
  assert.ok(requests[2].prompt.includes(spokenMonologueGuidance));
});

test("a repeated point starts no repair and is listed with the result as a remark", async (t) => {
  const turns = repeatedTurns(sentenceTwice);
  const { provider, requests } = fakeProvider(
    byStage({ plan: () => JSON.stringify(onePlan), document: () => JSON.stringify({ turns }) }),
  );
  const id = await runJob(t, recipeWith(provider, async () => explainerSource), input({ activity: { ...activity, listeningPresentation: "explainer" } }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_document"]);
  const { remarks, document } = await resultOf(id);
  // The short fixture and its objective also bring 6.5b's two remarks, at no cost in calls.
  const repeated = remarks.filter((remark) => !["listening_length", "voices_unclear"].includes(remark.code));
  assert.deepEqual(repeated.map((remark) => remark.code), ["repeated_point"]);
  assert.ok(repeated[0].message.includes(sentenceTwice));
  assert.ok(!("remarks" in document));
});

test("a one-voice document that talks about itself gets one repair; a conversation may name a text", async () => {
  const turn = (text: string) => ({ speakerId: "ines", text, intent: "narrate", emotion: "calm" });
  const facts = "La piscine a rouvert lundi après deux ans de travaux et les clubs retrouvent leurs créneaux du soir dès cette semaine.";
  const document = (text: string) =>
    ({ kind: "listening", speakers: onePlan.speakers, dialoguePlan: { ...onePlan.plan, beats: [{ purpose: "Les faits du jour", turnIndexes: [0, 1] }] }, scene: onePlan.scene, turns: [turn(facts), turn(text)] }) as unknown as ListeningDocument;
  const news: Activity = { ...activity, listeningPresentation: "news" };
  const codes = async (text: string, on: Activity) => (await checkListeningDocument(document(text), on, [])).filter((defect) => defect.code !== "listening_length").map((defect) => `${defect.code}:${defect.severity}`);
  assert.deepEqual(await codes("Pour résumer, la date reste à confirmer selon la mairie.", news), ["talks_about_itself:soft"]);
  assert.deepEqual(await codes("Pour l’instant, le document ne donne pas la date de l’audience.", news), ["talks_about_itself:soft"]);
  assert.deepEqual(await codes("Le bassin extérieur reste fermé jusqu’au printemps selon la mairie.", news), []);
  assert.ok(!(await codes("Le document est dans le tiroir, en fait, je te le donne.", activity)).includes("talks_about_itself:soft"));
});

test("through a job: talks_about_itself costs one line repair, the fix ships, and an unfixed one still ships", async (t) => {
  const source = { source: { title: "S", url: "https://example.org/s", publishedAt: null }, sources: [], text: "La piscine rouvre." };
  const meta = oneVoiceTurns().map((turn, index) => (index === 1 ? { ...turn, text: "Pour résumer, la mairie annonce une ouverture au printemps, mais la date reste à confirmer selon la fin du chantier." } : turn));
  const fixedLine = { ...oneVoiceTurns()[1], emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] };
  const news: Activity = { ...activity, listeningPresentation: "news" };
  const fixed = fakeProvider(
    byStage({
      plan: () => JSON.stringify(onePlan),
      document: () => JSON.stringify({ turns: meta }),
      edits: () => JSON.stringify({ edits: [{ action: "replace", index: 1, turn: fixedLine }] }),
    }),
  );
  const fixedId = await runJob(t, recipeWith(fixed.provider, async () => source), input({ activity: news }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id: fixedId } })).status, "completed");
  assert.deepEqual(fixed.requests.map(schemaName), ["listening_plan", "listening_document", "listening_document_edits"]);
  assert.match(fixed.requests[2].prompt, /talks_about_itself/u);
  assert.match(fixed.requests[2].prompt, /« Pour résumer »/u);
  assert.equal((await resultOf(fixedId)).document.turns[1].text, oneVoiceTurns()[1].text);

  const unfixed = fakeProvider(byStage({ plan: () => JSON.stringify(onePlan), document: () => JSON.stringify({ turns: meta }) }));
  const unfixedId = await runJob(t, recipeWith(unfixed.provider, async () => source), input({ activity: news }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id: unfixedId } })).status, "completed");
  assert.equal(unfixed.requests.length, 3, "a soft defect gets one repair, never a second");
  assert.match((await resultOf(unfixedId)).document.turns[1].text, /^Pour résumer/u);
});

test("through a job: the 3,500-character rule is in the first prompt only as guidance, so a longer document still ships", async (t) => {
  const long = spokenTurns().map((turn) => ({ ...turn, text: `${turn.text} ${"On en a parlé longuement ce matin avec toute l’équipe du deuxième. ".repeat(10)}`.trim() }));
  const spoken = long.reduce((total, turn) => total + turn.text.length, 0);
  assert.ok(spoken > 3500, `the fixture must pass the limit (${spoken})`);
  const { provider, requests } = fakeProvider(byStage({ document: () => JSON.stringify({ turns: long }) }));
  const id = await runJob(t, recipeWith(provider), input());
  assert.match(requests[1].prompt, /Au niveau B1, ne dépasse pas environ 2120 caractères/u);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.equal((await resultOf(id)).document.turns.length, 5);
});

test("the spoken-style check reads only people speaking live", async () => {
  const flatLine = (speakerId: string, text: string) => ({ speakerId, text, intent: "narrate", emotion: "calm" });
  const voice = { id: "voix", name: "Voix", gender: "female", channel: "loudspeaker" };
  const lea = { id: "lea", name: "Léa", gender: "female", channel: "direct" };
  const tom = { id: "tom", name: "Tom", gender: "male", channel: "direct" };
  const announcement = "Le train pour Lyon partira du quai six au lieu du quai trois, à dix heures vingt, comme prévu ce matin.";
  const document = (speakers: object[], turns: object[]) =>
    ({
      kind: "listening",
      speakers,
      turns,
      scene: plan.scene,
      dialoguePlan: {
        ...plan.plan,
        speakerGoals: (speakers as { id: string }[]).map((speaker) => ({ ...plan.plan.speakerGoals[0], speakerId: speaker.id })),
        beats: [{ purpose: "Les faits du jour", turnIndexes: turns.map((_, index) => index) }],
      },
    }) as unknown as ListeningDocument;
  const codes = async (value: ListeningDocument) => (await checkListeningDocument(value, activity, [])).filter((defect) => defect.code !== "listening_length").map((defect) => defect.code);

  // A broadcast voice and one traveller: no marker needed, none wanted on the loudspeaker.
  const oneLive = document([voice, lea], [flatLine("voix", announcement), flatLine("lea", "Quai six, je vais suivre les panneaux tout de suite alors.")]);
  assert.deepEqual(await codes(oneLive), []);
  assert.deepEqual(peopleSpeakingLive(oneLive).speakers.map((speaker) => speaker.id), ["lea"]);

  // Two people reacting live are still held to it, and their words are what counts.
  const flat = [flatLine("lea", "Le quai a changé pour le train de Lyon, je viens de regarder."), flatLine("tom", "Je préfère partir maintenant, nous avons encore le temps.")];
  assert.deepEqual(await codes(document([voice, lea, tom], [flatLine("voix", announcement), ...flat])), ["spoken_dialogue"]);
  const onTheSpeaker = flatLine("voix", `Bon, en fait, du coup, ${announcement}`);
  assert.deepEqual(await codes(document([voice, lea, tom], [onTheSpeaker, ...flat])), ["spoken_dialogue"], "markers on the loudspeaker don't count");
  const spoken = [flatLine("lea", "Bon, le quai a changé pour le train de Lyon, tu vois."), flatLine("tom", "Ah, du coup on y va maintenant, nous avons encore le temps.")];
  assert.deepEqual(await codes(document([voice, lea, tom], [flatLine("voix", announcement), ...spoken])), []);

  // A line sent over the loudspeaker by a direct speaker is left out too.
  const switched = peopleSpeakingLive(document([lea, tom], [{ ...flat[0], channel: "loudspeaker" }, flat[1]]));
  assert.deepEqual(switched.turns.map((turn) => turn.speakerId), ["tom"]);
  assert.deepEqual(switched.speakers.map((speaker) => speaker.id), ["tom"]);
});

test("building the document: a misplaced cue goes, a beat off the plan stays with the turn before it", () => {
  const turns = spokenTurns();
  const reply = turns.map((turn, index) =>
    index === 1
      ? { ...turn, audioCues: [
          { before: "Je pensais", tag: "surprised", reason: "Le montant est bas.", triggerTurn: 0 },
          { before: "pas dans le texte", tag: "surprised", reason: "Le montant est bas.", triggerTurn: 0 },
          { before: "Je pensais", tag: "BAD TAG!", reason: "Le montant est bas.", triggerTurn: 0 },
          { before: "Je pensais", tag: "softly", reason: "Le montant est bas.", triggerTurn: 5 },
        ] }
      : index === 2
        ? { ...turn, beat: 99 }
        : turn,
  ) as Parameters<typeof buildListeningDocument>[1];
  const { document, cuesRemoved, unusedBeats } = buildListeningDocument(plan, reply, undefined);
  assert.equal(cuesRemoved, 3);
  assert.deepEqual(document.turns[1].audioCues?.map((cue) => cue.tag), ["surprised"]);
  assert.deepEqual(document.dialoguePlan!.beats.map((beat) => beat.turnIndexes), [[0, 1, 2], [3, 4]]);
  assert.deepEqual(unusedBeats, []);
  const fromOne = turns.map((turn) => ({ ...turn, beat: turn.beat + 1 })) as Parameters<typeof buildListeningDocument>[1];
  assert.deepEqual(buildListeningDocument(plan, fromOne, undefined).document.dialoguePlan!.beats.map((beat) => beat.turnIndexes), [[0, 1], [2, 3, 4]]);
  const allFirst = turns.map((turn) => ({ ...turn, beat: 0 })) as Parameters<typeof buildListeningDocument>[1];
  const noSecond = buildListeningDocument(plan, allFirst, undefined);
  assert.deepEqual(noSecond.unusedBeats, ["Ils décident ensemble du cadeau"]);
  assert.equal(noSecond.document.dialoguePlan!.beats.length, 1);
});

test("a beat with no line and a removed cue start no repair and are listed with the result", async (t) => {
  const turns = spokenTurns().map((turn) => ({
    ...turn,
    beat: 0,
    audioCues: [{ before: "absent du texte", tag: "softly", reason: "Une raison valable.", triggerTurn: 0 }],
  }));
  const { provider, requests } = fakeProvider(byStage({ document: () => JSON.stringify({ turns }) }));
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.equal(requests.length, 2);
  const { adjustments, document } = await resultOf(id);
  assert.equal(adjustments.length, 2);
  assert.match(adjustments[0], /Ils décident ensemble du cadeau/u);
  assert.match(adjustments[1], /5 indication\(s\) audio/u);
  assert.ok(!("adjustments" in document));
  assert.ok(!("checks" in document));
});

test("an unusable reply starts the document over, and an emotion off the list reads as neutral", async (t) => {
  let documents = 0;
  const offList = spokenTurns().map((turn, index) => (index === 0 ? { ...turn, emotion: "joyeux" } : turn));
  const { provider, requests } = fakeProvider(
    byStage({ document: () => (++documents === 1 ? "pas du JSON" : JSON.stringify({ turns: offList })) }),
  );
  const id = await runJob(t, recipeWith(provider), input());
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map(schemaName), ["listening_plan", "listening_document", "listening_document"]);
  assert.ok(requests[2].prompt.includes(spokenDialogueGuidance));
  const { document } = await resultOf(id);
  assert.equal(document.turns[0].emotion, "neutral");
});

test("first tries can use a set reasoning; repairs stay on the engine's ladder", async (t) => {
  let plans = 0;
  const { provider, requests } = fakeProvider(
    byStage({ plan: () => JSON.stringify(++plans === 1 ? { ...plan, speakers: plan.speakers.map((speaker) => ({ ...speaker, name: "Inès" })) } : plan) }),
  );
  const recipe = { ...recipeWith(provider), parts: listeningDocumentRecipeFor(undefined, { plan: "low", document: "low" }).parts };
  const id = await runJob(t, recipe, input({ activity: { ...activity, listeningType: "details" } }));
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.deepEqual(requests.map((request) => request.reasoning), ["low", "low", "low"]);
  const high = fakeProvider(byStage());
  const second = { ...recipeWith(high.provider), parts: listeningDocumentRecipeFor(undefined, { document: "high" }).parts };
  await runJob(t, second, input());
  assert.deepEqual(high.requests.map((request) => request.reasoning), [undefined, "high"]);
});

test("the document repair prompt numbers the lines and asks only for edits, not the old whole-activity repair", () => {
  const numbered = spokenTurns().map(({ beat, speakerId, text, intent, emotion }, index) => ({ index, beat, speakerId, text, intent, emotion }));
  const prompt = listeningDocumentRepairPrompt(context(), plan, [{ code: "spoken_dialogue", message: "trop écrit" }], numbered);
  assert.match(prompt, /RÉPLIQUES ACTUELLES/u);
  assert.match(prompt, /"index":0/u);
  assert.match(prompt, /Ne renvoie que les modifications/u);
  assert.match(prompt, /spoken_dialogue : trop écrit/u);
  assert.match(prompt, /NIVEAU B1/u);
  assert.doesNotMatch(prompt, /RÉPARATION CIBLÉE D’ACTIVITÉ|BROUILLON/u);
});
