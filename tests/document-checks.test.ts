// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  LISTENING_CHARS,
  examinerOutOfRole,
  listeningLevelCap,
  lengthVerdict,
  listeningLengthDefects,
  missionVoices,
  readingLengthFindings,
  readingWordRange,
  settleDelivery,
  voicesAgainstMission,
} from "../src/lib/generation/recipes/document-checks";
import {
  buildListeningDocument,
  checkListeningDocument,
  checkListeningPlan,
  listeningDocumentRecipeFor,
  type ListeningDocumentResult,
  type ListeningPlan,
} from "../src/lib/generation/recipes/listening";
import { listeningDocumentPrompt, listeningPlanPrompt } from "../src/lib/generation/recipes/listening-prompts";
import { situationPrompt, speakingPlanOf, turnDefects, type SpeakingSituation, type TurnDraft } from "../src/lib/generation/recipes/speaking";
import { tidyVersion } from "../src/lib/generation/recipes/listening-questions";
import { questionRepairPrompt, questionsPrompt, questionWordingRule } from "../src/lib/quiz/question-prompt";
import { dayWordDefects, missingDayWords } from "../src/lib/generation/recipes/document-checks";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { checkSpokenDialogue, flatEmotionIssues } from "../src/lib/schedule/listening-content";
import type { Activity } from "../src/lib/schedule/planner";

// Chunk 6.5b: the document code checks. No AI: pure rules, and a fake provider for what they cost.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const planned = (input: string, extra: Partial<Activity> = {}) =>
  ({
    id: "a1",
    skill: "listening",
    title: "Écouter un document",
    objective: "Comprendre et repérer à l’oral",
    cefrLevel: "B1",
    minutes: 50,
    listeningPresentation: "dialogue",
    brief: { mission: { input } },
    ...extra,
  }) as unknown as Activity;

const plan = (voices: 1 | 2): ListeningPlan => ({
  listeningType: "details",
  title: "Le cadeau de départ de Malik",
  activityMission: null,
  instructions: "Écoutez le document et repérez ce qui est décidé.",
  hints: [],
  scene: { setting: "office", description: "Un bureau partagé en fin de journée." },
  speakers: [
    { id: "ines", name: "Inès", gender: "female", role: "collègue de Malik", channel: "direct" },
    ...(voices === 2 ? [{ id: "theo", name: "Théo", gender: "male" as const, role: "collègue chargé de la collecte", channel: "direct" as const }] : []),
  ],
  plan: {
    communicationMode: "in_person",
    listeningPerspective: "On entend les collègues de près, dans leur bureau.",
    situation: "Deux collègues doivent choisir un cadeau de départ avec un petit budget.",
    speakerGoals: [
      { speakerId: "ines", personality: "Directe et pratique", baselineEmotion: "calm", intention: "Trouver un cadeau utile" },
      ...(voices === 2 ? [{ speakerId: "theo", personality: "Prudent avec l’argent", baselineEmotion: "concerned" as const, intention: "Ne pas dépasser le budget" }] : []),
    ],
    beats: [{ purpose: "Théo annonce le budget de la collecte" }, { purpose: "Ils décident ensemble du cadeau" }],
  },
});

// ---------- length ----------

test("length comes from what the prompts ask: the range, a remark outside it, a block only when far too long", () => {
  assert.deepEqual(LISTENING_CHARS, { min: 875, max: 3500 });
  assert.equal(lengthVerdict(2000, LISTENING_CHARS), "fits");
  assert.equal(lengthVerdict(875, LISTENING_CHARS), "fits");
  assert.equal(lengthVerdict(3500, LISTENING_CHARS), "fits");
  assert.equal(lengthVerdict(3995, LISTENING_CHARS), "remark", "the gate's longest B1");
  assert.equal(lengthVerdict(800, LISTENING_CHARS), "remark");
  assert.equal(lengthVerdict(3500 * 1.31, LISTENING_CHARS), "blocks");
  assert.equal(lengthVerdict(300, LISTENING_CHARS), "remark", "a real announcement can be short");
});

test("a listening document outside the range ships with a note, and far too long is critical", () => {
  const lines = (size: number) => ({ turns: [{ text: "x".repeat(size) }] });
  assert.deepEqual(listeningLengthDefects(lines(2000)), []);
  assert.equal(listeningLengthDefects(lines(3995))[0].severity, "note");
  assert.equal(listeningLengthDefects(lines(5000))[0].severity, "critical");
  assert.equal(listeningLengthDefects(lines(400))[0].severity, "note");
});

test("the level's cap is a remark only, and each level has its own", () => {
  const lines = (size: number) => ({ turns: [{ text: "x".repeat(size) }] });
  for (const [level, cap] of [["A1", 1470], ["A2", 1470], ["B1", 2120], ["B2", 2760], ["C1", 3500], ["C2", 3500]] as const) {
    assert.equal(listeningLevelCap(level).chars, cap);
    assert.deepEqual(listeningLengthDefects(lines(cap), level), [], level);
    assert.deepEqual(listeningLengthDefects(lines(cap + 1), level).map((defect) => defect.severity), ["note"], level);
  }
  assert.deepEqual(listeningLengthDefects(lines(2000), "A2").map((defect) => defect.severity), ["note"]);
  assert.deepEqual(listeningLengthDefects(lines(2000), "B2"), []);
});

test("reading's range is the prompt's, per level, at 80% for two texts", () => {
  assert.deepEqual(readingWordRange("A2", 1), { min: 100, max: 160 });
  assert.deepEqual(readingWordRange("B1", 1), { min: 150, max: 230 });
  assert.deepEqual(readingWordRange("B1", 2), { min: 120, max: 184 });
  assert.deepEqual(readingWordRange("B2", 1), { min: 200, max: 300 });
  assert.deepEqual(readingWordRange("C1", 2), { min: 200, max: 304 });
});

test("reading: a passage a little long or short is a remark, far too long is a defect", () => {
  const passage = (words: number) => ({ text: Array.from({ length: words }, () => "mot").join(" ") });
  const ok = readingLengthFindings([passage(140)], "A2", 1);
  assert.deepEqual([ok.found.length, ok.remarks.length], [0, 0]);
  const near = readingLengthFindings([passage(164)], "A2", 1);
  assert.deepEqual([near.found.length, near.remarks.length], [0, 1], "the held set's one case");
  assert.equal(readingLengthFindings([passage(220)], "A2", 1).found[0].code, "passage_words");
  assert.equal(readingLengthFindings([passage(60)], "A2", 1).remarks.length, 1);
});

// ---------- voices ----------

test("voices: what the mission says counts, not the presentation", () => {
  const says = (input: string) => missionVoices(planned(input)).demand;
  assert.equal(says("un échange entre deux collègues qui organisent l’accueil d’une nouvelle recrue"), "exchange");
  assert.equal(says("un dialogue entre deux voisins"), "exchange");
  assert.equal(says("un échange téléphonique entre un patient et le secrétariat"), "exchange");
  assert.equal(says("une prise de position à une voix sur le thème « Le télétravail »"), "one");
  assert.equal(says("une personne qui présente à voix haute le message de l’agence"), "one");
});

test("voices: an announcement, a récit or a témoignage says nothing, so nothing fails", () => {
  for (const input of [
    "une annonce à la gare sur un changement de quai",
    "une annonce et des voyageurs qui réagissent",
    "le récit d’une habitante qui a essayé de se passer de voiture",
    "le témoignage d’une personne qui raconte un entretien",
    "un document sonore",
  ]) {
    assert.equal(missionVoices(planned(input)).demand, "unstated", input);
    assert.deepEqual(voicesAgainstMission(1, planned(input)), [], input);
    assert.deepEqual(voicesAgainstMission(2, planned(input)), [], input);
  }
});

test("voices: an exchange of pupils or a talk about a discussion's name isn't a demand for two voices", () => {
  assert.equal(missionVoices(planned("une annonce sur un échange scolaire")).demand, "unstated");
  assert.equal(missionVoices(planned("une annonce sur une discussion publique")).demand, "unstated");
});

test("voices: a mission that says both is left alone and reported", () => {
  const both = planned("une prise de position à une voix sur le mot de passe", { guidance: "Écoutez l’échange entre collègues qui utilisent le même mot de passe." });
  assert.deepEqual(missionVoices(both), { demand: "unstated", conflict: true });
  assert.deepEqual(voicesAgainstMission(1, both), []);
  assert.deepEqual(voicesAgainstMission(2, both), []);
});

test("voices: a custom activity is read from its title and guidance", () => {
  const custom = { id: "c", skill: "listening", title: "Repérer les informations", objective: "Comprendre un document sonore et repérer les informations utiles.", guidance: "Pratiquez « Un changement de quai à la gare » au niveau A2.", listeningPresentation: "dialogue", minutes: 20 } as unknown as Activity;
  assert.equal(missionVoices(custom).demand, "unstated", "the default presentation demands nothing");
  assert.equal(missionVoices({ ...custom, guidance: "Écoutez le dialogue entre deux amis." }).demand, "exchange");
});

test("voices: a talk chosen as a talk isn't failed for an objective that mentions a discussion", () => {
  const talk = planned("un document sonore", { listeningPresentation: "news", objective: "Comprendre une discussion au conseil municipal." });
  assert.deepEqual(missionVoices(talk), { demand: "unstated", conflict: true });
  assert.deepEqual(voicesAgainstMission(1, talk), []);
});

test("the plan check blocks both ways, and lets a legitimate announcement through", () => {
  const exchange = planned("un échange entre deux collègues");
  assert.ok(checkListeningPlan(plan(1), exchange, []).some((defect) => defect.code === "voices_mission" && defect.severity === "critical"));
  assert.deepEqual(checkListeningPlan(plan(2), exchange, []), []);
  const alone = planned("une personne qui présente à voix haute le message");
  assert.ok(checkListeningPlan(plan(2), alone, []).some((defect) => defect.code === "voices_mission"));
  assert.deepEqual(checkListeningPlan(plan(1), alone, []), []);
  const announcement = planned("une annonce à la gare");
  assert.deepEqual(checkListeningPlan(plan(1), announcement, []), []);
  assert.deepEqual(checkListeningPlan(plan(2), announcement, []), []);
});

test("the old dialogue rule stays and the new one doesn't say the same thing twice", () => {
  const both = planned("un dialogue entre voisins", { guidance: "Une conversation entre voisins." });
  assert.equal(checkListeningPlan(plan(1), both, []).length, 1);
});

test("prompts say how many voices the mission wants, and only then", () => {
  const context = (activity: Activity) => ({ activity, requestId: "r", recent: [], storyVersions: [], threadContext: "", sameDay: [], availableScenes: [], preferredScenes: [], source: null });
  assert.match(listeningPlanPrompt(context(planned("un échange entre deux collègues"))), /VOIX : la mission parle d’un échange/u);
  const one = listeningPlanPrompt(context(planned("une prise de position à une voix", { listeningPresentation: "argument" })));
  assert.match(one, /VOIX : la mission demande une seule voix/u);
  assert.doesNotMatch(one, /Une seconde personne est facultative/u);
  const free = listeningPlanPrompt(context(planned("un document sonore", { listeningPresentation: "argument" })));
  assert.doesNotMatch(free, /VOIX : la mission/u);
  assert.match(free, /Une seconde personne est facultative/u);
});

test("the document prompt states both ends of the length, and no longer lists emotion as checked", () => {
  const prompt = listeningDocumentPrompt({ activity: planned("un échange"), requestId: "r", recent: [], storyVersions: [], threadContext: "", sameDay: [], availableScenes: [], preferredScenes: [], source: null }, plan(2));
  assert.match(prompt, /Au niveau B1, ne dépasse pas environ 2120 caractères, soit environ 370 mots/u);
  assert.match(prompt, /Une minute fait environ 900 caractères/u);
  assert.doesNotMatch(prompt, /ne garde pas la même émotion/u);
});

// ---------- scene against mode ----------

const delivered = (extra: Record<string, unknown> = {}) =>
  ({
    speakers: [
      { id: "a", name: "Nadia", channel: "direct" },
      { id: "b", name: "Marc", channel: "direct" },
    ],
    turns: [
      { speakerId: "a", text: "Bon, on commence ?" },
      { speakerId: "b", text: "Oui, allons-y." },
    ],
    scene: { description: "Un bureau calme." },
    dialoguePlan: { communicationMode: "in_person", listeningPerspective: "On entend les deux de près.", situation: "Deux collègues parlent." },
    ...extra,
  }) as Parameters<typeof settleDelivery>[0];

test("a document that already agrees is left exactly as it is", () => {
  const document = delivered();
  const settled = settleDelivery(document, "dialogue");
  assert.deepEqual(settled.adjustments, []);
  assert.deepEqual(settled.remarks, []);
  assert.deepEqual(settled.document, document);
});

test("a mode that contradicts the channels follows the channels, and says so", () => {
  const settled = settleDelivery(delivered({ dialoguePlan: { communicationMode: "announcement", listeningPerspective: "On entend les deux.", situation: "Deux collègues parlent." } }), "dialogue");
  assert.equal(settled.document.dialoguePlan?.communicationMode, "in_person");
  assert.match(settled.adjustments.join(), /Mode announcement corrigé en in_person/u);
});

test("a phone call with every voice on direct puts the distant voice on the phone", () => {
  const settled = settleDelivery(delivered({ dialoguePlan: { communicationMode: "phone_call", listeningPerspective: "On entend Nadia.", situation: "Un appel." } }), "dialogue");
  assert.deepEqual(settled.document.speakers.map((speaker) => speaker.channel), ["direct", "phone"]);
  assert.equal(settled.document.dialoguePlan?.communicationMode, "phone_call");
});

test("a one-voice talk is direct whatever the plan said, with an adjustment", () => {
  const settled = settleDelivery(
    delivered({
      speakers: [{ id: "a", name: "Nadia", channel: "loudspeaker" }],
      turns: [{ speakerId: "a", text: "Voici le fonctionnement.", channel: "loudspeaker" }],
      dialoguePlan: { communicationMode: "announcement", listeningPerspective: "On entend une annonce.", situation: "Une explication." },
    }),
    "explainer",
  );
  assert.equal(settled.document.speakers[0].channel, "direct");
  assert.equal(settled.document.turns[0].channel, undefined);
  assert.equal(settled.document.dialoguePlan?.communicationMode, "in_person");
  assert.ok(settled.adjustments.length >= 2);
});

test("a loudspeaker voice that answers the only other person becomes someone present, from then on", () => {
  const settled = settleDelivery(
    delivered({
      speakers: [
        { id: "a", name: "Nadia", channel: "loudspeaker" },
        { id: "b", name: "Marc", channel: "direct" },
      ],
      turns: [
        { speakerId: "a", text: "Mesdames et messieurs, le menu change lundi." },
        { speakerId: "b", text: "Et pour les allergies ?" },
        { speakerId: "a", text: "Il faut envoyer un certificat." },
        { speakerId: "b", text: "D’accord." },
        { speakerId: "a", text: "Avant vendredi, s’il vous plaît." },
      ],
      dialoguePlan: { communicationMode: "mixed", listeningPerspective: "Un parent dans le réfectoire.", situation: "Une réunion." },
    }),
    "dialogue",
  );
  assert.deepEqual(settled.document.turns.map((turn) => turn.channel), [undefined, undefined, "direct", undefined, "direct"]);
  assert.equal(settled.document.dialoguePlan?.communicationMode, "mixed");
});

test("people reacting to an announcement leave the loudspeaker as it is", () => {
  const station = {
    speakers: [
      { id: "h", name: "Annonce", channel: "loudspeaker" as const },
      { id: "a", name: "Léa", channel: "direct" as const },
      { id: "b", name: "Tom", channel: "direct" as const },
    ],
    turns: [
      { speakerId: "h", text: "Le train partira du quai six." },
      { speakerId: "a", text: "Tu as entendu quel quai ?" },
      { speakerId: "h", text: "Je répète : le train partira du quai six." },
      { speakerId: "b", text: "Quai six, on y va." },
    ],
    scene: { description: "Le hall d’une gare." },
    dialoguePlan: { communicationMode: "mixed", listeningPerspective: "On entend la gare.", situation: "Une gare." },
  };
  const settled = settleDelivery(station, "dialogue");
  assert.deepEqual(settled.adjustments, []);
  const statement = settleDelivery(
    delivered({
      speakers: [
        { id: "h", name: "Annonce", channel: "loudspeaker" },
        { id: "a", name: "Léa", channel: "direct" },
      ],
      turns: [
        { speakerId: "h", text: "Le train partira du quai six." },
        { speakerId: "a", text: "Ah, c’est mieux comme ça." },
        { speakerId: "h", text: "Départ dans dix minutes." },
      ],
      dialoguePlan: { communicationMode: "mixed", listeningPerspective: "On entend la gare.", situation: "Une gare." },
    }),
    "dialogue",
  );
  assert.deepEqual(statement.adjustments, [], "a reaction that asks nothing isn't answered");
});

test("wording that names what isn't heard is rewritten from the channels", () => {
  const settled = settleDelivery(delivered({ dialoguePlan: { communicationMode: "in_person", listeningPerspective: "Nadia parle au haut-parleur à Marc.", situation: "Deux collègues parlent." } }), "dialogue");
  assert.equal(settled.document.dialoguePlan?.listeningPerspective, "On entend Nadia et Marc de près.");
  assert.match(settled.adjustments.join(), /Point d’écoute/u);
});

test("a one-voice talk described as a recording: description and perspective rewritten, a remark for the situation", () => {
  const settled = settleDelivery(
    delivered({
      speakers: [{ id: "a", name: "Nadia", channel: "direct" }],
      turns: [{ speakerId: "a", text: "À mon avis, c’est une bonne idée." }],
      scene: { description: "Une pièce calme où une habitante enregistre son avis." },
      dialoguePlan: { communicationMode: "in_person", listeningPerspective: "L’auditeur écoute au casque.", situation: "Nadia enregistre son avis pour le journal." },
    }),
    "argument",
  );
  assert.equal(settled.document.scene?.description, "Une pièce calme : on entend la personne de près.");
  assert.equal(settled.document.dialoguePlan?.listeningPerspective, "On entend Nadia de près.");
  assert.deepEqual(settled.remarks.map((remark) => remark.code), ["scene_wording"]);
});

test("a conversation whose scene mentions a recording ships with a remark, unchanged", () => {
  const document = delivered({ scene: { description: "Dans le hall, le témoignage est enregistré." } });
  const settled = settleDelivery(document, "dialogue");
  assert.deepEqual(settled.remarks.map((remark) => remark.code), ["scene_wording"]);
  assert.equal(settled.document.scene?.description, "Dans le hall, le témoignage est enregistré.");
});

test("a real voicemail isn't reported for being recorded", () => {
  const settled = settleDelivery(
    delivered({
      speakers: [{ id: "a", name: "Nadia", channel: "voicemail" }],
      turns: [{ speakerId: "a", text: "Bonjour, c’est Nadia, rappelez-moi." }],
      scene: { description: "Un message enregistré écouté dans la salle d’attente." },
      dialoguePlan: { communicationMode: "voicemail", listeningPerspective: "Un message enregistré.", situation: "Un message enregistré de l’agente." },
    }),
    "dialogue",
  );
  assert.deepEqual(settled.adjustments, []);
  assert.deepEqual(settled.remarks, []);
});

// ---------- the emotion clause ----------

const flat = {
  speakers: [{ id: "a" }, { id: "b" }],
  turns: [
    ...Array.from({ length: 5 }, () => ({ speakerId: "a", text: "Bon, en fait je vois ça.", emotion: "calm" })),
    { speakerId: "b", text: "Du coup, ouais.", emotion: "curious" },
  ],
};

test("the old path keeps the emotion rule; the recipe's call leaves it out", () => {
  assert.throws(() => checkSpokenDialogue(flat), /garde l’émotion/u);
  assert.doesNotThrow(() => checkSpokenDialogue(flat, { emotionClause: false }));
  assert.equal(flatEmotionIssues(flat).length, 1);
});

test("the other spoken rules still block in the recipe's call", () => {
  const noMarks = { speakers: flat.speakers, turns: flat.turns.map((turn) => ({ ...turn, text: "Je vois cela." })) };
  assert.throws(() => checkSpokenDialogue(noMarks, { emotionClause: false }), /marque/u);
  const onlyQuestions = { speakers: flat.speakers, turns: flat.turns.map((turn) => ({ ...turn, text: "Bon, en fait, tu vois ça ?" })) };
  assert.throws(() => checkSpokenDialogue(onlyQuestions, { emotionClause: false }), /poser des questions/u);
});

const spoken = (emotion: string) => [
  { beat: 0, speakerId: "theo", text: "Bon, j’ai compté la collecte ce matin, on a quatre-vingts euros pour le cadeau de Malik.", intent: "narrate", emotion: "calm", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 0, speakerId: "ines", text: "Ah bon, seulement ? Je pensais qu’on arrivait à cent cinquante avec le service compta.", intent: "reflect", emotion, emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 0, speakerId: "theo", text: "En fait, le service compta n’a pas encore donné sa part, tu vois.", intent: "reassure", emotion: "curious", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "ines", text: "Du coup, oublions le vélo. Un bon pour un restaurant, ça lui plairait, à mon avis.", intent: "propose", emotion, emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "theo", text: "Ouais, c’est une bonne idée, je m’en occupe demain matin avant la réunion.", intent: "decide", emotion: "relieved", emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "ines", text: "Parfait. Je préviens les autres à la pause, comme ça tout le monde signe la carte vendredi.", intent: "decide", emotion, emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
  { beat: 1, speakerId: "ines", text: "Et je garde une petite somme pour les fleurs, si Malik part bien vendredi soir avec nous tous.", intent: "narrate", emotion, emotionReason: null, channel: null, pauseAfterMs: null, audioCues: [] },
];

const longEnough = (turns: ReturnType<typeof spoken>) => {
  // The real range: a recipe test shouldn't fail on a fixture's length.
  const filler = "On a encore le temps de regarder les horaires du restaurant et les menus proposés le midi. ".repeat(5).trim();
  return turns.map((turn, index) => (index === 0 ? { ...turn, text: `${turn.text} ${filler}` } : turn));
};

function fakeProvider(reply: (request: CompletionRequest, call: number) => string) {
  const requests: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      requests.push(request);
      return { text: reply(request, requests.length), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, requests };
}

async function run(t: { after(fn: () => Promise<void>): void }, activity: Activity, reply: (request: CompletionRequest, call: number) => string) {
  const { provider, requests } = fakeProvider(reply);
  const recipe: GenerationRecipe = { ...listeningDocumentRecipeFor(), name: `doc-checks-${Math.random().toString(36).slice(2)}`, provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input: { activity, requestId: "r1" } });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  return { job, requests, result: job.status === "completed" ? ((await readGenerationResult(id))!.value as ListeningDocumentResult) : null };
}

test("recipe: a flat dialogue ships with a remark and no repair call", async (t) => {
  const activity = planned("un échange entre deux collègues");
  const { requests, result, job } = await run(t, activity, (request) =>
    request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_plan"
      ? JSON.stringify(plan(2))
      : JSON.stringify({ turns: longEnough(spoken("calm")) }),
  );
  assert.equal(job.status, "completed");
  assert.equal(requests.length, 2, "plan and document only");
  assert.ok(result?.remarks.some((remark) => remark.code === "flat_emotion"));
});

test("recipe: a one-voice plan for an exchange costs one plan repair, before any line is written", async (t) => {
  const activity = planned("un échange entre deux collègues");
  const { requests, job } = await run(t, activity, (request, call) =>
    request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_plan"
      ? JSON.stringify(plan(call === 1 ? 1 : 2))
      : JSON.stringify({ turns: longEnough(spoken("curious")) }),
  );
  assert.equal(job.status, "completed");
  assert.deepEqual(
    requests.map((request) => (request.responseFormat as { name?: string }).name),
    ["listening_plan", "listening_plan", "listening_document"],
  );
});

test("recipe: the document that ships carries the corrected mode, with an adjustment", async (t) => {
  const activity = planned("un document sonore");
  const contradicting = { ...plan(2), plan: { ...plan(2).plan, communicationMode: "announcement" as const } };
  const { requests, result } = await run(t, activity, (request) =>
    request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_plan"
      ? JSON.stringify(contradicting)
      : JSON.stringify({ turns: longEnough(spoken("curious")) }),
  );
  assert.equal(requests.length, 2, "no call for it");
  assert.equal(result?.document.dialoguePlan?.communicationMode, "in_person");
  assert.ok(result?.adjustments.some((line) => /Mode announcement corrigé/u.test(line)));
});

test("recipe: a document over its level's cap ships with a remark and no repair call", async (t) => {
  const { requests, result } = await run(t, planned("un document sonore", { cefrLevel: "A2" }), (request) =>
    request.responseFormat?.type === "json-schema" && request.responseFormat.name === "listening_plan"
      ? JSON.stringify(plan(2))
      : JSON.stringify({ turns: longEnough(spoken("curious")).map((turn, index) => (index === 1 ? { ...turn, text: "Ah bon, seulement ? ".repeat(60).trim() } : turn)) }),
  );
  assert.equal(requests.length, 2, "plan and document only");
  assert.match(result?.remarks.find((remark) => remark.code === "listening_length")?.message ?? "", /niveau A2/u);
});

test("the document check reports length: a real long document is a note, not a repair", async () => {
  const activity = planned("un document sonore");
  const { document } = buildListeningDocument(plan(2), longEnough(spoken("curious")).map((turn, index) => (index === 1 ? { ...turn, text: "Ah bon, seulement ? ".repeat(95).trim().slice(0, 1990) } : index === 2 ? { ...turn, text: "En fait, tu vois. ".repeat(100).trim().slice(0, 1600) } : turn)) as never, undefined);
  const found = await checkListeningDocument(document, activity, []);
  assert.equal(found.find((defect) => defect.code === "listening_length")?.severity, "note");
});

// ---------- the speaking partner ----------

test("the examiner's slips from the saved cells are caught", () => {
  assert.ok(examinerOutOfRole("Le retrait et le retour se font pendant nos heures d’ouverture, de 9 h à 18 h. Avez-vous une préférence pour le type de vélo ?"));
  assert.ok(examinerOutOfRole("Pour deux jours, le tarif est de 40 euros, avec une caution de 100 euros. Pourquoi avez-vous choisi de louer ?"));
  assert.ok(examinerOutOfRole("Bonjour, bienvenue à la Maison des Voisins. Vous habitez dans le quartier ?"));
  assert.ok(examinerOutOfRole("En semaine, la piscine ouvre à 7 h et ferme à 20 h. Qu’aimeriez-vous savoir d’autre ?"));
  assert.ok(examinerOutOfRole("L’abonnement coûte cinquante euros par mois. Avec ces conditions, qu’en pensez-vous ?"));
  assert.ok(examinerOutOfRole("Pour deux personnes, je peux vous proposer un appartement. Que souhaitez-vous savoir ?"));
});

test("an examiner's ordinary lines aren't flagged, even with a fact from the scene in the question", () => {
  for (const line of [
    "Vous faites souvent du vélo dans la semaine ?",
    "Bonjour. Pour commencer, quelle place le sport occupe-t-il dans votre quotidien ?",
    "Vous avez donc une certaine souplesse en soirée. Que pensez-vous de la fermeture envisagée à 20 heures en semaine ?",
    "Vous aviez parlé d’une expérience dans un parc. Vous aimez aussi les pistes en ville ?",
    "Que pensez-vous d’un tarif de 40 euros pour deux jours ?",
    "Et pour vous, le prix d’une entrée à la piscine est important ?",
    "Est-ce que cela coûte cher, à votre avis ?",
    "D’accord, merci. Notre entretien est presque terminé. Quels sont vos projets pour l’été ?",
  ])
    assert.equal(examinerOutOfRole(line), null, line);
});

const way = (french: string) => ({ french, english: "English line.", note: "Une note." });
const moment = (partnerFrench: string) =>
  ({
    id: "t1",
    partnerFrench,
    partnerEnglish: "A line.",
    cueEnglish: "Say something.",
    intent: "Parler de ses habitudes",
    natural: way("Je fais du vélo le week-end avec mes enfants."),
    variant: way("Le week-end, je sors souvent à vélo."),
    trap: way("Je vous propose un autre vélo."),
    keyPhrase: { french: "du vélo le week-end", english: "cycling at weekends", distractors: ["courir", "bus"] },
    sayIt: "Marquez une pause après « vélo ».",
  }) as unknown as TurnDraft;
const scene = { title: "Un entretien", activityMission: "Vous répondez.", instructions: "Répondez.", instructionsEnglish: "Answer.", situation: "Un entretien sur vos habitudes.", role: "Le candidat", goal: "Répondre", partner: { name: "Camille", gender: "female", role: "Examinatrice" }, plan: [{ id: "t1", intent: "Parler de ses habitudes" }] } as SpeakingSituation;

test("the slip goes back as that moment alone, and only in TCF task 1", () => {
  const interview = speakingPlanOf({ exam: "tcf", task: "task1", level: "B1" });
  const slip = "Le tarif est de 40 euros. Vous aimez le vélo ?";
  assert.deepEqual(turnDefects(moment(slip), interview, scene).map((defect) => [defect.code, defect.path]), [["partner_role", "t1"]]);
  assert.deepEqual(turnDefects(moment("Vous aimez le vélo ?"), interview, scene), []);
  const enquiry = speakingPlanOf({ exam: "tcf", task: "task2", level: "B1" });
  assert.deepEqual(turnDefects(moment(slip), enquiry, scene).filter((defect) => defect.code === "partner_role"), [], "a shop assistant may give a price");
});

test("the TCF task 1 prompt removes the cause, and other tasks keep their wording", () => {
  const interview = { exam: "tcf", task: "task1", level: "B1" } as const;
  const text = situationPrompt(interview, speakingPlanOf(interview), null);
  assert.match(text, /ne joue aucun personnage de la scène/u);
  assert.match(text, /jamais d’obtenir des renseignements/u);
  assert.doesNotMatch(text, /informations que l’élève doit obtenir/u);
  const enquiry = { exam: "tcf", task: "task2", level: "B1" } as const;
  const other = situationPrompt(enquiry, speakingPlanOf(enquiry), null);
  assert.doesNotMatch(other, /ne joue aucun personnage/u);
  assert.match(other, /informations que l’élève doit obtenir/u);
});

// ---------- the plainer-question rule and the schema version ----------

test("each level has its own wording rule, in both question prompts, and it covers the extras", () => {
  const document = { kind: "reading" as const, title: "Un texte", passages: [{ title: "T", text: "Un court texte." }] };
  assert.match(questionWordingRule("A2"), /environ 10 mots/u);
  assert.match(questionWordingRule("B1"), /environ 12 mots/u);
  assert.match(questionWordingRule("B2"), /environ 16 mots/u);
  assert.equal(questionWordingRule("C1"), "");
  assert.match(questionWordingRule("B1"), /keyShort et spare/u);
  assert.match(questionWordingRule("A2"), /reformulation/u);
  assert.ok(questionsPrompt({ document, level: "B1" }).includes(questionWordingRule("B1")));
  assert.ok(questionRepairPrompt({ document, level: "A2", rejected: [], keptStems: [] }).includes(questionWordingRule("A2")));
  assert.notEqual(questionWordingRule("A2"), questionWordingRule("B2"));
});

test("listening: a misnumbered or missing version is set by code and kept only as a trace", () => {
  const tidied = JSON.parse(tidyVersion(JSON.stringify([{ v: 2, kind: "choice" }, { kind: "choice" }, { v: 1, kind: "choice" }])));
  assert.deepEqual(tidied.map((item: { v: number }) => item.v), [1, 1, 1]);
  assert.deepEqual(tidied.map((item: { versionFrom?: unknown }) => item.versionFrom), [2, "missing", undefined]);
  assert.equal(JSON.parse(tidyVersion(JSON.stringify({ v: 3, kind: "choice" }))).v, 1, "a repair of one question");
  assert.equal(tidyVersion("{pas du json"), "{pas du json");
});

test("listening: tidyVersion leaves evidence quotes alone, unlike reading", () => {
  const reply = JSON.stringify([{ v: 2, kind: "choice", rationale: { evidence: [{ quote: "Elle choisit souvent", turnIndex: 0 }] } }]);
  assert.equal(JSON.parse(tidyVersion(reply))[0].rationale.evidence[0].quote, "Elle choisit souvent");
});

// ---- 6.5c: the day's words -----------------------------------------------------------------------

const onDay = (words: string[], dayRole = "input") => ({ brief: { dayRole, targets: { words } } }) as unknown as Pick<Activity, "brief">;
const saying = (...lines: string[]) => ({ turns: lines.map((text) => ({ text })) });

test("the day's words are found by the lexicon: inflections count, derived words don't", async () => {
  const missing = (words: string[], ...lines: string[]) => missingDayWords(saying(...lines), onDay(words));
  assert.deepEqual(await missing(["protéger"], "Il faut que je protège mes données."), []);
  assert.deepEqual(await missing(["protéger"], "La protection des données."), ["protéger"], "a derived word isn't the word: the brief says so");
  assert.deepEqual(await missing(["les émissions", "un trajet"], "Une émission, et trois trajets."), []);
  assert.deepEqual(await missing(["se reposer"], "Vous vous êtes bien reposés ?"), []);
  assert.deepEqual(await missing(["l'entraide"], "Grâce à l’entraide du quartier."), []);
  assert.deepEqual(await missing(["un état des lieux"], "On fait l’état des lieux demain."), []);
  assert.deepEqual(await missing(["une piste cyclable"], "La piste est fermée."), ["une piste cyclable"], "every word of a term");
  assert.deepEqual(await missing(["aller"], "Nous irons demain."), [], "an irregular form");
  assert.deepEqual(await missing(["durable", "fiable"], "Un sac DURABLE."), ["fiable"], "by capital or not");
  assert.deepEqual(await missing(["covoiturer"], "On va covoiturer."), [], "a word the lexicon doesn't know counts as written");
});

test("only an input day's document is asked to use the words", async () => {
  assert.deepEqual(await missingDayWords(saying("Rien."), onDay(["fiable"], "output")), []);
  assert.deepEqual(await missingDayWords(saying("Rien."), {} as Pick<Activity, "brief">), []);
  assert.deepEqual(await missingDayWords(saying("Rien."), onDay([])), []);
  const [defect] = await dayWordDefects(saying("Rien."), onDay(["fiable", "rien"]));
  assert.equal(defect.severity, "note");
  assert.equal(defect.code, "day_word_missing");
  assert.match(defect.message, /fiable/u);
  assert.deepEqual(await dayWordDefects(saying("Rien de fiable."), onDay(["fiable"])), []);
});
