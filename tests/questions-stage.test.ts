// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  documentPart,
  questionsPart,
  questionsRecipe,
  type QuestionsInput,
  type QuestionsResult,
} from "../src/lib/generation/recipes/questions";
import { evalListeningInput, evalReadingInput } from "../src/lib/generation/eval/question-documents";
import { quizItemsToExercise, exerciseToQuizItems } from "../src/lib/quiz/activity-adapter";
import { answerPositionCounts, balanceAnswerPositions } from "../src/lib/quiz/positions";
import { choiceContract } from "../src/lib/quiz/choice-contract";
import { documentText, questionsPrompt } from "../src/lib/quiz/question-prompt";
import type { QuizItem } from "../src/lib/quiz/schema";
import { activityExerciseSchema, balanceChoiceAnswers } from "../src/lib/schedule/activity-content";
import { grammarSectionContract } from "../src/lib/schedule/grammar-sections";

// Chunk 5.3: the questions stage. Fake provider only; the live eval is a separate command.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/u).map((s) => s.trim()).filter((s) => s.length > 25);

/** Valid click-only questions on a document, every correct answer at position 0. */
function goodItems(input: QuestionsInput, count: number): QuizItem[] {
  const text = documentText(input.document);
  const quotes = sentences(text).slice(0, count);
  const turns = input.document.kind === "listening" ? input.document.turns.map((t) => t.text) : [];
  return quotes.map((quote, index) => {
    const options = [`Réponse juste ${index + 1}`, `Mauvaise piste A${index + 1}`, `Mauvaise piste B${index + 1}`, `Mauvaise piste C${index + 1}`];
    const turnIndex = turns.findIndex((turn) => turn.includes(quote));
    return {
      v: 1,
      id: `q${index + 1}`,
      kind: "choice",
      prompt: { text: `Question ${index + 1} sur un point précis différent du document ?` },
      options,
      correctIndex: 0,
      rationale: {
        whyCorrect: `Le document le dit clairement au point ${index + 1}.`,
        perOption: options.map((answer, i) => ({
          answer,
          why: i === 0 ? `Cette option correspond à ce que dit le document (${index + 1}).` : `Cette option contredit ce que dit le document (${index + 1}).`,
        })),
        evidence: [{ quote, ...(turnIndex >= 0 ? { turnIndex } : {}) }],
      },
      targets: { skill: "detail" },
    } satisfies QuizItem;
  });
}

function fakeProvider(reply: (request: CompletionRequest, call: number) => string) {
  const prompts: string[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      prompts.push(request.prompt);
      return {
        text: reply(request, prompts.length),
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  return { provider, prompts };
}

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: unknown) {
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
// This file is about the questions part. The required review has its own tests (question-review.test.ts).
const unreviewedParts: GenerationRecipe["parts"] = [documentPart(), { ...questionsPart(), auditedBy: undefined }];
const withProvider = (provider: GenerationProvider, extra: Partial<GenerationRecipe> = {}): GenerationRecipe => ({
  ...questionsRecipe,
  parts: unreviewedParts,
  name: `questions-test-${Math.random().toString(36).slice(2)}`,
  provider,
  ...extra,
});

test("the prompt carries the final document, click-only rules, evidence and option rationale", () => {
  for (const input of [evalReadingInput, evalListeningInput]) {
    const prompt = questionsPrompt({ document: input.document, level: "B1", mission: input.mission });
    for (const piece of sentences(documentText(input.document)).slice(0, 3)) assert.ok(prompt.includes(piece));
    assert.match(prompt, /RÉPONSES PAR CLIC UNIQUEMENT : choice\./u);
    assert.match(prompt, /Aucune réponse à saisir/u);
    assert.match(prompt, /rationale\.evidence/u);
    assert.match(prompt, /rationale\.perOption contient une entrée pour CHAQUE option/u);
    assert.doesNotMatch(prompt, /typed_gap|responseType="text"|expectedAnswer/u);
    // The shared guidance asks the model to spread answers; the app does that now.
    assert.doesNotMatch(prompt, /Répartis les bonnes réponses/u);
    assert.match(prompt, /ne cherche pas à les répartir/u);
  }
  const listening = questionsPrompt({ document: evalListeningInput.document, level: "B1" });
  assert.match(listening, /\[0\] Camille : Salut Hugo/u);
  assert.match(listening, /"turnIndex":0/u);
  assert.doesNotMatch(questionsPrompt({ document: evalReadingInput.document, level: "B1" }), /turnIndex/u);
  const sorting = questionsPrompt({
    document: evalListeningInput.document,
    level: "B1",
    spec: { min: 4, max: 8, allowedKinds: ["choice", "order"] },
  });
  assert.match(sorting, /choice, order\./u);
  assert.match(sorting, /correctOrder/u);
  const repaired = questionsPrompt({
    document: evalReadingInput.document,
    level: "B1",
    repair: { defects: [{ code: "missing_option_rationale", questionId: "q2", message: "manque" }], previous: [{ id: "q2" }] },
  });
  assert.match(repaired, /q2 : missing_option_rationale — manque/u);
});

test("the grammar sections keep their exact choice wording", () => {
  assert.equal(choiceContract, 'practiceFormat="choice", responseType="choice", options (4 chaînes distinctes), correctIndex (0..3)');
  assert.ok(grammarSectionContract("form", 2).includes(`QCM questionType=form_choice (${choiceContract})`));
});

test("the recipe ships click-only questions, positions balanced once and saved", async (t) => {
  const input = evalListeningInput;
  const { provider, prompts } = fakeProvider(() => JSON.stringify(goodItems(input, 8)));
  const id = await runJob(t, withProvider(provider), input);
  const result = await readGenerationResult(id);
  assert.ok(result, "job completed");
  const shipped = result.value as QuestionsResult;
  assert.equal(prompts.length, 1);
  assert.equal(shipped.positionsBalanced, true);
  assert.equal(shipped.items.length, 8);
  assert.ok(shipped.items.every((item) => item.kind === "choice"));
  // The fake put every answer first; eight questions now spread two per position.
  assert.deepEqual(shipped.positions, [2, 2, 2, 2]);
  for (const [index, item] of shipped.items.entries()) {
    assert.equal(item.kind === "choice" && item.options[item.correctIndex], `Réponse juste ${index + 1}`);
  }
  // Saved once: reading it again gives the same positions.
  const again = (await readGenerationResult(id))!.value as QuestionsResult;
  assert.deepEqual(again.items.map((item) => item.kind === "choice" && item.correctIndex), shipped.items.map((item) => item.kind === "choice" && item.correctIndex));
  // Evidence and option rationale survive the balancing.
  assert.ok(shipped.items.every((item) => item.rationale.evidence[0].quote && item.rationale.perOption.length === 4));
});

test("position balancing is deterministic, even for any count, and leaves option-pointing questions", () => {
  const items = goodItems(evalReadingInput, 3).concat(goodItems(evalListeningInput, 8).map((item, i) => ({ ...item, id: `x${i}` })));
  const a = balanceAnswerPositions(items, "seed");
  assert.deepEqual(a, balanceAnswerPositions(items, "seed"));
  const counts = answerPositionCounts(a);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, JSON.stringify(counts));
  const pointing = { ...items[0], id: "p", options: ["A et B", "Seulement A", "Seulement B", "Aucune des réponses"], correctIndex: 0 } as QuizItem;
  assert.deepEqual(balanceAnswerPositions([pointing], "seed")[0], pointing);
});

test("typed or unlisted kinds and a wrong count are critical, and a repair is asked for", async (t) => {
  const input = evalReadingInput;
  const typed = [...goodItems(input, 5), { ...goodItems(input, 1)[0], id: "t", kind: "build", tokens: ["a", "b"], answer: "a b" }];
  const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? typed : goodItems(input, 6)));
  const id = await runJob(t, withProvider(provider), input);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "completed");
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /format_not_allowed/u);
  assert.match(prompts[1], /ESSAI PRÉCÉDENT REJETÉ/u);

  const fewer = fakeProvider(() => JSON.stringify(goodItems(input, 3)));
  const failedId = await runJob(t, withProvider(fewer.provider), input);
  const failed = await db.generationJob.findUniqueOrThrow({ where: { id: failedId } });
  assert.equal(failed.status, "failed");
  assert.match(failed.telemetryJson, /de 6 à 8 questions/u);
  assert.equal(await readGenerationResult(failedId), null);
});

test("a missing evidence quote or option rationale is a defect, as in the unified checks", async (t) => {
  const input = evalReadingInput;
  const bad = goodItems(input, 6).map((item, i) =>
    i === 0 ? { ...item, rationale: { ...item.rationale, perOption: [], evidence: [{ quote: "Cette phrase n’est pas dans le texte du tout" }] } } : item,
  );
  const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? bad : goodItems(input, 6)));
  await runJob(t, withProvider(provider), input);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /evidence_not_in_source/u);
  assert.match(prompts[1], /missing_option_rationale/u);
});

test("the questions are asked of the final document, not of the job input", async (t) => {
  const input = evalReadingInput;
  const finalText = "Ceci est le texte définitif approuvé après correction. ".repeat(6).trim();
  const reworded: GenerationRecipe = {
    ...questionsRecipe,
    parts: [
      {
        ...documentPart(),
        // Stands in for a real document generator whose output differs from the job input.
        run: async ({ jobInput }) => {
          const document = (jobInput as QuestionsInput).document;
          return document.kind === "reading"
            ? { ...document, passages: [{ title: "Définitif", text: finalText }] }
            : document;
        },
      },
      unreviewedParts[1],
    ],
  };
  const { provider, prompts } = fakeProvider(() => JSON.stringify([]));
  const id = await runJob(t, withProvider(provider, { parts: reworded.parts }), input);
  assert.ok(prompts.length >= 1);
  for (const prompt of prompts) {
    assert.ok(prompt.includes(finalText));
    assert.ok(!prompt.includes("Saint-Roch"));
  }
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  assert.ok(rows.some((row) => row.key === "document"));
});

test("evidence survives the activity schema, and rows saved without it still read", () => {
  const items = goodItems(evalReadingInput, 6);
  const shell = {
    format: "reading" as const,
    title: "Le marché",
    instructions: "Lisez le texte puis répondez.",
    passages: [{ title: "Le marché", text: documentText(evalReadingInput.document), englishTranslation: "The market" }],
    positionsBalanced: true,
  };
  const exercise = quizItemsToExercise(shell, items);
  assert.equal(exercise.format, "reading");
  if (exercise.format !== "reading") return;
  assert.equal(exercise.positionsBalanced, true);
  assert.deepEqual(exercise.questions.map((q) => q.evidence), items.map((item) => item.rationale.evidence[0].quote));
  // Back to QuizItems: the quote and every per-option note are still there.
  const back = exerciseToQuizItems(activityExerciseSchema.parse(JSON.parse(JSON.stringify(exercise))));
  assert.deepEqual(back.map((item) => item.rationale.evidence[0].quote), items.map((item) => item.rationale.evidence[0].quote));
  assert.ok(back.every((item) => item.rationale.perOption.length === 4));

  // An old row: no evidence, no flag.
  const old = JSON.parse(JSON.stringify(exercise)) as { questions: Record<string, unknown>[]; positionsBalanced?: boolean };
  delete old.positionsBalanced;
  for (const q of old.questions) delete q.evidence;
  const parsed = activityExerciseSchema.parse(old);
  assert.ok(parsed.format === "reading" && parsed.questions.every((q) => q.evidence === undefined) && parsed.positionsBalanced === undefined);
});

test("saved balanced positions are not rotated again, while old content still is", () => {
  const items = goodItems(evalReadingInput, 6);
  const base = {
    format: "reading" as const,
    title: "Le marché",
    instructions: "Lisez le texte puis répondez.",
    passages: [{ title: "Le marché", text: documentText(evalReadingInput.document), englishTranslation: "The market" }],
  };
  const legacy = quizItemsToExercise(base, items);
  const rotated = balanceChoiceAnswers(legacy, "attempt-1");
  assert.notDeepEqual(rotated, legacy, "legacy rotation still applies without the flag");
  const saved = quizItemsToExercise({ ...base, positionsBalanced: true }, items);
  assert.equal(balanceChoiceAnswers(saved, "attempt-1"), saved);
});
