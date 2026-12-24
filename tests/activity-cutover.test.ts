// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach, before, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { changeAIQueue, listAIQueueJobs, runAIJob, setQueueConcurrency } from "../src/lib/ai/request-queue";
import { engineFor, activityEngineSkills } from "../src/lib/generation/flags";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { ProviderRateLimitedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { listeningRecipeFor, type SourceLoader } from "../src/lib/generation/recipes/listening";
import { readingRecipe } from "../src/lib/generation/recipes/reading";
import { speakingRecipe } from "../src/lib/generation/recipes/speaking";
import { termFound, writingRecipe } from "../src/lib/generation/recipes/writing";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import type { GenerationRecipe } from "../src/lib/generation/engine";
import { activityJobInput, activityEngineOn, closeActivityEngine, ensureActivityEngine, generateOnEngine, useActivityRecipe } from "../src/lib/server/activity-engine";
import { saveGeneratedExercise } from "../src/lib/server/activity-attempt-save";
import { ownerOfAttempt } from "../src/lib/server/activity-jobs";
import { saveLearnerAddress, savedLearnerAddress } from "../src/lib/server/learner-address-setting";
import { prepareUpcomingActivities } from "../src/lib/server/prepare-ahead";
import {
  activityAttemptView,
  activityGenerationProgress,
  activityHistory,
  generateActivityAttempt,
  repeatActivityAttempt,
} from "../src/lib/server/scheduled-activities";
import type { Activity } from "../src/lib/schedule/planner";
import { localDate } from "../src/lib/schedule/planner";

// Chunk 6.6: real activities on the engine, behind each skill's flag. Fake provider only; the live
// run is scripts/activity-cutover.mjs. The test runner sets FRENCHPREP_BLOCK_AI, so a real provider
// could only fail: every recipe here gets a fake.

const SKILLS = ["reading", "writing", "speaking", "listening"] as const;
type Skill = (typeof SKILLS)[number];
const flagNames = SKILLS.map((skill) => `FRENCHPREP_ENGINE_${skill.toUpperCase()}`);
const flagsOn = () => flagNames.forEach((name) => (process.env[name] = "v2"));
const flagsOff = () => flagNames.forEach((name) => delete process.env[name]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

// ---------- replies a recipe accepts ----------

const FIRST =
  "Le marché du quartier ouvre désormais à seize heures le jeudi. La mairie explique que les habitants qui travaillent ne pouvaient jamais y aller. Nadia, infirmière, rentre maintenant à pied et achète ses légumes en sortant. Le maire promet de compter les visiteurs pendant trois mois avant de décider si le changement restera.";
const english = (text: string) => `This is the English version of the text, and the words of it are in the same order for the learner to read. ${"x".repeat(Math.max(0, text.length - 110))}`;
const readingDocument = (extra = "") =>
  JSON.stringify({
    title: `Le marché change d’horaires${extra}`,
    activityMission: "Vous allez distinguer ce que disent les habitants et ce que décide la mairie.",
    instructions: "Lisez le texte, puis répondez aux questions en vous appuyant sur le texte.",
    hints: ["Repérez qui parle."],
    passages: [{ title: "Le texte", text: `${FIRST}${extra ? ` ${extra}` : ""}`, englishTranslation: english(FIRST) }],
  });
const quotes = FIRST.split(/(?<=\.)\s+/u);
const readingQuestion = (index: number, extra = "") => {
  const options = [`Réponse juste ${index}${extra}`, `Réponse fausse A${index}`, `Réponse fausse B${index}`, `Réponse fausse C${index}`];
  return {
    v: 1,
    id: `q${index}`,
    kind: "choice",
    prompt: { text: `Question ${index}${extra} sur un point précis du document ?`, textEnglish: `Question ${index}?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: `Le document le dit clairement au point ${index}.`,
      perOption: options.map((answer, i) => ({ answer, why: i === 0 ? `Cette option correspond au document (${index}).` : `Cette option contredit le document (${index}).` })),
      evidence: [{ quote: quotes[index % quotes.length] }],
    },
    targets: { skill: "detail" },
  };
};
const readingQuestions = (extra = "") => JSON.stringify(Array.from({ length: 7 }, (_, i) => readingQuestion(i + 1, extra)));

const consigne = (extra = "") =>
  JSON.stringify({
    title: `Un message à une collègue sur le marché${extra}`,
    activityMission: "Écrivez un message à une collègue pour raconter le changement au marché.",
    instructions: `Vous écrivez à votre collègue Léa pour raconter ce qui change au marché du quartier${extra}. Écrivez un message de 120 à 150 mots.`,
    instructionsEnglish: "You are writing to your colleague Léa about what changes at the market. Write a message of 120 to 150 words.",
    hints: ["Commencez par saluer Léa.", "Racontez dans l’ordre."],
  });

const scene = (extra = "") => ({
  title: `Se renseigner sur un atelier de cuisine${extra}`,
  activityMission: "Vous appelez une association pour savoir si son atelier de cuisine vous convient.",
  instructions: "Vous téléphonez à l’association et vous posez vos questions sur l’atelier du samedi.",
  instructionsEnglish: "You call the association and ask your questions about the Saturday workshop.",
  situation: "Annonce : atelier de cuisine le samedi matin au centre du quartier, trente euros, tous niveaux, inscription obligatoire avant jeudi soir.",
  role: "Vous appelez l’association du quartier.",
  goal: "Savoir si l’atelier vous convient et comment vous inscrire.",
  partner: { name: "Camille", gender: "female", role: "Accueil de l’association" },
  plan: Array.from({ length: 6 }, (_, at) => `Moment numéro ${at + 1}`),
});
const way = (french: string, english: string, note: string) => ({ french, english, note });
const speakingTurn = (at: number, extra = "") => ({
  id: `t${at}`,
  partnerFrench: `Bonjour, voici la réplique ${at}${extra}.`,
  partnerEnglish: `Hello, here is line ${at}.`,
  cueEnglish: `Ask about point ${at}.`,
  natural: way(`Pourriez-vous préciser le point ${at} ?`, `Could you clarify point ${at}?`, "Direct et poli."),
  variant: way(`Excusez-moi, j’aimerais connaître le point ${at}.`, `Excuse me, I would like to know point ${at}.`, "Plus développé."),
  trap: way(`Je vous propose un autre atelier ${at}.`, `I suggest another workshop ${at}.`, "Vous changez de sujet."),
  keyPhrase: { french: `préciser le point ${at}`, english: `clarify point ${at}`, distractors: ["expliquer", "chose"] },
  sayIt: "Montez la voix à la fin de la question.",
});
const speakingFollowUps = () =>
  Array.from({ length: 3 }, (_, at) => ({ turnId: `t${at + 1}`, french: `Et pour le point ${at} ?`, english: `And for point ${at}?`, answerFrench: "Je préfère le samedi.", answerEnglish: "I prefer Saturday." }));
const speakingNotes = () => ({
  phraseBank: Array.from({ length: 6 }, (_, at) => ({ french: `Expression ${at}`, english: `Phrase ${at}`, use: "Pour relancer." })),
  checklist: ["J’ai posé mes questions.", "J’ai relancé.", "J’ai remercié.", "J’ai gardé le bon ton."],
});

const listeningPlan = (extra = "") => ({
  listeningType: "details",
  title: `Le cadeau de départ de Malik${extra}`,
  activityMission: "Vous allez comprendre ce que les deux collègues décident pour le cadeau.",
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
});
const line = (beat: number, speakerId: string, text: string, intent: string, emotion: string, emotionReason: string | null = null) => ({ beat, speakerId, text, intent, emotion, emotionReason, channel: null, pauseAfterMs: null, audioCues: [] });
const listeningTurns = (extra = "") => [
  line(0, "theo", `Bon, j’ai compté la collecte ce matin, on a quatre-vingts euros${extra}.`, "narrate", "concerned"),
  line(0, "ines", "Ah bon, seulement ? Je pensais qu’on arrivait à cent cinquante.", "reflect", "surprised", "Le montant est plus bas que prévu."),
  line(1, "theo", "En fait, le service compta n’a pas encore donné sa part, tu vois.", "reassure", "calm"),
  line(1, "ines", "Du coup, oublions le vélo. Un bon pour un restaurant, ça lui plairait, non ?", "propose", "curious"),
  line(1, "theo", "Ouais, c’est une bonne idée, je m’en occupe demain matin.", "decide", "relieved", "Le problème de budget est réglé."),
];
const listeningChoice = (id: string, stem: string, options: string[], quote: string, turnIndex: number) => ({
  v: 1,
  id,
  kind: "choice",
  prompt: { text: stem },
  options,
  correctIndex: 0,
  rationale: { whyCorrect: "Le document le dit clairement.", perOption: options.map((answer) => ({ answer, why: "Cette option est expliquée par le document." })), evidence: [{ quote, turnIndex }] },
  targets: { skill: "details" },
});
const listeningQuestions = () =>
  JSON.stringify([
    listeningChoice("q1", "Combien la collecte rapporte-t-elle pour l’instant ?", ["Quatre-vingts euros", "Cent cinquante euros", "Deux cents euros", "Trente euros"], "on a quatre-vingts euros", 0),
    listeningChoice("q2", "Quel montant Inès imaginait-elle ?", ["Cent cinquante euros", "Quatre-vingts euros", "Soixante euros", "Mille euros"], "on arrivait à cent cinquante", 1),
    listeningChoice("q3", "Pourquoi manque-t-il de l’argent ?", ["Un service n’a pas encore payé", "Le patron a refusé", "La caisse a disparu", "Malik a tout dépensé"], "le service compta n’a pas encore donné sa part", 2),
    listeningChoice("q4", "Quel cadeau choisissent-ils ?", ["Un bon pour un restaurant", "Un vélo de ville tout neuf", "Un voyage en train à la mer", "Un livre de cuisine du monde"], "Un bon pour un restaurant", 3),
  ]);

/** Another scene with the same people, for a new version. */
const nextTurns = [
  line(0, "ines", "Dis donc, le restaurant du coin ferme lundi prochain pour travaux, tu vois.", "narrate", "surprised", "La fermeture n’était pas prévue."),
  line(0, "theo", "Ben mince alors, et notre réservation pour vendredi soir, elle tient encore ?", "question", "concerned"),
  line(1, "ines", "Ouais, vendredi reste possible, le patron me l’a confirmé par téléphone.", "reassure", "calm"),
  line(1, "theo", "Bon, du coup je préviens les collègues du deuxième étage cet après-midi.", "decide", "relieved", "La soirée est sauvée."),
];
const nextQuestions = () =>
  JSON.stringify([
    listeningChoice("q1", "Quand le restaurant ferme-t-il ?", ["Lundi prochain", "Vendredi soir", "Ce matin", "Demain"], "ferme lundi prochain", 0),
    listeningChoice("q2", "Qu’est-ce qui inquiète Théo ?", ["La réservation de vendredi", "Le prix du repas", "Le menu du jour", "La météo"], "notre réservation pour vendredi soir", 1),
    listeningChoice("q3", "Qui a confirmé la réservation ?", ["Le patron", "Un serveur", "Un collègue", "Malik"], "le patron me l’a confirmé", 2),
    listeningChoice("q4", "Que va faire Théo ?", ["Prévenir les collègues", "Annuler le repas", "Changer de restaurant", "Appeler le patron"], "je préviens les collègues", 3),
  ]);

const cleanReview = (prompt: string) => {
  const ids = [...new Set([...prompt.matchAll(/^(q\d+) \(/gmu)].map((match) => match[1]))];
  return JSON.stringify({ solved: ids.map((id) => ({ id, answer: 0, quote: "x" })), findings: [] });
};

type Fake = {
  provider: GenerationProvider;
  calls: { kind: string; prompt: string }[];
  /** Change a reply or hold a call. Returning undefined keeps the default. */
  on?: (kind: string, request: CompletionRequest, call: number) => Promise<string | undefined> | string | undefined;
  /** Makes each version's words different, so a new version isn't a copy of the last. */
  variant: string;
};

const kindOf = (request: CompletionRequest) => {
  const format = request.responseFormat;
  const name = format?.type === "json-schema" ? format.name : "";
  if (name === "writing_consigne") return "consigne";
  if (name === "writing_documents") return "documents";
  if (name) return name;
  if (request.prompt.startsWith("Tu écris UNIQUEMENT le document")) return "reading_document";
  if (request.prompt.startsWith("Écris la consigne")) return "consigne";
  if (request.prompt.startsWith("Écris les documents") || request.prompt.startsWith("Remplace")) return "documents";
  if (request.prompt.startsWith("Tu relis")) return "question_review";
  if (request.prompt.startsWith("Un premier relecteur")) return "question_review_second_look";
  return "questions";
};

function fake(skill: Skill): Fake {
  const fakeState: Fake = {
    calls: [],
    variant: "",
    provider: {
      id: "codex-cli",
      capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
      status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
      async complete(request) {
        const kind = kindOf(request);
        fakeState.calls.push({ kind, prompt: request.prompt });
        const custom = await fakeState.on?.(kind, request, fakeState.calls.length);
        const v = fakeState.variant;
        const standard = () => {
          switch (kind) {
            case "reading_document":
              return readingDocument(v);
            case "questions":
              return skill === "reading" ? readingQuestions(v) : listeningQuestions();
            case "consigne":
              return consigne(v);
            case "speaking_situation":
              return JSON.stringify(scene(v));
            case "speaking_turns":
              return JSON.stringify({ turns: Array.from({ length: 6 }, (_, at) => speakingTurn(at + 1, v)), followUps: speakingFollowUps() });
            case "speaking_notes":
              return JSON.stringify(speakingNotes());
            case "listening_plan":
              return JSON.stringify(listeningPlan(v));
            case "listening_document":
              return JSON.stringify({ turns: listeningTurns(v) });
            case "listening_document_edits":
              return JSON.stringify({ edits: [] });
            case "listening_factual_audit":
              return JSON.stringify({ supported: true, findings: [] });
            case "question_review":
              return cleanReview(request.prompt);
            case "question_review_second_look":
              return JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "réel" }] });
            default:
              throw new Error(`Unexpected call ${kind}.`);
          }
        };
        return { text: custom ?? standard(), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
      },
    },
  };
  return fakeState;
}

const noSource: SourceLoader = async () => {
  throw new Error("La source est inaccessible.");
};
function installFakes(listeningSource: SourceLoader = noSource) {
  const fakes = { reading: fake("reading"), writing: fake("writing"), speaking: fake("speaking"), listening: fake("listening") };
  const recipes: GenerationRecipe[] = [
    { ...readingRecipe, provider: fakes.reading.provider },
    { ...writingRecipe, provider: fakes.writing.provider },
    { ...speakingRecipe, provider: fakes.speaking.provider },
    { ...listeningRecipeFor(listeningSource), provider: fakes.listening.provider },
  ];
  for (const recipe of recipes) useActivityRecipe(recipe);
  ensureActivityEngine();
  return fakes;
}

// ---------- a plan with a real thread ----------

const STUDIED = "Nadia a réduit le sucre pendant un mois";
const brief = (dayRole: string, sourceActivityIds: string[] = []) =>
  ({
    version: "brief-v1",
    threadId: "t",
    dayRole,
    theme: "Santé et alimentation",
    mission: { purpose: "recount", topic: "Changer une habitude", input: "un récit", situation: "Une collègue vous interroge.", task: "Racontez le changement." },
    targets: { words: [], grammarTopicId: "auxiliaries", grammarTitle: "Avoir ou être" },
    operation: dayRole === "input" ? "recognise" : "produce",
    sourceActivityIds,
    successEvidence: "Les réponses sont justifiées.",
  }) as unknown as Activity["brief"];
const plannedOf = (id: string) => {
  const common = { minutes: 20, cefrLevel: "B1", checked: false, objective: "Comprendre et repérer", guidance: "Suivez le récit." };
  return {
    reading: { ...common, id: `${id}-reading`, skill: "reading", category: "reading", title: "Lecture du jour", readingPassageCount: 1, brief: brief("input") },
    listening: { ...common, id: `${id}-listening`, skill: "listening", title: "Écoute du jour", listeningPresentation: "dialogue", brief: brief("input") },
    writing: { ...common, id: `${id}-writing`, skill: "writing", title: "Écriture du jour", writingTask: { exam: "tcf", task: "task2" }, brief: brief("output", [`${id}-reading`]) },
    speaking: { ...common, id: `${id}-speaking`, skill: "speaking", title: "Oral du jour", speakingTask: { exam: "tcf", task: "task2" }, brief: brief("output", [`${id}-reading`]) },
  } as unknown as Record<Skill, Activity>;
};

let counter = 0;
async function planWith(activities: Activity[]) {
  counter += 1;
  await db.studySchedule.updateMany({ where: { active: true }, data: { active: false } });
  const today = localDate();
  return db.studySchedule.create({
    data: {
      title: `Programme ${counter}`,
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: today,
      endDate: today,
      active: true,
      profileJson: "{}",
      summaryJson: "{}",
      days: { create: { dateKey: today, weekNumber: 1, dayLabel: "Mardi", totalMinutes: 20, activitiesJson: JSON.stringify(activities) } },
    },
  });
}
const plan = async (id: string) => {
  const planned = plannedOf(`${id}${counter}`);
  const schedule = await planWith(Object.values(planned));
  return { schedule, planned };
};

const request = (scheduleId: string, activity: Activity, requestId: string = crypto.randomUUID()) => ({
  scheduleId,
  activityId: activity.id,
  requestId,
  provider: "codex-cli" as const,
});
const attemptOf = (requestId: string) => db.scheduledActivityAttempt.findUniqueOrThrow({ where: { requestId } });
const jobsOf = (attemptId: string) => db.generationJob.findMany({ where: { owner: ownerOfAttempt(attemptId) }, orderBy: { createdAt: "asc" } });
const planJson = async (scheduleId: string) => (await db.scheduleDay.findFirstOrThrow({ where: { scheduleId } })).activitiesJson;
/** An attempt the learner worked through on the old path, with what they answered. */
async function oldAttempt(scheduleId: string, activity: Activity, exercise: object, over: object = {}) {
  return db.scheduledActivityAttempt.create({
    data: {
      requestId: crypto.randomUUID(),
      scheduleId,
      activityId: activity.id,
      activityJson: JSON.stringify(activity),
      generatedJson: JSON.stringify(exercise),
      schemaVersion: 1,
      format: (exercise as { format: string }).format,
      status: "completed",
      completedAt: new Date(),
      provider: "gemini",
      responseJson: JSON.stringify({ q1: "Une réponse de l’élève" }),
      feedbackJson: "",
      ...over,
    },
  });
}
const oldReading = {
  format: "reading",
  title: "Ancienne lecture",
  instructions: "Lisez le texte, puis répondez aux questions.",
  passages: [{ title: "Le sucre", text: `${STUDIED} et elle raconte ce qui a changé dans ses journées. ${"Elle marche aussi davantage et dort mieux qu’avant, dit-elle à ses collègues du service. ".repeat(4)}` }],
  hints: [],
  questions: Array.from({ length: 6 }, (_, i) => ({
    id: `q${i + 1}`,
    question: `Ancienne question ${i + 1} sur le sucre et les journées de Nadia ?`,
    options: [`Une ${i}`, `Deux ${i}`, `Trois ${i}`, `Quatre ${i}`],
    correctIndex: 0,
    explanation: "Le texte le dit.",
    practiceFormat: "choice",
    responseType: "choice",
    purpose: "detail",
  })),
};

before(async () => {
  await setQueueConcurrency(3);
});
afterEach(async () => {
  flagsOff();
  await closeActivityEngine();
  // A limit error slows every later call, and a test's fake shouldn't slow the next test.
  resetCallLimits();
});
after(async () => {
  await db.$disconnect();
});

// ---------- flags ----------

test("every activity flag stays on legacy, and only speaking with Codex makes a job while it does", async () => {
  for (const skill of activityEngineSkills) assert.equal(engineFor(skill), "legacy");
  const { schedule, planned } = await plan("legacy");
  // Speaking with Codex keeps its written script word for word, so it goes by its recipe unless its flag says otherwise.
  for (const skill of SKILLS) assert.equal(activityEngineOn(planned[skill], "codex-cli"), skill === "speaking");
  for (const skill of SKILLS) assert.equal(activityEngineOn(planned[skill], "gemini"), false, "other connections are untouched");
  process.env.FRENCHPREP_ENGINE_SPEAKING = "legacy";
  assert.equal(activityEngineOn(planned.speaking, "codex-cli"), false);
  delete process.env.FRENCHPREP_ENGINE_SPEAKING;
  const before = await db.generationJob.count();
  const asked = request(schedule.id, planned.reading);
  const { prompt } = await generateActivityAttempt({ ...asked, provider: "manual" });
  assert.match(prompt ?? "", /ÉTAPE DE LA JOURNÉE/u);
  assert.equal(await db.generationJob.count(), before);
  assert.equal((await attemptOf(asked.requestId)).status, "pending");
});

test("the flag decides skill by skill, and only for the four with a recipe", async () => {
  process.env.FRENCHPREP_ENGINE_READING = "v2";
  const { planned } = await plan("one");
  assert.equal(activityEngineOn(planned.reading, "codex-cli"), true);
  assert.equal(activityEngineOn(planned.listening, "codex-cli"), false, "another flag");
  assert.equal(activityEngineOn({ skill: "grammar" }, "codex-cli"), false);
  assert.equal(activityEngineOn(planned.reading, "manual"), false, "a manual exchange");
  assert.equal(activityEngineOn(planned.reading, "codex-cli", "{}"), false, "a pasted reply");
  assert.equal(activityEngineOn(planned.reading, "codex-cli", undefined, async () => ""), false, "an injected writer");
});

// ---------- planned, per skill ----------

for (const skill of SKILLS)
  test(`planned ${skill}: one job, saved on the attempt with its side record, and it reopens`, async () => {
    flagsOn();
    const fakes = installFakes();
    const { schedule, planned } = await plan(`planned-${skill}`);
    const asked = request(schedule.id, planned[skill]);
    const { attempt: view } = await generateActivityAttempt(asked);
    assert.equal(view.status, "in_progress");
    assert.equal(view.exercise?.format, skill);
    const row = await attemptOf(asked.requestId);
    assert.equal(row.format, skill);
    assert.equal(row.schemaVersion, 1);
    assert.equal(row.leaseToken, null);
    assert.equal(row.leaseUntil, null);
    const jobs = await jobsOf(row.id);
    assert.deepEqual(jobs.map((job) => [job.recipe, job.status]), [[skill, "completed"]]);
    if (skill === "writing") {
      const prompt = await db.writingPrompt.findUniqueOrThrow({ where: { id: row.writingPromptId! } });
      assert.equal(prompt.promptType, "task2");
      assert.equal(prompt.examType, "tcf");
      assert.equal(prompt.targetCefr, "B1");
      assert.equal(prompt.minWords, 120);
      assert.equal(row.practiceSessionId, null);
    } else {
      const session = await db.practiceSession.findUniqueOrThrow({ where: { id: row.practiceSessionId! } });
      assert.equal(session.kind, "scheduled_activity");
      assert.equal(session.reference, row.id);
      assert.equal(session.status, "in_progress");
      assert.ok(session.questionCount > 0);
      assert.equal(row.writingPromptId, null);
    }
    assert.deepEqual(await activityAttemptView(row.id), view, "the saved attempt reads back the same");
    assert.equal((await activityGenerationProgress(asked.requestId)).stage, "ready");
    // The same request again is the same attempt, with no further call.
    const calls = fakes[skill].calls.length;
    const same = await generateActivityAttempt(asked);
    assert.equal(same.attempt.id, row.id);
    assert.equal(fakes[skill].calls.length, calls);
    assert.equal((await jobsOf(row.id)).length, 1);
  });

test("the day's real content reaches each recipe's prompts", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("thread");
  await oldAttempt(schedule.id, planned.reading, oldReading);
  for (const skill of ["writing", "speaking"] as const) {
    await generateActivityAttempt(request(schedule.id, planned[skill]));
    const all = fakes[skill].calls.map((call) => call.prompt).join("\n");
    assert.match(all, new RegExp(STUDIED, "u"), `${skill} sees the document the learner studied`);
    assert.match(all, /ÉTAPE DE LA JOURNÉE/u, `${skill} sees the day's rules`);
  }
  // Reading and listening on a day whose other steps exist: what was already practised today.
  await generateActivityAttempt(request(schedule.id, planned.reading));
  const read = fakes.reading.calls.find((call) => call.kind === "reading_document")!.prompt;
  assert.match(read, /ÉTAPE DE LA JOURNÉE/u, "reading sees the day's rules");
  assert.match(read, /DÉJÀ PRATIQUÉ AUJOURD’HUI/u, "and what was practised today");
  await generateActivityAttempt(request(schedule.id, planned.listening));
  const prompts = fakes.listening.calls.map((call) => call.prompt).join("\n");
  assert.match(prompts, /ÉTAPE DE LA JOURNÉE/u);
  assert.match(prompts, /DÉJÀ PRATIQUÉ AUJOURD’HUI/u);
  assert.match(prompts, /Ancienne lecture/u);
});

test("a new version knows the earlier ones: recent, the ladder and the story, and the old one stays as it was", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("version");
  const old = await oldAttempt(schedule.id, planned.reading, oldReading);
  const before = await activityAttemptView(old.id);
  const asked = request(schedule.id, planned.reading);
  const { attempt } = await generateActivityAttempt(asked);
  assert.notEqual(attempt.id, old.id);
  const first = fakes.reading.calls.find((call) => call.kind === "reading_document")!.prompt;
  assert.match(first, /PRATIQUES RÉCENTES À NE PAS RÉPÉTER : \[\{"title":"Ancienne lecture"/u);
  assert.match(first, /APPROFONDIR/u, "the ladder's next step");
  const writes = fakes.reading.calls.find((call) => call.kind === "questions")!.prompt;
  assert.match(writes, /moins de repérage littéral/u, "and its question lines");
  assert.deepEqual(await activityAttemptView(old.id), before, "the earlier attempt reads the same");
  assert.deepEqual((await activityHistory(schedule.id, planned.reading.id)).map((row) => row.id), [attempt.id, old.id]);

  // Listening: a version the learner worked on, so the story goes on with its people.
  const heard = await generateActivityAttempt(request(schedule.id, planned.listening));
  await db.scheduledActivityAttempt.update({ where: { id: heard.attempt.id }, data: { status: "completed", completedAt: new Date() } });
  fakes.listening.calls.length = 0;
  fakes.listening.on = (kind) => {
    if (kind === "listening_plan") return JSON.stringify(listeningPlan(" suite"));
    if (kind === "listening_document") return JSON.stringify({ turns: nextTurns });
    if (kind === "questions") return nextQuestions();
    return undefined;
  };
  await generateActivityAttempt(request(schedule.id, planned.listening));
  assert.match(fakes.listening.calls.map((call) => call.prompt).join("\n"), /SUITE DE L’HISTOIRE/u, "the story goes on from the worked version");
});

test("a new version of a planned writing keeps the plan's situation, and only a near-copy is refused", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("writing-version");
  const earlier = "Votre collègue Léa vous demande ce qui change au marché du quartier le jeudi. Écrivez-lui un message pour raconter le changement, ses raisons et votre avis. Écrivez un message de 120 à 150 mots.";
  await oldAttempt(schedule.id, planned.writing, { format: "writing", title: "Le marché du jeudi", instructions: earlier, documents: [], suggestedWords: 130, hints: ["Saluez Léa."] }, { format: "writing" });

  // The same situation in other words: shares most of its words, costs no repair and ships.
  const same = "Votre collègue Léa veut savoir ce qui change au marché du quartier. Racontez-lui le changement du jeudi, les raisons et votre avis dans un message. Écrivez un message de 120 à 150 mots.";
  fakes.writing.on = (kind) => (kind === "consigne" ? JSON.stringify({ ...JSON.parse(consigne()), instructions: same }) : undefined);
  const kept = await generateActivityAttempt(request(schedule.id, planned.writing));
  const asked = fakes.writing.calls.filter((call) => call.kind === "consigne");
  assert.equal(asked.length, 1, "no repair");
  assert.match(asked[0].prompt, /VERSIONS PRÉCÉDENTES DE CETTE TÂCHE/u);
  assert.match(asked[0].prompt, /Le marché du jeudi/u, "the earlier version is named");
  assert.match(asked[0].prompt, /La mission impose la situation : garde-la/u);
  assert.doesNotMatch(asked[0].prompt, /ni la situation/u, "nothing tells the model to leave the plan");
  assert.equal((kept.attempt.exercise as { instructions: string }).instructions, same);

  // A near-copy is another matter.
  fakes.writing.calls.length = 0;
  fakes.writing.on = (kind) => {
    if (kind !== "consigne") return undefined;
    const copying = fakes.writing.calls.filter((call) => call.kind === "consigne").length === 1;
    return copying ? JSON.stringify({ ...JSON.parse(consigne()), instructions: earlier }) : undefined;
  };
  fakes.writing.variant = " une autre fois";
  const next = await generateActivityAttempt(request(schedule.id, planned.writing));
  const repairs = fakes.writing.calls.filter((call) => call.kind === "consigne");
  assert.equal(repairs.length, 2, "one repair");
  assert.match(repairs[1].prompt, /repeats_recent/u);
  assert.notEqual((next.attempt.exercise as { instructions: string }).instructions, earlier);
});

test("a custom writing still leaves a recent situation behind", async () => {
  flagsOn();
  const fakes = installFakes();
  const activity = customOf(`custom-recent-${++counter}`, "writing");
  const schedule = await planWith([activity]);
  await oldAttempt(schedule.id, activity, { format: "writing", title: "Un autre sujet", instructions: "Écrivez à un ami pour raconter votre dernier voyage en train dans le sud. Écrivez 120 à 150 mots.", documents: [], suggestedWords: 130, hints: ["Saluez."] }, { format: "writing" });
  await generateActivityAttempt(request(schedule.id, activity));
  assert.match(fakes.writing.calls.find((call) => call.kind === "consigne")!.prompt, /À NE PAS RÉPÉTER \(ni la situation/u);
});

test("the day's words are found with their articles, and what isn't there still costs its repair", async () => {
  const body = ["vous", "demandez", "remboursement", "facture", "mot", "de", "passe", "consultez"];
  for (const word of ["une facture", "un remboursement", "consulter", "un mot de passe", "les factures"]) assert.equal(termFound(word, body), true, word);
  for (const word of ["une garantie", "un mot de pluie", "l’ordonnance", "les soins"]) assert.equal(termFound(word, [...body, "soir"]), false, word);
  flagsOn();
  const fakes = installFakes();
  const words = plannedOf(`words-${++counter}`).writing;
  words.brief = { ...words.brief!, targets: { ...words.brief!.targets, words: ["une facture", "un remboursement", "la garantie"] } };
  const schedule = await planWith([words]);
  const asking = (text: string) => JSON.stringify({ ...JSON.parse(consigne()), instructions: `Écrivez au service client de la boutique. ${text} Écrivez un message de 120 à 150 mots.` });
  fakes.writing.on = (kind) => (kind === "consigne" ? asking("Réemployez une facture et un remboursement.") : undefined);
  await generateActivityAttempt(request(schedule.id, words));
  assert.equal(fakes.writing.calls.filter((call) => call.kind === "consigne").length, 1, "named words cost no repair");

  fakes.writing.calls.length = 0;
  fakes.writing.on = (kind) => {
    if (kind !== "consigne") return undefined;
    const second = fakes.writing.calls.filter((call) => call.kind === "consigne").length > 1;
    return asking(`Racontez ce qui s’est passé dans votre ville${second ? " et réemployez une facture et la garantie" : ""}.`);
  };
  await generateActivityAttempt(request(schedule.id, words));
  const asks = fakes.writing.calls.filter((call) => call.kind === "consigne");
  assert.equal(asks.length, 2, "missing words cost one repair");
  assert.match(asks[1].prompt, /words_missing/u);
});

test("the prompt's own wording can't reach a consigne", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("wording");
  // What really shipped once, and the same in English: taken out by code, at no cost.
  fakes.writing.on = (kind) =>
    kind === "consigne"
      ? JSON.stringify({
          ...JSON.parse(consigne()),
          instructions: "Vous écrivez à votre collègue Léa pour raconter ce qui change au marché. Écrivez 120 à 150 mots, dans une phrase complète qui commence par un verbe.",
          instructionsEnglish: "You are writing to your colleague Léa about the market. Write 120 to 150 words, in a complete sentence that starts with a verb.",
        })
      : undefined;
  const { attempt } = await generateActivityAttempt(request(schedule.id, planned.writing));
  const shipped = attempt.exercise as { instructions: string; instructionsEnglish: string };
  assert.equal(shipped.instructions, "Vous écrivez à votre collègue Léa pour raconter ce qui change au marché. Écrivez 120 à 150 mots.");
  assert.equal(shipped.instructionsEnglish, "You are writing to your colleague Léa about the market. Write 120 to 150 words.");
  assert.equal(fakes.writing.calls.filter((call) => call.kind === "consigne").length, 1);

  // Worded any other way, the check refuses it, and it goes back for a repair.
  fakes.writing.calls.length = 0;
  fakes.writing.on = (kind) => {
    if (kind !== "consigne") return undefined;
    const first = fakes.writing.calls.filter((call) => call.kind === "consigne").length === 1;
    return JSON.stringify({
      ...JSON.parse(consigne(" suite")),
      instructions: "Racontez à Léa ce que vous pensez de la nouvelle heure du marché du jeudi. Écrivez 120 à 150 mots.",
      ...(first ? { hints: ["Votre phrase commence par un verbe.", "Racontez dans l’ordre."] } : {}),
    });
  };
  const again = await generateActivityAttempt(request(schedule.id, planned.writing));
  const asks = fakes.writing.calls.filter((call) => call.kind === "consigne");
  assert.equal(asks.length, 2);
  assert.match(asks[1].prompt, /prompt_wording/u);
  assert.doesNotMatch(JSON.stringify(again.attempt.exercise), /commence par un verbe/u);
  // The prompt itself no longer offers the sentence to copy.
  assert.doesNotMatch(asks[0].prompt, /phrase complète qui commence/u);
});

// ---------- custom ----------

const customOf = (id: string, skill: Skill) =>
  ({
    id,
    skill,
    title: "À la demande",
    minutes: 20,
    cefrLevel: "B1",
    customTopic: "Un sujet demandé",
    requestedFormat: skill,
    ...(skill === "writing" ? { writingTask: { exam: "tcf", task: "task2" } } : {}),
    ...(skill === "speaking" ? { speakingTask: { exam: "tcf", task: "task2" } } : {}),
    ...(skill === "reading" ? { readingPassageCount: 1, category: "reading" } : {}),
    ...(skill === "listening" ? { listeningPresentation: "dialogue" } : {}),
  }) as unknown as Activity;

for (const skill of SKILLS)
  test(`custom ${skill}: the plan and the attempt take the title and mission of what was made`, async () => {
    flagsOn();
    installFakes();
    const activity = customOf(`custom-${skill}-${++counter}`, skill);
    const schedule = await planWith([activity]);
    const { attempt } = await generateActivityAttempt(request(schedule.id, activity));
    const exercise = attempt.exercise!;
    assert.equal(attempt.activity.title, exercise.title);
    assert.equal(attempt.activity.objective, exercise.activityMission);
    const inPlan = (JSON.parse(await planJson(schedule.id)) as Activity[])[0];
    assert.equal(inPlan.title, exercise.title);
    assert.equal(inPlan.objective, exercise.activityMission);
  });

test("custom one-voice listening without a source fails clearly; a planned one becomes a dialogue", async () => {
  flagsOn();
  const fakes = installFakes(noSource);
  const custom = { ...customOf(`custom-news-${++counter}`, "listening"), listeningPresentation: "news" } as Activity;
  const schedule = await planWith([custom]);
  const before = await planJson(schedule.id);
  const asked = request(schedule.id, custom);
  await assert.rejects(generateActivityAttempt(asked), /Réessayez/u);
  const row = await attemptOf(asked.requestId);
  assert.equal(row.status, "failed");
  assert.equal(row.generatedJson, "");
  assert.equal(await planJson(schedule.id), before, "the plan is untouched");

  fakes.listening.calls.length = 0;
  const planned = { ...plannedOf(`news-${++counter}`).listening, listeningPresentation: "news" } as Activity;
  const second = await planWith([planned]);
  const { attempt } = await generateActivityAttempt(request(second.id, planned));
  assert.equal(attempt.status, "in_progress");
  assert.equal(attempt.activity.listeningPresentation, "dialogue", "what was generated is what the attempt says");
});

// ---------- manual ----------

test("a manual exchange on the v2 flag: same prompt, no job, and a pasted reply saves through the old checks", async () => {
  const { schedule, planned } = await plan("manual");
  const asked = { ...request(schedule.id, planned.reading), provider: "manual" as const };
  const onLegacy = await generateActivityAttempt(asked);
  flagsOn();
  installFakes();
  const onEngine = await generateActivityAttempt(asked);
  assert.equal(onEngine.prompt, onLegacy.prompt);
  const row = await attemptOf(asked.requestId);
  assert.equal(row.status, "pending");
  assert.equal((await jobsOf(row.id)).length, 0);

  // A bad reply is refused as it always was, and the attempt can take another.
  await assert.rejects(generateActivityAttempt({ ...asked, response: "{ broken" }));
  assert.equal((await attemptOf(asked.requestId)).status, "failed");
  const reply = JSON.stringify({ ...oldReading, passages: oldReading.passages.map((passage) => ({ ...passage, englishTranslation: english(passage.text) })) });
  await assert.rejects(generateActivityAttempt({ ...asked, response: JSON.stringify({ ...oldReading, format: "writing" }) }));
  const saved = await generateActivityAttempt({ ...asked, response: reply });
  assert.equal(saved.attempt.exercise?.format, "reading");
  assert.ok((await attemptOf(asked.requestId)).practiceSessionId);
  assert.equal((await jobsOf(row.id)).length, 0, "nothing went through a job");
});

// ---------- saved work ----------

test("old attempts read the same on either flag, and Reprendre and Refaire behave as they do", async () => {
  const { schedule, planned } = await plan("old");
  const old = await oldAttempt(schedule.id, planned.reading, oldReading);
  const failed = await db.scheduledActivityAttempt.create({
    data: { requestId: crypto.randomUUID(), scheduleId: schedule.id, activityId: planned.writing.id, activityJson: JSON.stringify(planned.writing), provider: "gemini", status: "failed", error: "Ancienne panne" },
  });
  const unreadable = await db.scheduledActivityAttempt.create({
    data: { requestId: crypto.randomUUID(), scheduleId: schedule.id, activityId: planned.speaking.id, activityJson: JSON.stringify(planned.speaking), provider: "gemini", status: "in_progress", generatedJson: "{ broken" },
  });
  const viewsOnLegacy = await Promise.all([old, failed, unreadable].map((row) => activityAttemptView(row.id)));
  flagsOn();
  const fakes = installFakes();
  assert.deepEqual(await Promise.all([old, failed, unreadable].map((row) => activityAttemptView(row.id))), viewsOnLegacy);

  // Reprendre on a preparation the old path left failed, under the same request.
  const { attempt } = await generateActivityAttempt(request(schedule.id, planned.writing, failed.requestId));
  assert.equal(attempt.id, failed.id);
  assert.equal(attempt.status, "in_progress");
  assert.equal(attempt.error, null);
  assert.ok(fakes.writing.calls.length);

  // An unreadable attempt is made again, keeping its id.
  const remade = await generateActivityAttempt(request(schedule.id, planned.speaking, unreadable.requestId));
  assert.equal(remade.attempt.id, unreadable.id);
  assert.equal(remade.attempt.unreadable, false);

  // Doing an exercise again copies it, with no job and no call.
  const calls = fakes.reading.calls.length;
  const again = await repeatActivityAttempt({ sourceId: old.id, requestId: crypto.randomUUID() });
  assert.equal((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: again.attempt.id } })).generatedJson, old.generatedJson);
  assert.equal(fakes.reading.calls.length, calls);
  assert.equal((await jobsOf(again.attempt.id)).length, 0);
});

test("a recipe's exercise reads back through the same schema a saved attempt is read with, after a reload", async () => {
  flagsOn();
  installFakes();
  const { schedule, planned } = await plan("reload");
  const heard = await generateActivityAttempt(request(schedule.id, planned.listening));
  flagsOff();
  const view = await activityAttemptView(heard.attempt.id);
  assert.equal(view.unreadable, false);
  assert.equal(view.exercise?.format, "listening");
  assert.deepEqual(view, heard.attempt);
});

// ---------- failure ----------

test("a failure on v2 gives a clear state and loses neither the plan nor progress; Reprendre carries on", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("failure");
  const old = await oldAttempt(schedule.id, planned.reading, oldReading);
  const before = { plan: await planJson(schedule.id), old: await activityAttemptView(old.id) };
  let down = true;
  fakes.reading.on = (kind) => {
    if (kind === "questions" && down) throw new Error("codex-cli exploded: secret detail at line 12");
    return undefined;
  };
  const asked = request(schedule.id, planned.reading);
  await assert.rejects(generateActivityAttempt(asked), (error: Error) => {
    assert.doesNotMatch(error.message, /codex|secret/u, "no provider and no raw error");
    assert.match(error.message, /Réessayez/u);
    return true;
  });
  const row = await attemptOf(asked.requestId);
  assert.equal(row.status, "failed");
  assert.equal(row.leaseToken, null);
  assert.equal(row.generatedJson, "");
  assert.match(row.error ?? "", /Réessayez/u);
  assert.equal(await planJson(schedule.id), before.plan);
  assert.deepEqual(await activityAttemptView(old.id), before.old);
  assert.equal((await activityGenerationProgress(asked.requestId)).stage, "failed");
  const documents = fakes.reading.calls.filter((call) => call.kind === "reading_document").length;

  // The same request carries on: the same attempt and job, and the finished document isn't paid for again.
  down = false;
  const { attempt } = await generateActivityAttempt(asked);
  assert.equal(attempt.id, row.id);
  assert.equal(attempt.status, "in_progress");
  assert.equal(attempt.error, null);
  assert.equal(fakes.reading.calls.filter((call) => call.kind === "reading_document").length, documents);
  assert.equal((await jobsOf(row.id)).length, 1);
});

test("a usage limit says so, and the attempt can still be taken up later", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("limit");
  fakes.reading.on = () => {
    throw new ProviderRateLimitedError({ provider: "codex-cli", model: "fake" });
  };
  const asked = request(schedule.id, planned.reading);
  await assert.rejects(generateActivityAttempt(asked), /limite d’utilisation/u);
  assert.match((await attemptOf(asked.requestId)).error ?? "", /limite d’utilisation/u);
});

test("what fails on its finished result starts afresh on Reprendre, since a retry would fail the same way", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("afresh");
  // A step of the day that needs another format: the recipe finishes, the last rule before saving refuses it.
  const refused = { ...planned.reading, brief: brief("review") } as Activity;
  await db.scheduleDay.updateMany({ where: { scheduleId: schedule.id }, data: { activitiesJson: JSON.stringify([refused]) } });
  const asked = request(schedule.id, refused);
  await assert.rejects(generateActivityAttempt(asked), /Réessayez/u);
  const row = await attemptOf(asked.requestId);
  assert.equal(row.status, "failed");
  assert.equal(row.generatedJson, "");
  assert.equal((await db.generationPart.findFirstOrThrow({ where: { jobId: (await jobsOf(row.id))[0].id, key: "attempt" } })).status, "failed");
  assert.equal(row.practiceSessionId, null, "no side record");
  await db.scheduledActivityAttempt.update({ where: { id: row.id }, data: { activityJson: JSON.stringify(planned.reading) } });
  const { attempt } = await generateActivityAttempt(asked);
  assert.equal(attempt.id, row.id);
  assert.equal(attempt.status, "in_progress");
  assert.deepEqual((await jobsOf(row.id)).map((job) => job.status), ["failed", "completed"], "a new job, the old one kept");
  assert.ok(fakes.reading.calls.filter((call) => call.kind === "reading_document").length === 2);
});

// ---------- the job path ----------

const held = () => {
  let release!: () => void;
  const opened = new Promise<void>((resolve) => (release = resolve));
  return { opened, release };
};

test("Stop on the queue row stops the job; retry goes on from what was finished", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("stop");
  const gate = held();
  fakes.reading.on = async (kind, call) => {
    if (kind === "questions") await Promise.race([gate.opened, new Promise((_, reject) => call.signal?.addEventListener("abort", () => reject(new Error("aborted"))))]);
    return undefined;
  };
  const asked = request(schedule.id, planned.reading);
  const running = runAIJob("Activité de pratique", () => generateActivityAttempt(asked));
  await waitFor("questions call", () => fakes.reading.calls.some((call) => call.kind === "questions"));
  const row = (await listAIQueueJobs()).find((job) => job.label === planned.reading.title && job.status === "processing")!;
  await changeAIQueue("stop", row.id);
  await assert.rejects(running, /arrêtée/u);
  const attempt = await attemptOf(asked.requestId);
  assert.equal(attempt.status, "failed");
  assert.equal(attempt.error, "Génération arrêtée.");
  assert.equal((await jobsOf(attempt.id))[0].status, "stopped");
  const documents = fakes.reading.calls.filter((call) => call.kind === "reading_document").length;

  gate.release();
  fakes.reading.on = undefined;
  const { attempt: done } = await generateActivityAttempt(asked);
  assert.equal(done.status, "in_progress");
  assert.equal(fakes.reading.calls.filter((call) => call.kind === "reading_document").length, documents, "the document is kept");
  assert.equal((await jobsOf(attempt.id)).length, 1, "the same job");
});

test("the queue row takes the activity's name and page, and names the step its job is on", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("steps");
  const gate = held();
  fakes.reading.on = async (kind) => {
    if (kind === "questions") await gate.opened;
    return undefined;
  };
  const asked = request(schedule.id, planned.reading);
  const running = runAIJob("Activité en étapes", () => generateActivityAttempt(asked));
  const row = async () => (await listAIQueueJobs()).find((job) => job.label === planned.reading.title && job.href?.includes(schedule.id));
  await waitFor("its first step", async () => (await row())?.steps?.some((step) => step.state === "running"));
  assert.deepEqual((await row())!.activity, { skill: "reading", work: "making" });
  assert.deepEqual((await row())!.steps, [
    { label: "Rédaction", state: "running" },
    { label: "Vérification", state: "todo" },
    { label: "Enregistrement", state: "todo" },
  ]);
  gate.release();
  await running;
  assert.ok((await row())!.steps!.every((step) => step.state === "done"));
});

test("pause on the queue row holds the job with no further call, and resume finishes it", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("pause");
  const gate = held();
  fakes.reading.on = async (kind) => {
    if (kind === "reading_document") await gate.opened;
    return undefined;
  };
  const asked = request(schedule.id, planned.reading);
  const running = runAIJob("Activité en pause", () => generateActivityAttempt(asked));
  await waitFor("document call", () => fakes.reading.calls.length === 1);
  const row = (await listAIQueueJobs()).find((job) => job.label === planned.reading.title && job.href?.includes(schedule.id))!;
  await changeAIQueue("pause", row.id);
  const attemptRow = await attemptOf(asked.requestId);
  await waitFor("job pausing", async () => ["pausing", "paused"].includes((await jobsOf(attemptRow.id))[0].status));
  gate.release();
  await waitFor("job paused", async () => (await jobsOf(attemptRow.id))[0].status === "paused");
  await sleep(300);
  assert.equal(fakes.reading.calls.length, 1, "no call while paused");
  assert.equal((await attemptOf(asked.requestId)).status, "generating", "the attempt keeps waiting");
  await changeAIQueue("resume", row.id);
  const { attempt } = await running;
  assert.equal(attempt.status, "in_progress");
});

test("an attempt another run holds is left alone, with no job and no call", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("held");
  const asked = request(schedule.id, planned.writing);
  const row = await db.scheduledActivityAttempt.create({
    data: { requestId: asked.requestId, scheduleId: schedule.id, activityId: planned.writing.id, activityJson: JSON.stringify(planned.writing), provider: "gemini", status: "generating", leaseToken: "the-old-path", leaseUntil: new Date(Date.now() + 60_000) },
  });
  await assert.rejects(generateActivityAttempt(asked), /déjà en préparation/u);
  assert.equal((await jobsOf(row.id)).length, 0);
  assert.equal(fakes.writing.calls.length, 0);
  assert.equal((await attemptOf(asked.requestId)).leaseToken, "the-old-path");
});

test("a run that lost the attempt saves nothing: no exercise and no side record", async () => {
  const { schedule, planned } = await plan("lost");
  const row = await db.scheduledActivityAttempt.create({
    data: { requestId: crypto.randomUUID(), scheduleId: schedule.id, activityId: planned.reading.id, activityJson: JSON.stringify(planned.reading), provider: "gemini", status: "failed" },
  });
  const before = await db.practiceSession.count({ where: { reference: row.id } });
  await assert.rejects(saveGeneratedExercise({ attemptId: row.id, claim: { status: "generating" }, activity: planned.reading, exercise: oldReading as never }), /interrompue/u);
  await assert.rejects(saveGeneratedExercise({ attemptId: row.id, claim: { leaseToken: "someone-else" }, activity: planned.reading, exercise: oldReading as never }), /interrompue/u);
  assert.equal((await attemptOf(row.requestId)).generatedJson, "");
  assert.equal(await db.practiceSession.count({ where: { reference: row.id } }), before);
});

test("a double request makes one attempt and one job, and pays once", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("double");
  const asked = request(schedule.id, planned.writing);
  const both = await Promise.allSettled([generateActivityAttempt(asked), generateActivityAttempt(asked)]);
  const done = both.filter((item) => item.status === "fulfilled");
  assert.ok(done.length >= 1, "at least one request gets the attempt");
  for (const item of both)
    if (item.status === "rejected") assert.match((item.reason as Error).message, /déjà en préparation/u);
  assert.equal(await db.scheduledActivityAttempt.count({ where: { requestId: asked.requestId } }), 1);
  const row = await attemptOf(asked.requestId);
  assert.equal((await jobsOf(row.id)).length, 1);
  assert.equal(fakes.writing.calls.filter((call) => call.kind === "consigne").length, 1);
  assert.equal(await db.writingPrompt.count({ where: { id: row.writingPromptId! } }), 1);
});

test("a request that read the attempt before the job finished makes no second job and no second call", async () => {
  // The race of the double request, forced: the second request read the attempt while it was
  // still unsaved, then stalled (a busy database) until the first one's job had finished and
  // saved. It reaches the engine with that old reading and finds the job completed.
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("stalled");
  const asked = request(schedule.id, planned.writing);
  const stale = await db.scheduledActivityAttempt.upsert({
    where: { requestId: asked.requestId },
    update: {},
    create: { requestId: asked.requestId, scheduleId: schedule.id, activityId: planned.writing.id, activityJson: JSON.stringify(planned.writing), provider: "gemini" },
  });
  await generateActivityAttempt(asked);
  const saved = await attemptOf(asked.requestId);
  assert.equal(saved.status, "in_progress");
  assert.equal((await jobsOf(saved.id)).length, 1);
  const gathered = { threadContext: "", recent: [], worked: [], storyVersions: [], sameDay: [], availableScenes: [], preferredScenes: [] };
  await generateOnEngine({ attempt: stale, activity: planned.writing, provider: "gemini", gathered });
  assert.equal((await jobsOf(saved.id)).length, 1, "no second job");
  assert.equal(fakes.writing.calls.filter((call) => call.kind === "consigne").length, 1, "no second call");
  const after = await attemptOf(asked.requestId);
  assert.equal(after.generatedJson, saved.generatedJson, "the saved exercise is not replaced");
  assert.equal(after.status, "in_progress");
  assert.equal(after.leaseToken, null, "no lease is left behind");
  assert.equal(await db.writingPrompt.count({ where: { id: after.writingPromptId! } }), 1);
});

test("a request that follows a running job after it saved leaves the saved attempt alone", async () => {
  // The follow branch of the same race, forced: the job is still on the queue (or finishing), the
  // attempt is already saved, and a request that read it earlier arrives. It must not put the saved
  // attempt back to « generating » under a new lease for 15 minutes, nor wake the job to a new call.
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("follow-saved");
  const saved = await oldAttempt(schedule.id, planned.reading, oldReading, { status: "in_progress", completedAt: null, responseJson: "{}" });
  const empty = { threadContext: "", recent: [], worked: [], storyVersions: [], sameDay: [], availableScenes: [], preferredScenes: [] };
  const jobId = await enqueueGenerationJob({ owner: ownerOfAttempt(saved.id), recipe: "reading", provider: "codex-cli", input: activityJobInput(planned.reading, saved.requestId, empty, null) });
  const stale = { id: saved.id, requestId: saved.requestId, leaseToken: null, leaseUntil: null };
  await generateOnEngine({ attempt: stale, activity: planned.reading, provider: "codex-cli", gathered: empty });
  const after = await attemptOf(saved.requestId);
  assert.equal(after.status, "in_progress", "a saved attempt is not generating again");
  assert.equal(after.leaseToken, null);
  assert.equal(after.leaseUntil, null);
  assert.equal(after.generatedJson, saved.generatedJson);
  await waitFor("job end", async () => ["completed", "failed", "stopped"].includes((await db.generationJob.findUniqueOrThrow({ where: { id: jobId } })).status));
  assert.equal(fakes.reading.calls.length, 0, "no call");
  assert.equal((await attemptOf(saved.requestId)).status, "in_progress");
});

test("a second request while the job runs follows it, and gets the same attempt", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("follow");
  const gate = held();
  fakes.writing.on = async () => {
    await gate.opened;
    return undefined;
  };
  const asked = request(schedule.id, planned.writing);
  const first = generateActivityAttempt(asked);
  await waitFor("first call", () => fakes.writing.calls.length === 1);
  const second = generateActivityAttempt(asked);
  await sleep(100);
  gate.release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.attempt.id, b.attempt.id);
  assert.equal((await jobsOf(a.attempt.id)).length, 1);
  assert.equal(fakes.writing.calls.length, 1);
});

test("the job saves by itself: nobody needs to be waiting, as after a restart", async () => {
  flagsOn();
  installFakes();
  const { schedule, planned } = await plan("alone");
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: crypto.randomUUID(),
      scheduleId: schedule.id,
      activityId: planned.reading.id,
      activityJson: JSON.stringify(planned.reading),
      provider: "codex-cli",
      status: "generating",
      leaseToken: "old-run",
      leaseUntil: new Date(Date.now() + 60_000),
    },
  });
  const empty = { threadContext: "", recent: [], worked: [], storyVersions: [], sameDay: [], availableScenes: [], preferredScenes: [] };
  const id = await enqueueGenerationJob({ owner: ownerOfAttempt(row.id), recipe: "reading", provider: "codex-cli", input: activityJobInput(planned.reading, row.requestId, empty, null) });
  await waitFor("job end", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "completed");
  const saved = await attemptOf(row.requestId);
  assert.equal(saved.status, "in_progress");
  assert.ok(saved.practiceSessionId);
  assert.equal((await db.generationPart.findFirstOrThrow({ where: { jobId: id, key: "attempt" } })).status, "completed");
});

test("a job whose attempt stopped waiting, as when a flag moved back, makes no call and saves nothing", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("stale");
  const row = await oldAttempt(schedule.id, planned.reading, oldReading, { status: "in_progress" });
  const empty = { threadContext: "", recent: [], worked: [], storyVersions: [], sameDay: [], availableScenes: [], preferredScenes: [] };
  const id = await enqueueGenerationJob({ owner: ownerOfAttempt(row.id), recipe: "reading", provider: "codex-cli", input: activityJobInput(planned.reading, row.requestId, empty, null) });
  await waitFor("job end", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "failed");
  assert.equal(fakes.reading.calls.length, 0);
  assert.equal((await attemptOf(row.requestId)).generatedJson, row.generatedJson);
});

test("prepare-ahead: each activity is one background job with a saved outcome and a queue row", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule, planned } = await plan("prepare");
  fakes.listening.on = (kind) => {
    if (kind === "listening_plan") throw new Error("panne");
    return undefined;
  };
  const report = await prepareUpcomingActivities("codex-cli");
  assert.equal(report.prepared.length + report.failed.length, 4);
  assert.deepEqual(report.failed.map((item) => item.activityId), [planned.listening.id]);
  const rows = await db.scheduledActivityAttempt.findMany({ where: { scheduleId: schedule.id } });
  assert.equal(rows.length, 4);
  for (const row of rows) {
    assert.match(row.requestId, /^prep-/u);
    const jobs = await jobsOf(row.id);
    assert.equal(jobs.length, 1);
    assert.equal(JSON.parse(jobs[0].telemetryJson).background, true, "learner work goes first");
    assert.equal(jobs[0].status, row.activityId === planned.listening.id ? "failed" : "completed", "the outcome is saved");
    assert.equal(row.status, row.activityId === planned.listening.id ? "failed" : "in_progress");
  }
  const queue = await listAIQueueJobs();
  assert.ok(queue.some((job) => job.label === planned.reading.title), "the job bar shows it");
});

test("« Stop all » stops running jobs and the next activities, including a job nobody follows", async () => {
  flagsOn();
  const fakes = installFakes();
  const { schedule } = await plan("stopall");
  await setQueueConcurrency(1);
  try {
    const stopping = new Promise<void>((resolve) => {
      for (const skill of SKILLS)
        fakes[skill].on = async (_kind, call) => {
          resolve();
          await new Promise((_, reject) => call.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
          return undefined;
        };
    });
    const preparing = prepareUpcomingActivities("codex-cli");
    await stopping;
    await changeAIQueue("stop");
    const report = await preparing;
    assert.equal(report.prepared.length, 0);
    assert.equal(report.failed.length, 1);
    assert.equal(report.skipped.length, 3);
    const rows = await db.scheduledActivityAttempt.findMany({ where: { scheduleId: schedule.id } });
    assert.equal(rows.length, 1, "no attempt was started for the others");
    assert.equal(rows[0].status, "failed");
    assert.equal(rows[0].error, "Génération arrêtée.");
    const calls = SKILLS.reduce((sum, skill) => sum + fakes[skill].calls.length, 0);
    await sleep(400);
    assert.equal(SKILLS.reduce((sum, skill) => sum + fakes[skill].calls.length, 0), calls, "no call after the stop");
  } finally {
    await setQueueConcurrency(3);
  }

  // A job with nobody following it, as one resumed after a restart would be.
  const planned = plannedOf(`orphan-${++counter}`);
  const second = await planWith([planned.reading]);
  const row = await db.scheduledActivityAttempt.create({
    data: { requestId: crypto.randomUUID(), scheduleId: second.id, activityId: planned.reading.id, activityJson: JSON.stringify(planned.reading), provider: "codex-cli", status: "generating", leaseToken: "x", leaseUntil: new Date(Date.now() + 60_000) },
  });
  const empty = { threadContext: "", recent: [], worked: [], storyVersions: [], sameDay: [], availableScenes: [], preferredScenes: [] };
  const id = await enqueueGenerationJob({ owner: ownerOfAttempt(row.id), recipe: "reading", provider: "codex-cli", input: activityJobInput(planned.reading, row.requestId, empty, null) });
  await changeAIQueue("stop");
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "stopped");
  assert.equal((await attemptOf(row.requestId)).error, "Génération arrêtée.");
});

// ---------- how the learner is addressed ----------

const addressOfTurns = (prompt: string) => prompt.split("\n").filter((text) => /ses répliques/u.test(text) && /(féminin|masculin|évitent)/u.test(text));

test("the address setting: unset keeps the avoidance rule, a choice replaces it, with no extra call", async () => {
  flagsOn();
  const fakes = installFakes();
  assert.equal(await savedLearnerAddress(), null);
  const { schedule, planned } = await plan("address");
  await generateActivityAttempt(request(schedule.id, planned.speaking));
  const unset = fakes.speaking.calls.find((call) => call.kind === "speaking_turns")!.prompt;
  assert.match(addressOfTurns(unset).join(), /évitent les formes qui le marquent/u);
  const callsUnset = fakes.speaking.calls.length;
  for (const [address, expected] of [["feminine", /L’élève est une femme.*« ravie »/u], ["masculine", /L’élève est un homme.*« ravi »/u]] as const) {
    await saveLearnerAddress(address);
    assert.equal(await savedLearnerAddress(), address);
    fakes.speaking.calls.length = 0;
    fakes.speaking.variant = ` ${address}`;
    await generateActivityAttempt(request(schedule.id, planned.speaking));
    assert.equal(fakes.speaking.calls.length, callsUnset, "no extra call");
    for (const kind of ["speaking_situation", "speaking_turns", "speaking_notes"]) {
      const prompt = fakes.speaking.calls.find((call) => call.kind === kind)!.prompt;
      assert.match(prompt, expected, kind);
      assert.doesNotMatch(prompt, /évitent les formes/u, kind);
    }
  }
  await saveLearnerAddress(null);
  assert.equal(await savedLearnerAddress(), null);
  // Other skills don't change with it.
  fakes.writing.calls.length = 0;
  await saveLearnerAddress("feminine");
  await generateActivityAttempt(request(schedule.id, planned.writing));
  assert.doesNotMatch(fakes.writing.calls.map((call) => call.prompt).join("\n"), /L’élève est une femme/u);
  await saveLearnerAddress(null);
});
