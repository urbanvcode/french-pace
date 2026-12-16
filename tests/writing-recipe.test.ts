// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { engineFor } from "../src/lib/generation/flags";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  consigneDefects,
  writingInputSchema,
  writingRecipe,
  writingRecipeOf,
  writingTaskOf,
  type WritingInput,
  type WritingResult,
} from "../src/lib/generation/recipes/writing";
import { activityExerciseSchema } from "../src/lib/schedule/activity-content";
import { writingTaskCatalog, writingTaskSpec } from "../src/lib/schedule/writing-task";

// Chunk 6.4: the writing recipe. Fake provider only; the live run is a separate step.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

/** `count` words nobody else uses, so two texts never look alike. */
const words = (count: number, seed: string) => Array.from({ length: count }, (_, at) => `${seed}${at}`).join(" ");
const doc = (seed: string, count = 75, extra: Record<string, string> = {}) => ({
  role: `Position ${seed} différente`,
  title: `Titre ${seed}`,
  text: words(count, seed),
  ...extra,
});
const consigne = (over: Record<string, unknown> = {}) => ({
  title: "Un week-end chez des amis à Lyon",
  activityMission: "Écrivez un message à un ami pour raconter votre week-end.",
  instructions: "Vous écrivez à votre ami Léo pour lui raconter votre week-end. Écrivez un message de 60 à 120 mots.",
  instructionsEnglish: "You are writing to your friend Léo to tell him about your weekend. Write a message of 60 to 120 words.",
  hints: ["Commencez par saluer Léo.", "Racontez dans l’ordre."],
  ...over,
});

type Reply = (request: CompletionRequest, call: number) => unknown;
/** Replies to documents prompts and consigne prompts separately. */
function fakeProvider({ documents, consigne: consigneReply }: { documents?: Reply; consigne?: Reply }) {
  const calls: CompletionRequest[] = [];
  const kinds: ("documents" | "repair-documents" | "consigne")[] = [];
  const counts = { documents: 0, consigne: 0 };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      calls.push(request);
      const isConsigne = request.prompt.startsWith("Écris la consigne");
      kinds.push(isConsigne ? "consigne" : request.prompt.startsWith("Remplace") ? "repair-documents" : "documents");
      const reply = isConsigne ? consigneReply : documents;
      if (!reply) throw new Error(`Unexpected ${isConsigne ? "consigne" : "documents"} call.`);
      const value = reply(request, ++counts[isConsigne ? "consigne" : "documents"]);
      return {
        text: typeof value === "string" ? value : JSON.stringify(value),
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  return { provider, calls, kinds };
}

async function runJob(t: { after(fn: () => Promise<void>): void }, provider: GenerationProvider, input: Partial<WritingInput>) {
  const recipe: GenerationRecipe = { ...writingRecipe, name: `writing-test-${Math.random().toString(36).slice(2)}`, provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const result = await readGenerationResult(id);
  return { id, row, status: row.status, result: result ? { ...result, value: result.value as WritingResult } : null };
}

const task1 = { exam: "tcf", task: "task1", level: "B1", topic: "un week-end" } as const;
const task3 = { exam: "tcf", task: "task3", level: "B1", topic: "le logement" } as const;

test("the catalogue fixes documents and length before any call, for every exam format", () => {
  for (const [exam, { tasks }] of Object.entries(writingTaskCatalog))
    for (const task of tasks) {
      const spec = writingTaskOf({ exam: exam as "tcf", task: task.id });
      const legacy = writingTaskSpec({ exam: exam as "tcf", task: task.id });
      assert.equal(spec.documents, legacy.documents);
      assert.equal(spec.min, legacy.bounds.min);
      assert.equal(spec.max, legacy.bounds.max);
      assert.equal(spec.suggested, legacy.bounds.suggested);
      assert.equal(Boolean(spec.documentWords), task.documents > 0);
    }
  assert.equal(writingTaskOf({ exam: "tcf", task: "task3" }).length, "120 à 180 mots");
  assert.equal(writingTaskOf({ exam: "tef", task: "sectionB" }).length, "200 mots minimum");
  assert.equal(writingInputSchema.safeParse({ exam: "tef", task: "task1" }).success, false);
  assert.equal(writingInputSchema.safeParse({ exam: "tcf", task: "task1" }).success, true);
});

test("a task with no document makes one model call and ships what the saved activity reads", async (t) => {
  const fake = fakeProvider({ consigne: () => consigne() });
  const { status, result } = await runJob(t, fake.provider, task1);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds, ["consigne"]);
  const exercise = result!.value.exercise;
  assert.equal(exercise.format, "writing");
  assert.deepEqual(exercise.documents, []);
  assert.equal(exercise.suggestedWords, 90);
  assert.equal(result!.value.task.id, "task1");
  assert.equal(result!.value.reviewed, false);
  assert.equal(activityExerciseSchema.safeParse(exercise).success, true);
  // No questions of any kind.
  assert.equal("questions" in exercise, false);
  const [prompt] = fake.calls.map((call) => call.prompt);
  assert.match(prompt, /TCF Canada · Tâche 1/u);
  assert.match(prompt, /une phrase comme « Écrivez 60 à 120 mots\. »/u);
  assert.match(prompt, /aucun document à lire/u);
  assert.match(prompt, /un week-end/u);
  assert.equal(fake.calls[0].responseFormat?.type, "json-schema");
});

test("a length the model wraps in quotation marks is shipped without them, in French and English", async (t) => {
  const fake = fakeProvider({
    consigne: () =>
      consigne({
        instructions: "Vous écrivez à Léo pour raconter votre week-end. Rédigez « 60 à 120 mots ».",
        instructionsEnglish: "You are writing to Léo about your weekend. Write “60 to 120 words”.",
      }),
  });
  const { status, result } = await runJob(t, fake.provider, task1);
  assert.equal(status, "completed");
  assert.equal(result!.value.exercise.instructions, "Vous écrivez à Léo pour raconter votre week-end. Rédigez 60 à 120 mots.");
  assert.equal(result!.value.exercise.instructionsEnglish, "You are writing to Léo about your weekend. Write 60 to 120 words.");
  assert.equal(fake.calls.length, 1);
});

test("a note (one hint, jargon, a document a little off in length) is recorded and shipped without paying for a repair", async (t) => {
  const fake = fakeProvider({
    documents: () => ({ documents: [doc("alpha", 55), doc("bravo", 95)] }),
    consigne: () =>
      consigne({
        instructions: "Présentez la concession des deux documents puis donnez votre avis en 120 à 180 mots.",
        hints: ["Un seul conseil."],
      }),
  });
  const { status, result } = await runJob(t, fake.provider, task3);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds, ["documents", "consigne"], "no repair call for notes");
  assert.deepEqual(result!.value.notes.map((note) => note.code).sort(), ["document_length", "document_length", "hints_few", "jargon"]);
});

test("a length the model leaves in French inside the English help text is put into English", async (t) => {
  const fake = fakeProvider({
    consigne: () =>
      consigne({
        instructions: "Vous écrivez à Léo pour raconter votre week-end. Rédigez 60 à 120 mots.",
        instructionsEnglish: "You are writing to Léo about your weekend. Write 60 à 120 mots. Or 80 mots minimum.",
      }),
  });
  const { result } = await runJob(t, fake.provider, task1);
  assert.equal(result!.value.exercise.instructionsEnglish, "You are writing to Léo about your weekend. Write 60 to 120 words. Or 80 words minimum.");
  assert.equal(result!.value.exercise.instructions, "Vous écrivez à Léo pour raconter votre week-end. Rédigez 60 à 120 mots.");
});

test("two documents come first, the consigne is written from the final ones, and titles are cleaned", async (t) => {
  const first = doc("alpha", 75, { title: "Document 1 — La colocation", text: `« ${words(75, "alpha")} »` });
  const second = doc("bravo");
  const fake = fakeProvider({
    documents: () => ({ documents: [first, second] }),
    consigne: () =>
      consigne({
        instructions: "Vous écrivez à un collègue. Présentez les deux positions du document 1 et du document 2, puis donnez votre avis en 120 à 180 mots.",
      }),
  });
  const { status, result } = await runJob(t, fake.provider, task3);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds, ["documents", "consigne"]);
  const exercise = result!.value.exercise;
  assert.deepEqual(exercise.documents.map((item) => item.title), ["La colocation", "Titre bravo"]);
  assert.doesNotMatch(exercise.documents[0].text, /[«»]/u);
  assert.equal(exercise.suggestedWords, 150);
  // The consigne prompt carries the documents that ship, in full.
  assert.ok(fake.calls[1].prompt.includes(words(75, "alpha")));
  assert.ok(fake.calls[1].prompt.includes(words(75, "bravo")));
  assert.match(fake.calls[0].prompt, /60 à 90 mots/u);
  assert.match(fake.calls[0].prompt, /positions réellement différentes/u);
  // The documents prompt never carries the consigne's job, and the replies' roles don't ship.
  assert.equal(JSON.stringify(exercise).includes("Position alpha"), false);
});

test("a consigne that doesn't announce the length is repaired once, with the defect in the prompt", async (t) => {
  const fake = fakeProvider({
    consigne: (_request, call) => (call === 1 ? consigne({ instructions: "Vous écrivez à Léo pour raconter votre week-end en quelques lignes." }) : consigne()),
  });
  const { status, result } = await runJob(t, fake.provider, task1);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds, ["consigne", "consigne"]);
  assert.match(fake.calls[1].prompt, /length_not_announced/u);
  assert.match(fake.calls[1].prompt, /PREMIÈRE VERSION REFUSÉE/u);
  assert.match(result!.value.exercise.instructions, /60 à 120/u);
});

test("only the bad document is replaced: the other one is sent as context and comes back untouched", async (t) => {
  const good = doc("alpha");
  const fake = fakeProvider({
    documents: (request, call) => (call === 1 ? { documents: [good, doc("bravo", 12)] } : { documents: [{ id: "d2", ...doc("charlie") }] }),
    consigne: () => consigne({ instructions: "Comparez les positions des deux documents puis donnez votre avis, en 120 à 180 mots." }),
  });
  const { status, result } = await runJob(t, fake.provider, task3);
  assert.equal(status, "completed", JSON.stringify(result));
  assert.deepEqual(fake.kinds, ["documents", "repair-documents", "consigne"]);
  const repairPrompt = fake.calls[1].prompt;
  assert.match(repairPrompt, /document_length/u);
  assert.match(repairPrompt, /"id":"d2"/u);
  assert.ok(!repairPrompt.includes(`"id":"d1"`), "the kept document isn't offered for rewriting");
  assert.ok(repairPrompt.includes(words(75, "alpha")), "but it is shown, so the new one fits with it");
  const exercise = result!.value.exercise;
  assert.equal(exercise.documents[0].text, good.text);
  assert.equal(exercise.documents[1].title, "Titre charlie");
  // The consigne was written after the repair, from the documents that ship.
  assert.ok(fake.calls[2].prompt.includes(words(75, "charlie")));
  assert.equal(fake.calls[2].prompt.includes(words(12, "bravo")), false);
});

test("two documents on the same position or with the same text are rejected", async (t) => {
  const fake = fakeProvider({
    documents: (_request, call) =>
      call === 1
        ? { documents: [doc("alpha", 75, { role: "Défend la colocation pour partager les frais" }), doc("bravo", 75, { role: "Défend la colocation pour partager les frais" })] }
        : { documents: [{ id: "d2", ...doc("bravo", 75, { role: "Préfère vivre seul pour le calme" }) }] },
    consigne: () => consigne({ instructions: "Présentez les deux documents puis donnez votre avis en 120 à 180 mots." }),
  });
  const { status } = await runJob(t, fake.provider, task3);
  assert.equal(status, "completed");
  assert.match(fake.calls[1].prompt, /same_position/u);
});

test("a consigne that copies a document, asks a quiz, or repeats a recent practice is refused", () => {
  const spec = writingTaskOf({ exam: "tcf", task: "task3" });
  const documents = [{ id: "d1", role: "", title: "A", text: "Le marché ouvre à seize heures chaque jeudi dans le quartier Saint-Roch depuis septembre." }, { id: "d2", role: "", title: "B", text: words(75, "bravo") }];
  const input: WritingInput = writingInputSchema.parse({ ...task3, recent: [{ title: "Avant", instructions: "Écrivez à un collègue pour comparer deux logements puis donner votre avis en détail sur la colocation." }] });
  const codes = (over: Record<string, unknown>, doc = documents, parsed = input) =>
    consigneDefects(consigne(over), spec, doc, parsed).filter((defect) => defect.severity !== "note").map((defect) => defect.code);
  const ok = { instructions: "Présentez les deux documents puis donnez votre avis en 120 à 180 mots." };
  assert.deepEqual(codes(ok), []);
  assert.deepEqual(codes({ instructions: "Le marché ouvre à seize heures chaque jeudi dans le quartier Saint-Roch depuis septembre. Écrivez 120 à 180 mots." }), ["copies_document"]);
  assert.deepEqual(codes({ instructions: "Lisez le texte. A) Le marché ouvre le matin. B) Il ouvre le soir. 120 à 180 mots." }), ["quiz_format"]);
  assert.ok(codes({ instructions: "Écrivez à un collègue pour comparer deux logements puis donner votre avis en détail sur la colocation, 120 à 180 mots." }).includes("repeats_recent"));
  assert.deepEqual(codes({ instructions: "Présentez les deux documents puis donnez votre avis en 120 mots." }), ["length_not_announced"]);
  assert.deepEqual(codes({ instructionsEnglish: ok.instructions }, documents, input).includes("english_missing"), false);
  assert.ok(codes({ instructions: ok.instructions, instructionsEnglish: ok.instructions }).includes("english_missing"));
  assert.deepEqual(codes({ ...ok, title: "A" }), ["title_size"]);
});

test("the day's words must come back in the consigne, and style problems are only noted", () => {
  const spec = writingTaskOf({ exam: "tcf", task: "task1" });
  const input = writingInputSchema.parse({ ...task1, words: ["déménager", "voisin", "loyer"] });
  const base = "Vous écrivez à Léo pour raconter votre week-end en 60 à 120 mots.";
  const found = (instructions: string, hints = ["Un conseil.", "Un autre conseil."]) => consigneDefects(consigne({ instructions, hints }), spec, [], input);
  assert.deepEqual(found(base).map((defect) => defect.code), ["words_missing"]);
  // Conjugated forms count: the check looks at the start of the word.
  assert.deepEqual(found(`${base} Utilisez déménagé et voisins.`).map((defect) => defect.code), []);
  const noted = found(`${base} Utilisez le voisin et le loyer avec une concession.`, ["Un seul conseil."]);
  assert.deepEqual(noted.map((defect) => [defect.code, defect.severity]), [["hints_few", "note"], ["jargon", "note"]]);
});

test("a consigne that never announces the length fails after two repairs and says why", async (t) => {
  const fake = fakeProvider({ consigne: () => consigne({ instructions: "Vous écrivez à Léo pour raconter votre week-end en quelques lignes." }) });
  const { status, row } = await runJob(t, fake.provider, task1);
  assert.equal(status, "failed");
  // None, then low, then high: the engine's whole budget for a part, and no more.
  assert.deepEqual(fake.kinds, ["consigne", "consigne", "consigne"]);
  assert.match(row.telemetryJson ?? "", /longueur|length/u);
});

test("an unreadable reply is repaired, and a reply with the wrong number of documents too", async (t) => {
  const fake = fakeProvider({
    documents: (_request, call) => (call === 1 ? "pas du JSON {" : call === 2 ? { documents: [doc("alpha")] } : { documents: [doc("alpha"), doc("bravo")] }),
    consigne: () => consigne({ instructions: "Présentez les deux documents puis donnez votre avis en 120 à 180 mots." }),
  });
  const { status, result } = await runJob(t, fake.provider, task3);
  assert.equal(status, "completed");
  assert.deepEqual(fake.kinds.filter((kind) => kind !== "consigne").length, 3);
  assert.equal(result!.value.exercise.documents.length, 2);
  assert.match(fake.calls[2].prompt, /document_count/u);
  assert.ok(fake.calls.length <= 4);
});

test("the recipe makes no review call and shapes no questions", () => {
  assert.deepEqual(writingRecipe.parts.map((part) => part.key), ["task", "documents", "consigne"]);
  assert.equal(writingRecipe.parts.some((part) => part.audit || part.auditedBy), false);
  assert.equal(writingRecipe.parts.find((part) => part.key === "task")!.stage, undefined);
  assert.doesNotThrow(() => compileGenerationRecipe(writingRecipe));
  // The measuring option reaches the call without touching the engine's own repair ladder otherwise.
  assert.equal(writingRecipeOf({ reasoning: "low" }).parts.length, 3);
});

test("a requested reasoning level reaches the calls, and by default none is forced", async (t) => {
  const forced = fakeProvider({ consigne: () => consigne() });
  const recipe: GenerationRecipe = { ...writingRecipeOf({ reasoning: "low" }), name: `writing-test-${Math.random().toString(36).slice(2)}`, provider: forced.provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input: task1 });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  assert.equal(forced.calls[0].reasoning, "low");
  const plain = fakeProvider({ consigne: () => consigne() });
  await runJob(t, plain.provider, task1);
  assert.equal(plain.calls[0].reasoning, undefined);
});

test("writing stays on the old path, and the API can't start the recipe", () => {
  assert.equal(engineFor("writing", {}), "legacy");
  assert.equal(engineFor("writing", { FRENCHPREP_ENGINE_WRITING: "v2" }), "v2");
  assert.equal("writing" in apiRecipes({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" }), false);
});
