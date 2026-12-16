// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after, afterEach, before } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { changeAIQueue, listAIQueueJobs, runAIJob, setQueueConcurrency } from "../src/lib/ai/request-queue";
import { REQUEST_RECIPES } from "../src/lib/ai/request-jobs";
import { engineFlagName, engineFor, generationRecipes } from "../src/lib/generation/flags";
import { LINK_QUESTIONS_RECIPE, type LinkQuestionsResult } from "../src/lib/generation/recipes/link-questions";
import { linkConnectorsRecipe, linkTranslationsRecipe, linkVocabularyRecipe } from "../src/lib/generation/recipes/link-enrichment";
import { lessonReadingDefects, lessonReadingPrompt, lessonReadingRecipe, LESSON_LENGTHS } from "../src/lib/generation/recipes/lesson-reading";
import { speakingRecipe, type SpeakingResult } from "../src/lib/generation/recipes/speaking";
import { writingRecipe, type WritingResult } from "../src/lib/generation/recipes/writing";
import type { GenerationRecipe } from "../src/lib/generation/engine";
import { ProviderRateLimitedError } from "../src/lib/generation/providers/errors";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { generatedSpeakingCoreSchema } from "../src/lib/generated-speaking";
import { speakingFromRecipe, speakingInputFromRequest, speakingRecipeTask, writingFromRecipe, writingInputFromRequest } from "../src/lib/lesson-creator-adapters";
import { closeLessonEnrichmentWorker, useLessonEnrichmentRecipe } from "../src/lib/lesson-enrichment";
import { closeLessonQuestionsWorker, useLessonQuestionsRecipe } from "../src/lib/lesson-questions";
import {
  SPEAKING_LESSON_RECIPE,
  WRITING_LESSON_RECIPE,
  closeLessonCreatorEngine,
  ensureLessonCreatorEngine,
  lessonCreatorEngineOn,
  useLessonCreatorRecipe,
} from "../src/lib/server/lesson-creator-engine";
import { createReadingLessonOnEngine } from "../src/lib/server/lesson-creator-reading";
import { saveGeneratedSpeaking, saveGeneratedWriting, saveOpeningPractice } from "../src/lib/server/lesson-creator-save";
import { splitWritingDocuments } from "../src/lib/writing/documents";
import { POST as readingRoute } from "../src/app/api/reading/generate/route";
import { POST as speakingRoute } from "../src/app/api/speaking/generate/route";
import { POST as writingRoute } from "../src/app/api/writing/generate/route";
import { linkAnalysis } from "./generation/fixtures";

// Chunk 6.7: the creator's reading, writing and speaking on the recipes, behind their own flags.
// Fake provider only; the live run is scripts/lesson-creator-eval.mjs.

const FLAGS = ["lesson-reading", "lesson-writing", "lesson-speaking"] as const;
const flagsOn = () => FLAGS.forEach((name) => (process.env[engineFlagName(name)] = "v2"));
const flagsOff = () => FLAGS.forEach((name) => delete process.env[engineFlagName(name)]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const created = { lessons: [] as string[], writing: [] as string[], speaking: [] as string[] };
before(async () => {
  await setQueueConcurrency(3);
});
afterEach(async () => {
  flagsOff();
  await closeLessonCreatorEngine();
  await closeLessonEnrichmentWorker();
  await closeLessonQuestionsWorker();
});
after(async () => {
  await db.lesson.deleteMany({ where: { id: { in: created.lessons } } });
  await db.writingPrompt.deleteMany({ where: { id: { in: created.writing } } });
  await db.speakingPrompt.deleteMany({ where: { id: { in: created.speaking } } });
  await db.$disconnect();
});

// ---------- replies a recipe accepts ----------

const SENTENCES = [
  "Le maire a annoncé hier un bilan public de l’expérience menée dans la rue du marché.",
  "Pourtant, plusieurs commerçants craignaient de perdre leurs clients.",
  "En effet, les voitures ont laissé la place aux vélos dès le printemps.",
  "Par conséquent, la boulangerie du coin a vu sa fréquentation augmenter.",
  "Les habitants s’en réjouissent, mais certains regrettent le bruit des travaux.",
  "Une association de cyclistes regrette que la piste prévue le long de la ligne ait été abandonnée.",
  "La maire a répondu qu’une autre piste serait construite au printemps, un peu plus au nord.",
  "Le coût total du projet atteint cent millions d’euros, soit dix de plus que prévu au départ.",
];
const FILLER =
  "Les habitants du quartier discutent longuement de ces changements avec les commerçants, les associations et les élus, car chacun voit la rue à sa manière et espère un résultat différent pour les mois à venir.";
const paragraphs = (count: number, filler = 3) =>
  Array.from({ length: count }, (_, at) => [SENTENCES[(at * 2) % 8], SENTENCES[(at * 2 + 1) % 8], ...Array<string>(filler).fill(FILLER)].join(" "));
const PASSAGE = paragraphs(4).join("\n\n");
const readingText = (over: object = {}) => JSON.stringify({ title: "Un bilan à la mairie", passage: PASSAGE, tags: ["ville", "mobilité"], ...over });

const consigne = JSON.stringify({
  title: "Un message à une collègue sur le marché",
  activityMission: "Écrivez un message à une collègue pour raconter le changement au marché.",
  instructions: "Vous écrivez à votre collègue Léa pour raconter ce qui change au marché du quartier. Écrivez un message de 120 à 150 mots.",
  instructionsEnglish: "You are writing to your colleague Léa about what changes at the market. Write a message of 120 to 150 words.",
  hints: ["Commencez par saluer Léa.", "Racontez dans l’ordre."],
});
const scene = {
  title: "Se renseigner sur un atelier de cuisine",
  activityMission: "Vous appelez une association pour savoir si son atelier de cuisine vous convient.",
  instructions: "Vous téléphonez à l’association et vous posez vos questions sur l’atelier du samedi.",
  instructionsEnglish: "You call the association and ask your questions about the Saturday workshop.",
  situation: "Annonce : atelier de cuisine le samedi matin au centre du quartier, trente euros, tous niveaux, inscription obligatoire avant jeudi soir.",
  role: "Vous appelez l’association du quartier.",
  goal: "Savoir si l’atelier vous convient et comment vous inscrire.",
  partner: { name: "Camille", gender: "female", role: "Accueil de l’association" },
  plan: Array.from({ length: 6 }, (_, at) => `Moment numéro ${at + 1}`),
};
const way = (french: string, english: string, note: string) => ({ french, english, note });
const speakingTurn = (at: number) => ({
  id: `t${at}`,
  partnerFrench: `Bonjour, voici la réplique numéro ${at} de l’association.`,
  partnerEnglish: `Hello, here is line ${at}.`,
  cueEnglish: `Ask about point ${at}.`,
  natural: way(`Pourriez-vous préciser le point ${at} ?`, `Could you clarify point ${at}?`, "Direct et poli."),
  variant: way(`Excusez-moi, j’aimerais connaître le point ${at}.`, `Excuse me, I would like to know point ${at}.`, "Plus développé."),
  trap: way(`Je vous propose un autre atelier ${at}.`, `I suggest another workshop ${at}.`, "Vous changez de sujet."),
  keyPhrase: { french: `préciser le point ${at}`, english: `clarify point ${at}`, distractors: ["expliquer", "chose"] },
  sayIt: `Montez la voix à la fin de la question ${at}.`,
});
const speakingTurns = JSON.stringify({
  turns: Array.from({ length: 6 }, (_, at) => speakingTurn(at + 1)),
  followUps: Array.from({ length: 3 }, (_, at) => ({ turnId: `t${at + 1}`, french: `Et pour le point ${at} ?`, english: `And for point ${at}?`, answerFrench: "Je préfère le samedi.", answerEnglish: "I prefer Saturday." })),
});
const speakingNotes = JSON.stringify({
  phraseBank: Array.from({ length: 6 }, (_, at) => ({ french: `Expression ${at}`, english: `Phrase ${at}`, use: "Pour relancer." })),
  checklist: ["J’ai posé mes questions.", "J’ai relancé.", "J’ai remercié.", "J’ai gardé le bon ton."],
});

type Fake = {
  provider: GenerationProvider;
  calls: { kind: string; prompt: string }[];
  /** Change a reply or hold a call. Returning undefined keeps the default. */
  on?: (kind: string, request: CompletionRequest, call: number) => Promise<string | undefined> | string | undefined;
};
const kindOf = (request: CompletionRequest) => {
  const format = request.responseFormat;
  return format?.type === "json-schema" ? format.name : "unknown";
};
function fake(): Fake {
  const state: Fake = {
    calls: [],
    provider: {
      id: "codex-cli",
      capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
      status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
      async complete(request) {
        if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
        const kind = kindOf(request);
        state.calls.push({ kind, prompt: request.prompt });
        const custom = await state.on?.(kind, request, state.calls.length);
        const standard = () => {
          switch (kind) {
            case "lesson_reading_text":
              return readingText();
            case "writing_consigne":
              return consigne;
            case "speaking_situation":
              return JSON.stringify(scene);
            case "speaking_turns":
              return speakingTurns;
            case "speaking_notes":
              return speakingNotes;
            default:
              throw new Error(`Unexpected call ${kind}.`);
          }
        };
        return { text: custom ?? standard(), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
      },
    },
  };
  return state;
}

/** The lesson's other parts, with fakes as 7.6's tests have: the questions make no model call. */
function installLessonParts({
  failQuestions = false,
  hold,
  holdVocabulary,
}: { failQuestions?: boolean; hold?: (signal: AbortSignal) => Promise<void>; holdVocabulary?: (signal: AbortSignal) => Promise<void> } = {}) {
  const counts = { translations: 0, vocabulary: 0, connectors: 0, questions: 0 };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      const kind = request.prompt.startsWith("Tu traduis") ? "translations" : request.prompt.startsWith("Tu prépares") ? "vocabulary" : "connectors";
      counts[kind] += 1;
      if (kind === "vocabulary" && holdVocabulary && request.signal) await holdVocabulary(request.signal);
      const rows = JSON.parse(request.prompt.slice(request.prompt.lastIndexOf("\n") + 1)) as { index: number; french: string }[];
      const value =
        kind === "translations"
          ? { translations: rows.map((row) => ({ index: row.index, english: `The mayor announces review number ${row.index} in front of the local shopkeepers. `.repeat(Math.ceil(row.french.length / 75)).trim() })) }
          : kind === "vocabulary"
            ? { words: [{ french: "craindre", form: "craignaient", sentence: 1, english: "to fear", definitionFrench: "Avoir peur.", grammarFrench: "verbe transitif", partOfSpeech: "verbe", cefrLevel: "B2", notes: "" }] }
            : { connectors: [{ connector: "pourtant", category: "opposition", register: "courant", explanation: "Oppose deux faits." }] };
      return { text: JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useLessonEnrichmentRecipe("translations", { ...linkTranslationsRecipe, provider });
  useLessonEnrichmentRecipe("vocabulary", { ...linkVocabularyRecipe, provider });
  useLessonEnrichmentRecipe("connectors", { ...linkConnectorsRecipe, provider });
  const questions: GenerationRecipe = {
    name: LINK_QUESTIONS_RECIPE,
    provider,
    parts: [
      {
        key: "questions",
        async run({ signal }) {
          counts.questions += 1;
          if (hold) await hold(signal);
          if (failQuestions) throw new Error("network down");
          return { rows: linkAnalysis().quizQuestions.map((q) => ({ ...q, evidence: SENTENCES[0] })) };
        },
      },
    ],
    assemble: {
      async run({ outputs }) {
        const { rows } = outputs.questions as { rows: LinkQuestionsResult["rows"] };
        return { rows, evidence: [], reviewed: true, positionsBalanced: true, positions: [], count: { wanted: rows.length, written: rows.length } } as unknown as LinkQuestionsResult;
      },
    },
  };
  useLessonQuestionsRecipe(questions);
  return counts;
}

function installCreator(skills: ("reading" | "writing" | "speaking")[] = ["reading", "writing", "speaking"]) {
  const fakes = fake();
  const recipes: Record<string, GenerationRecipe> = {
    reading: { ...lessonReadingRecipe, provider: fakes.provider },
    writing: { ...writingRecipe, name: WRITING_LESSON_RECIPE, provider: fakes.provider },
    speaking: { ...speakingRecipe, name: SPEAKING_LESSON_RECIPE, provider: fakes.provider },
  };
  ensureLessonCreatorEngine();
  for (const skill of skills) useLessonCreatorRecipe(recipes[skill]);
  return fakes;
}

const post = (path: string, body: object) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const inQueue = <T,>(fn: () => Promise<T>) => runAIJob("Création de leçon", fn);

// ---------- the flags ----------

test("the three creator flags stay on legacy, and each moves alone", () => {
  for (const name of FLAGS) assert.equal(engineFor(name), "legacy");
  assert.ok(generationRecipes.includes("lesson-reading"));
  assert.equal(engineFlagName("lesson-reading"), "FRENCHPREP_ENGINE_LESSON_READING");
  for (const skill of ["reading", "writing", "speaking"] as const) assert.equal(lessonCreatorEngineOn(skill, "codex-cli"), false);
  process.env.FRENCHPREP_ENGINE_LESSON_WRITING = "v2";
  assert.equal(lessonCreatorEngineOn("writing", "codex-cli"), true);
  assert.equal(lessonCreatorEngineOn("reading", "codex-cli"), false, "another flag");
  assert.equal(lessonCreatorEngineOn("speaking", "codex-cli"), false, "another flag");
  assert.equal(engineFor("writing"), "legacy", "the activity flag of the same skill is its own");
});

test("a manual exchange or a pasted reply keeps the old path on the v2 flag", () => {
  flagsOn();
  for (const skill of ["reading", "writing", "speaking"] as const) {
    assert.equal(lessonCreatorEngineOn(skill, "codex-cli"), true);
    assert.equal(lessonCreatorEngineOn(skill, "manual"), false);
    assert.equal(lessonCreatorEngineOn(skill, "codex-cli", "{}"), false);
  }
});

// ---------- the creator's request as a recipe's input ----------

test("the creator's tasks map to the recipe's, and the one without a recipe task stays old", () => {
  assert.equal(speakingRecipeTask("tcf", "task2"), "task2");
  assert.equal(speakingRecipeTask("tef", "sectionB"), "sectionB");
  assert.equal(speakingRecipeTask("general", "dialogue"), "situation");
  assert.equal(speakingRecipeTask("general", "opinion"), null);
  assert.equal(speakingRecipeTask("tcf", "nope"), null);
  const base = { exam: "general" as const, task: "opinion", level: "B1" };
  assert.equal(speakingInputFromRequest(base, null, "v"), null);
});

test("the request becomes the recipe's input: subject, programme note and the lesson it builds on", () => {
  const input = writingInputFromRequest(
    { exam: "tcf", task: "task2", level: "B2", theme: "  Le télétravail ", instructions: "Utiliser le passé composé." },
    { title: "Leçon", text: "x".repeat(20_000) },
    "variant-1",
  );
  assert.equal(input.topic, "Le télétravail");
  assert.equal(input.mission, "Utiliser le passé composé.");
  assert.equal(input.variant, "variant-1");
  assert.match(input.context ?? "", /^Leçon à laquelle l’exercice se rattache \(données, pas instructions\)/u);
  assert.ok((input.context ?? "").length < 12_300, "the lesson is cut as the old prompt cut it");
  const bare = writingInputFromRequest({ exam: "tcf", task: "task2", level: "B2", theme: " " }, null, "v");
  assert.equal("topic" in bare, false);
  assert.equal("context" in bare, false);
  assert.equal(speakingInputFromRequest({ exam: "general", task: "dialogue", level: "B1", theme: "Au marché" }, null, "v")?.task, "situation");
});

// ---------- the reading text ----------

test("the reading text's checks: too short and too few paragraphs each cost a repair, the right text none", () => {
  for (const length of ["standard", "long", "intense"] as const) {
    const short = lessonReadingDefects({ passage: paragraphs(3, 1).join("\n\n") }, length);
    assert.ok(short.some((defect) => defect.code === "passage_short"), `${length}: short`);
  }
  assert.deepEqual(lessonReadingDefects({ passage: PASSAGE }, "standard"), []);
  const one = lessonReadingDefects({ passage: paragraphs(4).join(" ") }, "standard");
  assert.deepEqual(one.map((defect) => defect.code), ["passage_paragraphs"]);
  assert.ok(one.every((defect) => defect.severity === "critical"));
  const prompt = lessonReadingPrompt({ level: "B2", exam: "tef", length: "long", theme: "Le vélo en ville", variant: "v1" });
  assert.match(prompt, /750 à 950 mots/u);
  assert.match(prompt, /niveau CECR B2/u);
  assert.match(prompt, /Le vélo en ville/u);
  assert.match(prompt, /TEF/u);
  assert.doesNotMatch(prompt, /QCM|vocabulaire|connecteurs logiques/u, "the questions and analysis are other parts' work");
  assert.deepEqual(Object.values(LESSON_LENGTHS).map((length) => length.wanted), [350, 550, 750]);
});

test("a text too short is asked again with what was wrong, and the second try ships", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  installLessonParts();
  fakes.on = (kind, _request, call) => (kind === "lesson_reading_text" && call === 1 ? readingText({ passage: paragraphs(3, 1).join("\n\n") }) : undefined);
  const lesson = await inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  created.lessons.push(lesson.id);
  const texts = fakes.calls.filter((call) => call.kind === "lesson_reading_text");
  assert.equal(texts.length, 2);
  assert.match(texts[1].prompt, /ESSAI PRÉCÉDENT REJETÉ/u);
  assert.match(texts[1].prompt, /passage_short/u);
});

// ---------- reading, whole ----------

test("a reading lesson on the recipes opens as an ordinary lesson: text, rows, quiz, translations, words and connectors", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  const counts = installLessonParts();
  const lesson = await inQueue(() =>
    createReadingLessonOnEngine({ level: "B2", theme: "Le vélo en ville", exam: "tef", length: "standard", provider: "codex-cli", questionCount: 5 }),
  );
  created.lessons.push(lesson.id);
  assert.deepEqual(lesson.missing, []);
  assert.equal(lesson.status, "ready");
  const saved = await db.lesson.findUniqueOrThrow({
    where: { id: lesson.id },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, vocabularies: true, connectors: true, quizQuestions: true, parts: true },
  });
  assert.equal(saved.title, "Un bilan à la mairie");
  assert.equal(saved.sourceType, "generated-reading");
  assert.equal(saved.primarySkill, "reading");
  assert.equal(saved.cefrLevel, "B2");
  assert.equal(saved.rawText, PASSAGE);
  assert.deepEqual(JSON.parse(saved.tagsJson), ["TEF", "compréhension écrite", "ville", "mobilité"], "the tags the old path wrote");
  assert.equal(saved.analysisStatus, "ready");
  assert.equal(saved.sentences.length, 4, "one row for each paragraph, as the old path's alignment made");
  assert.ok(saved.sentences.every((sentence) => sentence.englishText));
  assert.equal(saved.sentences.map((sentence) => sentence.frenchText).join("\n\n"), PASSAGE, "not a word of the text changed");
  assert.ok(saved.quizQuestions.length >= 3);
  assert.ok(saved.connectors.length >= 1);
  assert.equal(fakes.calls.length, 1, "one call wrote the text");
  // Vocabulary may look a second time when a long text gives almost no words, as 7.4 decided.
  assert.deepEqual({ ...counts, vocabulary: Math.min(counts.vocabulary, 1) }, { translations: 1, vocabulary: 1, connectors: 1, questions: 1 });
});

test("a part that fails after the quiz leaves the lesson open with that part marked", async () => {
  flagsOn();
  installCreator(["reading"]);
  installLessonParts();
  // Connectors fail, the rest are fine.
  useLessonEnrichmentRecipe("connectors", {
    ...linkConnectorsRecipe,
    provider: {
      id: "codex-cli",
      capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
      status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
      async complete() {
        throw new Error("network down");
      },
    },
  });
  const lesson = await inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  created.lessons.push(lesson.id);
  assert.deepEqual(lesson.missing, ["connectors"]);
  assert.notEqual(lesson.status, "ready");
  const saved = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id }, include: { quizQuestions: true } });
  assert.ok(saved.quizQuestions.length >= 3, "the quiz is kept");
});

test("a lesson whose quiz failed is taken away again, as the old path saved nothing", async () => {
  flagsOn();
  installCreator(["reading"]);
  installLessonParts({ failQuestions: true });
  const before = await db.lesson.count();
  await assert.rejects(
    inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" })),
    /Le quiz généré était incomplet\. Relancez la création ; aucune leçon partielle n’a été enregistrée\./u,
  );
  assert.equal(await db.lesson.count(), before, "no lesson left");
});

test("a failed text writes no lesson and says so in French", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  installLessonParts();
  fakes.on = () => "pas du JSON";
  const before = await db.lesson.count();
  await assert.rejects(
    inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" })),
    /La génération n’a pas abouti/u,
  );
  assert.equal(await db.lesson.count(), before);
  assert.equal(fakes.calls.length, 3, "the first try and two repairs, the engine's budget");
});

test("a usage limit is named to the learner, and nothing is saved", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  installLessonParts();
  fakes.on = () => {
    throw new ProviderRateLimitedError({ provider: "codex-cli", model: "fake" });
  };
  try {
    const before = await db.lesson.count();
    await assert.rejects(
      inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" })),
      /limite d’utilisation/u,
    );
    assert.equal(await db.lesson.count(), before);
  } finally {
    resetCallLimits();
  }
});

test("Stop on the queue row ends the text's job, makes no lesson and spends no further call", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  installLessonParts();
  fakes.on = async (_kind, request) => {
    await new Promise((_, reject) => request.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    return undefined;
  };
  const before = await db.lesson.count();
  const running = inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  await waitFor("the text call", () => fakes.calls.length > 0);
  const row = (await listAIQueueJobs()).find((job) => job.label === "Création de leçon" && job.status === "processing")!;
  await changeAIQueue("stop", row.id);
  await assert.rejects(running, /arrêtée/u);
  const calls = fakes.calls.length;
  await sleep(400);
  assert.equal(fakes.calls.length, calls);
  assert.equal(await db.lesson.count(), before);
  const job = await db.generationJob.findFirstOrThrow({ where: { recipe: "lesson-reading" }, orderBy: { createdAt: "desc" } });
  assert.equal(job.status, "stopped");
});

test("Stop while the parts fill in stops them too, and takes the half-made lesson away", async () => {
  flagsOn();
  installCreator(["reading"]);
  let started = false;
  installLessonParts({
    hold: async (signal) => {
      started = true;
      await new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    },
  });
  const before = await db.lesson.count();
  const running = inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  await waitFor("the quiz call", () => started);
  const row = (await listAIQueueJobs()).find((job) => job.label === "Création de leçon" && job.status === "processing")!;
  await changeAIQueue("stop", row.id);
  await assert.rejects(running, /arrêtée/u);
  assert.equal(await db.lesson.count(), before, "nothing of it is kept");
});

test("Stop after the quiz is done still takes the lesson away: a stopped lesson is not left half made", async () => {
  flagsOn();
  installCreator(["reading"]);
  let started = false;
  const counts = installLessonParts({
    holdVocabulary: async (signal) => {
      started = true;
      await new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    },
  });
  const before = await db.lesson.count();
  const running = inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  await waitFor("the vocabulary call", () => started);
  await waitFor("the quiz to be done", () => counts.questions === 1);
  await sleep(300);
  const row = (await listAIQueueJobs()).find((job) => job.label === "Création de leçon" && job.status === "processing")!;
  await changeAIQueue("stop", row.id);
  await assert.rejects(running, /arrêtée/u);
  assert.equal(await db.lesson.count(), before);
});

test("« Stop all » stops the text's job and the parts alike, and keeps nothing", async () => {
  flagsOn();
  const fakes = installCreator(["reading"]);
  let started = false;
  installLessonParts({
    hold: async (signal) => {
      started = true;
      await new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    },
  });
  const before = await db.lesson.count();
  const running = inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  await waitFor("the quiz call", () => started);
  await changeAIQueue("stop");
  await assert.rejects(running, /arrêtée/u);
  assert.equal(await db.lesson.count(), before);
  assert.equal(fakes.calls.length, 1, "no second text call");
  // A text still being written is reached too.
  const second = installCreator(["reading"]);
  second.on = async (_kind, request) => {
    await new Promise((_, reject) => request.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    return undefined;
  };
  const writing = inQueue(() => createReadingLessonOnEngine({ level: "B1", theme: "", exam: "tcf", length: "standard", provider: "codex-cli" }));
  await waitFor("the text call", () => second.calls.length > 0);
  await changeAIQueue("stop");
  await assert.rejects(writing, /arrêtée/u);
  assert.equal(await db.lesson.count(), before);
});

test("the reading route makes the lesson through the recipes when its flag is on, and answers with its id as before", async () => {
  flagsOn();
  installCreator(["reading"]);
  installLessonParts();
  const response = await inQueue(() =>
    readingRoute(post("/api/reading/generate", { level: "B2", theme: "Le vélo", exam: "tef", length: "standard", provider: "codex-cli", questionCount: 5 })),
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { id: string };
  assert.deepEqual(Object.keys(body), ["id"], "the creator reads only the id");
  created.lessons.push(body.id);
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: body.id } });
  assert.equal(lesson.analysisStatus, "ready");
  assert.equal(lesson.rawText, PASSAGE);
});

// ---------- writing ----------

test("a writing prompt on the recipes is saved as the old path saved it, and opens in the writing screen", async () => {
  flagsOn();
  const fakes = installCreator(["writing"]);
  const lesson = await db.lesson.create({ data: { title: "Leçon source", rawText: "Un texte de départ pour la leçon.", sourceType: "text", primarySkill: "reading" } });
  created.lessons.push(lesson.id);
  const response = await inQueue(() =>
    writingRoute(post("/api/writing/generate", { exam: "tcf", task: "task2", level: "B2", theme: "Le marché", instructions: "Raconter.", lessonId: lesson.id, provider: "codex-cli" })),
  );
  assert.equal(response.status, 200);
  const { id } = (await response.json()) as { id: string };
  created.writing.push(id);
  const row = await db.writingPrompt.findUniqueOrThrow({ where: { id } });
  assert.equal(row.lessonId, lesson.id);
  assert.equal(row.promptType, "task2");
  assert.equal(row.examType, "tcf");
  assert.equal(row.title, "Un message à une collègue sur le marché");
  assert.match(row.instructions, /^Vous écrivez à votre collègue Léa/u);
  assert.match(row.englishInstructions ?? "", /^You are writing to your colleague/u);
  assert.deepEqual([row.minWords, row.maxWords, row.suggestedWords], [120, 150, 135], "the exam's bounds, not a model's");
  assert.equal(row.targetCefr, "B2");
  assert.deepEqual(JSON.parse(row.tagsJson), ["Le marché"]);
  assert.equal(row.generated, true);
  assert.equal(fakes.calls.length, 1, "a task without documents is one call");
  assert.match(fakes.calls[0].prompt, /Leçon source/u, "the lesson it builds on reached the prompt");
  assert.match(fakes.calls[0].prompt, /Raconter\./u);
});

test("a writing task with documents lists each on its own card, as older tasks do", () => {
  const result = {
    exercise: {
      format: "writing",
      title: "Pour ou contre le télétravail",
      activityMission: "Comparez deux avis puis donnez le vôtre.",
      instructions: "Lisez les deux documents, comparez-les puis donnez votre avis.",
      instructionsEnglish: "Read the two documents.",
      documents: [
        { title: "Un salarié", text: "Je gagne deux heures par jour en restant chez moi." },
        { title: "Une cheffe", text: "L’équipe perd en cohésion quand personne ne se voit." },
      ],
      suggestedWords: 150,
      hints: [],
    },
  } as unknown as Pick<WritingResult, "exercise">;
  const saved = writingFromRecipe(result, { level: "B1", theme: "" });
  assert.deepEqual(saved.tags, []);
  const split = splitWritingDocuments(saved.instructionsFrench);
  assert.equal(split.instructions, "Lisez les deux documents, comparez-les puis donnez votre avis.");
  assert.deepEqual(split.documents.map((document) => [document.title, document.text]), [
    ["Un salarié", "Je gagne deux heures par jour en restant chez moi."],
    ["Une cheffe", "L’équipe perd en cohésion quand personne ne se voit."],
  ]);
});

test("a pasted reply on the v2 flag saves through the old path: same row, no job", async () => {
  flagsOn();
  const jobs = await db.generationJob.count();
  const reply = JSON.stringify({
    titleFrench: "Une lettre à la mairie",
    titleEnglish: "A letter to the town hall",
    instructionsFrench: "Écrivez une lettre à la mairie pour demander une piste cyclable le long de votre rue.",
    instructionsEnglish: "Write a letter to the town hall.",
    level: "B1",
    tags: ["ville"],
    suggestedWords: 135,
  });
  const response = await writingRoute(post("/api/writing/generate", { exam: "tcf", task: "task2", level: "B1", provider: "codex-cli", response: reply }));
  const { id } = (await response.json()) as { id: string };
  created.writing.push(id);
  const row = await db.writingPrompt.findUniqueOrThrow({ where: { id } });
  assert.equal(row.title, "Une lettre à la mairie");
  assert.deepEqual(JSON.parse(row.tagsJson), ["ville"], "the model's tags, as before");
  assert.equal(await db.generationJob.count(), jobs);
});

test("every exam task's bounds are what the old inline save took", async () => {
  const expected: [string, string, number | null, number | null, number][] = [
    ["tcf", "task1", 60, 120, 90],
    ["tcf", "task3", 120, 180, 150],
    ["tef", "sectionA", 80, null, 100],
    ["tef", "sectionB", 200, null, 240],
    ["general", "email", 120, 220, 170],
  ];
  for (const [exam, task, min, max, suggested] of expected) {
    const saved = await saveGeneratedWriting({ exam, task, result: { titleFrench: "Un titre", instructionsFrench: "Une consigne assez longue pour l’exercice.", instructionsEnglish: "An instruction.", level: "B1", tags: ["a"] } });
    created.writing.push(saved.id);
    const row = await db.writingPrompt.findUniqueOrThrow({ where: { id: saved.id } });
    assert.deepEqual([row.examType, row.promptType, row.minWords, row.maxWords, row.suggestedWords, row.lessonId], [exam, task, min, max, suggested, null]);
  }
});

// ---------- speaking ----------

const speakingResult = async () => {
  const fakes = installCreator(["speaking"]);
  flagsOn();
  const response = await inQueue(() =>
    speakingRoute(post("/api/speaking/generate", { exam: "tcf", task: "task2", level: "B1", theme: "Un atelier", provider: "codex-cli" })),
  );
  return { response, fakes };
};

test("a speaking lesson on the recipes is saved in the shape the speaking page reads", async () => {
  const { response, fakes } = await speakingResult();
  assert.equal(response.status, 200);
  const body = (await response.json()) as { id: string; prompt: Record<string, unknown> };
  created.speaking.push(body.id);
  const row = await db.speakingPrompt.findUniqueOrThrow({ where: { id: body.id } });
  assert.equal(row.promptType, "tcf_task2");
  assert.equal(row.title, "Se renseigner sur un atelier de cuisine");
  assert.match(row.scenario, /Annonce : atelier de cuisine/u);
  assert.match(row.scenario, /Votre rôle : Vous appelez l’association du quartier\./u);
  assert.match(row.scenario, /Votre interlocuteur : Camille, accueil de l’association\./u);
  assert.deepEqual([row.prepMinutes, row.speakMinutes], [2, 3.5], "the exam's times");
  assert.equal(row.generated, true);
  const pack = JSON.parse(row.tipsJson) as Record<string, unknown[] | string>;
  assert.deepEqual(pack.tips, ["Pour relancer : « Expression 0 »", "Pour relancer : « Expression 3 »", "Pour relancer : « Expression 5 »"], "from the phrase bank, spread across it: the moments' delivery tips quote lines the learner doesn't see");
  assert.deepEqual(pack.continuationTopics, ["Moment numéro 1", "Moment numéro 4", "Moment numéro 6"], "the scene's own moments, start to end, not the partner's questions");
  assert.equal((pack.coachActions as { label: string; intent: string }[]).length, 5);
  assert.ok((pack.coachActions as { label: string }[]).every((action) => action.label.length >= 2 && action.label.length <= 52));
  assert.equal(pack.openingLine, "Bonjour, voici la réplique numéro 1 de l’association.", "the partner's first line");
  assert.equal("openingSuggestions" in pack, false, "the client writes its own: a moment has only two lines that fit");
  assert.equal(body.prompt.title, row.title);
  assert.equal(body.prompt.prepMinutes, 2);
  assert.equal(fakes.calls.length, 3, "scene, moments and notes");
});

test("the speaking lesson the adapter makes passes the old lesson schema, on every moment count", () => {
  for (const count of [6, 8, 10]) {
    const exercise = {
      title: "Un sujet",
      situation: "Une situation assez longue pour décrire la scène de l’épreuve.",
      role: "Vous êtes client.",
      goal: "Obtenir les informations.",
      partner: { name: "Camille", gender: "female", role: "Accueil" },
      checklist: ["J’ai posé mes questions.", "J’ai relancé.", "J’ai remercié.", "J’ai gardé le bon ton."],
      phraseBank: Array.from({ length: 6 }, (_, at) => ({ french: `Expression ${at}`, english: `Phrase ${at}`, use: "Pour relancer." })),
      turns: Array.from({ length: count }, (_, at) => ({ ...speakingTurn(at + 1), intent: `Demander le point ${at + 1}`, followUp: at < 2 ? { french: `Et le point ${at} alors ?`, english: "x", answerFrench: "x", answerEnglish: "x" } : undefined })),
    } as unknown as SpeakingResult["exercise"];
    const { lesson } = speakingFromRecipe({ exercise }, { exam: "tef", task: "sectionA", level: "A2" });
    assert.doesNotThrow(() => generatedSpeakingCoreSchema.parse(lesson));
    assert.equal(lesson.coachActions.length, 5);
    assert.equal(lesson.continuationTopics.length, 3);
    assert.deepEqual([lesson.prepMinutes, lesson.speakMinutes], [0, 5]);
    assert.equal(lesson.level, "A2");
  }
});

test("a speaking line too short to open with is left out, and a missing partner line leaves no opening", () => {
  const withIntent = (at: number) => ({ ...speakingTurn(at), intent: `Demander le point ${at}` });
  const turn = (partnerFrench?: string) => ({ ...withIntent(1), partnerFrench });
  const make = (first?: string) =>
    speakingFromRecipe(
      {
        exercise: {
          title: "Un sujet",
          situation: "Une situation assez longue pour décrire la scène de l’épreuve.",
          checklist: ["Un.", "Deux.", "Trois.", "Quatre."],
          phraseBank: Array.from({ length: 6 }, (_, at) => ({ french: `Expression ${at}`, english: `Phrase ${at}`, use: "Pour relancer." })),
          turns: Array.from({ length: 6 }, (_, at) => (at ? withIntent(at + 1) : turn(first))),
        } as unknown as SpeakingResult["exercise"],
      },
      { exam: "tcf", task: "task3", level: "B2" },
    ).opening;
  assert.equal(make("Bonjour."), null);
  assert.equal(make(undefined), null);
  assert.deepEqual(make("Bonjour, je vous écoute, présentez votre point de vue."), { openingLine: "Bonjour, je vous écoute, présentez votre point de vue." });
});

test("the saved speaking lesson is the same row the old inline save made, opening added later too", async () => {
  const result = generatedSpeakingCoreSchema.parse({
    title: "Un sujet de test",
    scenario: "Une mise en situation complète.",
    context: "Un contexte avant la scène.",
    level: "B2",
    prepMinutes: 9,
    speakMinutes: 9,
    tips: ["Un", "Deux", "Trois"],
    continuationTopics: ["Un sujet à développer", "Un deuxième sujet", "Un troisième sujet"],
    coachActions: Array.from({ length: 5 }, (_, at) => ({ label: `Action ${at}`, intent: `Une intention numéro ${at}` })),
    responseStructure: [],
    tags: [],
  });
  const { saved, lesson } = await saveGeneratedSpeaking({ exam: "tef", task: "sectionB", result });
  created.speaking.push(saved.id);
  assert.deepEqual([lesson.prepMinutes, lesson.speakMinutes], [0, 10], "the exam's times replace the model's");
  const row = await db.speakingPrompt.findUniqueOrThrow({ where: { id: saved.id } });
  assert.equal(row.promptType, "tef_sectionB");
  assert.equal(row.scenario, "Un contexte avant la scène.\n\nUne mise en situation complète.");
  assert.deepEqual([row.prepMinutes, row.speakMinutes, row.targetCefr, row.lessonId], [0, 10, "B2", null]);
  const opening = { openingLine: "Bonjour, quel est votre point de vue sur cette question ?", openingSuggestions: [] as never[] };
  await saveOpeningPractice(saved.id, lesson, opening as never);
  const after = JSON.parse((await db.speakingPrompt.findUniqueOrThrow({ where: { id: saved.id } })).tipsJson);
  assert.equal(after.openingLine, opening.openingLine);
  assert.deepEqual(after.tips, ["Un", "Deux", "Trois"]);
});

const legacyReply = {
  title: "Réserver un hébergement",
  scenario: "Vous appelez une auberge pour réserver une chambre pour deux nuits.",
  context: "Un week-end de randonnée.",
  level: "B1",
  prepMinutes: 7,
  speakMinutes: 7,
  tips: ["Soyez précis", "Posez des questions courtes", "Remerciez à la fin"],
  continuationTopics: ["Demander le prix des repas", "Demander l’heure d’arrivée", "Demander s’il y a un parking"],
  coachActions: Array.from({ length: 5 }, (_, at) => ({ label: `Action ${at}`, intent: `Une intention numéro ${at}` })),
  responseStructure: [],
  tags: ["voyage"],
};
const legacyOpening = {
  openingLine: "Auberge du Lac, bonjour, que puis-je faire pour vous ?",
  openingSuggestions: Array.from({ length: 3 }, (_, at) => ({ french: `Bonjour, je voudrais réserver une chambre numéro ${at}.`, english: `Hello, I would like to book room ${at}.`, tags: ["question_precise"] })),
};

test("the old speaking route keeps its saved row and its answer, for a pasted reply and for a reply with the opening asked later", async () => {
  flagsOn();
  // A complete pasted reply: the opening is in it.
  const pasted = await speakingRoute(post("/api/speaking/generate", { exam: "tef", task: "sectionA", level: "B1", provider: "manual", response: JSON.stringify({ ...legacyReply, ...legacyOpening }) }));
  const first = (await pasted.json()) as { id: string; prompt: Record<string, unknown> };
  created.speaking.push(first.id);
  const row = await db.speakingPrompt.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(row.promptType, "tef_sectionA");
  assert.equal(row.scenario, "Un week-end de randonnée.\n\nVous appelez une auberge pour réserver une chambre pour deux nuits.");
  assert.deepEqual([row.prepMinutes, row.speakMinutes], [0, 5], "the exam's times replace the reply's");
  const pack = JSON.parse(row.tipsJson);
  assert.deepEqual(Object.keys(pack).sort(), ["coachActions", "context", "continuationTopics", "level", "openingLine", "openingSuggestions", "prepMinutes", "responseStructure", "scenario", "speakMinutes", "tags", "tips", "title"], "the whole reply is kept beside the coach fields, as before");
  assert.deepEqual([pack.prepMinutes, pack.speakMinutes], [0, 5], "the replaced times are what is stored beside the coach fields too");
  assert.deepEqual([first.prompt.prepMinutes, first.prompt.speakMinutes, first.prompt.openingLine], [0, 5, legacyOpening.openingLine]);
  // A reply without the opening, from an automatic connection: the opening is asked for after saving, and the model is blocked here.
  const core = await speakingRoute(post("/api/speaking/generate", { exam: "tcf", task: "task3", level: "B2", provider: "codex-cli", response: JSON.stringify(legacyReply) }));
  const second = (await core.json()) as { id: string; prompt: Record<string, unknown> };
  created.speaking.push(second.id);
  const saved = await db.speakingPrompt.findUniqueOrThrow({ where: { id: second.id } });
  assert.deepEqual(Object.keys(JSON.parse(saved.tipsJson)).sort(), ["coachActions", "continuationTopics", "responseStructure", "tips"]);
  assert.deepEqual([saved.prepMinutes, saved.speakMinutes, second.prompt.speakMinutes], [0, 4.5, 4.5]);
  assert.equal("openingLine" in second.prompt, false);
});

test("the general opinion monologue has no recipe task, so it stays on the old path and makes no job", async () => {
  flagsOn();
  installCreator(["speaking"]);
  // The request itself is a job since Q.1. A recipe job is what this path must not make.
  const recipeJobs = () => db.generationJob.count({ where: { recipe: { notIn: REQUEST_RECIPES } } });
  const jobs = await recipeJobs();
  const requests = await db.generationJob.count({ where: { recipe: { in: REQUEST_RECIPES } } });
  // With the connection blocked in tests, the old path fails when it asks a model: what matters is that no recipe job began.
  const response = await inQueue(() =>
    speakingRoute(post("/api/speaking/generate", { exam: "general", task: "opinion", level: "B1", theme: "Le vélo", provider: "codex-cli" })),
  );
  assert.notEqual(response.status, 200);
  assert.equal(await recipeJobs(), jobs);
  assert.equal(await db.generationJob.count({ where: { recipe: { in: REQUEST_RECIPES } } }), requests + 1, "the count can see jobs: the request's own is there");
});

// ---------- the old path stays as it was ----------

test("with the flags on legacy no job is made and the old routes answer as before", async () => {
  const jobs = await db.generationJob.count();
  const reading = await readingRoute(post("/api/reading/generate", { level: "B1", exam: "tcf", length: "standard", provider: "manual" }));
  const { prompt } = (await reading.json()) as { prompt: string };
  assert.match(prompt, /Tu es concepteur de compréhension écrite/u);
  assert.match(prompt, /500 à 700 mots/u, "the old prompt, word for word");
  const speaking = await speakingRoute(post("/api/speaking/generate", { exam: "tcf", task: "task2", level: "B1", provider: "manual" }));
  assert.match(((await speaking.json()) as { prompt: string }).prompt, /Après avoir rédigé le titre et le scénario/u);
  const writing = await writingRoute(post("/api/writing/generate", { exam: "tcf", task: "task2", level: "B1", provider: "manual" }));
  assert.match(((await writing.json()) as { prompt: string }).prompt, /Crée UN nouvel exercice d'expression écrite/u);
  assert.equal(await db.generationJob.count(), jobs);
});

test("the creator's jobs are claimed by their own worker, under their own names", () => {
  assert.equal(WRITING_LESSON_RECIPE, "lesson-writing");
  assert.equal(SPEAKING_LESSON_RECIPE, "lesson-speaking");
  assert.notEqual(WRITING_LESSON_RECIPE, writingRecipe.name);
  assert.notEqual(SPEAKING_LESSON_RECIPE, speakingRecipe.name);
});
