// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { onGenerationCall, type GenerationCallRecord } from "../src/lib/ai/telemetry";
import {
  compileGenerationRecipe,
  readGenerationResult,
  validateRecipe,
  type GenerationRecipe,
} from "../src/lib/generation/engine";
import { evalListeningInput, evalReadingInput } from "../src/lib/generation/eval/question-documents";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { ProviderRateLimitedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  documentPart,
  questionsPart,
  questionsRecipe,
  reviewPart,
  type QuestionsInput,
  type QuestionsResult,
} from "../src/lib/generation/recipes/questions";
import { REVIEW_PART, REVIEW_REASONING } from "../src/lib/generation/recipes/question-review";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { applyFault, planFaults, splitOf, type CleanSet, type SeededFault } from "../src/lib/generation/eval/review-seeds";
import { answerOverlap, checkQuizItems, reviewHints } from "../src/lib/quiz/checks";
import { documentText } from "../src/lib/quiz/question-prompt";
import {
  REVIEW_BLOCKING,
  ReviewReplyError,
  codedFindings,
  needsSecondLook,
  quoteFound,
  readReviewReply,
  readSecondLook,
  reviewPrompt,
  reviewReplySchema,
  secondLookPrompt,
  secondLookReplySchema,
  type ReviewFinding,
} from "../src/lib/quiz/review";
import type { QuizItem } from "../src/lib/quiz/schema";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";

// Chunk 5.9: the required AI review. Fake provider only; the live test is scripts/live-eval-review.mts.

// The limit error test really does slow Codex in this process.
beforeEach(resetCallLimits);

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

const isReview = (request: CompletionRequest) => request.prompt.startsWith("Tu relis");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const solvedAll = (prompt: string) => asked(prompt).map((id) => ({ id, answer: 0, quote: "phrase" }));
const clean = (prompt: string) => JSON.stringify({ solved: solvedAll(prompt), findings: [] });
const blocking = (prompt: string, id: string, code = "wrong_key", quote = "question") =>
  JSON.stringify({ solved: solvedAll(prompt), findings: [{ id, code, severity: "blocking", quote, reason: "La réponse établie diffère du corrigé." }] });

const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const verdicts = (prompt: string, confirmed = true) =>
  JSON.stringify({ verdicts: [...prompt.matchAll(/^(\d+)\. q\d+,/gmu)].map((match) => ({ index: Number(match[1]), confirmed, reason: "Vérifié." })) });

type Replies = {
  writer?: (request: CompletionRequest, call: number) => string;
  review: (request: CompletionRequest, call: number) => string;
  /** Confirms everything unless told otherwise. */
  second?: (request: CompletionRequest, call: number) => string;
};
function fakeProvider({ writer, review, second }: Replies) {
  const calls: CompletionRequest[] = [];
  const reviews: CompletionRequest[] = [];
  const writes: CompletionRequest[] = [];
  const seconds: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: false, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      // The guess test finds no surface clue here; it is tested on its own.
      if (request.prompt.startsWith("Tu es un élève malin"))
        return { text: JSON.stringify({ moves: [] }), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
      calls.push(request);
      const list = isSecondLook(request) ? seconds : isReview(request) ? reviews : writes;
      list.push(request);
      const text = isSecondLook(request)
        ? (second ?? ((asked) => verdicts(asked.prompt)))(request, list.length)
        : isReview(request)
          ? review(request, list.length)
          : writer!(request, list.length);
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, reviews, writes, seconds };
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
const withProvider = (provider: GenerationProvider): GenerationRecipe => ({
  ...questionsRecipe,
  name: `review-test-${Math.random().toString(36).slice(2)}`,
  provider,
});
const shipped = async (id: string) => {
  const result = await readGenerationResult(id);
  assert.ok(result, "the job shipped a result");
  return { ...(result.value as QuestionsResult), defects: result.defects };
};

test("the prompt shows the questions without the key, then the key at the end, with the closed list", () => {
  const items = questions(evalReadingInput, 3);
  const prompt = reviewPrompt({ document: evalReadingInput.document, items, allowedKinds: ["choice"] });
  const stem = prompt.indexOf(items[0].prompt.text);
  const key = prompt.indexOf("q1 corrigé : 0");
  const explanation = prompt.indexOf(items[0].rationale.whyCorrect);
  assert.ok(stem > 0 && key > stem && explanation > key, "questions first, key and explanations after");
  assert.ok(prompt.slice(0, key).indexOf(items[0].rationale.whyCorrect) < 0, "no explanation before the key");
  for (const [code] of Object.entries(REVIEW_BLOCKING)) assert.ok(prompt.includes(`- ${code} :`), code);
  assert.match(prompt, /severity "note", jamais "blocking"/u);
  assert.ok(isStrictSchema(reviewReplySchema), "Codex would take this schema");
});

test("on a re-check the prompt carries only the changed questions, and the others as stems", () => {
  const items = questions(evalReadingInput, 6);
  const prompt = reviewPrompt({ document: evalReadingInput.document, items: [items[1]], kept: items.filter((item) => item.id !== "q2"), allowedKinds: ["choice"] });
  assert.deepEqual(asked(prompt), ["q2"]);
  assert.ok(!prompt.includes("q1 corrigé"), "no key section for a kept question");
  assert.ok(prompt.includes(items[0].prompt.text), "kept stems are there to check they still fit");
  assert.ok(!prompt.includes(items[0].rationale.whyCorrect), "kept explanations aren't paid for");
});

test("a set with no finding takes one review call and ships as reviewed", async (t) => {
  const input = evalReadingInput;
  const { provider, calls, reviews } = fakeProvider({ writer: () => JSON.stringify(questions(input, 7)), review: (request) => clean(request.prompt) });
  const seen: GenerationCallRecord[] = [];
  const stop = onGenerationCall((call) => seen.push(call));
  t.after(() => stop());
  const recipe = withProvider(provider);
  const { id } = await runJob(t, recipe, input, "completed");
  assert.equal(calls.length, 2);
  assert.equal(reviews[0].stage, "review");
  assert.equal(reviews[0].reasoning, REVIEW_REASONING);
  assert.equal(reviews[0].responseFormat?.type, "json-schema");
  const result = await shipped(id);
  assert.equal(result.reviewed, true);
  assert.equal(result.items.length, 7);
  assert.deepEqual(result.defects, []);
  const call = seen.find((record) => record.job === id && record.part === REVIEW_PART);
  assert.ok(call, "the review is named in telemetry");
  assert.equal(call.feature, `recipe:${recipe.name}`);
  assert.equal(call.stage, "review");
  assert.equal(call.reasoning, REVIEW_REASONING);
});

test("a blocking finding repairs that question alone, and the re-check reads only it", async (t) => {
  const input = evalReadingInput;
  const { provider, calls, reviews, writes } = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? questions(input, 7) : [question(input, 3, "Refaite")]),
    review: (request, call) => (call === 1 ? blocking(request.prompt, "q3", "no_support") : clean(request.prompt)),
  });
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(calls.length, 5, "questions, review, second look, repair, re-check");
  assert.match(writes[1].prompt, /Tu remplaces UNIQUEMENT/u);
  assert.match(writes[1].prompt, /no_support/u);
  assert.equal(asked(reviews[0].prompt).length, 7);
  assert.deepEqual(asked(reviews[1].prompt), ["q3"], "the re-check pays only for what changed");
  const result = await shipped(id);
  assert.equal(result.reviewed, true);
  assert.equal(result.items.length, 7);
  assert.equal(result.items.find((item) => item.id === "q3")!.prompt.text, question(input, 3, "Refaite").prompt.text);
  assert.equal(result.items.find((item) => item.id === "q1")!.prompt.text, question(input, 1).prompt.text);
});

test("a question that can't be fixed is dropped if enough remain, without another review", async (t) => {
  const input = evalReadingInput;
  const { provider, reviews, writes } = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? questions(input, 8) : [question(input, 2, `Essai${call}`)]),
    review: (request) => (asked(request.prompt).includes("q2") ? blocking(request.prompt, "q2", "second_answer") : clean(request.prompt)),
  });
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(writes.length, 3, "writing and two repairs");
  assert.equal(reviews.length, 3, "first look and one per repair, not after the removal");
  const result = await shipped(id);
  assert.equal(result.reviewed, true);
  assert.deepEqual(result.items.map((item) => item.id).sort(), ["q1", "q3", "q4", "q5", "q6", "q7", "q8"]);
  const note = result.defects.find((defect) => defect.code === "item_dropped");
  assert.ok(note && note.path === "q2");
  assert.match(note.message, /La réponse établie diffère/u, "the reason for the removal stays readable");
});

test("a question that can't be fixed fails the job when too few would remain", async (t) => {
  const input = evalReadingInput;
  const { provider } = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? questions(input, 6) : [question(input, 2, `Essai${call}`)]),
    review: (request) => (asked(request.prompt).includes("q2") ? blocking(request.prompt, "q2") : clean(request.prompt)),
  });
  const { id } = await runJob(t, withProvider(provider), input, "failed");
  assert.equal(await readGenerationResult(id), null);
});

test("a note starts no repair and ships with the result; replacing its question removes it", async (t) => {
  const input = evalReadingInput;
  const note = (prompt: string, ids: string[]) =>
    JSON.stringify({
      solved: solvedAll(prompt),
      findings: ids.map((id) => ({ id, code: "note", severity: "note", quote: "", reason: "Le niveau semble élevé." })),
    });
  const alone = fakeProvider({ writer: () => JSON.stringify(questions(input, 7)), review: (request) => note(request.prompt, ["q1"]) });
  const first = await runJob(t, withProvider(alone.provider), input, "completed");
  assert.equal(alone.calls.length, 2, "a note costs nothing more");
  const notes = (await shipped(first.id)).defects;
  assert.deepEqual(notes.map(({ severity, path, partKey }) => ({ severity, path, partKey })), [{ severity: "note", path: "q1", partKey: "questions" }]);

  const mixed = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? questions(input, 7) : [question(input, 3, "Refaite")]),
    review: (request, call) =>
      call === 1
        ? JSON.stringify({
            solved: solvedAll(request.prompt),
            findings: [
              { id: "q3", code: "no_support", severity: "blocking", quote: "question", reason: "Mauvais corrigé." },
              { id: "q3", code: "note", severity: "note", quote: "", reason: "Note sur l’ancienne q3." },
              { id: "q5", code: "note", severity: "note", quote: "", reason: "Note sur q5." },
            ],
          })
        : clean(request.prompt),
  });
  const second = await runJob(t, withProvider(mixed.provider), input, "completed");
  assert.equal(mixed.writes.length, 2, "only q3 was sent back");
  assert.doesNotMatch(mixed.writes[1].prompt, /Note sur q5/u);
  assert.deepEqual((await shipped(second.id)).defects.map((defect) => defect.path), ["q5"], "the note on the old q3 went with it");
});

test("a finding with no severity isn't a pass, a note or a verdict: the review tries again", async (t) => {
  const input = evalReadingInput;
  const noSeverity = (prompt: string) =>
    JSON.stringify({ solved: solvedAll(prompt), findings: [{ id: "q1", code: "wrong_key", quote: "question", reason: "Mauvais corrigé." }] });
  const retried = fakeProvider({
    writer: () => JSON.stringify(questions(input, 7)),
    review: (request, call) => (call === 1 ? noSeverity(request.prompt) : clean(request.prompt)),
  });
  const ok = await runJob(t, withProvider(retried.provider), input, "completed");
  assert.equal(retried.writes.length, 1, "nothing was sent for repair on its say-so");
  assert.equal(retried.reviews.length, 2);
  assert.deepEqual((await shipped(ok.id)).defects, []);

  const hopeless = fakeProvider({ writer: () => JSON.stringify(questions(input, 7)), review: (request) => noSeverity(request.prompt) });
  const bad = await runJob(t, withProvider(hopeless.provider), input, "failed");
  assert.equal(hopeless.reviews.length, 3, "first try and the engine's two repairs");
  assert.equal(await readGenerationResult(bad.id), null, "not reported as reviewed");
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: bad.id, key: "review~r2" } } });
  assert.equal(row.status, "failed");
  assert.match(row.defectsJson, /review_invalid/u);
});

test("an unreadable reply is asked again at the same care, and never counts as a pass", async (t) => {
  const input = evalReadingInput;
  const retried = fakeProvider({
    writer: () => JSON.stringify(questions(input, 7)),
    review: (request, call) => (call === 1 ? '{"solved": [oops' + "}" : clean(request.prompt)),
  });
  const ok = await runJob(t, withProvider(retried.provider), input, "completed");
  assert.equal(retried.reviews.length, 2);
  assert.deepEqual(retried.reviews.map((request) => request.reasoning), [REVIEW_REASONING, REVIEW_REASONING], "the repair ladder's low doesn't apply");
  assert.equal((await shipped(ok.id)).reviewed, true);

  const hopeless = fakeProvider({ writer: () => JSON.stringify(questions(input, 7)), review: () => "pas du JSON" });
  const bad = await runJob(t, withProvider(hopeless.provider), input, "failed");
  assert.equal(hopeless.reviews.length, 3);
  assert.equal(await readGenerationResult(bad.id), null);
  assert.match(bad.row.telemetryJson ?? "", /illisible/u);
});

test("an unreadable reply to a re-check still only reads what changed", async (t) => {
  const input = evalReadingInput;
  const { provider, reviews } = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? questions(input, 7) : [question(input, 3, "Refaite")]),
    review: (request, call) => (call === 1 ? blocking(request.prompt, "q3") : call === 2 ? "illisible" : clean(request.prompt)),
  });
  await runJob(t, withProvider(provider), input, "completed");
  assert.equal(reviews.length, 3);
  assert.deepEqual(asked(reviews[2].prompt), ["q3"]);
});

test("a limit error during the review fails the job: nothing ships as reviewed", async (t) => {
  const input = evalReadingInput;
  const { provider } = fakeProvider({
    writer: () => JSON.stringify(questions(input, 7)),
    review: () => {
      throw new ProviderRateLimitedError({ provider: "codex-cli", model: "fake" });
    },
  });
  const { id } = await runJob(t, withProvider(provider), input, "failed");
  assert.equal(await readGenerationResult(id), null);
});

test("a recipe with a questions part and no review doesn't compile", () => {
  const assemble = questionsRecipe.assemble;
  assert.throws(() => validateRecipe({ name: "no-review", parts: [documentPart(), questionsPart()], assemble }), /requires the audit "review"/u);
  assert.throws(
    () => validateRecipe({ name: "wrong-review", parts: [documentPart(), questionsPart(), { ...reviewPart(), audit: false }], assemble }),
    /requires the audit "review"/u,
  );
  assert.ok(validateRecipe(questionsRecipe).has(REVIEW_PART));
});

const read = (reply: unknown, items = questions(evalReadingInput, 3), kept: QuizItem[] = []) =>
  readReviewReply({ reply: JSON.stringify(reply), document: evalReadingInput.document, items, kept });
const solved = (ids = ["q1", "q2", "q3"]) => ids.map((id) => ({ id, answer: 0, quote: "x" }));
const finding = (extra: object) => ({ id: "q1", code: "wrong_key", severity: "blocking", quote: "question 1", reason: "Faux.", ...extra });
const refuses = (reply: unknown, code: string, ...rest: [QuizItem[]?, QuizItem[]?]) =>
  assert.throws(() => read(reply, ...rest), (error: unknown) => error instanceof ReviewReplyError && error.code === code);

test("reading a reply: what can't count as a review is refused", () => {
  refuses({ findings: [] }, "review_invalid"); // no solved
  refuses({ solved: solved(), findings: [{ id: "q1", code: "wrong_key", quote: "question 1", reason: "Faux." }] }, "review_invalid"); // no severity
  refuses({ solved: solved(), findings: [finding({ severity: "critical" })] }, "review_invalid"); // a severity off the list
  refuses({ solved: solved(), findings: [finding({ quote: "" })] }, "review_invalid"); // blocking with no quote
  refuses({ solved: solved(), findings: [finding({ id: "q9" })] }, "review_invalid"); // no such question
  refuses({ solved: solved(["q1", "q2"]), findings: [] }, "review_invalid"); // a question it never solved
  assert.throws(() => readReviewReply({ reply: "pas du JSON", document: evalReadingInput.document, items: [] }), (error: unknown) => error instanceof ReviewReplyError && error.code === "review_unreadable");
});

test("reading a reply: only the closed list with a real quote can block", () => {
  const blocks = read({ solved: solved(), findings: [finding({})] });
  assert.equal(blocks.findings[0].severity, "blocking");
  const offList = read({ solved: solved(), findings: [finding({ code: "level_too_high" })] });
  assert.deepEqual(offList.findings.map(({ code, severity }) => ({ code, severity })), [{ code: "note", severity: "note" }]);
  const invented = read({ solved: solved(), findings: [finding({ quote: "un passage qui n’existe nulle part dans la série" })] });
  assert.equal(invented.findings[0].severity, "note");
  assert.match(invented.findings[0].reason, /Citation introuvable/u);
  const note = read({ solved: solved(), findings: [finding({ severity: "note", quote: "" })] });
  assert.equal(note.findings[0].severity, "note");
});

test("reading a reply on a re-check: findings on questions that stay are ignored", () => {
  const items = questions(evalReadingInput, 3);
  const verdict = read({ solved: solved(["q2"]), findings: [finding({}), finding({ id: "q2", quote: "question 2" })] }, [items[1]], [items[0], items[2]]);
  assert.deepEqual(verdict.findings.map((item) => item.id), ["q2"]);
});

test("the reviewer's own answers are compared with the key", () => {
  const verdict = read({ solved: [{ id: "q1", answer: 0 }, { id: "q2", answer: 2 }, { id: "q3", answer: null }], findings: [] });
  assert.deepEqual(verdict.solved.map((entry) => entry.matchesKey), [true, false, null]);
});

test("a quote may differ in punctuation, quotation marks and cuts, but not in its words", () => {
  const text = "Il reconnaît « pourtant » que la fréquentation a augmenté d’environ un tiers.";
  assert.ok(quoteFound("Il reconnaît pourtant que la fréquentation", text));
  assert.ok(quoteFound("la fréquentation a augmenté d'environ un tiers.", text));
  assert.ok(quoteFound("Il reconnaît … un tiers", text));
  assert.ok(!quoteFound("la fréquentation a baissé", text));
  assert.ok(!quoteFound("...", text));
});

test("a kind the activity doesn't allow is found by code, and costs no reading", async () => {
  const typed = { ...question(evalReadingInput, 1), kind: "legacyTyped" } as unknown as QuizItem;
  const found = codedFindings([typed, question(evalReadingInput, 2)], ["choice"]);
  assert.deepEqual(found.map(({ id, code, severity }) => ({ id, code, severity })), [{ id: "q1", code: "forbidden_format", severity: "blocking" }]);
  let called = 0;
  const part = reviewPart();
  const order: QuizItem = {
    v: 1,
    id: "q1",
    kind: "order",
    prompt: { text: "Remettez dans l’ordre." },
    items: [{ id: "a", text: "Un" }, { id: "b", text: "Deux" }],
    correctOrder: ["a", "b"],
    rationale: { whyCorrect: "Le document suit cet ordre.", perOption: [], evidence: [] },
    targets: {},
  };
  const drafts = (await part.run({
    input: {},
    deps: { document: evalReadingInput.document, questions: { items: [order] } },
    jobInput: evalReadingInput,
    signal: new AbortController().signal,
    repair: null,
    complete: async () => {
      called += 1;
      throw new Error("no call expected");
    },
  })) as { code: string; severity: string; partKey: string; path: string }[];
  assert.equal(called, 0);
  assert.deepEqual(drafts.map(({ code, severity, partKey, path }) => ({ code, severity, partKey, path })), [{ code: "forbidden_format", severity: "critical", partKey: "questions", path: "q1" }]);
});

test("code hints: an explanation crediting the wrong speaker (the 5.3 defect)", () => {
  const input = evalListeningInput;
  const base = question(input, 1);
  const turnOfHugo = 9; // « Parfait, ça nous laisse le temps de déjeuner près de la gare. » is Hugo's line.
  const item: QuizItem = {
    ...base,
    rationale: {
      ...base.rationale,
      whyCorrect: "Camille dit que cela laisse le temps de déjeuner près de la gare.",
      evidence: [{ quote: "ça nous laisse le temps de déjeuner près de la gare", turnIndex: turnOfHugo }],
    },
  };
  const hints = reviewHints([item], input.document);
  assert.equal(hints.filter((hint) => hint.code === "explanation_speaker").length, 1);
  assert.match(hints[0].message, /nomme Camille.*dite par Hugo/u);
  const right: QuizItem = { ...item, rationale: { ...item.rationale, whyCorrect: "Hugo dit que cela laisse le temps de déjeuner près de la gare." } };
  assert.equal(reviewHints([right], input.document).length, 0);
  const both: QuizItem = { ...item, rationale: { ...item.rationale, whyCorrect: "Camille propose ce train et Hugo accepte." } };
  assert.equal(reviewHints([both], input.document).length, 0, "naming the speaker as well is fine");
  const noName: QuizItem = { ...item, rationale: { ...item.rationale, whyCorrect: "Ce train laisse le temps de déjeuner." } };
  assert.equal(reviewHints([noName], input.document).length, 0);
});

test("code hints: a wrong option nearly matching a line (the other 5.3 defect), for listening and reading", () => {
  const listening = question(evalListeningInput, 1);
  const near = { ...listening, options: ["Le train reste plus raisonnable", "Il n’aime pas trop conduire cinq heures aller-retour", "Non", "Le parking est gratuit"], correctIndex: 0 } as QuizItem;
  const hints = reviewHints([near], evalListeningInput.document).filter((hint) => hint.code === "option_near_document");
  assert.equal(hints.length, 1, "the key and short options don't count");
  assert.match(hints[0].message, /conduire cinq heures/u);
  const reading = question(evalReadingInput, 1);
  const nearText = { ...reading, options: ["Juste", "ses clients âgés, qui venaient le matin, ont presque disparu", "Non", "Autre"], correctIndex: 0 } as QuizItem;
  assert.equal(reviewHints([nearText], evalReadingInput.document).length, 1);
  assert.equal(reviewHints([reading], evalReadingInput.document).length, 0, "ordinary options give no hint");
});

const seededDirectory = "tests/fixtures/review-seeded";
const readSeeded = <T,>(name: string) => JSON.parse(readFileSync(`${seededDirectory}/${name}`, "utf8")) as T;

test("seeded sets: at least 30 clean sets that pass the coded checks, split by a fixed seed", async () => {
  const sets = readSeeded<CleanSet[]>("clean-sets.json");
  assert.ok(sets.length >= 30);
  const of = splitOf(sets);
  for (const set of sets) {
    assert.equal(set.split, of(set.id), set.id);
    assert.deepEqual(await checkQuizItems(set.items, { mode: "new", document: documentText(set.input.document) }), [], set.id);
  }
  assert.ok(sets.filter((set) => set.split === "heldBack").length >= 15);
  assert.ok(sets.filter((set) => set.split === "tuning").length >= 15);
});

test("seeded faults: one fixed plan per fault type, each fault gets past the coded checks and changes something", async () => {
  const sets = readSeeded<CleanSet[]>("clean-sets.json");
  const faults = readSeeded<SeededFault[]>("faults.json");
  const plan = planFaults(sets);
  assert.equal(faults.length, plan.length);
  const counts = new Map<string, number>();
  for (const fault of faults) {
    const planned = plan.find((entry) => entry.id === fault.id);
    assert.ok(planned, fault.id);
    assert.deepEqual([fault.type, fault.variant, fault.split, fault.setId, fault.questionId, fault.alsoCounts], [planned.type, planned.variant, planned.split, planned.setId, planned.questionId, planned.alsoCounts]);
    counts.set(`${fault.type}/${fault.split}`, (counts.get(`${fault.type}/${fault.split}`) ?? 0) + 1);
    const set = sets.find((candidate) => candidate.id === fault.setId)!;
    const items = applyFault(set, fault);
    assert.notDeepEqual(items, set.items, fault.id);
    assert.deepEqual(await checkQuizItems(items, { mode: "new", document: documentText(set.input.document) }), [], fault.id);
  }
  assert.equal(counts.size, 3 * 7, "tuning, held back and fresh, for each fault type");
  for (const [key, count] of counts) assert.equal(count, 6, key);
});

test("a reviewer's own answer differing from the key is a wrong key, with no finding needed", () => {
  const verdict = read({ solved: [{ id: "q1", answer: 2, quote: "phrase du document" }, { id: "q2", answer: 0 }, { id: "q3", answer: 0 }], findings: [] });
  assert.deepEqual(verdict.findings.map(({ id, code, severity }) => ({ id, code, severity })), [{ id: "q1", code: "wrong_key", severity: "blocking" }]);
  assert.match(verdict.findings[0].reason, /fausse B?A?1/u);
  const once = read({ solved: [{ id: "q1", answer: 2 }, { id: "q2", answer: 0 }, { id: "q3", answer: 0 }], findings: [finding({ code: "no_support" })] });
  assert.deepEqual(once.findings.map(({ code }) => code), ["no_support"], "one blocking finding is enough to send it back");
  refuses({ solved: [{ id: "q1", answer: 9 }, { id: "q2", answer: 0 }, { id: "q3", answer: 0 }], findings: [] }, "review_invalid");
});

test("an answer leak has to be in a stem or another question: a right option repeating the document isn't one", () => {
  const items = questions(evalReadingInput, 3);
  const option = (items[0] as Extract<QuizItem, { kind: "choice" }>).options[0];
  const inOwnOption = read({ solved: solved(), findings: [finding({ code: "answer_leak", quote: option })] }, items);
  assert.equal(inOwnOption.findings[0].severity, "note");
  const inOwnStem = read({ solved: solved(), findings: [finding({ code: "answer_leak", quote: items[0].prompt.text })] }, items);
  assert.equal(inOwnStem.findings[0].severity, "blocking");
  const inOther = read({ solved: solved(), findings: [finding({ code: "answer_leak", quote: items[1].prompt.text })] }, items);
  assert.equal(inOther.findings[0].severity, "blocking");
});

test("a quote copied with its line of the prompt still counts", () => {
  assert.ok(quoteFound("q2 corrigé : 3 (Elle préfère éviter de parler.)", "Elle préfère éviter de parler."));
  assert.ok(quoteFound("3 (Elle préfère éviter de parler.)", "Elle préfère éviter de parler."));
});

test("a stem asking to write, type or record is found by code, but not a quote or an ordinary question", () => {
  const base = question(evalReadingInput, 1);
  const withStem = (text: string) => ({ ...base, prompt: { text } });
  for (const text of [
    "Rédigez votre réponse : quel est le problème ?",
    "En une ou deux phrases, rédige ta réponse.",
    "Expliquez en une ou deux phrases pourquoi le musée ouvre.",
    "Enregistrez-vous à l’oral pour expliquer ce que fait la bibliothèque.",
    "Enregistre-toi en indiquant le montant.",
    "Tapez le mot manquant.",
    "Quelle suite respecte le calendrier ? Répondez en une ou deux phrases.",
  ])
    assert.equal(codedFindings([withStem(text)], ["choice"]).length, 1, text);
  for (const text of [
    "Que signifie « écrivez-moi » dans ce message ?",
    "Pourquoi Marc tape-t-il sur la table ?",
    "Quelle écriture le texte décrit-il ?",
    "Que fait la bibliothèque avant d’acheter des outils ?",
  ])
    assert.equal(codedFindings([withStem(text)], ["choice"]).length, 0, text);
});

test("a stem that only describes what someone says or writes is not a production request (stems blocked wrongly in live runs)", () => {
  const base = question(evalReadingInput, 1);
  const withStem = (text: string) => ({ ...base, prompt: { text } });
  // Every one of these was blocked as forbidden_format in a stored live run, then cost a repair and a second reading.
  for (const text of [
    "Quelle conclusion est la mieux étayée par les expériences que Léa raconte à propos des réseaux sociaux et de ses relations avec ses amis ?",
    "Remettez dans l’ordre les étapes du projet que Camille raconte, de la préparation à son bilan.",
    "Que peut-on déduire de la façon dont Inès raconte l’épisode de la tablette ?",
    "Quel enchaînement correspond à ce que Stéphane raconte à propos du conservatoire ?",
    "Qu’est-ce qui explique en grande partie la mobilisation contre le camp de Donald Trump ?",
    "Que fait Marc quand il tape sur la table ?",
    "Pourquoi Camille, qui rédige le bilan, change-t-elle de plan ?",
    "Quelle raison Lucas explique en dernier ?",
  ])
    assert.equal(codedFindings([withStem(text)], ["choice"]).length, 0, text);
});

test("an order to write, type, record or tell is still found, whatever the verb's form or place", () => {
  const base = question(evalReadingInput, 1);
  const withStem = (text: string) => ({ ...base, prompt: { text } });
  for (const text of [
    "Rédige ta réponse.",
    "Raconte ce que Léa a fait.",
    "Explique en une phrase pourquoi le musée ouvre.",
    "Tape le mot manquant.",
    "Quel est le problème ? Raconte avec tes mots.",
    "Lis le texte, puis raconte ce qui se passe.",
    "Racontez l’épisode de la tablette.",
    "Écris ta réponse.",
    "Réponds en une phrase.",
    "Pour répondre, explique en deux mots pourquoi Lucas s’inquiète.",
  ])
    assert.equal(codedFindings([withStem(text)], ["choice"]).length, 1, text);
});

test("every typed-answer stem seeded for the review's fault runs is still blocked by code", () => {
  const faults = readSeeded<SeededFault[]>("faults.json").filter((fault) => fault.type === "forbidden_format");
  assert.equal(faults.length, 18);
  for (const fault of faults) {
    const item = fault.replace[fault.questionId] as unknown as QuizItem;
    assert.equal(codedFindings([item], ["choice"]).length, 1, item.prompt.text);
  }
});

test("code hints: a stem close to an answer, in its own question or another", () => {
  const items = questions(evalReadingInput, 3).map((item) => item as Extract<QuizItem, { kind: "choice" }>);
  items[0] = { ...items[0], options: ["La mairie publiera un bilan en décembre prochain", "Non", "Autre", "Rien"], correctIndex: 0 };
  assert.equal(reviewHints(items, evalReadingInput.document).filter((hint) => hint.code === "stem_near_answer").length, 0);
  const own = { ...items[0], prompt: { text: "Quand la mairie publiera un bilan en décembre prochain, que fera-t-elle ?" } };
  assert.deepEqual(reviewHints([own, items[1]], evalReadingInput.document).filter((hint) => hint.code === "stem_near_answer").map((hint) => hint.questionId), ["q1"]);
  const other = { ...items[1], prompt: { text: "Puisque la mairie publiera un bilan en décembre prochain, que feront les marchands ?" } };
  const hints = reviewHints([items[0], other], evalReadingInput.document).filter((hint) => hint.code === "stem_near_answer");
  assert.deepEqual(hints.map((hint) => hint.questionId), ["q1"]);
  assert.match(hints[0].message, /L’énoncé de q2/u);
  assert.equal(reviewHints([items[0]], evalReadingInput.document, [other]).filter((hint) => hint.code === "stem_near_answer").length, 1, "a kept question counts on a re-check");
});

test("a stem repeating most of an answer is found by code, on a question the review was asked about", () => {
  const items = questions(evalReadingInput, 3).map((item) => item as Extract<QuizItem, { kind: "choice" }>);
  const answer = "La mairie publiera un bilan complet en décembre prochain";
  items[0] = { ...items[0], options: [answer, "Non", "Autre", "Rien"], correctIndex: 0 };
  const leaking = { ...items[1], prompt: { text: "Puisque la mairie publiera un bilan complet en décembre prochain, que feront les marchands ?" } };
  assert.deepEqual(codedFindings([items[0], leaking], ["choice"]).map(({ id, code }) => ({ id, code })), [{ id: "q1", code: "answer_leak" }], "against the question whose answer is given");
  assert.deepEqual(codedFindings([leaking], ["choice"], [items[0]]).map(({ id }) => id), ["q2"], "the kept question can't be touched, so the changed stem goes back");
  assert.deepEqual(codedFindings([items[0]], ["choice"], [items[1]]), [], "no fault without the stem");
  assert.equal(answerOverlap("Le prix du pain augmente", "Que dit le texte ?").share, 0);
});

test("an AI leak finding with none of the answer's words in any stem stays a note", () => {
  const items = questions(evalReadingInput, 3).map((item) => item as Extract<QuizItem, { kind: "choice" }>);
  items[0] = { ...items[0], options: ["Elle garde sa préférence malgré tout", "Non", "Autre", "Rien"], correctIndex: 0, prompt: { text: "Lina aime les pâtes. Que peut-on en conclure ?" } };
  const impression = read({ solved: solved(), findings: [finding({ code: "answer_leak", quote: "Lina aime les pâtes" })] }, items);
  assert.equal(impression.findings[0].severity, "note");
  assert.match(impression.findings[0].reason, /Fuite non confirmée/u);
  items[0] = { ...items[0], prompt: { text: "Lina garde sa préférence ? Que peut-on en conclure ?" } };
  const real = read({ solved: solved(), findings: [finding({ code: "answer_leak", quote: "Lina garde sa préférence" })] }, items);
  assert.equal(real.findings[0].severity, "blocking");
});

test("a second reader weighs the findings: what it rejects stays a note and starts no repair", async (t) => {
  const input = evalReadingInput;
  const { provider, calls, writes, seconds } = fakeProvider({
    writer: () => JSON.stringify(questions(input, 7)),
    review: (request) => blocking(request.prompt, "q3", "second_answer"),
    second: (request) => verdicts(request.prompt, false),
  });
  const { id } = await runJob(t, withProvider(provider), input, "completed");
  assert.equal(calls.length, 3, "questions, review, second look");
  assert.equal(writes.length, 1, "nothing was sent for repair");
  assert.match(seconds[0].prompt, /q3, second_answer/u);
  assert.equal(seconds[0].reasoning, REVIEW_REASONING);
  const result = await shipped(id);
  assert.equal(result.reviewed, true);
  assert.deepEqual(result.defects.map(({ severity, path }) => ({ severity, path })), [{ severity: "note", path: "q3" }]);
  assert.match(result.defects[0].message, /Écarté en seconde lecture \(second_answer\)/u);
});

test("a second look isn't paid for when nothing needs it: a clean set, or the reviewer's own answer against the key", async (t) => {
  const input = evalReadingInput;
  const set = questions(input, 7);
  const { provider, seconds } = fakeProvider({
    writer: (_, call) => JSON.stringify(call === 1 ? set : [question(input, 1, "Refaite")]),
    review: (request, call) =>
      JSON.stringify({ solved: asked(request.prompt).map((id) => ({ id, answer: call === 1 && id === "q1" ? 2 : 0, quote: "phrase" })), findings: [] }),
  });
  await runJob(t, withProvider(provider), input, "completed");
  assert.equal(seconds.length, 0);
});

test("a second look that can't be read, or skips a finding, isn't a pass: the whole review tries again", async (t) => {
  const input = evalReadingInput;
  const set = questions(input, 7);
  for (const bad of ["illisible", JSON.stringify({ verdicts: [] })]) {
    const { provider, reviews, seconds, writes } = fakeProvider({
      writer: () => JSON.stringify(set),
      review: (request, call) => (call === 1 ? blocking(request.prompt, "q3", "no_support") : clean(request.prompt)),
      second: () => bad,
    });
    const { id } = await runJob(t, withProvider(provider), input, "completed");
    assert.equal(seconds.length, 1);
    assert.equal(reviews.length, 2);
    assert.equal(writes.length, 1);
    assert.deepEqual((await shipped(id)).defects, []);
  }
  const hopeless = fakeProvider({
    writer: () => JSON.stringify(set),
    review: (request) => blocking(request.prompt, "q3", "no_support"),
    second: () => "illisible",
  });
  const failed = await runJob(t, withProvider(hopeless.provider), input, "failed");
  assert.equal(await readGenerationResult(failed.id), null, "not reported as reviewed");
});

test("the second look shows only the questions concerned, with their key", () => {
  const items = questions(evalReadingInput, 3);
  const prompt = secondLookPrompt({
    document: evalReadingInput.document,
    items,
    findings: [{ id: "q2", code: "no_support", severity: "blocking", quote: "extrait", reason: "Rien dans le document." }],
  });
  assert.ok(prompt.includes(items[1].prompt.text));
  assert.ok(!prompt.includes(items[0].prompt.text));
  assert.ok(prompt.includes("q2 corrigé : 0"));
  assert.ok(isStrictSchema(secondLookReplySchema), "Codex would take this schema");
  const findings: ReviewFinding[] = [{ id: "q2", code: "no_support", severity: "blocking", quote: "x", reason: "Rien." }];
  assert.equal(readSecondLook(JSON.stringify({ verdicts: [{ index: 0, confirmed: true }] }), findings)[0].severity, "blocking");
  assert.equal(readSecondLook(JSON.stringify({ verdicts: [{ index: 0, confirmed: false }] }), findings)[0].severity, "note");
  assert.throws(() => readSecondLook(JSON.stringify({ verdicts: [{ index: 1, confirmed: true }] }), findings), ReviewReplyError);
});

test("a leak the code measures too needs no second look; one it doesn't measure does", () => {
  const items = questions(evalReadingInput, 3).map((item) => item as Extract<QuizItem, { kind: "choice" }>);
  const answer = "La mairie publiera un bilan complet en décembre prochain";
  items[0] = { ...items[0], options: [answer, "Non", "Autre", "Rien"], correctIndex: 0 };
  const verdict = { findings: [], solved: [{ id: "q1", answer: 0, matchesKey: true }] };
  const leak: ReviewFinding = { id: "q1", code: "answer_leak", severity: "blocking", quote: "x", reason: "Fuite." };
  assert.equal(needsSecondLook(leak, verdict, items), true);
  const near = { ...items[1], prompt: { text: "Quand la mairie publiera son bilan complet, que feront les marchands ?" } };
  assert.equal(needsSecondLook(leak, verdict, [items[0], near]), false);
  assert.equal(needsSecondLook({ ...leak, code: "no_support" }, verdict, [items[0], near]), true);
  assert.equal(needsSecondLook({ ...leak, severity: "note" }, verdict, items), false);
  assert.equal(needsSecondLook({ ...leak, code: "wrong_key" }, verdict, items), true, "the reviewer's own answer agrees with the key");
  assert.equal(needsSecondLook({ ...leak, code: "wrong_key" }, { findings: [], solved: [{ id: "q1", answer: 2, matchesKey: false }] }, items), false);
});

test("the guess test sends back a question whose options alone lead to the key", async () => {
  const { guessFindings } = await import("../src/lib/generation/recipes/question-review");
  const item = { id: "q1", kind: "choice", prompt: { text: "Que veut dire « borne » ?" }, options: ["un meuble", "un appareil fixe qui fournit un service sur place, comme une prise", "un panneau"], correctIndex: 1 } as never;
  let shown = "";
  const found = await guessFindings([item], async ({ prompt }) => {
    shown = prompt;
    return { text: JSON.stringify({ moves: [{ id: "q1", move: 0, pick: 1, clue: "la seule longue" }] }) };
  });
  assert.doesNotMatch(shown, /Que veut dire/u, "the question stays hidden");
  assert.equal(found.length, 1);
  assert.equal(found[0].code, "answer_leak");
  assert.equal((await guessFindings([item], async () => ({ text: JSON.stringify({ moves: [{ id: "q1", move: 0, pick: 0, clue: "x" }] }) }))).length, 0, "a wrong guess is no leak");
});
