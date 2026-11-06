import test, { after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, type GenerationRecipe } from "../src/lib/generation/engine";
import { LINK_QUESTIONS_RECIPE, type LinkQuestionsResult } from "../src/lib/generation/recipes/link-questions";
import {
  linkConnectorsRecipe,
  linkTranslationsRecipe,
  linkVocabularyRecipe,
} from "../src/lib/generation/recipes/link-enrichment";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { classifySourceInput, lessonSourceType } from "../src/lib/ingestion/classify-source";
import { TRANSCRIPTION_NOTES, useTranscribers } from "../src/lib/ingestion/transcriber";
import {
  addLessonText,
  isBuilding,
  readLessonBuild,
  startBuild,
  startLessonBuild,
  stopBuild,
  useSourceResolver,
  waitForLessonBuild,
} from "../src/lib/lesson-build";
import { learnerSourceFallback, learnerSourceMessage, orderedForProgress, stagesToDo } from "../src/lib/lesson-build-view";
import { closeLessonEnrichmentWorker, useLessonEnrichmentRecipe } from "../src/lib/lesson-enrichment";
import { closeLessonQuestionsWorker, useLessonQuestionsRecipe } from "../src/lib/lesson-questions";
import type { ResolvedSource } from "../src/lib/ingestion/sources";
import { linkAnalysis } from "./generation/fixtures";

// Chunk 7.6: a link lesson opens at once and fills in from the server. Fake connection only.

const created: string[] = [];
after(async () => {
  useSourceResolver(null);
  useTranscribers(null);
  await closeLessonEnrichmentWorker();
  await closeLessonQuestionsWorker();
  await db.lesson.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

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
const TEXT = SENTENCES.join("\n\n");

const source = (over: Partial<ResolvedSource> = {}): ResolvedSource => ({
  kind: "article",
  title: "Un bilan à la mairie",
  text: TEXT,
  segments: [],
  audio: null,
  warnings: [],
  sourceType: "website",
  sourceUrl: "https://exemple.fr/article",
  ...over,
});

// ---------- the fake connection ----------

const enOf = (n: number) => `The mayor announces review number ${n} in front of the local shopkeepers.`;
type Counts = { translations: number; vocabulary: number; connectors: number; questions: number };
const kindOf = (prompt: string) => (prompt.startsWith("Tu traduis") ? "translations" : prompt.startsWith("Tu prépares") ? "vocabulary" : "connectors");
const askedIn = (prompt: string) => JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as { index: number; french: string }[];

/** Which kinds fail, and an optional gate that holds every call until it is released. */
function install({ fail = [] as string[], gate }: { fail?: string[]; gate?: Promise<void> } = {}) {
  const counts: Counts = { translations: 0, vocabulary: 0, connectors: 0, questions: 0 };
  const asked: Record<string, string[][]> = { translations: [] };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request: CompletionRequest) {
      await gate;
      const kind = kindOf(request.prompt);
      counts[kind] += 1;
      if (fail.includes(kind)) throw new Error("network down");
      const rows = askedIn(request.prompt);
      if (kind === "translations") asked.translations.push(rows.map((row) => row.french));
      const value =
        kind === "translations"
          ? { translations: rows.map((row) => ({ index: row.index, english: enOf(row.index) })) }
          : kind === "vocabulary"
            ? { words: [{ french: "craindre", form: "craignaient", sentence: 2, english: "to fear", definitionFrench: "Avoir peur.", grammarFrench: "verbe transitif", partOfSpeech: "verbe", cefrLevel: "B2", notes: "" }] }
            : { connectors: [{ connector: "pourtant", category: "opposition", register: "courant", explanation: "Oppose deux faits." }] };
      return { text: JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useLessonEnrichmentRecipe("translations", { ...linkTranslationsRecipe, provider });
  useLessonEnrichmentRecipe("vocabulary", { ...linkVocabularyRecipe, provider });
  useLessonEnrichmentRecipe("connectors", { ...linkConnectorsRecipe, provider });
  // The questions make no model call here: this chunk is about when they run, not what they say.
  const questions: GenerationRecipe = {
    name: LINK_QUESTIONS_RECIPE,
    provider,
    parts: [
      {
        key: "questions",
        async run() {
          await gate;
          counts.questions += 1;
          if (fail.includes("questions")) throw new Error("network down");
          return { rows: linkAnalysis().quizQuestions.map((q) => ({ ...q, evidence: SENTENCES[0] })) };
        },
      },
    ],
    assemble: {
      async run({ outputs }) {
        const { rows } = outputs.questions as { rows: LinkQuestionsResult["rows"] };
        return { rows, evidence: [], reviewed: true, positionsBalanced: true, positions: [], asked: 5, made: rows.length } as unknown as LinkQuestionsResult;
      },
    },
  };
  useLessonQuestionsRecipe(questions);
  return { counts, asked };
}

const options = { provider: "codex-cli" };
const finish = async (id: string) => {
  await waitForLessonBuild(id);
  return db.lesson.findUniqueOrThrow({
    where: { id },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, vocabularies: true, connectors: true, quizQuestions: true, parts: true },
  });
};
const stateOf = async (id: string) => Object.fromEntries((await readLessonBuild(id))!.stages.map((s) => [s.key, s.state]));
const track = (id: string) => (created.push(id), id);

// ---------- one field ----------

test("the one field tells a link, an RFI link, a video and a text apart", () => {
  const kinds = (value: string) => {
    const guess = classifySourceInput(value);
    return guess.kind === "link" ? `link:${guess.source}` : guess.kind;
  };
  assert.equal(kinds("https://www.rfi.fr/fr/france/20260101-un-titre"), "link:rfi");
  assert.equal(kinds("rfi.fr/fr/podcasts/x"), "link:rfi");
  assert.equal(kinds("https://www.youtube.com/watch?v=abcdefghijk"), "link:youtube");
  assert.equal(kinds("https://youtu.be/abcdefghijk"), "link:youtube");
  assert.equal(kinds("https://www.lemonde.fr/societe/article/2026/01/01/x.html"), "link:article");
  assert.equal(kinds("https://notrfi.fr/x"), "link:article", "a look-alike host is an article");
  assert.equal(kinds("   "), "empty");
  const text = classifySourceInput("Le maire a annoncé hier un bilan public de l’expérience menée dans la rue du marché.");
  assert.equal(text.kind, "text");
  assert.equal(text.kind === "text" && text.ready, true);
  const short = classifySourceInput("Bonjour à tous");
  assert.equal(short.kind === "text" && short.ready, false, "too short to make a lesson");
  for (const mixed of ["Lisez https://www.rfi.fr/x puis répondez aux questions de ce long passage.", "https://www.rfi.fr/x puis répondez aux questions de ce long passage."])
    assert.equal(classifySourceInput(mixed).kind, "text", "a link inside a text is part of the text");
  assert.deepEqual(lessonSourceType, { rfi: "rfi", youtube: "youtube", article: "website" });
});

test("a source error reaches the learner in French, never as English or a technical word", () => {
  assert.equal(learnerSourceMessage(new Error("Paste a French text to continue.")), learnerSourceFallback);
  assert.equal(learnerSourceMessage(new Error("yt-dlp exited with code 1")), learnerSourceFallback);
  assert.equal(learnerSourceMessage("Réessayez dans un instant."), "Réessayez dans un instant.");
  assert.equal(learnerSourceMessage(TRANSCRIPTION_NOTES.unavailable), TRANSCRIPTION_NOTES.unavailable);
  assert.equal(learnerSourceMessage(undefined), learnerSourceFallback);
  assert.doesNotMatch(learnerSourceFallback, /[A-Za-z]*(?:erreur|error|API|JSON|IA)\b/u);
});

test("progress puts what is done first and keeps the usual order inside each group", () => {
  const ordered = orderedForProgress([
    { key: "source", state: "done" },
    { key: "questions", state: "running" },
    { key: "translations", state: "done" },
    { key: "vocabulary", state: "waiting" },
    { key: "connectors", state: "running" },
  ]);
  assert.deepEqual(ordered.map((s) => s.key), ["source", "translations", "questions", "connectors", "vocabulary"]);
});

// ---------- the build ----------

test("a text lesson is made at once and every part fills in; the sentences are made once", async () => {
  const fake = install();
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading", exam: "tcf" }, options));
  const lesson = await finish(id);
  assert.equal(lesson.analysisStatus, "ready");
  assert.deepEqual(lesson.parts.map((p) => [p.part, p.status]).sort(), [["connectors", "done"], ["questions", "done"], ["source", "done"], ["translations", "done"], ["vocabulary", "done"]]);
  assert.equal(lesson.sentences.length, SENTENCES.length, "one set of rows, never doubled by the parts starting together");
  assert.ok(lesson.sentences.every((s) => s.englishText));
  assert.equal(lesson.quizQuestions.length, 3);
  assert.deepEqual(JSON.parse(lesson.tagsJson), ["TCF Canada", "Compréhension écrite"]);
  assert.equal(fake.counts.translations, 1);
  assert.equal(isBuilding(id), false);
  const view = (await readLessonBuild(id))!;
  assert.equal(view.building, false);
  assert.equal(stagesToDo(view).length, 0);
});

test("a link lesson opens before its source is read, and the text arrives in place", async () => {
  install();
  let release = (_: ResolvedSource) => {};
  const slow = new Promise<ResolvedSource>((resolve) => (release = resolve));
  useSourceResolver(async () => slow);
  const started = Date.now();
  const id = track(await startLessonBuild({ kind: "link", source: "article", url: "https://exemple.fr/article" }, { level: "B1", skill: "reading" }, options));
  assert.ok(Date.now() - started < 1500, "the lesson row is there at once, whatever the source takes");
  const waiting = await db.lesson.findUniqueOrThrow({ where: { id }, include: { sentences: true } });
  assert.equal(waiting.rawText, "");
  assert.equal(waiting.title, "exemple.fr");
  assert.equal(waiting.sourceType, "website");
  assert.equal(waiting.sentences.length, 0);
  const view = (await readLessonBuild(id))!;
  assert.equal(view.building, true);
  assert.equal(view.hasText, false);
  // The build marks the source as running after its own first database read, so a read made right
  // after the start can come back first, and say « waiting », when the database is slow.
  let state = await stateOf(id);
  for (const end = Date.now() + 3000; state.source !== "running" && Date.now() < end; state = await stateOf(id)) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(state, { source: "running", questions: "waiting", translations: "waiting", vocabulary: "waiting", connectors: "waiting" });

  release(source());
  const lesson = await finish(id);
  assert.equal(lesson.title, "Un bilan à la mairie");
  assert.equal(lesson.rawText, TEXT);
  assert.equal(lesson.sentences.length, SENTENCES.length);
  assert.equal(lesson.analysisStatus, "ready");
  useSourceResolver(null);
});

test("a failed part costs the others nothing, and its retry runs that part and no other", async () => {
  const fake = install({ fail: ["translations"] });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  const first = await finish(id);
  assert.equal(first.analysisStatus, "partial");
  assert.equal(first.quizQuestions.length, 3, "the questions are there");
  assert.equal(first.vocabularies.length, 1);
  assert.equal(first.connectors.length, 1);
  assert.deepEqual(await stateOf(id), { source: "done", questions: "done", translations: "failed", vocabulary: "done", connectors: "done" });
  const before = { ...fake.counts };

  const again = install();
  assert.equal(startBuild(id, options, ["translations"]), true);
  const lesson = await finish(id);
  assert.equal(lesson.analysisStatus, "ready");
  assert.ok(lesson.sentences.every((s) => s.englishText));
  assert.deepEqual(again.counts, { translations: 1, vocabulary: 0, connectors: 0, questions: 0 }, "only the translations were asked again");
  assert.deepEqual(before, { translations: 1, vocabulary: 1, connectors: 1, questions: 1 }, "the first run asked each once");
  assert.equal(lesson.quizQuestions.length, 3, "the questions are the same rows");
  assert.deepEqual(lesson.quizQuestions.map((q) => q.id).sort(), first.quizQuestions.map((q) => q.id).sort());
});

test("a retry of one part leaves another part that failed alone", async () => {
  install({ fail: ["translations", "connectors"] });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  await finish(id);
  assert.deepEqual(await stateOf(id), { source: "done", questions: "done", translations: "failed", vocabulary: "done", connectors: "failed" });
  const again = install();
  startBuild(id, options, ["translations"]);
  await finish(id);
  assert.deepEqual(again.counts, { translations: 1, vocabulary: 0, connectors: 0, questions: 0 }, "the connectors were not asked: nobody asked for them");
  assert.deepEqual(await stateOf(id), { source: "done", questions: "done", translations: "done", vocabulary: "done", connectors: "failed" });
});

test("a lesson with questions failing still has its other parts, and retrying everything asks only for the missing", async () => {
  const fake = install({ fail: ["questions"] });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  const first = await finish(id);
  assert.equal(first.analysisStatus, "partial");
  assert.equal(first.quizQuestions.length, 0);
  assert.equal(first.sentences.every((s) => s.englishText), true);
  assert.equal(fake.counts.translations, 1);
  const again = install();
  startBuild(id, options);
  const lesson = await finish(id);
  assert.equal(lesson.analysisStatus, "ready");
  assert.deepEqual(again.counts, { translations: 0, vocabulary: 0, connectors: 0, questions: 1 });
});

test("stop ends the work, nothing counts as failed, and what is done stays", async (t) => {
  const since = new Date();
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  // A failing check must not leave the held calls hanging: the gate opens whatever happens.
  t.after(() => open());
  install({ gate });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  await waitFor("the parts to start", async () => {
    const states = await stateOf(id);
    return states.questions === "running" && states.translations === "running" && states.vocabulary === "running" && states.connectors === "running";
  });
  // The four jobs are really in flight, so the stop has something to stop.
  await waitFor("the four jobs", async () => (await db.generationJob.count({ where: { createdAt: { gte: since } } })) >= 4);
  assert.equal(stopBuild(id), true);
  await waitFor("the build to end", () => !isBuilding(id));
  open();
  const lesson = await finish(id);
  assert.equal(lesson.parts.some((p) => p.status === "failed"), false, "a stop is not a failure");
  assert.equal(lesson.quizQuestions.length, 0);
  const view = (await readLessonBuild(id))!;
  assert.equal(view.building, false);
  assert.deepEqual(view.stages.filter((s) => s.state !== "done").map((s) => s.state), ["stopped", "stopped", "stopped", "stopped"]);
  assert.equal(stopBuild(id), false, "nothing left to stop");
});

test("leaving and coming back: the state is read from the server, not from the page", async (t) => {
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  // A failing check must not leave the held calls hanging: the gate opens whatever happens.
  t.after(() => open());
  install({ gate });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  await waitFor("the parts to start", async () => {
    const states = await stateOf(id);
    return states.questions === "running" && states.translations === "running" && states.vocabulary === "running" && states.connectors === "running";
  });
  const first = (await readLessonBuild(id))!;
  const second = (await readLessonBuild(id))!;
  assert.equal(first.building && second.building, true);
  assert.equal(second.hasText, true);
  open();
  await waitForLessonBuild(id);
  const done = (await readLessonBuild(id))!;
  assert.notEqual(done.version, first.version, "a finished part changes the version, so the page reads the lesson again");
});

test("a building lesson is never started twice", async (t) => {
  let open = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  // A failing check must not leave the held calls hanging: the gate opens whatever happens.
  t.after(() => open());
  const fake = install({ gate });
  const id = track(await startLessonBuild({ kind: "text", text: TEXT }, { level: "B1", skill: "reading" }, options));
  assert.equal(startBuild(id, options), false);
  open();
  await finish(id);
  assert.equal(fake.counts.translations, 1);
});

// ---------- when the source can't be read ----------

test("a source that can't be read leaves an opened empty lesson with a French sentence, and pasting text finishes it", async () => {
  const fake = install();
  useSourceResolver(async () => {
    throw new Error("Request failed with status 403");
  });
  const id = track(await startLessonBuild({ kind: "link", source: "article", url: "https://exemple.fr/protege" }, { level: "B1", skill: "reading" }, options));
  await waitForLessonBuild(id);
  const view = (await readLessonBuild(id))!;
  assert.equal(view.hasText, false);
  assert.equal(view.building, false);
  assert.equal(view.message, learnerSourceFallback);
  assert.deepEqual(view.stages.map((s) => [s.key, s.state]), [["source", "failed"], ["questions", "stopped"], ["translations", "stopped"], ["vocabulary", "stopped"], ["connectors", "stopped"]]);
  assert.equal(fake.counts.translations + fake.counts.questions, 0, "no part started without a text");

  await addLessonText(id, TEXT, options);
  const lesson = await finish(id);
  assert.equal(lesson.analysisStatus, "ready");
  assert.equal(lesson.rawText, TEXT);
  assert.equal(lesson.sentences.length, SENTENCES.length);
  await assert.rejects(addLessonText(id, TEXT, options), /déjà son texte/u);
  useSourceResolver(null);
});

test("an upload with no text and no way to transcribe is opened empty with the note, not an error box", async () => {
  install();
  useTranscribers([]);
  const id = track(await startLessonBuild({ kind: "upload", audioUrl: "/api/audio/none.mp3", title: "entretien.mp3", text: "" }, { level: "B1", skill: "listening" }, options));
  await waitForLessonBuild(id);
  const view = (await readLessonBuild(id))!;
  assert.equal(view.hasText, false);
  assert.equal(view.message, TRANSCRIPTION_NOTES.unavailable);
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id } });
  assert.equal(lesson.audioUrl, "/api/audio/none.mp3", "the audio is kept");
  useTranscribers(null);
});

test("an upload that comes with its text skips the transcription and fills in", async () => {
  const fake = install();
  useTranscribers([]);
  const id = track(await startLessonBuild({ kind: "upload", audioUrl: "/api/audio/none.mp3", title: "entretien.mp3", text: TEXT }, { level: "B1", skill: "listening" }, options));
  const lesson = await finish(id);
  assert.equal(lesson.analysisStatus, "ready");
  assert.equal(lesson.sourceType, "upload");
  assert.equal(fake.counts.questions, 1);
  useTranscribers(null);
});

test("a lesson already ready is never touched by a retry", async () => {
  const lesson = await db.lesson.create({
    data: { title: "Ancienne leçon", sourceType: "text", rawText: TEXT, analysisStatus: "ready", sentences: { create: [{ orderIndex: 0, frenchText: SENTENCES[0], englishText: "Old." }] } },
  });
  track(lesson.id);
  const fake = install();
  startBuild(lesson.id, options);
  await waitForLessonBuild(lesson.id);
  assert.deepEqual(fake.counts, { translations: 0, vocabulary: 0, connectors: 0, questions: 0 });
  const after = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id }, include: { sentences: true, parts: true } });
  assert.equal(after.analysisStatus, "ready");
  assert.equal(after.sentences[0].englishText, "Old.");
});
