// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { db } from "../src/lib/db";
import {
  alignItems,
  compileGenerationRecipe,
  mergeItems,
  readGenerationResult,
  type ChangedItems,
  type GenerationRecipe,
} from "../src/lib/generation/engine";
import { evalListeningInput, evalReadingInput } from "../src/lib/generation/eval/question-documents";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { changeGenerationJob, enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { documentPart, questionsPart, questionsRecipe, type QuestionsInput, type QuestionsResult } from "../src/lib/generation/recipes/questions";
import { checkChangedQuestionsFit } from "../src/lib/quiz/checks";
import { documentText, lengthOptionsRule, questionRepairPrompt, qualityRules, questionsPrompt, questionWordingRule } from "../src/lib/quiz/question-prompt";
import type { QuizItem } from "../src/lib/quiz/schema";

// Chunk 5.7: repair one question, drop it if enough remain, re-check only what changed.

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

function question(input: QuestionsInput, index: number, label = "Réponse"): QuizItem {
  const all = sentences(documentText(input.document));
  const quote = all[index % all.length];
  const options = [`${label} juste ${index}`, `${label} fausse A${index}`, `${label} fausse B${index}`, `${label} fausse C${index}`];
  const turnIndex = input.document.kind === "listening" ? input.document.turns.findIndex((turn) => turn.text.includes(quote)) : -1;
  return {
    v: 1,
    id: `q${index}`,
    kind: "choice",
    prompt: { text: `${label} : question ${index} sur un point précis du document ?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: `Le document le dit clairement au point ${index}.`,
      perOption: options.map((answer, i) => ({
        answer,
        why: i === 0 ? `Cette option correspond au document (${index}).` : `Cette option contredit le document (${index}).`,
      })),
      evidence: [{ quote, ...(turnIndex >= 0 ? { turnIndex } : {}) }],
    },
    targets: { skill: "detail" },
  };
}
const questions = (input: QuestionsInput, count: number) => Array.from({ length: count }, (_, i) => question(input, i + 1));
/** A quote the document doesn't contain: the checks reject it. */
const broken = (item: QuizItem): QuizItem => ({
  ...item,
  rationale: { ...item.rationale, evidence: [{ quote: "Cette phrase n’est pas dans le document." }] },
});
const withBroken = (input: QuestionsInput, count: number, id: string) =>
  questions(input, count).map((item) => (item.id === id ? broken(item) : item));

function fakeProvider(reply: (request: CompletionRequest, call: number) => string) {
  const calls: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      calls.push(request);
      return { text: reply(request, calls.length), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, prompts: () => calls.map((call) => call.prompt) };
}

async function runJob(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, input: unknown, expected?: string) {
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
  if (expected) assert.equal(row.status, expected, row.telemetryJson);
  return { id, row };
}
const uniqueName = () => `repair-test-${Math.random().toString(36).slice(2)}`;
// This file is about the questions part. The required review has its own tests (question-review.test.ts).
const unreviewedParts: GenerationRecipe["parts"] = [documentPart(), { ...questionsPart(), auditedBy: undefined }];
const withProvider = (provider: GenerationProvider, extra: Partial<GenerationRecipe> = {}): GenerationRecipe => ({
  ...questionsRecipe,
  parts: unreviewedParts,
  name: uniqueName(),
  provider,
  ...extra,
});
const savedRow = async (jobId: string, key: string) => {
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId, key } } });
  return JSON.parse(row.outputJson!) as { value: { items: QuizItem[] } };
};
const others = (items: QuizItem[], id: string) => items.filter((item) => item.id !== id);
const textOf = (item: QuizItem) => (item.kind === "choice" ? item.options.slice().sort() : []);

test("a bad question is repaired alone: no other question changes, whatever the model sends", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 7, "q3");
  // The model ignores the instruction and rewrites everything: only q3 may land.
  const tampered = questions(input, 7).map((item) => ({ ...item, prompt: { text: `Réécrite : ${item.prompt.text}` } }));
  const { provider, calls, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : tampered));
  const { id } = await runJob(t, withProvider(provider), input, "completed");

  assert.equal(prompts().length, 2);
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low"]);
  const before = (await savedRow(id, "questions")).value.items;
  const after = (await savedRow(id, "questions~r1")).value.items;
  assert.deepEqual(others(after, "q3"), others(before, "q3"), "the saved set is identical apart from q3");
  assert.notDeepEqual(after.find((item) => item.id === "q3"), before.find((item) => item.id === "q3"));
  assert.deepEqual(after.map((item) => item.id), before.map((item) => item.id), "same order");

  const shipped = (await readGenerationResult(id))!.value as QuestionsResult;
  assert.equal(shipped.items.length, 7);
  for (const item of others(shipped.items, "q3")) {
    const original = before.find((entry) => entry.id === item.id)!;
    assert.deepEqual(item.prompt, original.prompt);
    assert.deepEqual(textOf(item), textOf(original));
    assert.deepEqual(item.rationale, original.rationale);
  }
  // The prompt names q3's fault and doesn't carry the other questions' answers.
  assert.match(prompts()[1], /evidence_not_in_source/u);
  assert.match(prompts()[1], /ESSAI PRÉCÉDENT REJETÉ/u);
  assert.match(prompts()[1], /RÉPONSES PAR CLIC UNIQUEMENT : choice/u);
  assert.ok(!prompts()[1].includes("Réponse juste 2"));
  assert.ok(prompts()[1].includes("Réponse : question 2"), "kept stems are listed so they aren't repeated");
});

test("the repair prompt is under half its old size", async (t) => {
  const cases = [
    { input: evalReadingInput, count: 7 },
    { input: evalListeningInput, count: 8 },
  ];
  for (const { input, count } of cases) {
    const first = withBroken(input, count, "q2");
    const fixed = question(input, 2);
    const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : [fixed]));
    await runJob(t, withProvider(provider), input, "completed");
    const defect = { code: "evidence_not_in_source", questionId: "q2", message: `La preuve doit citer exactement le document : ${JSON.stringify("Cette phrase n’est pas dans le document.")}.` };
    const old = questionsPrompt({ document: input.document, level: input.level, mission: input.mission, repair: { defects: [defect], previous: first } });
    assert.match(old, /Questions rejetées/u);
    const now = prompts()[1];
    t.diagnostic(`${input.document.kind}, ${count} questions: old ${old.length} chars, new ${now.length} chars (${Math.round((now.length / old.length) * 100)}%)`);
    // The plain-question rule says what each level asks for (25 Dec 2026): it travels with every repair.
    assert.ok(now.length < old.length * 0.55, `${now.length} is not about half of ${old.length}`);
  }
  // Not a promise, a measurement: both prompts carry the whole document, so a long one narrows the gap.
  const long: QuestionsInput = {
    ...evalReadingInput,
    document: { kind: "reading", title: "Long", passages: [{ title: "Long", text: "Une phrase assez ordinaire du document. ".repeat(250) }] },
  };
  const set = withBroken(long, 7, "q2");
  const defects = [{ code: "evidence_not_in_source", questionId: "q2", message: "La preuve doit citer exactement le document." }];
  const oldLong = questionsPrompt({ document: long.document, level: "B1", repair: { defects, previous: set } }).length;
  const newLong = questionRepairPrompt({
    document: long.document,
    level: "B1",
    rejected: [{ item: set[1], defects }],
    keptStems: others(set, "q2").map((item) => item.prompt.text),
  }).length;
  t.diagnostic(`reading, 10,000-character document: old ${oldLong} chars, new ${newLong} chars (${Math.round((newLong / oldLong) * 100)}%)`);
});

test("the first-try and whole-set prompts are byte for byte what they were", () => {
  const sha = (text: string) => createHash("sha256").update(text).digest("hex");
  const repair = { defects: [{ code: "c", questionId: "q2", message: "m" }], previous: [{ id: "q2" }] };
  const spec = { min: 4, max: 8, allowedKinds: ["choice", "order", "classify"] as const };
  // 6.5a and 6.5b each added one rule on purpose, and the quality rules were shortened on 24 Dec 2026. Everything else stays pinned: take them out and the hashes still match.
  const prompt = (input: QuestionsInput, extra: object = {}) => {
    const text = questionsPrompt({ document: input.document, level: "B1", ...extra });
    assert.ok(text.includes(`${lengthOptionsRule}\n`));
    assert.ok(text.includes(`${questionWordingRule}\n`));
    return text.replace(`${questionWordingRule}\n`, "").replace(`${lengthOptionsRule}\n`, "").replace(qualityRules, "");
  };
  // Hashes taken from the code before these rules changed, with the rules left out.
  assert.equal(sha(prompt(evalReadingInput, { mission: evalReadingInput.mission })), "3809b865a521c98048a5a3504062bbdc5987cb3c05f13b206c8fc2ee38427aab");
  assert.equal(sha(prompt(evalListeningInput, { mission: evalListeningInput.mission })), "c2fec306209d0647bb74686437e465bd22045a48825bdea889b2637adcda35f5");
  assert.equal(sha(prompt(evalReadingInput, { spec, repair })), "267f2c15028c6537c303a7c1ad58a7ca2fce0d1408d6dbbee91a7e570f297624");
  assert.equal(sha(prompt(evalListeningInput, { spec, repair })), "c75f6e3a13761c348559f8171decad4f27c3ec417e4fadf9de796b5d3775a767");
});

test("a question still bad after the repair budget is dropped if enough remain", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 8, "q3");
  const { provider, calls, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : [broken(question(input, 3))]));
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low", "high"], "the usual budget, then no more calls");
  assert.ok(prompts().slice(1).every((prompt) => prompt.startsWith("Tu remplaces UNIQUEMENT")));

  const result = (await readGenerationResult(id))!;
  const shipped = result.value as QuestionsResult;
  assert.deepEqual(shipped.items.map((item) => item.id), ["q1", "q2", "q4", "q5", "q6", "q7", "q8"]);
  const notes = result.defects.filter((defect) => defect.code === "item_dropped");
  assert.equal(notes.length, 1, "the removal is recorded with the result");
  assert.equal(notes[0].path, "q3");
  assert.equal(notes[0].severity, "soft");
  assert.match(notes[0].message, /La preuve doit citer/u);
  assert.ok(!result.defects.some((defect) => defect.severity === "critical"));
  assert.equal((await savedRow(id, "questions~r2~drop")).value.items.length, 7, "the removal has its own saved row");
});

test("if dropping would leave too few, the part fails and nothing can be read", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 6, "q3");
  const { provider, calls } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : [broken(question(input, 3))]));
  const { id, row } = await runJob(t, withProvider(provider), input, "failed");
  assert.equal(calls.length, 3);
  assert.match(row.telemetryJson, /La preuve doit citer/u);
  assert.equal(await readGenerationResult(id), null);
});

test("a job's own minimum decides how far a set can shrink", async (t) => {
  const input = { ...evalReadingInput, min: 4 };
  const first = withBroken(input, 6, "q3").map((item) => (item.id === "q5" ? broken(item) : item));
  const { provider } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : [broken(question(input, 3)), broken(question(input, 5))]));
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  const shipped = (await readGenerationResult(id))!.value as QuestionsResult;
  assert.deepEqual(shipped.items.map((item) => item.id), ["q1", "q2", "q4", "q6"]);
});

test("a defect on the whole set still regenerates the whole set", async (t) => {
  const input = evalReadingInput;
  const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(questions(input, call === 1 ? 3 : 6)));
  await runJob(t, withProvider(provider), input, "completed");
  assert.equal(prompts().length, 2);
  assert.match(prompts()[1], /Questions rejetées/u);
  assert.match(prompts()[1], /question_count/u);
  assert.match(prompts()[1], /renvoie la liste complète/u);
});

test("a typed or unlisted replacement is rejected like any other, and never ships", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 7, "q3");
  const typed = { ...question(input, 3), kind: "legacyTyped", expectedAnswer: "une réponse" };
  const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : call === 2 ? [typed] : [question(input, 3)]));
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(prompts().length, 3);
  assert.match(prompts()[2], /typed_answer/u);
  const shipped = (await readGenerationResult(id))!.value as QuestionsResult;
  assert.ok(shipped.items.every((item) => item.kind === "choice"));
});

test("an unusable reply to a repair keeps the good questions and tries that question again", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 7, "q3");
  const { provider, prompts } = fakeProvider((_, call) => (call === 1 ? JSON.stringify(first) : call === 2 ? "pas du JSON" : JSON.stringify([question(input, 3)])));
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(prompts().length, 3);
  assert.ok(prompts()[2].startsWith("Tu remplaces UNIQUEMENT"), "not a whole-set rewrite");
  const after = (await savedRow(id, "questions~r2")).value.items;
  assert.deepEqual(others(after, "q3"), others(first, "q3"));
});

test("a replacement that clashes with a kept question goes back for repair, and the kept one doesn't move", async (t) => {
  const input = evalReadingInput;
  const first = withBroken(input, 7, "q3");
  const clash = { ...question(input, 3), prompt: first[0].prompt };
  const { provider, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : call === 2 ? [clash] : [question(input, 3)]));
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(prompts().length, 3);
  assert.match(prompts()[2], /repeated_stem/u);
  const after = (await savedRow(id, "questions~r2")).value.items;
  assert.deepEqual(others(after, "q3"), others(first, "q3"));
  // Fit only reports on the changed question, here too.
  assert.deepEqual(checkChangedQuestionsFit([first[0], clash], ["q3"]).map((d) => [d.code, d.questionId]), [["repeated_stem", "q3"]]);
});

test("the fit check spots one question's stem giving away another's answer", () => {
  const input = evalReadingInput;
  const kept = question(input, 1, "Le marché ouvre tôt");
  const answer = kept.kind === "choice" ? kept.options[0] : "";
  const leaky = { ...question(input, 2), prompt: { text: `Sachant que ${answer}, que fait Paul ?` } };
  assert.deepEqual(checkChangedQuestionsFit([kept, leaky], ["q2"]).map((d) => d.code), ["answer_leak"]);
  assert.deepEqual(checkChangedQuestionsFit([kept, question(input, 2)], ["q2"]), []);
});

test("an audit reruns on the changed question only, and what it said about others stays", async (t) => {
  const input = evalReadingInput;
  const seen: (ChangedItems | undefined)[] = [];
  const checked: unknown[] = [];
  const audit = {
    key: "review",
    audit: true,
    needs: ["document", "questions"],
    run: async ({ changed, deps }: { changed?: ChangedItems; deps: Record<string, unknown> }) => {
      seen.push(changed);
      checked.push((deps.questions as { items: QuizItem[] }).items.length);
      return changed
        ? []
        : [
            { code: "wrong_key", severity: "critical", partKey: "questions", path: "q2", message: "corrigé faux" },
            { code: "style", severity: "soft", partKey: "questions", path: "q5", message: "note de style" },
          ];
    },
  };
  // The repair call answers for q2 and says nothing on q5, so q5's note must survive.
  const { provider, calls, prompts } = fakeProvider((_, call) => JSON.stringify(call === 1 ? questions(input, 7) : [question(input, 2, "Autre")]));
  const recipe = withProvider(provider, { parts: [...unreviewedParts, audit as GenerationRecipe["parts"][number]] });
  const { id } = await runJob(t, recipe, input, "completed");
  assert.deepEqual(seen, [undefined, { questions: ["q2"] }]);
  assert.equal(calls.length, 2);
  assert.match(prompts()[1], /wrong_key — corrigé faux/u);
  const result = (await readGenerationResult(id))!;
  assert.deepEqual(result.defects.map((defect) => defect.code), ["style"]);
  const shipped = result.value as QuestionsResult;
  assert.deepEqual(shipped.items.find((item) => item.id === "q2")!.prompt, question(input, 2, "Autre").prompt);
});

test("an audit's critical finding that survives the budget drops that question only", async (t) => {
  const input = evalReadingInput;
  let audits = 0;
  const audit = {
    key: "review",
    audit: true,
    needs: ["document", "questions"],
    run: async () => {
      audits += 1;
      return [{ code: "wrong_key", severity: "critical", partKey: "questions", path: "q2", message: "corrigé faux" }];
    },
  };
  const { provider, calls } = fakeProvider((_, call) => JSON.stringify(call === 1 ? questions(input, 8) : [question(input, 2)]));
  const recipe = withProvider(provider, { parts: [...unreviewedParts, audit as GenerationRecipe["parts"][number]] });
  const { id } = await runJob(t, recipe, input, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low", "high"]);
  assert.equal(audits, 3, "first read and one per repair; not again for a removal");
  const result = (await readGenerationResult(id))!;
  const shipped = result.value as QuestionsResult;
  assert.deepEqual(shipped.items.map((item) => item.id), ["q1", "q3", "q4", "q5", "q6", "q7", "q8"]);
  assert.deepEqual(result.defects.map((defect) => [defect.code, defect.path]), [["item_dropped", "q2"]]);

  const few = fakeProvider((_, call) => JSON.stringify(call === 1 ? questions(input, 6) : [question(input, 2)]));
  const short = withProvider(few.provider, { parts: [...unreviewedParts, audit as GenerationRecipe["parts"][number]] });
  const failed = await runJob(t, short, input, "failed");
  assert.match(failed.row.telemetryJson, /corrigé faux/u);
});

test("a question whose replacements keep failing the checks is dropped during an audit round", async (t) => {
  const input = evalReadingInput;
  const seen: (ChangedItems | undefined)[] = [];
  const audit = {
    key: "review",
    audit: true,
    needs: ["document", "questions"],
    run: async ({ changed }: { changed?: ChangedItems }) => {
      seen.push(changed);
      return [{ code: "wrong_key", severity: "critical", partKey: "questions", path: "q2", message: "corrigé faux" }];
    },
  };
  const { provider, calls } = fakeProvider((_, call) => JSON.stringify(call === 1 ? questions(input, 8) : [broken(question(input, 2))]));
  const recipe = withProvider(provider, { parts: [...unreviewedParts, audit as GenerationRecipe["parts"][number]] });
  const { id } = await runJob(t, recipe, input, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low", "high"]);
  assert.deepEqual(seen, [undefined], "nothing new to read, so the audit isn't paid for again");
  const result = (await readGenerationResult(id))!;
  assert.deepEqual((result.value as QuestionsResult).items.map((item) => item.id), ["q1", "q3", "q4", "q5", "q6", "q7", "q8"]);
  assert.deepEqual(result.defects.map((defect) => [defect.code, defect.path]), [["item_dropped", "q2"]]);
});

test("a part built from the questions reads the set a removal left", async (t) => {
  const input = evalReadingInput;
  const lengths: number[] = [];
  const summary = {
    key: "summary",
    needs: ["questions"],
    run: async ({ deps }: { deps: Record<string, unknown> }) => {
      lengths.push((deps.questions as { items: QuizItem[] }).items.length);
      return lengths.at(-1);
    },
  };
  const audit = {
    key: "review",
    audit: true,
    needs: ["questions"],
    run: async ({ deps }: { deps: Record<string, unknown> }) =>
      (deps.questions as { items: QuizItem[] }).items.some((item) => item.id === "q2")
        ? [{ code: "wrong_key", severity: "critical", partKey: "questions", path: "q2", message: "corrigé faux" }]
        : [],
  };
  const { provider } = fakeProvider((_, call) => JSON.stringify(call === 1 ? questions(input, 8) : [question(input, 2)]));
  const parts = [...unreviewedParts, summary, audit] as GenerationRecipe["parts"];
  const { id } = await runJob(t, withProvider(provider, { parts }), input, "completed");
  assert.equal(lengths.at(-1), 7);
  assert.equal(((await readGenerationResult(id))!.value as QuestionsResult).items.length, 7);
});

test("a Retry replays repairs and removals without paying for them again", async (t) => {
  const input = evalReadingInput;
  const allow = { value: false };
  const first = withBroken(input, 8, "q3");
  const { provider, calls } = fakeProvider((_, call) => JSON.stringify(call === 1 ? first : [broken(question(input, 3))]));
  const recipe = withProvider(provider, {
    assemble: {
      ...questionsRecipe.assemble,
      check: (result) => (allow.value ? (questionsRecipe.assemble.check?.(result) ?? []) : [{ code: "not_yet", severity: "critical", message: "pas encore" }]),
    },
  });
  const { id } = await runJob(t, recipe, input, "failed");
  assert.equal(calls.length, 3);
  allow.value = true;
  await changeGenerationJob("retry", id);
  await waitFor("retry", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "completed");
  assert.equal(calls.length, 3, "no new calls");
  const result = (await readGenerationResult(id))!;
  assert.equal((result.value as QuestionsResult).items.length, 7);
  assert.deepEqual(result.defects.map((defect) => defect.code), ["item_dropped"]);
});

test("merging takes only the targets; a reply is lined up without touching kept items", () => {
  const list = [{ id: "a", v: 1 }, { id: "b", v: 1 }, { id: "c", v: 1 }];
  assert.deepEqual(mergeItems(list, [{ id: "b", v: 2 }, { id: "c", v: 2 }], ["b"]), {
    merged: [{ id: "a", v: 1 }, { id: "b", v: 2 }, { id: "c", v: 1 }],
    replaced: ["b"],
  });
  assert.deepEqual(mergeItems(list, [], ["b"]), { merged: list, replaced: [] }, "left out: it stays, and isn't counted as changed");
  assert.deepEqual(mergeItems(list, "oops", ["b"]).replaced, []);

  assert.deepEqual(alignItems([{ id: "b", v: 2 }], ["b"], ["a", "c"]), [{ id: "b", v: 2 }]);
  assert.deepEqual(alignItems([{ id: "new", v: 2 }], ["b"], ["a", "c"]), [{ id: "b", v: 2 }], "a new id fills the open target");
  assert.deepEqual(alignItems([{ id: "a", v: 2 }, { id: "c", v: 2 }], ["b"], ["a", "c"]), [], "kept ids are never taken");
  assert.deepEqual(alignItems([{ v: 2 }, null, "x"], ["b"], []), [{ v: 2, id: "b" }]);
  assert.deepEqual(alignItems([{ id: "c", v: 2 }, { id: "b", v: 2 }], ["b", "c"], []), [{ id: "b", v: 2 }, { id: "c", v: 2 }]);
});
