// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST } from "../src/app/api/vocabulary/search/route";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFor } from "../src/lib/generation/flags";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  attestationDefect,
  cardDefects,
  cardNotes,
  coreReplySchema,
  familyReplySchema,
  lexiconCovers,
  wordCardRecipe,
  wordCardRecipeOf,
  type WordCardResult,
} from "../src/lib/generation/recipes/word-card";
import { tenses, wordDetailsSchema } from "../src/lib/vocabulary";
import { CARD_CONTENT_VERSION, coreIssues, validateComplete, validateCore } from "../src/lib/vocabulary-cards";

// Chunk V.1: the word card recipe. Fake provider only; the live run is a separate step.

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
const relation = (form: string, partOfSpeech: string, relationType = "related", note = "") => ({ form, relationType, partOfSpeech, note });
const card = (french: string, partOfSpeech: string, over: Card = {}): Card => ({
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
  exercise: { question: "Que veut dire ce mot ?", options: ["un", "deux", "trois", "quatre"], correctIndex: 0, explanation: "Parce que." },
  conjugations: [],
  ...over,
});
const passéComposé = {
  tense: "passé composé",
  forms: [
    ["je", "ai fini"],
    ["tu", "as fini"],
    ["il/elle/on", "a fini"],
    ["nous", "avons fini"],
    ["vous", "avez fini"],
    ["ils/elles", "ont fini"],
  ].map(([pronoun, form]) => ({ pronoun, form })),
};

type Kind = "core" | "family" | "fields";
type Reply = (request: CompletionRequest, call: number) => unknown;
const kindOf = (prompt: string): Kind =>
  prompt.startsWith("Corrige une partie") ? "fields" : prompt.includes("Crée la fiche du mot exact") ? "family" : "core";

const BARRIER_MS = 15_000;

/** With `familyTogether`, a family call holds until that many have started, so overlap is proven
 * by the calls themselves and not by how fast a loaded machine gets to them. */
function fakeProvider(replies: Partial<Record<Kind, Reply>>, { familyTogether = 0 } = {}) {
  const calls: { kind: Kind; request: CompletionRequest }[] = [];
  const counts: Record<Kind, number> = { core: 0, family: 0, fields: 0 };
  let inFlight = 0;
  const peak = { family: 0 };
  const barrier = { started: 0, timedOut: false };
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      const kind = kindOf(request.prompt);
      calls.push({ kind, request });
      const reply = replies[kind];
      if (!reply) throw new Error(`Unexpected ${kind} call: ${request.prompt.slice(0, 120)}`);
      const value = reply(request, ++counts[kind]);
      if (kind === "family") {
        inFlight++;
        peak.family = Math.max(peak.family, inFlight);
        barrier.started++;
        if (barrier.started >= familyTogether) open();
        if (familyTogether) {
          // Unref'd by the race's end: this only decides what a late barrier reports.
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([opened, new Promise<void>((resolve) => (timer = setTimeout(() => { barrier.timedOut = true; resolve(); }, BARRIER_MS)))]);
          clearTimeout(timer);
        } else await sleep(40);
        inFlight--;
      }
      return { text: typeof value === "string" ? value : JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, counts, peak, barrier, kinds: () => calls.map((call) => call.kind) };
}

async function runJob(t: { after(fn: () => Promise<void>): void }, provider: GenerationProvider, input: Record<string, unknown>) {
  const recipe: GenerationRecipe = { ...wordCardRecipeOf({ review: false }), name: `word-card-test-${Math.random().toString(36).slice(2)}`, provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const result = await readGenerationResult(id);
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  return { id, status: row.status, rows: rows.map((part) => part.key).sort(), result: result ? (result.value as WordCardResult) : null };
}

/** A unique query per test, so saved cards from one test can't reach another. */
const fresh = (word: string) => `${word}${Math.random().toString(36).slice(2, 8)}`;
const noteCodes = (result: WordCardResult) => result.notes.map((note) => note.code);
const saveCard = (french: string, partOfSpeech: string, over: Card = {}) => {
  const details = wordDetailsSchema.parse(card(french, partOfSpeech, over));
  return db.vocabularyItem.create({
    data: { french, english: details.english, partOfSpeech, cefrLevel: "B1", normalizedKey: `${french}-${Math.random()}`, saved: true, detailsJson: JSON.stringify(details) },
  });
};

test("the recipe stays off: legacy flag, not startable from the API, reply schemas strict for Codex", () => {
  assert.equal(engineFor("word-card", {}), "legacy");
  assert.equal(engineFor("word-card", { FRENCHPREP_ENGINE_WORD_CARD: "v2" }), "v2");
  assert.equal("word-card" in apiRecipes({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" }), false);
  assert.equal(isStrictSchema(coreReplySchema), true);
  assert.equal(isStrictSchema(familyReplySchema), true);
  assert.deepEqual(wordCardRecipeOf({ review: false }).parts.map((part) => part.key), ["lookup", "core", "family", "checks"]);
  assert.deepEqual(wordCardRecipe.parts.map((part) => part.key), ["lookup", "core", "family", "document", "quizzes", "review", "checks"]);
  assert.equal(wordCardRecipe.parts.find((part) => part.key === "lookup")!.stage, undefined);
  assert.equal(wordCardRecipe.parts.find((part) => part.key === "checks")!.audit, true);
  assert.doesNotThrow(() => compileGenerationRecipe(wordCardRecipe));
});

test("a word with no family makes one call, and its prompt holds no catalogue", async (t) => {
  await saveCard("unmotcatalogueunique", "nom");
  const query = fresh("qzxmot");
  const fake = fakeProvider({ core: () => card(`un ${query}`, "nom") });
  const { status, result, rows } = await runJob(t, fake.provider, { query });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.equal(rows.some((key) => key.includes("~")), false);
  const prompt = fake.calls[0].request.prompt;
  assert.equal(prompt.includes("unmotcatalogueunique"), false);
  assert.equal(prompt.includes("familyEntries"), false);
  assert.equal(fake.calls[0].request.responseFormat?.type, "json-schema");
  assert.equal(fake.calls[0].request.stage, "enrich");
  assert.equal(result!.word.french, `un ${query}`);
  assert.deepEqual(result!.familyEntries, []);
  assert.equal(result!.didYouMean, null);
});

test("a typed correction and the learner's sentence reach the result, and nothing is saved", async (t) => {
  const query = fresh("qzxfaute");
  const fake = fakeProvider({ core: () => card("un qzxcorrige", "nom", { didYouMean: "qzxcorrige" }) });
  const before = await db.vocabularyItem.count();
  const { result } = await runJob(t, fake.provider, { query, contextSentence: "Elle cherche un qzxcorrige ici.", tags: ["ma-liste"] });
  assert.equal(result!.didYouMean, "qzxcorrige");
  assert.ok(result!.word.tags.includes("ma-liste"));
  assert.ok(fake.calls[0].request.prompt.includes("Elle cherche un qzxcorrige ici."));
  assert.ok(((result!.word as unknown as { lookupForms: string[] }).lookupForms).includes(query));
  assert.equal(await db.vocabularyItem.count(), before);
});

test("the lexicon writes the simple tenses, so a known verb asks the model for the passé composé only", async (t) => {
  assert.equal(await lexiconCovers("finir"), true);
  const fake = fakeProvider({ core: () => card("finir", "verbe", { conjugations: [passéComposé] }) });
  const { status, result } = await runJob(t, fake.provider, { query: "finir" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.ok(fake.calls[0].request.prompt.includes("uniquement le « passé composé »"));
  const tables = result!.word.conjugations;
  assert.deepEqual(tables.map((table) => table.tense), [...tenses]);
  assert.equal(tables.find((table) => table.tense === "présent")!.forms[0].form, "finis");
  assert.equal(tables.find((table) => table.tense === "subjonctif présent")!.forms[5].form, "finissent");
  assert.equal(tables.find((table) => table.tense === "passé composé")!.forms[0].form, "ai fini");
  assert.ok(result!.word.conjugationReference.length > 6);
});

test("a verb the lexicon doesn't know asks for all six tables; a missing one goes back alone", async (t) => {
  const verb = "qzxverbifier";
  assert.equal(await lexiconCovers(verb), false);
  const table = (tense: string) => ({ tense, forms: passéComposé.forms });
  const fake = fakeProvider({
    core: () => card(verb, "verbe", { conjugations: tenses.filter((tense) => tense !== "imparfait").map(table) }),
    fields: () => ({ conjugations: tenses.map(table) }),
  });
  const { status, result, rows } = await runJob(t, fake.provider, { query: verb });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "fields"]);
  assert.ok(fake.calls[0].request.prompt.includes("exactement les six temps"));
  assert.deepEqual(Object.keys((fake.calls[1].request.responseFormat as unknown as { schema: { properties: object } }).schema.properties), ["conjugations"]);
  assert.equal(result!.word.conjugations.length, 6);
  assert.ok(rows.includes("core~r1"));
});

test("a non-verb's tables are removed by code, not repaired", async (t) => {
  const fake = fakeProvider({ core: () => card("un qzxnomtable", "nom", { conjugations: [passéComposé] }) });
  const { status, result } = await runJob(t, fake.provider, { query: "qzxnomtable" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.deepEqual(result!.word.conjugations, []);
});

test("a bad field group goes back alone: nothing else in the card can change", async (t) => {
  const query = fresh("qzxpiece");
  const first = card(`une ${query}`, "nom", { gender: "féminin", examples: [{ french: `Voici une ${query}.`, english: "One." }] });
  const fake = fakeProvider({
    core: () => first,
    fields: () => ({
      examples: [
        { french: `Une ${query} ici.`, english: "One." },
        { french: `Deux ${query} là.`, english: "Two." },
      ],
      collocations: ["réparée"],
      // Not asked for: can't reach the card.
      english: "HACKED",
      french: "HACKED",
    }),
  });
  const { status, result, rows } = await runJob(t, fake.provider, { query });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "fields"]);
  const repair = fake.calls[1].request;
  assert.deepEqual(Object.keys((repair.responseFormat as unknown as { schema: { properties: object } }).schema.properties), ["examples", "collocations"]);
  assert.equal(repair.reasoning, "low");
  assert.ok(repair.prompt.includes("examples"));
  assert.equal(repair.prompt.includes("exactement les six temps"), false);
  assert.equal(result!.word.english, first.english);
  assert.equal(result!.word.french, `une ${query}`);
  assert.equal(result!.word.notes, first.notes);
  assert.equal(result!.word.examples.length, 2);
  assert.deepEqual(result!.word.collocations, ["réparée"]);
  assert.ok(rows.includes("core~r1"));
  assert.equal(rows.includes("core~r2"), false);
});

test("two bad groups are repaired together, and a field repair that fails escalates, then fails the job", async (t) => {
  const query = fresh("qzxdouble");
  const fake = fakeProvider({
    core: () => card(`un ${query}`, "nom", { collocations: [], exercise: { question: "?", options: ["un", "un", "deux", "trois"], correctIndex: 0, explanation: "." } }),
    fields: () => ({ collocations: [], examples: card("x", "nom").examples, exercise: { question: "?", options: ["un", "un", "deux", "trois"], correctIndex: 0, explanation: "." } }),
  });
  const { status, result } = await runJob(t, fake.provider, { query });
  assert.equal(status, "failed");
  assert.equal(result, null);
  assert.deepEqual(fake.kinds(), ["core", "fields", "fields"]);
  assert.deepEqual(fake.calls.map((call) => call.request.reasoning), [undefined, "low", "high"]);
});

test("a field repair fixing one group of two keeps the other's defect for the next try", async (t) => {
  const query = fresh("qzxmoitie");
  const badQuiz = { question: "?", options: ["un", "un", "deux", "trois"], correctIndex: 0, explanation: "." };
  const fake = fakeProvider({
    core: () => card(`un ${query}`, "nom", { collocations: [], exercise: badQuiz }),
    fields: (_request, call) =>
      call === 1
        ? { examples: card(query, "nom").examples, collocations: ["ok"], exercise: badQuiz }
        : { exercise: { ...badQuiz, options: ["un", "deux", "trois", "quatre"] } },
  });
  const { status, result } = await runJob(t, fake.provider, { query });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "fields", "fields"]);
  assert.deepEqual(Object.keys((fake.calls[2].request.responseFormat as unknown as { schema: { properties: object } }).schema.properties), ["exercise"]);
  assert.deepEqual(result!.word.collocations, ["ok"]);
  assert.equal(result!.word.exercise!.options[1], "deux");
});

test("the wrong word goes back whole, naming what the lexicon allows, and the card must match", async (t) => {
  const fake = fakeProvider({
    core: (_request, call) => (call === 1 ? card("soutenir", "verbe", { conjugations: [passéComposé] }) : card("un soutien", "nom")),
  });
  const { status, result } = await runJob(t, fake.provider, { query: "soutien" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "core"]);
  assert.ok(fake.calls[1].request.prompt.includes("ne correspond à aucune analyse"));
  assert.ok(fake.calls[1].request.prompt.includes("PREMIÈRE VERSION REFUSÉE"));
  assert.equal(result!.word.partOfSpeech, "nom");
});

test("attestation: lemma and category must match; a reflexive verb and an article are the same word", () => {
  const lookup = { partOfSpeech: null, analyses: [{ lemma: "souvenir", partOfSpeech: "verbe" }, { lemma: "souvenir", partOfSpeech: "nom" }] };
  assert.equal(attestationDefect({ french: "se souvenir", partOfSpeech: "verbe" }, lookup), null);
  assert.equal(attestationDefect({ french: "un souvenir", partOfSpeech: "nom" }, lookup), null);
  assert.equal(attestationDefect({ french: "souvenance", partOfSpeech: "nom" }, lookup)!.code, "not_attested");
  assert.equal(attestationDefect({ french: "souvenir", partOfSpeech: "adjectif" }, lookup)!.code, "not_attested");
  assert.equal(attestationDefect({ french: "souvenir", partOfSpeech: "nom" }, { ...lookup, partOfSpeech: "verbe" })!.code, "wrong_category");
  assert.equal(attestationDefect({ french: "qzx", partOfSpeech: "nom" }, { partOfSpeech: null, analyses: [] }), null);
});

test("a sentence that contradicts the asked category stops before any call", async (t) => {
  const fake = fakeProvider({});
  const { status } = await runJob(t, fake.provider, { query: "porte", partOfSpeech: "nom", contextSentence: "Il porte un sac." });
  assert.equal(status, "failed");
  assert.deepEqual(fake.kinds(), []);
});

test("an unreadable reply is repaired, and one during a field repair keeps the good groups", async (t) => {
  const query = fresh("qzxlu");
  const fake = fakeProvider({
    core: (_request, call) => (call === 1 ? "not json {" : card(`un ${query}`, "nom", { collocations: [] })),
    fields: () => "still not json",
  });
  const first = await runJob(t, fake.provider, { query });
  assert.equal(first.status, "failed");
  assert.deepEqual(fake.kinds(), ["core", "core", "fields"]);
  assert.ok(fake.calls[1].request.prompt.includes("n’est pas un objet JSON"));
  assert.equal(fake.calls[1].request.prompt.includes("PREMIÈRE VERSION REFUSÉE"), false);
});

test("family: each missing card gets its own call at the same time, saved cards and inflected forms get none", async (t) => {
  const stem = fresh("qzxfam");
  const saved = `${stem}saved`;
  await saveCard(saved, "adjectif");
  const fake = fakeProvider({
    core: () =>
      card(`un ${stem}`, "nom", {
        wordFamily: ["chanter", saved, "rapidement"],
        wordFamilyRelations: [relation("chanter", "verbe", "related", "le verbe"), relation(saved, "adjectif", "adjectif_derive"), relation("rapidement", "adverbe", "adverbe_derive")],
      }),
    family: (request) => {
      const form = /mot exact "([^"]+)"/u.exec(request.prompt)![1];
      return form.endsWith("er")
        ? card(form, "verbe", { conjugations: tenses.map((tense) => ({ tense, forms: passéComposé.forms })) })
        : card(form, "adverbe");
    },
  }, { familyTogether: 2 });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(fake.barrier.timedOut, false, `family calls ran one at a time: the second hadn't started after ${BARRIER_MS} ms`);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "family", "family"]);
  assert.equal(fake.peak.family, 2);
  assert.deepEqual(result!.reused, [saved]);
  assert.deepEqual(result!.familyEntries.map((entry) => entry.french).sort(), ["chanter", saved, "rapidement"].sort());
  const verbPrompt = fake.calls.find((call) => call.request.prompt.includes('"chanter"'))!.request.prompt;
  assert.ok(verbPrompt.includes("le verbe"));
  assert.ok(verbPrompt.includes("uniquement le « passé composé »"));
  assert.doesNotThrow(() => validateComplete({ ...result!.word, familyPreviews: result!.familyEntries.map((details) => ({ french: details.french, partOfSpeech: details.partOfSpeech, details })) }));
});

test("family: an inflected form listed as a derivative never costs a call", async (t) => {
  const fake = fakeProvider({
    core: () => card("finir", "verbe", { conjugations: [passéComposé], wordFamily: ["finissent"], wordFamilyRelations: [relation("finissent", "verbe")] }),
  });
  const { status, result } = await runJob(t, fake.provider, { query: "finir" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.deepEqual(result!.word.wordFamilyRelations, []);
});

test("family: a form of this word that is another category's word is still family", async (t) => {
  const fake = fakeProvider({
    core: () => card("sortir", "verbe", { conjugations: [passéComposé], wordFamily: ["sortie"], wordFamilyRelations: [relation("sortie", "nom", "nominalisation")], familyNote: "" }),
    family: () => card("une sortie", "nom", { gender: "féminin" }),
  });
  const { status, result } = await runJob(t, fake.provider, { query: "sortir" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "family"]);
  assert.deepEqual(result!.familyEntries.map((entry) => entry.french), ["une sortie"]);
});

test("a participle the lexicon files as an adjective can't head a card under the verb's infinitive", async (t) => {
  const fake = fakeProvider({
    core: (_request, call) =>
      call === 1 ? card("transmettre", "adjectif") : card("transmettre", "verbe", { conjugations: [{ ...passéComposé, forms: passéComposé.forms.map((form) => ({ ...form, form: "x" })) }] }),
  });
  const { status, result } = await runJob(t, fake.provider, { query: "transmis" });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "core"]);
  const allowed = fake.calls[0].request.prompt.split("\n").find((line) => line.startsWith("ANALYSES DU LEXIQUE"))!;
  assert.ok(allowed.includes('"partOfSpeech":"verbe"'));
  assert.equal(allowed.includes('"partOfSpeech":"adjectif"'), false);
  assert.equal(result!.word.partOfSpeech, "verbe");
});

test("family: code sets the word and category, so a reply can't change them, and the article is kept", async (t) => {
  const stem = fresh("qzxident");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: [`fillette`, `notaire`], wordFamilyRelations: [relation(`fillette`, "nom"), relation(`notaire`, "nom")] }),
    family: (request) => {
      const form = /mot exact "([^"]+)"/u.exec(request.prompt)![1];
      return form.endsWith("ette") ? card(`une ${form}`, "adjectif", { gender: "féminin", plural: "x" }) : card("un autre mot", "adverbe", { gender: "masculin", plural: "x" });
    },
  });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  const byForm = new Map(result!.familyEntries.map((entry) => [entry.french, entry]));
  assert.equal(byForm.get(`une fillette`)!.partOfSpeech, "nom");
  assert.equal(byForm.get(`notaire`)!.partOfSpeech, "nom");
});

test("family: a bad group in one card goes back alone, with the rest of that card and its sisters kept", async (t) => {
  const stem = fresh("qzxrep");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: [`fillette`, `notaire`], wordFamilyRelations: [relation(`fillette`, "nom"), relation(`notaire`, "nom")] }),
    family: (request) => {
      const form = /mot exact "([^"]+)"/u.exec(request.prompt)![1];
      return card(`une ${form}`, "nom", { gender: "féminin", collocations: form.endsWith("aire") ? [] : ["bonne"] });
    },
    fields: () => ({ examples: card("x", "nom").examples, collocations: ["réparée"] }),
  });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "family", "family", "fields"]);
  assert.deepEqual(Object.keys((fake.calls[3].request.responseFormat as unknown as { schema: { properties: object } }).schema.properties), ["examples", "collocations"]);
  const repaired = result!.familyEntries.find((entry) => entry.french === `une notaire`)!;
  assert.deepEqual(repaired.collocations, ["réparée"]);
  assert.equal(repaired.english, `english of une notaire`);
  assert.deepEqual(result!.familyEntries.find((entry) => entry.french === `une fillette`)!.collocations, ["bonne"]);
});

test("family: an unrepairable card is dropped with its relation, and the word still ships as complete", async (t) => {
  const stem = fresh("qzxperdu");
  const fake = fakeProvider({
    core: () =>
      card(`un ${stem}`, "nom", {
        wordFamily: [`fillette`, `notaire`, `coiffeur`, `capitalisme`],
        wordFamilyRelations: [relation(`fillette`, "nom"), relation(`notaire`, "nom"), relation(`coiffeur`, "nom"), relation(`capitalisme`, "nom")],
        familyNote: "",
      }),
    family: (request) => {
      const form = /mot exact "([^"]+)"/u.exec(request.prompt)![1];
      return form.endsWith("aire") ? "broken" : card(form, "nom");
    },
    fields: () => "broken",
  });
  const { status, result, rows } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  assert.ok(rows.some((key) => key.endsWith("~drop")));
  assert.deepEqual(result!.familyEntries.map((entry) => entry.french).sort(), [`fillette`, `coiffeur`].sort());
  assert.equal(result!.word.wordFamilyRelations.some((item) => item.form === `notaire`), false);
  // The fourth relation can't slip into the first three with no card behind it.
  assert.equal(result!.word.wordFamilyRelations.some((item) => item.form === `capitalisme`), false);
  assert.equal(result!.word.wordFamily.includes(`notaire`), false);
  assert.ok(noteCodes(result!).includes("item_dropped"));
  assert.ok(noteCodes(result!).includes("family_left_out"));
  assert.doesNotThrow(() => validateComplete({ ...result!.word, familyPreviews: result!.familyEntries.map((details) => ({ french: details.french, partOfSpeech: details.partOfSpeech, details })) }));
});

test("family: losing every card still leaves a valid word with a family note", async (t) => {
  const stem = fresh("qzxseul");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: [`fillette`], wordFamilyRelations: [relation(`fillette`, "nom")], familyNote: "" }),
    family: () => "broken",
  });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(result!.familyEntries, []);
  assert.ok(result!.word.familyNote.trim());
  assert.deepEqual(result!.word.wordFamilyRelations, []);
  assert.doesNotThrow(() => validateCore(result!.word));
});

test("family: a form saved under another category keeps the saved card and costs no call", async (t) => {
  const stem = fresh("qzxconflit");
  await saveCard(`${stem}er`, "nom");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: [`${stem}er`], wordFamilyRelations: [relation(`${stem}er`, "verbe")], familyNote: "" }),
  });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.ok(noteCodes(result!).includes("family_conflict"));
  assert.deepEqual(result!.word.wordFamilyRelations, []);
});

test("family: a one-word derivative the lexicon doesn't know costs no call and leaves no relation", async (t) => {
  const stem = fresh("qzxinvente");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: ["soutenablement", "se buander"], wordFamilyRelations: [relation("soutenablement", "adverbe"), relation("se buander", "verbe")] }),
    family: (request) => {
      assert.ok(request.prompt.includes('"se buander"'));
      return card("se buander", "verbe", { conjugations: tenses.map((tense) => ({ tense, forms: passéComposé.forms })) });
    },
  });
  const { status, result } = await runJob(t, fake.provider, { query: stem });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core", "family"]);
  assert.ok(noteCodes(result!).includes("family_unattested"));
  assert.equal(noteCodes(result!).includes("family_left_out"), false);
  assert.deepEqual(result!.word.wordFamilyRelations.map((item) => item.form), ["se buander"]);
});

test("the usual spelling of a lexicon lemma passes attestation", () => {
  assert.equal(attestationDefect({ french: "un œil", partOfSpeech: "nom" }, { partOfSpeech: null, analyses: [{ lemma: "oeil", partOfSpeech: "nom" }] }), null);
});

test("notes ship in the result and never start a repair", async (t) => {
  const query = fresh("qzxnote");
  const fake = fakeProvider({
    core: () =>
      card(`un ${query}`, "nom", {
        examples: [
          { french: "Une phrase sans le mot.", english: "One." },
          { french: "Une autre phrase.", english: "Two." },
        ],
        definitionFrench: Array.from({ length: 25 }, (_, at) => `mot${at}`).join(" "),
        pronunciationSimple: "ʃa",
        commonMistakeEnglish: "",
      }),
  });
  const { status, result, rows } = await runJob(t, fake.provider, { query });
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds(), ["core"]);
  assert.equal(rows.some((key) => key.includes("~")), false);
  for (const code of ["example_without_word", "definition_long", "pronunciation_ipa", "mistake_english_empty"])
    assert.ok(noteCodes(result!).includes(code), code);
});

test("a preposition's lexicon forms don't break the card", async (t) => {
  const fake = fakeProvider({ core: () => card("grâce à", "préposition") });
  const { status, result } = await runJob(t, fake.provider, { query: "grâce à" });
  assert.equal(status, "completed");
  assert.equal(result!.word.inflections.some((entry) => (entry.partOfSpeech as string) === "préposition"), false);
  assert.doesNotThrow(() => validateCore(result!.word));
});

test("the notes stay quiet on a bent locution", () => {
  const locution = wordDetailsSchema.parse(card("bien que", "locution", { examples: [{ french: "Bien qu’il pleuve, nous sortons.", english: "x" }, { french: "Il sort, bien qu’il soit tard.", english: "y" }] }));
  assert.deepEqual(cardNotes(locution), []);
});

test("the notes stay quiet on a good card and see inflected examples", () => {
  const good = wordDetailsSchema.parse({ ...card("finir", "verbe", { conjugations: [] }), inflections: [{ form: "finissent", partOfSpeech: "verbe", features: [], source: "LEFFF" }], examples: [{ french: "Ils finissent tard.", english: "x" }, { french: "Il faut finir.", english: "y" }], conjugations: tenses.map((tense) => ({ tense, forms: passéComposé.forms })) });
  assert.deepEqual(cardNotes(good), []);
  const leak = wordDetailsSchema.parse({ ...card("un qzx", "nom"), exercise: { question: "Le mot trois est-il juste ?", options: ["un", "deux", "trois", "quatre"], correctIndex: 2, explanation: "." } });
  assert.deepEqual(cardNotes(leak).map((note) => note.code), ["exercise_gives_answer"]);
});

test("each rule is sent to its own group, and an unplaceable one to the whole card", () => {
  const sections = (over: Card) => cardDefects(card("un qzx", "nom", over)).map((defect) => defect.section);
  assert.deepEqual(sections({}), []);
  assert.deepEqual(sections({ collocations: [] }), ["exemples"]);
  assert.deepEqual(sections({ pronunciation: "" }), ["prononciation"]);
  assert.deepEqual(sections({ gender: "sans objet" }), ["genre"]);
  assert.deepEqual(sections({ english: "" }), ["sens"]);
  assert.deepEqual(sections({ commonMistake: "" }), ["erreur"]);
  assert.deepEqual(sections({ exercise: { question: "?", options: ["a", "a", "b", "c"], correctIndex: 0, explanation: "." } }), ["exercice"]);
  assert.deepEqual(sections({ conjugations: [passéComposé] }), ["conjugaisons"]);
  assert.deepEqual(sections({ synonymsNote: "" }), ["relations"]);
  assert.deepEqual(sections({ familyNote: "" }), ["famille"]);
  assert.deepEqual(sections({ french: "" }), [""]);
  const both = { form: "pareil", partOfSpeech: "nom", english: "x", distinction: "y" };
  assert.deepEqual(sections({ synonyms: [both], antonyms: [both] }), ["relations"]);
});

test("coreIssues holds validateCore's rules, with the same first message and tidying", () => {
  const details = wordDetailsSchema.parse(card("un qzx", "nom", { synonymsNote: "", antonymsNote: "", familyNote: "" }));
  const { issues } = coreIssues(details);
  assert.deepEqual(issues.map((issue) => issue.field), ["synonyms", "antonyms", "wordFamilyRelations"]);
  assert.throws(() => validateCore(card("un qzx", "nom", { synonymsNote: "" })), /section synonyms est vide/u);
  const self = { form: "un qzx", partOfSpeech: "nom", english: "x", distinction: "y" };
  const tidied = validateCore(card("un qzx", "nom", { synonyms: [self], synonymsNote: "" }));
  assert.deepEqual(tidied.synonyms, []);
  assert.ok(tidied.synonymsNote.includes("Aucun synonyme"));
});

test("what the recipe ships goes through today's save path, and the card is stamped as current", async (t) => {
  const stem = fresh("qzxsave");
  const fake = fakeProvider({
    core: () => card(`un ${stem}`, "nom", { wordFamily: [`tartelette`], wordFamilyRelations: [relation(`tartelette`, "nom")] }),
    family: () => card(`une tartelette`, "nom", { gender: "féminin" }),
  });
  const { result } = await runJob(t, fake.provider, { query: stem, tags: ["ma-liste"] });
  const response = await POST(
    new Request("http://localhost/api/vocabulary/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: stem, provider: "manual", saveWord: result!.word, familyEntries: result!.familyEntries, tags: ["ma-liste"] }),
    }),
  );
  assert.equal(response.status, 200, await response.clone().text());
  const body = (await response.json()) as { word: { id: string; french: string; detailsJson: string } };
  assert.equal(body.word.french, `un ${stem}`);
  const details = JSON.parse(body.word.detailsJson);
  assert.equal(details.familyPreviews[0].french, `une tartelette`);
  const [row] = await db.$queryRaw<{ cardContentVersion: number }[]>`SELECT cardContentVersion FROM VocabularyItem WHERE id=${body.word.id}`;
  assert.equal(row.cardContentVersion, CARD_CONTENT_VERSION);
});

test("the notes accept an example with the noun's plural", () => {
  const eye = wordDetailsSchema.parse({ ...card("un œil", "nom", { plural: "yeux" }), examples: [{ french: "Elle a les yeux verts.", english: "x" }, { french: "Il ferme les yeux.", english: "y" }] });
  assert.deepEqual(cardNotes(eye), []);
});
