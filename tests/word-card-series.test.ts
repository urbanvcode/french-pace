// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as dailyPOST } from "../src/app/api/vocabulary/daily/route";
import { POST as searchPOST } from "../src/app/api/vocabulary/search/route";
import { GET as updatesGET, POST as updatesPOST } from "../src/app/api/vocabulary/updates/route";
import { setQueueConcurrency } from "../src/lib/ai/request-queue";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { engineFor } from "../src/lib/generation/flags";
import { readGenerationResult } from "../src/lib/generation/engine";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { WORD_ADD_RECIPE, WORD_SERIES_RECIPE, WORD_UPDATE_RECIPE, wordJobRecipes, type WordSeriesResult } from "../src/lib/generation/recipes/word-batch";
import { WORD_CARD_RECIPE, type WordCardResult } from "../src/lib/generation/recipes/word-card";
import { changeGenerationJob, enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { changeWordAddJob, enqueueWordAdd, listWordAddJobs } from "../src/lib/server/word-add-queue";
import { engineJobView, readEngineJob } from "../src/lib/server/word-engine-jobs";
import { rawWordDetailsSchema, wordDetailsSchema } from "../src/lib/vocabulary";
import { compactVocabularySchema } from "../src/lib/vocabulary-generation-schema";
import { CARD_CONTENT_VERSION, validateComplete } from "../src/lib/vocabulary-cards";

// Chunk V.2: series, updates, the word queue and search on the engine, and the review of quizzes.
// Fake provider only. The test runner sets FRENCHPREP_BLOCK_AI, so only these workers run jobs.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

type Card = Record<string, unknown>;
const relation = (form: string, partOfSpeech: string) => ({ form, relationType: "related", partOfSpeech, note: "" });
const card = (french: string, partOfSpeech = "nom", over: Card = {}): Card => ({
  french,
  partOfSpeech,
  didYouMean: null,
  gender: partOfSpeech === "nom" ? "masculin" : "sans objet",
  plural: partOfSpeech === "nom" ? `${french}s` : "",
  english: `english of ${french}`,
  definitionFrench: `Définition courte de ${french}.`,
  grammarFrench: `Grammaire de ${french}.`,
  notes: `Notes sur ${french}.`,
  register: "courant",
  usageFrequency: "common",
  cefrLevel: "B1",
  tags: ["thème un", "thème deux"],
  pronunciation: "/x/",
  pronunciationSimple: "x",
  examples: [
    { french: `Voici ${french} dans une phrase.`, english: "One." },
    { french: `Encore ${french} ici.`, english: "Two." },
  ],
  collocations: [`avec ${french}`],
  synonyms: [],
  antonyms: [],
  synonymsNote: "Pas de synonyme utile.",
  antonymsNote: "Pas d’antonyme utile.",
  wordFamily: [],
  wordFamilyRelations: [],
  familyNote: "Pas de dérivé utile.",
  commonMistake: "Une erreur.",
  commonMistakeEnglish: "A mistake.",
  exercise: { question: `Que veut dire ${french} ?`, options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Parce que." },
  conjugations: [],
  ...over,
});

type Kind = "pick" | "review" | "secondLook" | "quiz" | "fields" | "family" | "core";
const kindOf = (prompt: string): Kind =>
  prompt.includes("Choisis exactement")
    ? "pick"
    : prompt.startsWith("Tu relis une série")
      ? "review"
      : prompt.startsWith("Un premier relecteur")
        ? "secondLook"
        : prompt.startsWith("Réécris le QCM")
          ? "quiz"
          : prompt.startsWith("Corrige une partie")
            ? "fields"
            : prompt.includes("Crée la fiche du mot exact")
              ? "family"
              : "core";

const passingReview = (request: CompletionRequest) => {
  const ids = [...request.prompt.matchAll(/^(\S+) \(choice\) :/gmu)].map((match) => match[1]);
  return { solved: ids.map((id) => ({ id, answer: 0, quote: "" })), findings: [] };
};

type Reply = (request: CompletionRequest, call: number) => unknown;
function fakeProvider(replies: Partial<Record<Kind, Reply>>, coreMs = 30, coreTogether = 0) {
  const barrier = { started: 0, timedOut: false };
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  const calls: { kind: Kind; request: CompletionRequest }[] = [];
  const counts: Partial<Record<Kind, number>> = {};
  let current = 0;
  let peak = 0;
  const all = { review: passingReview, ...replies } as Partial<Record<Kind, Reply>>;
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      const kind = kindOf(request.prompt);
      calls.push({ kind, request });
      counts[kind] = (counts[kind] ?? 0) + 1;
      const reply = all[kind];
      if (!reply) throw new Error(`Unexpected ${kind} call: ${request.prompt.slice(0, 120)}`);
      const value = await reply(request, counts[kind]!);
      if (kind === "core") {
        current += 1;
        peak = Math.max(peak, current);
        // Overlap is proven by the calls themselves, not by how fast a loaded machine reaches them.
        barrier.started += 1;
        if (barrier.started >= coreTogether) open();
        if (coreTogether) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([opened, new Promise<void>((resolve) => (timer = setTimeout(() => { barrier.timedOut = true; resolve(); }, 15_000)))]);
          clearTimeout(timer);
        }
        await sleep(coreMs);
        current -= 1;
      }
      return { text: typeof value === "string" ? value : JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, counts, barrier, peak: () => peak, kinds: () => calls.map((call) => call.kind) };
}

const fresh = (word: string) => `qz${word}${Math.random().toString(36).replace(/[^a-z]/gu, "").slice(0, 6)}`;
/** The core reply for whichever word the prompt names. */
const coreFor = (over: (word: string) => Card = () => ({})): Reply => (request) => {
  const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)?.[1] ?? "qzinconnu";
  return card(word, "nom", over(word));
};

type T = { after(fn: () => Promise<void>): void };
/** One worker for the file, as in the app. The recipes here have fixed names, so a worker per test
 * could claim the next test's job while closing. Each test only swaps the fake behind it. */
let current: GenerationProvider | null = null;
const swappable: GenerationProvider = {
  id: "codex-cli",
  capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
  status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
  complete: (request) => current!.complete(request),
};
let worker: ReturnType<typeof createGenerationWorker> | null = null;
after(() => worker?.close());
function startWorker(_t: T, provider: GenerationProvider) {
  current = provider;
  worker ??= createGenerationWorker({ recipes: wordJobRecipes({ provider: swappable }), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
}
const ended = (id: string) =>
  waitFor("job end", async () => ["completed", "failed", "stopped"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
async function runRecipe(t: T, provider: GenerationProvider, recipe: string, input: unknown) {
  startWorker(t, provider);
  const id = await enqueueGenerationJob({ owner: "test", recipe, provider: "codex-cli", input });
  await ended(id);
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  return { id, status: row.status, telemetry: row.telemetryJson, keys: rows.map((part) => part.key), value: (await readGenerationResult(id))?.value };
}
async function withEngine<T>(fn: () => Promise<T>) {
  const before = process.env.FRENCHPREP_ENGINE_WORD_CARD;
  process.env.FRENCHPREP_ENGINE_WORD_CARD = "v2";
  try {
    return await fn();
  } finally {
    if (before === undefined) delete process.env.FRENCHPREP_ENGINE_WORD_CARD;
    else process.env.FRENCHPREP_ENGINE_WORD_CARD = before;
  }
}
const postJson = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const saveCard = (french: string, over: Card = {}, version = 0) => {
  const details = wordDetailsSchema.parse(card(french, "nom", over));
  return db.vocabularyItem.create({
    data: { french, english: details.english, definitionFrench: details.definitionFrench, partOfSpeech: "nom", cefrLevel: "B1", normalizedKey: `${french}-${Math.random()}`, saved: true, detailsJson: JSON.stringify(details), cardContentVersion: version },
  });
};

// ---------- the flag ----------

test("everything stays on legacy by default: the series and update routes make old rows", async () => {
  assert.equal(engineFor("word-card", {}), "legacy");
  const before = await db.generationJob.count();
  const reply = await updatesPOST(postJson("/api/vocabulary/updates", { action: "create", provider: "manual" }));
  assert.equal(reply.status, 200);
  const { jobId } = (await reply.json()) as { jobId: string };
  assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: jobId } })).kind, "vocabulary_update_job");
  assert.equal(await db.generationJob.count(), before);
  await db.practiceSession.delete({ where: { id: jobId } });
});

test("with the flag off, an automatic word still takes the old queue and makes no job", async () => {
  const query = fresh("ancienne");
  const jobs = await db.generationJob.count();
  const job = await enqueueWordAdd({ query, contextSentence: "", provider: "gemini" });
  assert.equal(job.id.startsWith("job-"), false);
  assert.equal(await db.generationJob.count(), jobs);
  await db.practiceSession.delete({ where: { id: job.id } });
});

test("a word through the queue with the flag on leaves no word_add_queue row, and is saved", async (t) => {
  const query = fresh("ajout");
  const fake = fakeProvider({ core: () => card(query) });
  startWorker(t, fake.provider);
  const before = await db.practiceSession.count({ where: { kind: "word_add_queue" } });
  const job = await withEngine(() => enqueueWordAdd({ query, contextSentence: "", provider: "codex-cli" }));
  assert.ok(job.id.startsWith("job-"));
  const again = await withEngine(() => enqueueWordAdd({ query, contextSentence: "", provider: "codex-cli" }));
  assert.equal(again.id, job.id, "the same word twice is one job");
  await ended(job.id);
  assert.equal(await db.practiceSession.count({ where: { kind: "word_add_queue" } }), before);
  const view = (await listWordAddJobs()).find((item) => item.id === job.id)!;
  assert.equal(view.status, "completed");
  assert.equal(view.word, query);
  const saved = await db.vocabularyItem.findUniqueOrThrow({ where: { id: view.saved!.id } });
  assert.equal(saved.french, query);
  assert.equal(saved.saved, true);
  const [row] = await db.$queryRaw<{ cardContentVersion: number }[]>`SELECT cardContentVersion FROM VocabularyItem WHERE id=${saved.id}`;
  assert.equal(row.cardContentVersion, CARD_CONTENT_VERSION);
  await changeWordAddJob(job.id, "dismiss");
  assert.equal((await listWordAddJobs()).some((item) => item.id === job.id), false);
  assert.ok(await db.generationJob.findUnique({ where: { id: job.id } }), "dismissing keeps the job's row");
});

test("a manual word stays on the old queue with the flag on", async () => {
  const query = fresh("manuel");
  const job = await withEngine(() => enqueueWordAdd({ query, contextSentence: "", provider: "manual" }));
  assert.equal(job.id.startsWith("job-"), false);
  await db.practiceSession.delete({ where: { id: job.id } });
});

test("old queue rows stay readable next to engine jobs", async (t) => {
  const old = await enqueueWordAdd({ query: fresh("ancien"), contextSentence: "", provider: "manual" });
  const query = fresh("neuf");
  startWorker(t, fakeProvider({ core: () => card(query) }).provider);
  const job = await withEngine(() => enqueueWordAdd({ query, contextSentence: "", provider: "codex-cli" }));
  const ids = (await listWordAddJobs()).map((item) => item.id);
  assert.ok(ids.includes(old.id));
  assert.ok(ids.includes(job.id));
  await ended(job.id);
  await db.practiceSession.delete({ where: { id: old.id } });
});

test("stop and retry on a queued word go through the job, and a finished call isn't paid twice", async (t) => {
  const query = fresh("reprise");
  let gate = true;
  const fake = fakeProvider({
    core: () => card(query),
    review: (request) => {
      if (gate) throw new Error("Le service d’IA n’a pas répondu.");
      return passingReview(request);
    },
  });
  startWorker(t, fake.provider);
  const job = await withEngine(() => enqueueWordAdd({ query, contextSentence: "", provider: "codex-cli" }));
  await ended(job.id);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id: job.id } })).status, "failed");
  const after = fake.counts.core;
  gate = false;
  await changeWordAddJob(job.id, "retry");
  await waitFor("retry done", async () => (await db.generationJob.findUniqueOrThrow({ where: { id: job.id } })).status === "completed");
  assert.equal(fake.counts.core, after, "the card wasn't written again");
});

// ---------- series ----------

const picks = (...words: string[]) => ({ words: words.map((french) => ({ french, partOfSpeech: "nom" })) });

test("a series picks its words once, and each is a full card", async (t) => {
  const words = [fresh("a"), fresh("b"), fresh("c")];
  const fake = fakeProvider({ pick: () => picks(...words), core: coreFor() });
  const { status, value, keys } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 3, theme: "le thème" });
  assert.equal(status, "completed");
  const result = value as WordSeriesResult;
  assert.equal(result.words.length, 3);
  for (const word of result.words) assert.doesNotThrow(() => validateComplete(word));
  assert.deepEqual(result.failures, []);
  assert.equal(fake.counts.pick, 1);
  assert.equal(fake.counts.core, 3);
  assert.ok(keys.includes("w0.core"));
  assert.ok(fake.calls.find((call) => call.kind === "pick")!.request.prompt.includes("le thème"));
});

test("words of a series run side by side, but no more than the limit", async (t) => {
  const words = Array.from({ length: 6 }, (_, at) => fresh(`p${at}`));
  await setQueueConcurrency(6);
  t.after(() => setQueueConcurrency(3));
  const fake = fakeProvider({ pick: () => picks(...words), core: coreFor() }, 400, 3);
  await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 6, theme: "x" });
  assert.equal(fake.barrier.timedOut, false, "three words should run side by side");
  assert.ok(fake.peak() <= 3, `at most 3, saw ${fake.peak()}`);
});

test("one failed word doesn't fail the series: it is reported and replaced", async (t) => {
  const [good, bad, spare] = [fresh("bon"), fresh("mauvais"), fresh("relais")];
  const fake = fakeProvider({
    pick: (_request, call) => (call === 1 ? picks(good, bad) : picks(spare)),
    core: (request) => {
      const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1];
      return word === bad ? "pas du json" : card(word);
    },
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 2, theme: "x" });
  assert.equal(status, "completed");
  const result = value as WordSeriesResult;
  assert.deepEqual(result.words.map((word) => word.french).sort(), [good, spare].sort());
  assert.deepEqual(result.failures.map((failure) => failure.word), [bad]);
  assert.ok(result.failures[0].error);
  assert.ok(fake.calls.filter((call) => call.kind === "pick")[1].request.prompt.includes(bad), "the failed word isn't offered again");
});

test("a word the activity needs is never swapped: the series comes back short", async (t) => {
  const required = fresh("requis");
  const other = fresh("autre");
  const fake = fakeProvider({
    pick: () => picks(other),
    core: (request) => {
      const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1];
      return word === required ? "pas du json" : card(word);
    },
  });
  const { value } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 2, theme: "x", requiredWords: [required] });
  const result = value as WordSeriesResult;
  assert.deepEqual(result.words.map((word) => word.french), [other]);
  assert.deepEqual(result.failures.map((failure) => failure.word), [required]);
  assert.equal(fake.counts.pick, 1, "only the free place was picked");
});

test("a required word already saved costs no card call", async (t) => {
  const required = fresh("garde");
  await saveCard(required);
  const fake = fakeProvider({});
  const { value, status } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 1, theme: "x", requiredWords: [required] });
  assert.equal(status, "completed");
  assert.deepEqual((value as WordSeriesResult).words.map((word) => word.french), [required]);
  assert.deepEqual(fake.kinds(), [], "no card, and a saved quiz isn't read again");
});

test("known words and repeats from the pick are thrown out in code", async (t) => {
  const known = fresh("connu");
  await saveCard(known);
  const good = fresh("bien");
  const fake = fakeProvider({ pick: () => picks(known, good, good), core: coreFor() });
  const { value } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 1, theme: "x" });
  assert.deepEqual((value as WordSeriesResult).words.map((word) => word.french), [good]);
});

test("a usage limit stops the series instead of failing word after word, and Retry replays what's done", async (t) => {
  const [first, second] = [fresh("un"), fresh("deux")];
  let limited = true;
  const fake = fakeProvider({
    pick: () => picks(first, second),
    core: (request) => {
      const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1];
      if (word === second && limited) throw new Error("You've hit your usage limit.");
      return card(word);
    },
  });
  // A limit slows every later call for a while, which this test doesn't need to sit through.
  const cooldown = setInterval(resetCallLimits, 20);
  t.after(() => clearInterval(cooldown));
  startWorker(t, fake.provider);
  const id = await enqueueGenerationJob({ owner: "test", recipe: WORD_SERIES_RECIPE, provider: "codex-cli", input: { count: 2, theme: "x" } });
  await ended(id);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "failed");
  limited = false;
  const firstCalls = fake.calls.filter((call) => call.request.prompt.includes(`"${first}"`) && call.kind === "core").length;
  await changeGenerationJob("retry", id);
  await waitFor("retry done", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "completed");
  assert.equal(fake.calls.filter((call) => call.request.prompt.includes(`"${first}"`) && call.kind === "core").length, firstCalls, "no second call for the finished word");
  assert.equal(((await readGenerationResult(id))?.value as WordSeriesResult).words.length, 2);
});

test("the daily route with the flag on makes a job, no draft row, and replies in the screen's shape", async (t) => {
  const [a, b] = [fresh("route"), fresh("serie")];
  const fake = fakeProvider({ pick: () => picks(a, b), core: coreFor() });
  startWorker(t, fake.provider);
  const before = await db.practiceSession.count({ where: { kind: "vocabulary_series_draft" } });
  const queueBefore = await db.practiceSession.count({ where: { kind: "ai_request_queue" } });
  await withEngine(async () => {
    const body = { dateKey: "2026-11-06", previewOnly: true, count: 2, theme: `thème-${a}`, provider: "codex-cli" };
    let reply = (await (await dailyPOST(postJson("/api/vocabulary/daily", body))).json()) as { draftId: string; ready: boolean; total: number; words?: unknown[] };
    assert.ok(reply.draftId.startsWith("job-"));
    assert.equal(reply.total, 2);
    assert.equal(reply.words, undefined, "no words before it's ready");
    for (let tries = 0; !reply.ready && tries < 200; tries++)
      reply = (await (await dailyPOST(postJson("/api/vocabulary/daily", { dateKey: "2026-11-06", previewOnly: true, provider: "codex-cli", draftId: reply.draftId }))).json()) as typeof reply;
    assert.equal(reply.ready, true);
    assert.equal(reply.words!.length, 2);
  });
  assert.equal(await db.practiceSession.count({ where: { kind: "vocabulary_series_draft" } }), before);
  assert.equal(await db.practiceSession.count({ where: { kind: "ai_request_queue" } }), queueBefore, "polling doesn't fill the old queue");
});

test("asking again for the same unfinished series carries on with it", async (t) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const fake = fakeProvider({ pick: () => picks(fresh("tenu")), core: coreFor() });
  const provider: GenerationProvider = {
    ...fake.provider,
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      await held;
      return fake.provider.complete(request);
    },
  };
  startWorker(t, provider);
  t.after(async () => release());
  await withEngine(async () => {
    const body = { dateKey: "2026-11-06", previewOnly: true, count: 1, theme: `reprise-${fresh("t")}`, provider: "codex-cli" };
    const first = (await (await dailyPOST(postJson("/api/vocabulary/daily", body))).json()) as { draftId: string };
    const second = (await (await dailyPOST(postJson("/api/vocabulary/daily", body))).json()) as { draftId: string };
    assert.equal(second.draftId, first.draftId);
    // Nothing is left for the next test's worker to pick up.
    await changeGenerationJob("stop", first.draftId);
  });
  release();
});

test("a short series asked again keeps its words and only makes what's missing", async (t) => {
  const required = fresh("rate");
  const good = fresh("garde");
  let broken = true;
  const fake = fakeProvider({
    pick: () => picks(good),
    core: (request) => {
      const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1];
      return word === required && broken ? "pas du json" : card(word);
    },
  });
  startWorker(t, fake.provider);
  await withEngine(async () => {
    const body = { dateKey: "2026-11-06", previewOnly: true, count: 2, theme: `court-${good}`, provider: "codex-cli", requiredWords: [required] };
    let reply = (await (await dailyPOST(postJson("/api/vocabulary/daily", body))).json()) as { draftId: string; ready: boolean; words?: { french: string }[] };
    const ask = async () => (await (await dailyPOST(postJson("/api/vocabulary/daily", { dateKey: "2026-11-06", previewOnly: true, provider: "codex-cli", draftId: reply.draftId }))).json()) as typeof reply;
    for (let tries = 0; !reply.ready && tries < 200; tries++) reply = await ask();
    assert.deepEqual(reply.words!.map((word) => word.french), [good]);
    broken = false;
    const corePicksBefore = fake.calls.filter((call) => call.kind === "core" && call.request.prompt.includes(`"${good}"`)).length;
    reply = await ask();
    assert.equal(reply.ready, false, "a new job");
    for (let tries = 0; !reply.ready && tries < 200; tries++) reply = await ask();
    assert.deepEqual(reply.words!.map((word) => word.french).sort(), [good, required].sort());
    assert.equal(fake.calls.filter((call) => call.kind === "core" && call.request.prompt.includes(`"${good}"`)).length, corePicksBefore);
  });
});

// ---------- updates ----------

test("an update refreshes the saved card, keeps its meaning, and skips a current one", async (t) => {
  const old = await saveCard(fresh("vieux"));
  const current = await saveCard(fresh("actuel"), {}, CARD_CONTENT_VERSION);
  const fake = fakeProvider({ core: (request) => card(old.french, "nom", { english: `new of ${/L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1]}` }) });
  const { value, status } = await runRecipe(t, fake.provider, WORD_UPDATE_RECIPE, {
    items: [
      { id: old.id, label: old.french },
      { id: current.id, label: current.french },
    ],
    force: false,
  });
  assert.equal(status, "completed");
  const outcomes = (value as { outcomes: { state: string; id: string }[] }).outcomes;
  assert.equal(outcomes.find((entry) => entry.id === old.id)!.state, "done");
  assert.equal(outcomes.find((entry) => entry.id === current.id)!.state, "skipped");
  const refreshed = await db.vocabularyItem.findUniqueOrThrow({ where: { id: old.id } });
  assert.equal(refreshed.english, `new of ${old.french}`);
  const [row] = await db.$queryRaw<{ cardContentVersion: number }[]>`SELECT cardContentVersion FROM VocabularyItem WHERE id=${old.id}`;
  assert.equal(row.cardContentVersion, CARD_CONTENT_VERSION);
  assert.ok(fake.calls[0].request.prompt.includes("SENS À CONSERVER"));
  assert.ok(fake.calls[0].request.prompt.includes(`english of ${old.french}`));
});

test("an older card only gets what it lacks: one group, no full card, and its quiz stays", async (t) => {
  const old = await saveCard(fresh("incomplet"), { synonymsNote: "", antonymsNote: "Pas d’antonyme.", exercise: { question: "Ma question ?", options: ["a", "b", "c", "d"], correctIndex: 1, explanation: "Ma raison." } });
  const fake = fakeProvider({ fields: () => ({ synonyms: [], antonyms: [], synonymsNote: "Aucun synonyme utile.", antonymsNote: "Pas d’antonyme." }) });
  await runRecipe(t, fake.provider, WORD_UPDATE_RECIPE, { items: [{ id: old.id, label: old.french }] });
  assert.deepEqual(fake.kinds(), ["fields"]);
  const details = JSON.parse((await db.vocabularyItem.findUniqueOrThrow({ where: { id: old.id } })).detailsJson!);
  assert.equal(details.synonymsNote, "Aucun synonyme utile.");
  assert.equal(details.exercise.question, "Ma question ?");
});

test("an update that describes another word is refused and the saved card stays", async (t) => {
  const old = await saveCard(fresh("fixe"));
  const fake = fakeProvider({ core: () => card("un autre mot") });
  const { value } = await runRecipe(t, fake.provider, WORD_UPDATE_RECIPE, { items: [{ id: old.id, label: old.french }], force: true });
  assert.equal((value as { outcomes: { state: string }[] }).outcomes[0].state, "failed");
  assert.equal((await db.vocabularyItem.findUniqueOrThrow({ where: { id: old.id } })).detailsJson, old.detailsJson);
});

test("a card the learner changed during an update isn't overwritten, and the failure says why", async (t) => {
  const old = await saveCard(fresh("change"));
  const fake = fakeProvider({
    core: () => card(old.french),
    review: async (request) => {
      await db.vocabularyItem.update({ where: { id: old.id }, data: { detailsJson: JSON.stringify({ ...JSON.parse(old.detailsJson!), notes: "à moi" }) } });
      return passingReview(request);
    },
  });
  const { value } = await runRecipe(t, fake.provider, WORD_UPDATE_RECIPE, { items: [{ id: old.id, label: old.french }], force: true });
  const outcome = (value as { outcomes: { state: string; error?: string }[] }).outcomes[0];
  assert.equal(outcome.state, "failed");
  assert.match(outcome.error!, /a changé/u);
  assert.equal(JSON.parse((await db.vocabularyItem.findUniqueOrThrow({ where: { id: old.id } })).detailsJson!).notes, "à moi");
});

test("the updates route with the flag on makes a job, no vocabulary_update_job row, and retries only failures", async (t) => {
  const [good, bad] = [await saveCard(fresh("okay"), {}, 0), await saveCard(fresh("casse"), {}, 0)];
  let broken = true;
  const fake = fakeProvider({
    core: (request) => {
      const word = /L’apprenant a saisi "([^"]+)"/u.exec(request.prompt)![1];
      return word === bad.french && broken ? "pas du json" : card(word);
    },
  });
  startWorker(t, fake.provider);
  const list = await db.vocabularyList.create({ data: { name: fresh("liste"), words: { create: [{ wordId: good.id }, { wordId: bad.id }] } } });
  const before = await db.practiceSession.count({ where: { kind: "vocabulary_update_job" } });
  await withEngine(async () => {
    let view = (await (await updatesPOST(postJson("/api/vocabulary/updates", { action: "create", provider: "codex-cli", listId: list.id }))).json()) as { jobId: string; ready: boolean; total: number; failed: number; completed: number };
    assert.ok(view.jobId.startsWith("job-"));
    assert.equal(view.total, 2);
    const advance = async () => (await (await updatesPOST(postJson("/api/vocabulary/updates", { action: "advance", jobId: view.jobId, provider: "codex-cli" }))).json()) as typeof view;
    for (let tries = 0; !view.ready && tries < 300; tries++) view = await advance();
    assert.equal(view.completed, 1);
    assert.equal(view.failed, 1);
    const status = (await (await updatesGET(new Request(`http://localhost/api/vocabulary/updates?listId=${list.id}`))).json()) as { job: { jobId: string } };
    assert.equal(status.job.jobId, view.jobId);
    broken = false;
    const coreBefore = fake.counts.core!;
    view = (await (await updatesPOST(postJson("/api/vocabulary/updates", { action: "retry", jobId: view.jobId, provider: "codex-cli" }))).json()) as typeof view;
    assert.equal(view.total, 1, "only the failed word");
    for (let tries = 0; !view.ready && tries < 300; tries++) view = await advance();
    assert.equal(view.completed, 1);
    assert.equal(fake.counts.core, coreBefore + 1);
  });
  assert.equal(await db.practiceSession.count({ where: { kind: "vocabulary_update_job" } }), before);
});

test("Pause on an update reaches the job", async (t) => {
  const word = await saveCard(fresh("pause"));
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const fake = fakeProvider({ core: () => card(word.french) });
  const provider: GenerationProvider = {
    ...fake.provider,
    async complete(request) {
      if (request.prompt.startsWith("Tu es un élève malin")) return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } } as never; // the guess test finds no clue
      await held;
      return fake.provider.complete(request);
    },
  };
  startWorker(t, provider);
  t.after(async () => release());
  await withEngine(async () => {
    const view = (await (await updatesPOST(postJson("/api/vocabulary/updates", { action: "create", provider: "codex-cli", listId: (await db.vocabularyList.create({ data: { name: fresh("l"), words: { create: [{ wordId: word.id }] } } })).id }))).json()) as { jobId: string };
    await updatesPOST(postJson("/api/vocabulary/updates", { action: "pause", jobId: view.jobId, provider: "codex-cli" }));
    const paused = (await db.generationJob.findUniqueOrThrow({ where: { id: view.jobId } })).status;
    await changeGenerationJob("stop", view.jobId);
    assert.ok(["paused", "pausing"].includes(paused), paused);
  });
  release();
});

// ---------- search ----------

test("search with the flag on writes the card through a job, saves it and replies as before", async (t) => {
  const query = fresh("cherche");
  const fake = fakeProvider({ core: () => card(query) });
  startWorker(t, fake.provider);
  const reply = await withEngine(() => searchPOST(postJson("/api/vocabulary/search", { query, provider: "codex-cli", requireFullDetails: true })));
  assert.equal(reply.status, 200, await reply.clone().text());
  const body = (await reply.json()) as { word: { id: string; french: string; saved: boolean } };
  assert.equal(body.word.french, query);
  assert.equal(body.word.saved, true);
  assert.equal(await db.generationJob.count({ where: { owner: "word-search", telemetryJson: { contains: query } } }), 1);
  assert.deepEqual(fake.kinds(), ["core", "review"]);
});

test("search with the flag on previews without saving, and a saved card makes no job", async (t) => {
  const query = fresh("apercu");
  const fake = fakeProvider({ core: () => card(query) });
  startWorker(t, fake.provider);
  await withEngine(async () => {
    const preview = (await (await searchPOST(postJson("/api/vocabulary/search", { query, provider: "codex-cli", previewOnly: true, requireFullDetails: true }))).json()) as { preview?: { french: string }; word?: unknown };
    assert.equal(preview.preview!.french, query);
    assert.equal(await db.vocabularyItem.count({ where: { french: query } }), 0);
    const saved = await saveCard(fresh("deja"));
    // The request itself is a job since Q.1. No card job is what counts here.
    const cardJobs = () => db.generationJob.count({ where: { recipe: { notIn: ["ai-request", "ai-direct"] } } });
    const jobs = await cardJobs();
    const found = (await (await searchPOST(postJson("/api/vocabulary/search", { query: saved.french, provider: "codex-cli" }))).json()) as { existing: boolean };
    assert.equal(found.existing, true);
    assert.equal(await cardJobs(), jobs);
  });
});

test("a failed card on search reports it, and a manual request still gets the old prompt", async (t) => {
  const query = fresh("echec");
  startWorker(t, fakeProvider({ core: () => "pas du json" }).provider);
  await withEngine(async () => {
    const reply = await searchPOST(postJson("/api/vocabulary/search", { query, provider: "codex-cli", requireFullDetails: true }));
    assert.notEqual(reply.status, 200);
    const manual = (await (await searchPOST(postJson("/api/vocabulary/search", { query: fresh("manuel"), provider: "manual", requireFullDetails: true }))).json()) as { prompt?: string };
    assert.ok(manual.prompt?.includes("Tu es lexicographe"));
  });
});

// ---------- the review of quizzes ----------

const blockFinding = (id: string, code: string, quote: string) => ({ id, code, severity: "blocking", quote, reason: "Une autre option convient aussi." });

test("the review reads the word's quiz and its new family cards' in one call, against their cards", async (t) => {
  const stem = fresh("revue");
  const family = "tartelette";
  const fake = fakeProvider({
    core: () => card(stem, "nom", { wordFamily: [family], wordFamilyRelations: [relation(family, "nom")] }),
    family: () => card(family, "nom", { gender: "féminin" }),
  });
  const { status } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds().sort(), ["core", "family", "review"]);
  const review = fake.calls.find((call) => call.kind === "review")!.request;
  assert.ok(review.prompt.includes(`Que veut dire ${stem} ?`));
  assert.ok(review.prompt.includes(`Que veut dire ${family} ?`));
  assert.ok(review.prompt.includes(`Définition courte de ${stem}.`), "the card is the document");
  assert.equal(review.stage, "review");
  assert.equal(review.reasoning, "medium");
});

test("a saved family card's quiz isn't read again", async (t) => {
  const stem = fresh("mot");
  const family = fresh("sauvee");
  await saveCard(family);
  const fake = fakeProvider({ core: () => card(stem, "nom", { wordFamily: [family], wordFamilyRelations: [relation(family, "nom")] }) });
  const { status } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  const review = fake.calls.find((call) => call.kind === "review")!.request;
  assert.equal(review.prompt.includes(`Que veut dire ${family} ?`), false);
});

test("a blocked quiz goes back alone: the card and family aren't written again, and the fix ships", async (t) => {
  const stem = fresh("bloque");
  const family = "chaussette";
  const question = `Que veut dire ${stem} ?`;
  const fake = fakeProvider({
    core: () => card(stem, "nom", { wordFamily: [family], wordFamilyRelations: [relation(family, "nom")] }),
    family: () => card(family, "nom", { gender: "féminin" }),
    review: (request, call) => (call === 1 ? { ...passingReview(request), findings: [blockFinding("q1", "second_answer", question)] } : passingReview(request)),
    secondLook: () => ({ verdicts: [{ index: 0, confirmed: true, reason: "oui" }] }),
    quiz: () => ({ question: "Une meilleure question ?", options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Mieux." }),
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  assert.equal(fake.counts.core, 1);
  assert.equal(fake.counts.family, 1);
  assert.equal(fake.counts.quiz, 1);
  assert.equal(fake.counts.review, 2);
  const result = value as WordCardResult;
  assert.equal(result.word.exercise!.question, "Une meilleure question ?");
  const recheck = fake.calls.filter((call) => call.kind === "review")[1].request.prompt;
  assert.ok(recheck.includes("Une meilleure question ?"));
  assert.equal(recheck.includes(`Que veut dire ${family} ?\n`), false, "only the changed quiz is read again");
  const repair = fake.calls.find((call) => call.kind === "quiz")!.request;
  assert.ok(repair.prompt.includes(question));
  assert.ok(repair.prompt.includes("Une autre option convient aussi."));
  assert.equal(repair.reasoning, "low");
});

test("a finding the second reader rejects leaves the quiz alone", async (t) => {
  const stem = fresh("sauve");
  const fake = fakeProvider({
    core: () => card(stem),
    review: (request) => ({ ...passingReview(request), findings: [blockFinding("q1", "second_answer", `Que veut dire ${stem} ?`)] }),
    secondLook: () => ({ verdicts: [{ index: 0, confirmed: false, reason: "non" }] }),
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  assert.equal(fake.counts.quiz ?? 0, 0);
  assert.ok((value as WordCardResult).notes.some((note) => note.code === "note"));
});

test("the review is asked with ids its reply format can name, one per quiz", async (t) => {
  const stem = fresh("identifiant");
  const fake = fakeProvider({
    core: () => card(stem, "nom", { wordFamily: ["tartine"], wordFamilyRelations: [relation("tartine", "nom")] }),
    family: () => card("tartine", "nom", { gender: "féminin" }),
  });
  await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  const prompt = fake.calls.find((call) => call.kind === "review")!.request.prompt;
  assert.ok(prompt.includes(`q1 (choice) : Que veut dire ${stem} ?`));
  assert.ok(prompt.includes("q2 (choice) : Que veut dire tartine ?"));
});

test("the review's own answer differing from the key blocks with no second reader", async (t) => {
  const stem = fresh("corrige");
  const fake = fakeProvider({
    core: () => card(stem),
    review: (request, call) => {
      if (call > 1) return passingReview(request);
      return { solved: [{ id: "q1", answer: 2, quote: "" }], findings: [] };
    },
    quiz: () => ({ question: "Autre question ?", options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Mieux." }),
  });
  const { value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal((value as WordCardResult).word.exercise!.question, "Autre question ?");
  assert.equal(fake.counts.secondLook ?? 0, 0);
});

test("a family quiz that can't be fixed drops that card and its relation, and the word ships", async (t) => {
  const stem = fresh("entier");
  const family = "maisonnette";
  const fake = fakeProvider({
    core: () => card(stem, "nom", { wordFamily: [family], wordFamilyRelations: [relation(family, "nom")] }),
    family: () => card(family, "nom", { gender: "féminin" }),
    review: (request) => ({ ...passingReview(request), findings: request.prompt.includes(`Que veut dire ${family} ?`) ? [blockFinding(/^(q\d+) \(choice\) : Que veut dire maisonnette/mu.exec(request.prompt)![1], "second_answer", `Que veut dire ${family} ?`)] : [] }),
    secondLook: () => ({ verdicts: [{ index: 0, confirmed: true, reason: "oui" }] }),
    quiz: () => ({ question: `Que veut dire ${family} ?`, options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Encore." }),
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  const result = value as WordCardResult;
  assert.deepEqual(result.familyEntries, []);
  assert.equal(result.word.wordFamilyRelations.some((entry) => entry.form === family), false);
  assert.equal(fake.counts.quiz, 2, "two repairs, then it goes");
});

test("a word whose own quiz can't be fixed ships without one, with a note, and stays that way once saved", async (t) => {
  const stem = fresh("refuse");
  const fake = fakeProvider({
    core: () => card(stem),
    review: (request) => ({ ...passingReview(request), findings: [blockFinding("q1", "second_answer", `Que veut dire ${stem} ?`)] }),
    secondLook: () => ({ verdicts: [{ index: 0, confirmed: true, reason: "oui" }] }),
    quiz: () => ({ question: `Que veut dire ${stem} ?`, options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Encore." }),
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  const result = value as WordCardResult;
  assert.equal(result.word.exercise, null);
  assert.ok(result.notes.some((note) => note.code === "quiz_left_out"));
  assert.doesNotThrow(() => validateComplete(result.word));
  // Saved and read back: no quiz, and not the made-up one a missing quiz used to get.
  const reply = await searchPOST(postJson("/api/vocabulary/search", { query: stem, provider: "manual", saveWord: result.word }));
  assert.equal(reply.status, 200, await reply.clone().text());
  const saved = (await reply.json()) as { word: { id: string; detailsJson: string } };
  assert.equal(wordDetailsSchema.parse(JSON.parse(saved.word.detailsJson)).exercise, null);
});

test("only null means a card has no quiz", async () => {
  const stem = fresh("sansqcm");
  assert.equal(wordDetailsSchema.parse(card(stem, "nom", { exercise: null })).exercise, null);
  assert.notEqual(wordDetailsSchema.parse({ ...card(stem), exercise: undefined }).exercise, null, "only null means left out");
});

test("the old path's prompt schema still asks for a quiz, never null", () => {
  const schema = compactVocabularySchema(rawWordDetailsSchema) as { properties: { exercise: { type?: string; anyOf?: unknown } }; required: string[] };
  assert.equal(schema.properties.exercise.type, "object");
  assert.equal(schema.properties.exercise.anyOf, undefined);
  assert.ok(schema.required.includes("exercise"));
});

test("a stem giving context is only a note on a word quiz: no repair, no second reading", async (t) => {
  const stem = fresh("contexte");
  const fake = fakeProvider({
    core: () => card(stem, "nom", { exercise: { question: "Une chose rangée dans la cuisine, comment la nomme-t-on ?", options: ["une chose rangée dans la cuisine", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Parce que." } }),
    review: (request) => ({ ...passingReview(request), findings: [{ id: "q1", code: "answer_leak", severity: "blocking", quote: "Une chose rangée dans la cuisine, comment la nomme-t-on ?", reason: "L’énoncé paraphrase la réponse." }] }),
  });
  const { status, value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds().sort(), ["core", "review"]);
  assert.ok((value as WordCardResult).notes.some((note) => note.message.includes("answer_leak")));
});

test("an unreadable review isn't a pass: it tries again, then the job fails", async (t) => {
  const stem = fresh("illisible");
  const fake = fakeProvider({ core: () => card(stem), review: () => "pas du json" });
  const { status } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal(status, "failed");
  assert.equal(fake.counts.review, 3);
});

test("a repaired quiz with three options is sent back, not shipped", async (t) => {
  const stem = fresh("trois");
  const fake = fakeProvider({
    core: () => card(stem),
    review: (request, call) => (call === 1 ? { ...passingReview(request), findings: [blockFinding("q1", "french_error", `Que veut dire ${stem} ?`)] } : passingReview(request)),
    secondLook: () => ({ verdicts: [{ index: 0, confirmed: true, reason: "oui" }] }),
    quiz: (_request, call) => (call === 1 ? { question: "Courte ?", options: ["a", "b", "c"], correctIndex: 0, explanation: "x" } : { question: "Bonne ?", options: ["a", "b", "c", "d"], correctIndex: 0, explanation: "y" }),
  });
  const { value } = await runRecipe(t, fake.provider, WORD_CARD_RECIPE, { query: stem });
  assert.equal((value as WordCardResult).word.exercise!.question, "Bonne ?");
});

test("engine jobs report progress the way the screens read it", async (t) => {
  const words = [fresh("vue"), fresh("voir")];
  const fake = fakeProvider({ pick: () => picks(...words), core: coreFor() });
  const { id } = await runRecipe(t, fake.provider, WORD_SERIES_RECIPE, { count: 2, theme: "x" });
  const view = await engineJobView(await readEngineJob(id));
  assert.equal(view.status, "complete");
  assert.equal(view.ready, true);
  assert.equal(view.preparedWords, 2);
  assert.equal(view.completed, 2);
  assert.equal(view.failed, 0);
  assert.equal(view.total, 2);
  assert.equal(view.words!.length, 2);
  assert.equal(WORD_ADD_RECIPE, "word-add");
});
