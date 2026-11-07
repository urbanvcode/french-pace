import test, { after } from "node:test";
import assert from "node:assert/strict";
import { POST as analyze } from "../src/app/api/analyze/route";
import { analysisPrompt } from "../src/lib/ai/prompts";
import { db } from "../src/lib/db";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  createLinkQuestionsRecipe,
  locateEvidence,
  sourceFrenchAsNotes,
  QUESTION_FLOOR,
  questionCountFor,
  questionSections,
  repeatedQuestions,
  tidyLinkReply,
} from "../src/lib/generation/recipes/link-questions";
import { changeGenerationJob } from "../src/lib/generation/runner/jobs";
import { isTooShortForQuestions, MIN_SOURCE_WORDS, missingLessonParts, partialLessonNote, QUESTIONS_TOO_SHORT_NOTE, statusFromParts } from "../src/lib/lesson-parts";
import { closeLessonQuestionsWorker, makeLessonQuestions, useLessonQuestionsRecipe } from "../src/lib/lesson-questions";
import { saveAnalysis, saveAnalysisByParts, saveLessonPart } from "../src/lib/lessons";
import { sampleAnalysis } from "../src/lib/sample";
import { analysisSchema, legacyAnalysisSchema } from "../src/lib/schemas";

// Chunk 7.3: a link lesson's first part, questions from the source. Fake provider only; the gate on
// real sources is scripts/live-eval-link-questions.mts.

const created: string[] = [];
after(async () => {
  await closeLessonQuestionsWorker();
  await db.lesson.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const PARAGRAPHS = [
  "La ville de Lyon a ouvert lundi une nouvelle ligne de tramway qui relie la gare à l’hôpital.",
  "Selon la mairie, près de vingt mille voyageurs devraient l’emprunter chaque jour dès le mois prochain.",
  "Les commerçants du quartier craignent pourtant une baisse de leur clientèle pendant les derniers travaux.",
  "Une association de cyclistes regrette que la piste prévue le long de la ligne ait été abandonnée.",
  "La maire a répondu qu’une autre piste serait construite au printemps, un peu plus au nord.",
  "Le coût total du projet atteint cent millions d’euros, soit dix de plus que prévu au départ.",
  "Des habitants ont déjà signé une pétition pour demander des tarifs réduits aux étudiants de la ville.",
  "Le premier bilan de fréquentation sera présenté aux élus lors du conseil municipal de janvier.",
];
const TEXT = PARAGRAPHS.join("\n\n");

async function newLesson({ text = TEXT, skill = "reading", status = "pending" } = {}) {
  const lesson = await db.lesson.create({
    data: {
      title: "Une ligne de tramway",
      sourceType: "article",
      rawText: text,
      cefrLevel: "B1",
      primarySkill: skill,
      analysisStatus: status,
      sentences: {
        create: text.split(/\n\s*\n+/u).map((frenchText, orderIndex) => ({ orderIndex, frenchText, englishText: "" })),
      },
    },
  });
  created.push(lesson.id);
  return lesson.id;
}

const snapshot = (id: string) =>
  db.lesson.findUniqueOrThrow({
    where: { id },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, quizQuestions: true, parts: true, connectors: true, vocabularies: true },
  });

type Question = {
  v: number;
  id: string;
  kind: string;
  prompt: { text: string; textEnglish?: string };
  options: string[];
  correctIndex: number;
  rationale: { whyCorrect: string; perOption: { answer: string; why: string }[]; evidence: { quote?: string; turnIndex?: number }[] };
  targets: { skill: string };
};

function question(index: number, quote = PARAGRAPHS[(index - 1) % PARAGRAPHS.length]): Question {
  const options = [`Réponse juste ${index}`, `Mauvaise piste A${index}`, `Mauvaise piste B${index}`, `Mauvaise piste C${index}`];
  return {
    v: 1,
    id: `q${index}`,
    kind: "choice",
    prompt: { text: `Question ${index} sur un point précis du document ?`, textEnglish: `Question ${index}?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: `Le document l’établit au point ${index}.`,
      perOption: options.map((answer, i) => ({ answer, why: i === 0 ? `Cette option suit le document (${index}).` : `Cette option contredit le document (${index}).` })),
      evidence: [{ quote }],
    },
    targets: { skill: "detail" },
  };
}
const set = (count: number) => Array.from({ length: count }, (_, i) => question(i + 1));

const isReview = (request: CompletionRequest) => request.prompt.startsWith("Tu relis");
const isSecondLook = (request: CompletionRequest) => request.prompt.startsWith("Un premier relecteur");
const isRepair = (request: CompletionRequest) => request.prompt.startsWith("Tu remplaces UNIQUEMENT");
const asked = (prompt: string) => [...new Set([...prompt.matchAll(/^(q\d+) \(choice\) :/gmu)].map((match) => match[1]))];
const cleanReview = (prompt: string) => JSON.stringify({ solved: asked(prompt).map((id) => ({ id, answer: 0, quote: "phrase" })), findings: [] });

/** Writes questions with `write`, passes every review unless `review` says otherwise. */
function fake(write: (request: CompletionRequest, call: number) => unknown, review?: (request: CompletionRequest) => string | null) {
  const requests: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      requests.push(request);
      const reply = isReview(request) || isSecondLook(request) ? (review?.(request) ?? cleanReview(request.prompt)) : write(request, requests.filter((r) => !isReview(r) && !isSecondLook(r)).length);
      return { text: typeof reply === "string" ? reply : JSON.stringify(reply), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useLessonQuestionsRecipe(createLinkQuestionsRecipe(provider));
  return { requests, writes: () => requests.filter((r) => !isReview(r) && !isSecondLook(r)) };
}

const run = (lessonId: string, options: { targetQuestionCount?: number } = {}) => makeLessonQuestions({ lessonId, provider: "codex-cli", ...options });
const savedQuote = (explanation: string) => explanation.slice(explanation.lastIndexOf("\n\n« ") + 4).replace(/ »$/u, "");

// Finding the proof.

test("a proof is found in its sentence and comes back as the sentence writes it", () => {
  const sentences = [
    { id: "a", text: "La maire a répondu qu’une autre piste serait construite." },
    { id: "b", text: "Le coût  total atteint cent millions." },
  ];
  assert.deepEqual(locateEvidence("la maire a répondu qu'une autre piste serait construite.", sentences), {
    sentenceId: "a",
    quote: "La maire a répondu qu’une autre piste serait construite",
  });
  assert.deepEqual(locateEvidence("« le coût total atteint »", sentences), { sentenceId: "b", quote: "Le coût total atteint" });
  assert.equal(locateEvidence("construite. Le coût total", sentences), null, "never across two rows");
  assert.equal(locateEvidence("le co", sentences), null, "never a piece of a word");
  assert.equal(locateEvidence("oût total atteint", sentences), null, "never a piece of a word at its start");
  assert.equal(locateEvidence("un autre tramway", sentences), null);
  assert.equal(locateEvidence("  ...  ", sentences), null);
});

test("a reply's quotes end up anchored to sentence IDs, and an invented one stays for the checks to refuse", () => {
  const sentences = [
    { id: "s1", text: "Ils ont signé une pétition." },
    { id: "s2", text: "Le bilan sera présenté en janvier." },
  ];
  const reply = JSON.stringify([
    { v: 7, id: "q1", rationale: { evidence: [{ quote: "Le bilan sera présenté", turnIndex: 0 }] } },
    { id: "q2", rationale: { evidence: [{ quote: "un fait inventé de toutes pièces" }] } },
  ]);
  const [first, second] = JSON.parse(tidyLinkReply(reply, sentences, "Ils ont signé une pétition.\nLe bilan sera présenté en janvier.", true));
  assert.equal(first.v, 1);
  assert.equal(first.rationale.evidence[0].sourceId, "s2");
  assert.equal(first.rationale.evidence[0].turnIndex, 1, "the line that really holds it");
  assert.equal(second.rationale.evidence[0].sourceId, undefined);
  assert.equal(second.rationale.evidence[0].quote, "un fait inventé de toutes pièces");
});

// How many.

test("the count follows the setting and the source, and never asks more than the source carries", () => {
  const words = (count: number) => Array.from({ length: count }, () => "mot").join(" ");
  assert.deepEqual(questionCountFor(words(1000), 5), { min: 4, max: 5 });
  assert.deepEqual(questionCountFor(words(1000), 15), { min: 12, max: 15 });
  // Automatic follows the old table.
  assert.equal(questionCountFor(words(1000)).max, 15);
  assert.equal(questionCountFor(words(500)).max, 11);
  assert.equal(questionCountFor(words(200)).max, 8);
  assert.equal(questionCountFor(words(100)).max, 5);
  // 15 asked of 120 words: the source carries 6.
  assert.equal(questionCountFor(words(120), 15).max, 6);
  assert.equal(questionCountFor(words(MIN_SOURCE_WORDS)).max, QUESTION_FLOOR);
  assert.equal(isTooShortForQuestions(words(MIN_SOURCE_WORDS)), false);
  assert.equal(isTooShortForQuestions(words(MIN_SOURCE_WORDS - 1)), true);
});

// The job.

test("reading: click-only questions from the source, reviewed, saved with proofs on real sentences", async () => {
  const id = await newLesson();
  const before = (await snapshot(id)).sentences.map((s) => [s.id, s.frenchText]);
  const { requests, writes } = fake(() => set(5));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  const prompt = writes()[0].prompt;
  for (const paragraph of PARAGRAPHS) assert.ok(prompt.includes(paragraph), "the prompt holds the source itself");
  assert.match(prompt, /compréhension écrite/u);
  assert.match(prompt, /RÉPONSES PAR CLIC UNIQUEMENT : choice\./u);
  assert.match(prompt, /NOMBRE : de 4 à 5 questions/u);
  assert.match(prompt, /SOURCE RÉELLE/u);
  assert.equal(requests.filter(isReview).length, 1, "the required review read the set");
  const lesson = await snapshot(id);
  assert.deepEqual(lesson.sentences.map((s) => [s.id, s.frenchText]), before, "sentence rows don't change");
  assert.equal(lesson.quizQuestions.length, 5);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "done");
  assert.equal(lesson.analysisStatus, "partial");
  const sentences = lesson.sentences.map((s) => ({ id: s.id, text: s.frenchText }));
  for (const row of lesson.quizQuestions) {
    assert.ok(locateEvidence(savedQuote(row.explanation), sentences), row.explanation);
    assert.equal(typeof JSON.parse(row.distractorNotes).B, "string");
    assert.match(row.questionEnglish ?? "", /Question/u);
  }
  // Every key was first in the fake: positions were chosen by the app.
  assert.ok(new Set(lesson.quizQuestions.map((row) => row.correctOption)).size > 1);
  for (const row of lesson.quizQuestions) {
    const key = row[`option${row.correctOption}` as "optionA"];
    assert.match(key, /^Réponse juste/u, "the key moved with its text");
  }
});

test("listening: the source's rows are the document's lines, with the right line on each proof", async () => {
  const id = await newLesson({ skill: "listening" });
  const { writes } = fake(() => {
    const items = set(5);
    items[1].rationale.evidence = [{ quote: PARAGRAPHS[1], turnIndex: 6 }];
    return items;
  });
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  const prompt = writes()[0].prompt;
  assert.match(prompt, /compréhension orale/u);
  assert.match(prompt, /\[0\] Document : La ville de Lyon/u);
  assert.match(prompt, /\[7\] Document : Le premier bilan/u);
  assert.match(prompt, /RÈGLES DE L’ÉCOUTE/u);
  assert.match(prompt, /textEnglish/u);
  assert.doesNotMatch(prompt, /kind classify|kind order/u);
  assert.equal((await snapshot(id)).quizQuestions.length, 5);
});

test("a saved job carries each question's sentence ID, for a row that exists", async () => {
  const id = await newLesson();
  fake(() => set(4));
  const { jobId } = await run(id, { targetQuestionCount: 5 });
  const { readGenerationResult } = await import("../src/lib/generation/engine");
  const value = (await readGenerationResult(jobId!))?.value as { evidence: { sentenceId: string; quote: string }[]; rows: unknown[]; reviewed: boolean };
  const lesson = await snapshot(id);
  assert.equal(value.reviewed, true);
  assert.equal(value.evidence.length, value.rows.length);
  for (const entry of value.evidence) {
    const row = lesson.sentences.find((s) => s.id === entry.sentenceId);
    assert.ok(row?.frenchText.includes(entry.quote));
  }
});

test("a quote that only differs in case, spaces or apostrophes is saved as the source writes it", async () => {
  const id = await newLesson();
  fake(() => {
    const items = set(4);
    items[0].rationale.evidence = [{ quote: "la maire a répondu qu'une autre piste serait construite." }];
    return items;
  });
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  const quotes = (await snapshot(id)).quizQuestions.map((row) => savedQuote(row.explanation));
  assert.ok(quotes.includes("La maire a répondu qu’une autre piste serait construite"));
});

test("a real row with line breaks inside still takes its proof, on both kinds of lesson", async () => {
  const text = PARAGRAPHS.map((paragraph, index) => (index === 1 ? paragraph.replace(" devraient ", " devraient\n") : paragraph)).join("\n\n");
  for (const skill of ["listening", "reading"]) {
    const id = await newLesson({ text, skill });
    const { writes } = fake(() => {
      const items = set(5);
      items[1].rationale.evidence = [{ quote: "près de vingt mille voyageurs devraient l'emprunter chaque jour" }];
      return items;
    });
    assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done", skill);
    assert.equal(writes().length, 1, "no repair for how the source breaks its lines");
    const lesson = await snapshot(id);
    assert.ok(lesson.quizQuestions.some((row) => savedQuote(row.explanation) === "près de vingt mille voyageurs devraient l’emprunter chaque jour"));
    assert.match(lesson.sentences[1].frenchText, /devraient\n/u, "the saved row itself doesn't change");
  }
});

test("a question with an invented proof is repaired, and its replacement is what's saved", async () => {
  const id = await newLesson();
  const { writes } = fake((request) =>
    isRepair(request)
      ? [{ ...question(1, PARAGRAPHS[6]), prompt: { text: "Question réparée sur la pétition ?" } }]
      : [question(1, "un fait que le document ne dit nulle part"), ...set(4).slice(1)],
  );
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(writes().length, 2);
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 4);
  assert.ok(lesson.quizQuestions.some((row) => row.questionFrench === "Question réparée sur la pétition ?"));
  assert.ok(!lesson.quizQuestions.some((row) => row.explanation.includes("nulle part")));
});

test("a question whose proof can't be found after its repairs is dropped, never saved as it was", async () => {
  const id = await newLesson();
  const { writes } = fake((request) =>
    isRepair(request)
      ? [question(1, "toujours un fait que le document ne dit pas")]
      : [question(1, "un fait que le document ne dit nulle part"), ...set(4).slice(1)],
  );
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.ok(writes().length >= 2);
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 3);
  for (const row of lesson.quizQuestions) assert.doesNotMatch(row.explanation, /ne dit/u);
});

test("a proof across two sentences is sent back: it has no row to point at", async () => {
  const id = await newLesson();
  const across = `${PARAGRAPHS[0].slice(-20)} ${PARAGRAPHS[1].slice(0, 20)}`;
  const { writes } = fake((request) => (isRepair(request) ? [question(1, PARAGRAPHS[4])] : [question(1, across), ...set(4).slice(1)]));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.ok(isRepair(writes()[1]));
  assert.ok(!(await snapshot(id)).quizQuestions.some((row) => row.explanation.includes(across)));
});

test("a typed or open question is refused: click formats only", async () => {
  const id = await newLesson();
  const { writes } = fake((request) => {
    if (isRepair(request)) return [question(1)];
    const items: unknown[] = set(5);
    items[0] = { v: 1, id: "q1", kind: "legacyTyped", prompt: { text: "Écrivez votre réponse." }, expectedAnswer: "x", rationale: { whyCorrect: "x", perOption: [], evidence: [] }, targets: {} };
    return items;
  });
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.ok(writes().length >= 2);
  assert.ok(!(await snapshot(id)).quizQuestions.some((row) => /Écrivez/u.test(row.questionFrench)));
});

test("a question without four options goes back: the lesson's row holds exactly four", async () => {
  const id = await newLesson();
  const { writes } = fake((request) => {
    if (isRepair(request)) return [question(1)];
    const items = set(5);
    items[0].options = items[0].options.slice(0, 3);
    items[0].rationale.perOption = items[0].rationale.perOption.slice(0, 3);
    return items;
  });
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.ok(isRepair(writes()[1]));
  assert.equal((await snapshot(id)).quizQuestions.length, 5);
});

test("too few written: the usable ones are kept at no extra call", async () => {
  const id = await newLesson();
  const { writes } = fake(() => set(2));
  assert.equal((await run(id, { targetQuestionCount: 8 })).status, "done");
  assert.equal(writes().length, 1, "no repair just to reach the number");
  assert.equal((await snapshot(id)).quizQuestions.length, 2);
});

test("one question is under the floor: the part fails and nothing is saved", async () => {
  const id = await newLesson();
  fake(() => set(1));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "failed");
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "failed");
  assert.equal(lesson.analysisStatus, "pending");
});

test("more than the setting allows goes back", async () => {
  const id = await newLesson();
  const { writes } = fake((request, call) => (call === 1 ? set(9) : set(5)));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(writes().length, 2);
  assert.equal((await snapshot(id)).quizQuestions.length, 5);
});

test("the review's confirmed fault is repaired, and that question alone", async () => {
  const id = await newLesson();
  let flagged = false;
  const { writes } = fake(
    (request) => (isRepair(request) ? [{ ...question(2, PARAGRAPHS[6]), prompt: { text: "Question revue sur la pétition ?" } }] : set(5)),
    (request) => {
      if (isSecondLook(request)) return JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "Confirmé." }] });
      if (flagged) return null;
      flagged = true;
      return JSON.stringify({
        solved: asked(request.prompt).map((qid) => ({ id: qid, answer: qid === "q2" ? 1 : 0, quote: "phrase" })),
        findings: [{ id: "q2", code: "wrong_key", severity: "blocking", quote: "Question 2 sur un point", reason: "La réponse établie diffère du corrigé." }],
      });
    },
  );
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.ok(writes().some(isRepair));
  const stems = (await snapshot(id)).quizQuestions.map((row) => row.questionFrench);
  assert.ok(stems.includes("Question revue sur la pétition ?"));
  assert.ok(!stems.includes("Question 2 sur un point précis du document ?"));
  assert.ok(stems.includes("Question 1 sur un point précis du document ?"));
});

// French faults on a real source. The source's own slip, as a real interview has them.
const SLIP = "le projet qui va permettre à ce qu'on réduise les délais du chantier";
const slipParagraphs = [...PARAGRAPHS.slice(0, 7), `Le directeur parle d'« ${SLIP} » devant les élus de la ville.`];
const frenchFinding = (prompt: string, id: string, quote: string) =>
  JSON.stringify({
    solved: asked(prompt).map((qid) => ({ id: qid, answer: 0, quote: "phrase" })),
    findings: [{ id, code: "french_error", severity: "blocking", quote, reason: "La tournure est incorrecte." }],
  });

test("a French fault in the source's own words is a note: no second look, no repair, nothing lost", async () => {
  const id = await newLesson({ text: slipParagraphs.join("\n\n") });
  const { requests, writes } = fake(
    () => {
      const items = set(5);
      items[0].rationale.evidence = [{ quote: SLIP }];
      return items;
    },
    (request) => (isReview(request) ? frenchFinding(request.prompt, "q1", SLIP) : null),
  );
  const { jobId } = await run(id, { targetQuestionCount: 5 });
  assert.equal(writes().length, 1, "no repair");
  assert.equal(requests.filter(isSecondLook).length, 0, "no second look");
  assert.equal(requests.filter(isReview).length, 1);
  assert.equal((await snapshot(id)).quizQuestions.length, 5);
  const { readGenerationResult } = await import("../src/lib/generation/engine");
  const defects = (await readGenerationResult(jobId!))?.defects as { severity: string; message: string; path?: string }[];
  assert.ok(defects.some((d) => d.severity === "note" && d.path === "q1" && /Texte de la source/u.test(d.message)), "kept, as a note");
});

test("a French fault in what the model wrote still blocks, and is repaired", async () => {
  const id = await newLesson();
  let flagged = false;
  const fault = "Les voyageur pourrait prendre le tramway";
  const { requests, writes } = fake(
    (request) => {
      if (isRepair(request)) return [question(1, PARAGRAPHS[6])];
      const items = set(5);
      items[0].options[0] = fault;
      items[0].rationale.perOption[0].answer = fault;
      return items;
    },
    (request) => {
      if (isSecondLook(request)) return JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "Confirmé." }] });
      if (flagged) return null;
      flagged = true;
      return frenchFinding(request.prompt, "q1", fault);
    },
  );
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(requests.filter(isSecondLook).length, 1);
  assert.ok(writes().some(isRepair));
  assert.ok(!(await snapshot(id)).quizQuestions.some((row) => row.optionA === fault || row.optionB === fault || row.optionC === fault || row.optionD === fault));
});

test("the model copying the source's slip into its own option still blocks", () => {
  const sentences = slipParagraphs.map((text, index) => ({ id: `s${index}`, text }));
  const item = { ...question(1, SLIP), options: [SLIP, "B", "C", "D"] };
  const read = (items: unknown, quote = SLIP) => JSON.parse(sourceFrenchAsNotes(frenchFinding("", "q1", quote), items, sentences)).findings[0];
  assert.equal(read([item]).severity, "blocking");
  assert.equal(read([question(1, SLIP)]).severity, "note", "in its proof only, it's the source's");
  assert.equal(read([question(1, SLIP)], "une tournure que la source n'a pas").severity, "blocking");
  // Only French, only blocking, and a reply it can't read goes on as it came.
  const other = JSON.stringify({ findings: [{ id: "q1", code: "wrong_key", severity: "blocking", quote: SLIP, reason: "x" }] });
  assert.equal(JSON.parse(sourceFrenchAsNotes(other, [question(1, SLIP)], sentences)).findings[0].severity, "blocking");
  assert.equal(sourceFrenchAsNotes("pas du JSON", [], sentences), "pas du JSON");
});

test("a review that can't run fails the part: nothing ships as reviewed", async () => {
  const id = await newLesson();
  fake(() => set(5), () => "ce n’est pas du JSON");
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "failed");
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "failed");
});

// Too short.

test("a source too short for questions asks nothing of a model, says so, and isn't a failure", async () => {
  const id = await newLesson({ text: "Le tramway de Lyon ouvre lundi.\n\nLa mairie est contente." });
  const { requests } = fake(() => set(5));
  assert.equal((await run(id)).status, "too_short");
  assert.equal(requests.length, 0);
  let lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "too_short");
  assert.equal(lesson.analysisStatus, "pending");
  assert.ok(!missingLessonParts(lesson.parts).includes("questions"));
  assert.match(partialLessonNote(missingLessonParts(lesson.parts)), /Les traductions, le vocabulaire et les connecteurs/u);
  assert.doesNotMatch(partialLessonNote(missingLessonParts(lesson.parts)), /questions/u);
  assert.match(QUESTIONS_TOO_SHORT_NOTE, /trop court/u);
  // Running again changes nothing, and the rest can still finish the lesson.
  assert.equal((await run(id)).status, "too_short");
  for (const part of ["translations", "vocabulary", "connectors"] as const)
    await db.lessonPart.create({ data: { lessonId: id, part, status: "done" } });
  await saveLessonPart(id, "connectors", []);
  lesson = await snapshot(id);
  assert.equal(lesson.analysisStatus, "ready");
});

test("status from parts: too short counts as settled, never as made", () => {
  const done = (part: string) => ({ part, status: "done" });
  const short = { part: "questions", status: "too_short" };
  assert.equal(statusFromParts([short]), "pending");
  assert.equal(statusFromParts([short, done("connectors")]), "partial");
  assert.equal(statusFromParts([short, done("translations"), done("vocabulary"), done("connectors")]), "ready");
  assert.equal(statusFromParts([{ part: "questions", status: "failed" }, done("translations"), done("vocabulary"), done("connectors")]), "partial");
});

// The other parts stay safe.

test("failed questions leave the other parts alone, and a retry fills only the questions", async () => {
  const id = await newLesson();
  await saveAnalysisByParts(id, { ...sampleAnalysis, sentences: "bad", quizQuestions: "bad" }, ["vocabulary", "connectors"]);
  const words = (await snapshot(id)).vocabularies.map((w) => w.id);
  const connectors = (await snapshot(id)).connectors.map((c) => c.id);
  assert.ok(words.length && connectors.length);
  fake(() => "pas du JSON");
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "failed");
  let lesson = await snapshot(id);
  assert.equal(lesson.analysisStatus, "partial");
  assert.deepEqual(lesson.vocabularies.map((w) => w.id), words);
  assert.deepEqual(lesson.connectors.map((c) => c.id), connectors);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "failed");

  const sentenceIds = lesson.sentences.map((s) => s.id);
  fake(() => set(5));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 5);
  assert.deepEqual(lesson.vocabularies.map((w) => w.id), words);
  assert.deepEqual(lesson.connectors.map((c) => c.id), connectors);
  assert.deepEqual(lesson.sentences.map((s) => s.id), sentenceIds);
});

test("questions already made aren't made again, and a retry of the other parts can't replace them", async () => {
  const id = await newLesson();
  const first = fake(() => set(5));
  await run(id, { targetQuestionCount: 5 });
  const rows = (await snapshot(id)).quizQuestions.map((row) => row.id);
  assert.equal(first.requests.length, 2);
  const second = fake(() => set(5));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(second.requests.length, 0);
  // The analysis call's own questions are never taken over theirs, even when the part is missing.
  await saveAnalysisByParts(id, sampleAnalysis, ["connectors"]);
  assert.deepEqual((await snapshot(id)).quizQuestions.map((row) => row.id), rows);
  const other = await newLesson();
  await saveAnalysisByParts(other, sampleAnalysis, ["connectors", "vocabulary"]);
  assert.equal((await snapshot(other)).quizQuestions.length, 0);
});

test("stopping the job stops the part without calling it failed", async () => {
  const id = await newLesson();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const { requests } = fake(() => set(5));
  const provider = createLinkQuestionsRecipe({
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete() {
      await held;
      throw new Error("stopped");
    },
  });
  useLessonQuestionsRecipe(provider);
  const running = run(id, { targetQuestionCount: 5 });
  // Wait for the job to exist, then stop it.
  for (let i = 0; i < 200; i += 1) {
    const jobs = await db.generationJob.findMany({ where: { recipe: "link-questions", status: { in: ["queued", "processing"] } } });
    if (jobs.length) {
      for (const job of jobs) await changeGenerationJob("stop", job.id);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  await assert.rejects(running, /arrêtée/u);
  release();
  assert.equal(requests.length, 0);
  const lesson = await snapshot(id);
  assert.equal(lesson.parts.some((p) => p.part === "questions" && p.status === "failed"), false);
  assert.equal(lesson.quizQuestions.length, 0);
});

// The route and the flag.

const post = (body: unknown) =>
  new Request("http://x/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("on v2 the route makes the questions first, and a failed analysis call leaves them saved", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const id = await newLesson();
  const { requests } = fake(() => set(5));
  // The tests block real AI, so the analysis call throws here.
  const response = await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.equal(response.ok, true, await response.clone().text());
  assert.deepEqual(await response.json(), { id, status: "partial", missing: ["translations", "vocabulary", "connectors"] });
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 5);
  for (const part of ["translations", "vocabulary", "connectors"]) assert.equal(lesson.parts.find((p) => p.part === part)?.status, "failed");
  // The retry doesn't touch the questions.
  const rows = lesson.quizQuestions.map((row) => row.id);
  const asks = requests.length;
  await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.equal(requests.length, asks);
  assert.deepEqual((await snapshot(id)).quizQuestions.map((row) => row.id), rows);
});

test("on v2 the analysis call's reply fills its parts and its questions are ignored", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  const blocked = process.env.FRENCHPREP_BLOCK_AI;
  delete process.env.FRENCHPREP_BLOCK_AI;
  const real = GENERATION_PROVIDERS["codex-cli"];
  t.after(() => {
    delete process.env.FRENCHPREP_ENGINE_LINK_LESSON;
    if (blocked !== undefined) process.env.FRENCHPREP_BLOCK_AI = blocked;
    GENERATION_PROVIDERS["codex-cli"] = real;
  });
  const replies: string[] = [];
  const analysis = { ...sampleAnalysis, sentences: PARAGRAPHS.map((frenchText) => ({ frenchText, englishText: "In English.", startTimeMs: null, endTimeMs: null })) };
  GENERATION_PROVIDERS["codex-cli"] = {
    ...real,
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      replies.push(request.prompt);
      return { text: JSON.stringify(analysis), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  const id = await newLesson();
  fake(() => set(5));
  const response = await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.equal(response.ok, true, await response.clone().text());
  assert.deepEqual(await response.json(), { id, status: "ready", missing: [] });
  assert.equal(replies.length, 1);
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 5);
  assert.ok(lesson.quizQuestions.every((row) => row.questionFrench.startsWith("Question ")), "the source's questions, not the analysis call's");
  assert.ok(lesson.sentences.every((s) => s.englishText));
  assert.equal(lesson.connectors.length, sampleAnalysis.connectors.length);
});

/** The real connection, answering each analysis call with the next reply. Undoes itself. */
function fakeConnection(t: { after(fn: () => void): void }, replies: unknown[]) {
  const blocked = process.env.FRENCHPREP_BLOCK_AI;
  delete process.env.FRENCHPREP_BLOCK_AI;
  const real = GENERATION_PROVIDERS["codex-cli"];
  t.after(() => {
    if (blocked !== undefined) process.env.FRENCHPREP_BLOCK_AI = blocked;
    GENERATION_PROVIDERS["codex-cli"] = real;
  });
  const prompts: string[] = [];
  GENERATION_PROVIDERS["codex-cli"] = {
    ...real,
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      prompts.push(request.prompt);
      return { text: JSON.stringify(replies[Math.min(prompts.length, replies.length) - 1]), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return prompts;
}
const fullAnalysis = { ...sampleAnalysis, sentences: PARAGRAPHS.map((frenchText) => ({ frenchText, englishText: "In English.", startTimeMs: null, endTimeMs: null })) };

test("on v2 failed questions aren't filled from the analysis call's own unreviewed ones", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  fakeConnection(t, [fullAnalysis]);
  const id = await newLesson();
  fake(() => "pas du JSON");
  const response = await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.equal(response.ok, true, await response.clone().text());
  assert.deepEqual(await response.json(), { id, status: "partial", missing: ["questions"] });
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "failed");
  assert.equal(lesson.connectors.length, sampleAnalysis.connectors.length);
});

test("on v2 that holds for a reply that fails its schema too, which is saved as it came", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const bad = structuredClone(fullAnalysis) as unknown as { connectors: { category: string }[] };
  bad.connectors[0].category = "not-a-category";
  fakeConnection(t, [bad]);
  const id = await newLesson();
  fake(() => "pas du JSON");
  const response = await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.deepEqual(await response.json(), { id, status: "partial", missing: ["questions", "connectors"] });
  assert.equal((await snapshot(id)).quizQuestions.length, 0);
});

test("on v2 retrying only the questions makes no analysis call", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const calls = fakeConnection(t, [fullAnalysis]);
  const id = await newLesson();
  fake(() => "pas du JSON");
  await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.equal(calls.length, 1);
  fake(() => set(5));
  const response = await analyze(post({ lessonId: id, provider: "codex-cli", targetQuestionCount: 5 }));
  assert.deepEqual(await response.json(), { id, status: "ready", missing: [] });
  assert.equal(calls.length, 1, "the other parts were done");
  assert.equal((await snapshot(id)).quizQuestions.length, 5);
});

test("on legacy a reply with two questions still costs its repair, and passes only with three", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "legacy";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const text = sampleAnalysis.sentences.map((s) => s.frenchText).join(" ");
  const calls = fakeConnection(t, [{ ...sampleAnalysis, quizQuestions: sampleAnalysis.quizQuestions.slice(0, 2) }, sampleAnalysis]);
  const id = await newLesson({ text });
  const response = await analyze(post({ lessonId: id, provider: "codex-cli" }));
  assert.equal(response.ok, true, await response.clone().text());
  assert.equal(calls.length, 2, "two questions went to the repair");
  assert.equal((await snapshot(id)).quizQuestions.length, sampleAnalysis.quizQuestions.length);
});

test("on v2 a finished lesson is left alone and nothing is asked", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const id = await newLesson({ status: "ready" });
  const { requests } = fake(() => set(5));
  const response = await analyze(post({ lessonId: id, provider: "codex-cli" }));
  assert.equal((await response.json()).status, "ready");
  assert.equal(requests.length, 0);
  assert.equal((await snapshot(id)).parts.length, 0);
});

test("on legacy the route starts no questions job", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "legacy";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const id = await newLesson();
  const { requests } = fake(() => set(5));
  const jobs = await db.generationJob.count({ where: { recipe: "link-questions" } });
  // The tests block real AI: legacy fails on its one call, as it always did.
  const response = await analyze(post({ lessonId: id, provider: "codex-cli" }));
  assert.equal(response.ok, false);
  assert.equal(requests.length, 0);
  assert.equal(await db.generationJob.count({ where: { recipe: "link-questions" } }), jobs);
  assert.equal((await snapshot(id)).parts.length, 0);
});

test("the old paths keep their rule: an analysis with two questions is refused, on the same wording", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "legacy";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const two = { ...sampleAnalysis, quizQuestions: sampleAnalysis.quizQuestions.slice(0, 2) };
  assert.equal(analysisSchema.safeParse(two).success, true);
  assert.equal(legacyAnalysisSchema.safeParse(two).success, false);
  const id = await newLesson({ text: sampleAnalysis.sentences.map((s) => s.frenchText).join(" ") });
  await assert.rejects(saveAnalysis(id, two));
  const refused = await analyze(post({ lessonId: id, response: JSON.stringify(two) }));
  assert.equal(refused.ok, false);
  const sent = analysisPrompt("Un texte.", "B1", "none", "listening", undefined, "tcf");
  assert.match(sent, /"minItems":3,"maxItems":30/u);
  assert.match(sent, /Génère exactement 4 QCM/u);
  assert.match(sent, /FORMAT TCF CANADA/u);
});

// Chunk 7.7: a long set is written in sections, at once, so no call writes more than a few questions.

// Each row says something else, so no two proofs read as the same point.
const LONG_PARAGRAPHS = Array.from({ length: 24 }, (_, i) => `Le dossier${i} du quartier${i} montre que la mesure${i} prise pendant la semaine${i} change le rapport${i} sur la rue${i}.`);
const LONG_TEXT = LONG_PARAGRAPHS.join("\n\n");
const longQuestion = (index: number) => question(index, LONG_PARAGRAPHS[(index - 1) % LONG_PARAGRAPHS.length]);
const sectionOf = (request: CompletionRequest) => Number(request.prompt.match(/PARTIE (\d) SUR \d/u)?.[1] ?? 0);
const sectionCalls = (requests: CompletionRequest[]) => requests.filter((request) => sectionOf(request) > 0);
/** Each section's own questions, numbered from 1 the way separate calls do. */
const sectionReply = (section: number, count = 5) =>
  Array.from({ length: count }, (_, i) => ({ ...longQuestion((section - 1) * 5 + i + 1), id: `q${i + 1}` }));
const savedStems = async (id: string) => (await snapshot(id)).quizQuestions.map((row) => row.questionFrench);
const jobResult = async () => {
  const job = await db.generationJob.findFirstOrThrow({ where: { recipe: "link-questions" }, orderBy: { createdAt: "desc" } });
  const row = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: job.id, key: "assemble" } } });
  return (JSON.parse(row.outputJson!) as { value: { result: { calls?: { sections: number; askedAgain: number[]; lost: number[]; repeatsDropped: number } } } }).value.result;
};

test("sections cover every row once, in order, share the questions out and keep short sets whole", () => {
  const rows = (lengths: number[]) => lengths.map((length) => ({ text: "x".repeat(length) }));
  for (const lengths of [Array(35).fill(120), [5000, 10, 10, 10, 10, 10], [10, 10, 10, 10, 10, 5000], [300, 200, 100, 900, 50, 700, 60, 80]]) {
    for (const max of [7, 10, 12, 13, 15]) {
      const sections = questionSections(rows(lengths), max);
      assert.equal(sections[0].from, 0);
      assert.equal(sections.at(-1)!.to, lengths.length - 1);
      sections.forEach((section, index) => {
        assert.ok(section.to >= section.from);
        if (index) assert.equal(section.from, sections[index - 1].to + 1);
        assert.ok(section.max <= 5, "no call writes more than five");
      });
      assert.equal(sections.reduce((sum, section) => sum + section.max, 0), max);
    }
  }
  assert.equal(questionSections(rows([100, 100, 100]), 6).length, 1, "six stay in one call");
  assert.equal(questionSections(rows([100, 100]), 15).length, 2, "never more calls than rows");
  assert.equal(questionSections(rows([100]), 15).length, 1);
  // Three sections of about the same length.
  assert.deepEqual(questionSections(rows(Array(30).fill(100)), 15).map(({ from, to }) => [from, to]), [[0, 9], [10, 19], [20, 29]]);
});

test("a long set goes out in three calls at once, each on its own rows, and is checked and reviewed as one set", async () => {
  const id = await newLesson({ text: LONG_TEXT, skill: "listening" });
  let waiting = 0;
  let release = () => {};
  const allThere = new Promise<void>((resolve) => (release = resolve));
  const requests: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      requests.push(request);
      if (isReview(request)) return { text: cleanReview(request.prompt), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
      // No call answers until all three have been asked: it fails if they run one after another.
      if (++waiting === 3) release();
      await Promise.race([allThere, new Promise((_, reject) => setTimeout(() => reject(new Error("The sections did not run at once.")), 5_000))]);
      return { text: JSON.stringify(sectionReply(sectionOf(request))), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useLessonQuestionsRecipe(createLinkQuestionsRecipe(provider));
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  const writes = sectionCalls(requests);
  assert.deepEqual(writes.map(sectionOf).sort(), [1, 2, 3]);
  assert.match(writes.find((r) => sectionOf(r) === 1)!.prompt, /les répliques \[0\] à \[7\]/u);
  assert.match(writes.find((r) => sectionOf(r) === 3)!.prompt, /les répliques \[16\] à \[23\]/u);
  for (const request of writes) {
    assert.match(request.prompt, /NOMBRE : de 12 à 15 questions/u, "the whole document and the set's rules stay in each");
    assert.ok(request.prompt.includes(LONG_PARAGRAPHS[7]));
    assert.ok(!request.prompt.includes("Répartis les questions du début à la fin"), "that is the set's rule, not a section's");
  }
  assert.equal(requests.filter(isReview).length, 1, "one review of the whole set");
  assert.equal(asked(requests.find(isReview)!.prompt).length, 15, "it reads all fifteen, ids apart");
  assert.equal((await savedStems(id)).length, 15);
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [], lost: [], repeatsDropped: 0 });
});

test("reading: a section is named by its first and last words", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { requests } = fake((request) => sectionReply(sectionOf(request)));
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  const first = sectionCalls(requests).find((request) => sectionOf(request) === 1)!;
  const named = first.prompt.match(/de « (Le dossier0 du quartier0 montre que la mesure0) » à « ([^»]+) »/u);
  assert.ok(named, first.prompt.slice(-900));
  assert.equal(named[2].split(" ").length, 8);
  assert.ok(LONG_PARAGRAPHS.some((paragraph) => paragraph.endsWith(named[2])), named[2]);
});

test("a question without an id costs that question, not the whole set: the code gives it one", async () => {
  // As on the real ARTE lesson: its first reply gave q1 to q5 ids and left the other ten without, and its repair took 146 s.
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => sectionReply(sectionOf(request)).map((item, index) => (index < 2 ? item : (({ id: _id, ...rest }) => rest)(item))));
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 3, "no repair");
  assert.equal((await savedStems(id)).length, 15);

  const short = await newLesson();
  const one = fake(() => set(5).map((item, index) => (index < 2 ? item : (({ id: _id, ...rest }) => rest)(item))));
  assert.equal((await run(short, { targetQuestionCount: 5 })).status, "done");
  assert.equal(one.writes().length, 1, "the same when it is one call");
});

test("one malformed question is repaired alone, with the others kept as written", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => {
    if (isRepair(request)) return [{ ...longQuestion(99), prompt: { text: "Question refaite sur un point précis ?" } }];
    const reply: unknown[] = sectionReply(sectionOf(request));
    if (sectionOf(request) === 2) reply[1] = { kind: "choice", prompt: { text: "Sans options ni corrigé ?" } };
    return reply;
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 4, "three sections and one repair");
  const repair = writes().find(isRepair)!;
  assert.match(repair.prompt, /"id":"q7"/u);
  assert.ok(!repair.prompt.includes("ESSAI PRÉCÉDENT REJETÉ. Défauts constatés"), "not the whole set's repair");
  const stems = await savedStems(id);
  assert.equal(stems.length, 15);
  assert.ok(stems.includes("Question refaite sur un point précis ?"));
  assert.ok(stems.includes("Question 1 sur un point précis du document ?"));
});

test("the review's fault on one question of a split set repairs that question alone", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  let flagged = false;
  const { writes, requests } = fake(
    (request) => (isRepair(request) ? [{ ...longQuestion(98), prompt: { text: "Question revue sur un point précis ?" } }] : sectionReply(sectionOf(request))),
    (request) => {
      if (isSecondLook(request)) return JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "Confirmé." }] });
      if (flagged) return null;
      flagged = true;
      return JSON.stringify({
        solved: asked(request.prompt).map((qid) => ({ id: qid, answer: qid === "q12" ? 1 : 0, quote: "phrase" })),
        findings: [{ id: "q12", code: "wrong_key", severity: "blocking", quote: "Question 12 sur un point", reason: "La réponse établie diffère du corrigé." }],
      });
    },
  );
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 1);
  assert.equal(writes().length, 4);
  assert.equal(sectionCalls(requests).length, 3, "no section is asked again");
  const stems = await savedStems(id);
  assert.ok(stems.includes("Question revue sur un point précis ?"));
  assert.ok(!stems.includes("Question 12 sur un point précis du document ?"));
});

test("two sections asking the same thing: the later one's question goes back, the set stays", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => {
    if (isRepair(request)) return [{ ...longQuestion(97), prompt: { text: "Question différente sur un point précis ?" } }];
    const reply = sectionReply(sectionOf(request));
    if (sectionOf(request) === 2) reply[0] = { ...reply[0], prompt: { text: "Question 1 sur un point précis du document ?", textEnglish: "Question 1?" } };
    return reply;
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 1);
  assert.match(writes().find(isRepair)!.prompt, /"id":"q6"/u);
  assert.equal(new Set(await savedStems(id)).size, 15);
});

test("repeats are told by their proof or their answer, as on the real lessons, and different points on one row aren't", () => {
  const item = (quote: string, key: string) => ({ options: [key, "Autre", "Autre", "Autre"], correctIndex: 0, rationale: { evidence: [{ quote }] } });
  const proof = "Je suis né ici, je travaille ici, j'ai fait mes études entre ici et les États-Unis";
  assert.deepEqual(repeatedQuestions([item(proof, "Elle y est née et y travaille."), item(proof, "Il y est né, il y travaille et il y a étudié.")]), [1], "Easy French q5 and q6");
  assert.deepEqual(
    repeatedQuestions([
      item("et puis autant ne pas trop s’embrouiller pour rien avec le duc", "Le duc de Clèves peut encore lui être utile."),
      item("elle a facilement accepté le mariage, gracieusement accepté la demande", "Elle a accepté le divorce et le duc de Clèves peut encore être utile."),
    ]),
    [1],
    "Nota Bene q8 and q11: other proofs, the same answer",
  );
  assert.deepEqual(repeatedQuestions([item("la mairie annonce vingt mille voyageurs chaque jour", "Vingt mille voyageurs par jour."), item("les commerçants craignent une baisse de clientèle", "Une baisse de leur clientèle.")]), []);
  assert.deepEqual(repeatedQuestions([item("Le cinquième, car Luxembourg", "Le jardin."), item("le cinquième, car  Luxembourg", "Les librairies.")]), [1], "Easy French q4 and q7: one short quote twice");
  assert.deepEqual(repeatedQuestions([item("oui", "Oui."), item("non", "Oui.")]), [], "too few words to say");
});

test("two sections on one point: the later question goes at no call while the set stays in range", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes, requests } = fake((request) => {
    const reply = sectionReply(sectionOf(request));
    if (sectionOf(request) === 2) reply[0] = { ...reply[0], rationale: { ...reply[0].rationale, evidence: [{ quote: LONG_PARAGRAPHS[0] }] } };
    return reply;
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 3, "no repair");
  assert.equal(asked(requests.find(isReview)!.prompt).length, 14);
  const stems = await savedStems(id);
  assert.equal(stems.length, 14);
  assert.ok(!stems.includes("Question 6 sur un point précis du document ?"));
  assert.equal((await jobResult()).calls?.repeatsDropped, 1);
});

test("a repeat that would take the set under its range is repaired alone instead", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  // Twelve is the least for fifteen: one over, and two repeats.
  const { writes } = fake((request) => {
    if (isRepair(request)) return [{ ...longQuestion(20), prompt: { text: "Question sur un autre point précis ?" } }];
    const section = sectionOf(request);
    const reply = sectionReply(section, section === 3 ? 3 : 5);
    if (section === 2) {
      reply[0] = { ...reply[0], rationale: { ...reply[0].rationale, evidence: [{ quote: LONG_PARAGRAPHS[0] }] } };
      reply[1] = { ...reply[1], rationale: { ...reply[1].rationale, evidence: [{ quote: LONG_PARAGRAPHS[1] }] } };
    }
    return reply;
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 1);
  assert.match(writes().find(isRepair)!.prompt, /"id":"q6"/u);
  const stems = await savedStems(id);
  assert.equal(stems.length, 12);
  assert.ok(stems.includes("Question sur un autre point précis ?"));
  assert.equal((await jobResult()).calls?.repeatsDropped, 1);
});

test("a quote run over a line into the next row takes its longest piece, at no repair", async () => {
  const id = await newLesson({ text: LONG_TEXT, skill: "listening" });
  const { writes } = fake((request) => {
    const reply = sectionReply(sectionOf(request));
    if (sectionOf(request) === 1) reply[0] = { ...reply[0], rationale: { ...reply[0].rationale, evidence: [{ quote: `${LONG_PARAGRAPHS[0]}\nLe dossier1` }] } };
    return reply;
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 3);
  const saved = (await snapshot(id)).quizQuestions.map((row) => savedQuote(row.explanation));
  assert.ok(saved.includes(LONG_PARAGRAPHS[0].replace(/\.$/u, "")), JSON.stringify(saved.slice(0, 2)));
});

/** The review keeps blocking one question, whatever its wording. */
const keepsFailing = (id: string) => (request: CompletionRequest) => {
  if (isSecondLook(request)) return JSON.stringify({ verdicts: [{ index: 0, confirmed: true, reason: "Confirmé." }] });
  if (!asked(request.prompt).includes(id)) return null;
  return JSON.stringify({
    solved: asked(request.prompt).map((qid) => ({ id: qid, answer: qid === id ? 1 : 0, quote: "phrase" })),
    findings: [{ id, code: "wrong_key", severity: "blocking", quote: "un point", reason: "La réponse établie diffère du corrigé." }],
  });
};

test("a question that fails its re-read goes after one repair while the set stays in range", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes, requests } = fake(
    (request) => (isRepair(request) ? [{ ...longQuestion(20), prompt: { text: "Question refaite sur un point précis ?" } }] : sectionReply(sectionOf(request))),
    keepsFailing("q12"),
  );
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 1, "no second round");
  assert.equal(requests.filter(isReview).length, 2, "the review, and one re-read of the repaired question");
  const stems = await savedStems(id);
  assert.equal(stems.length, 14);
  assert.ok(!stems.includes("Question refaite sur un point précis ?"));
  assert.ok(stems.includes("Question 11 sur un point précis du document ?"));
});

test("at the bottom of the range it still has its second round, and goes only after that", async () => {
  const id = await newLesson();
  // Five asked means four at least: four written leaves nothing to spare.
  const { writes } = fake(
    (request) => (isRepair(request) ? [{ ...question(7), prompt: { text: "Question refaite sur un point précis ?" } }] : set(4)),
    keepsFailing("q2"),
  );
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 2, "both rounds");
  assert.equal((await savedStems(id)).length, 3);
});

test("a repair that passes its re-read stays: only a question still blocked goes", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  let flagged = false;
  const { writes } = fake(
    (request) => (isRepair(request) ? [{ ...longQuestion(20), prompt: { text: "Question refaite sur un point précis ?" } }] : sectionReply(sectionOf(request))),
    (request) => {
      if (flagged) return null;
      flagged = true;
      return keepsFailing("q3")(request);
    },
  );
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().filter(isRepair).length, 1);
  const stems = await savedStems(id);
  assert.equal(stems.length, 15);
  assert.ok(stems.includes("Question refaite sur un point précis ?"));
});

test("a choice question that names its skill as its kind, or no kind, is still a choice, at no repair", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => {
    const reply = sectionReply(sectionOf(request));
    if (sectionOf(request) !== 3) return reply;
    reply[0] = { ...reply[0], kind: "inference", targets: {} as Question["targets"] };
    const { kind: _kind, ...noKind } = reply[1];
    return [reply[0], noKind, ...reply.slice(2)];
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 3, "no repair");
  const rows = (await snapshot(id)).quizQuestions;
  assert.equal(rows.length, 15);
  assert.ok(rows.some((row) => row.targetSkill === "inference"));
});

test("a replacement is told which proofs the kept questions already use", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  let flagged = false;
  const { writes } = fake(
    (request) => (isRepair(request) ? [{ ...longQuestion(20), prompt: { text: "Question refaite sur un point précis ?" } }] : sectionReply(sectionOf(request))),
    (request) => {
      if (flagged) return null;
      flagged = true;
      return keepsFailing("q3")(request);
    },
  );
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  const prompt = writes().find(isRepair)!.prompt;
  const taken = prompt.slice(prompt.indexOf("PREUVES DÉJÀ PRISES"));
  assert.ok(taken.includes(LONG_PARAGRAPHS[0].replace(/\.$/u, "")), "a kept question's proof");
  assert.ok(!taken.includes(LONG_PARAGRAPHS[2].replace(/\.$/u, "")), "not the rejected question's own");
});

test("a section writing more than its share is cut to it", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => {
    const section = sectionOf(request);
    return section === 1 ? [...sectionReply(1), { ...longQuestion(16), id: "q6" }, { ...longQuestion(17), id: "q7" }] : sectionReply(section);
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 3);
  const stems = await savedStems(id);
  assert.equal(stems.length, 15);
  assert.ok(!stems.includes("Question 16 sur un point précis du document ?"));
});

test("a section whose call fails is asked again alone, and the others aren't", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const tries = new Map<number, number>();
  const { requests } = fake((request) => {
    const section = sectionOf(request);
    tries.set(section, (tries.get(section) ?? 0) + 1);
    if (section === 2 && tries.get(2) === 1) throw new Error("The call broke.");
    return sectionReply(section);
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.deepEqual([tries.get(1), tries.get(2), tries.get(3)], [1, 2, 1]);
  assert.equal(sectionCalls(requests).length, 4);
  assert.equal((await savedStems(id)).length, 15);
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [1], lost: [], repeatsDropped: 0 });
});

test("an unreadable section reply is asked again the same way", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  let once = false;
  fake((request) => {
    if (sectionOf(request) === 3 && !once) {
      once = true;
      return "Voici les questions, désolé.";
    }
    return sectionReply(sectionOf(request));
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal((await savedStems(id)).length, 15);
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [2], lost: [], repeatsDropped: 0 });
});

test("a section answering with an empty list is asked again, and a second empty one is reported as lost", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  let once = false;
  fake((request) => {
    if (sectionOf(request) === 3 && !once) {
      once = true;
      return [];
    }
    return sectionReply(sectionOf(request));
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal((await savedStems(id)).length, 15);
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [2], lost: [], repeatsDropped: 0 });

  const again = await newLesson({ text: LONG_TEXT });
  fake((request) => (sectionOf(request) === 3 ? [] : sectionReply(sectionOf(request))));
  assert.equal((await run(again, { targetQuestionCount: 15 })).status, "done");
  assert.equal((await savedStems(again)).length, 10);
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [2], lost: [2], repeatsDropped: 0 });
});

test("a section failing twice costs its own questions: the lesson keeps the others and the result says so", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { writes } = fake((request) => {
    if (sectionOf(request) === 2) throw new Error("The call broke.");
    return sectionReply(sectionOf(request));
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "done");
  assert.equal(writes().length, 4, "three sections and one second try, no whole-set repair");
  const stems = await savedStems(id);
  assert.equal(stems.length, 10);
  assert.ok(stems.includes("Question 1 sur un point précis du document ?"));
  assert.ok(stems.includes("Question 11 sur un point précis du document ?"));
  assert.ok(!stems.includes("Question 6 sur un point précis du document ?"));
  assert.deepEqual((await jobResult()).calls, { sections: 3, askedAgain: [1], lost: [1], repeatsDropped: 0 });
});

test("every section failing fails the part, with nothing saved", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  fake(() => {
    throw new Error("The call broke.");
  });
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "failed");
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "failed");
});

test("the sections giving under the floor: nothing is kept that a lesson can't use", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  fake((request) => (sectionOf(request) === 1 ? sectionReply(1, 1) : isRepair(request) ? [] : sectionOf(request) ? [] : [question(1)]));
  assert.equal((await run(id, { targetQuestionCount: 15 })).status, "failed");
  assert.equal((await snapshot(id)).quizQuestions.length, 0);
});

test("a usage limit in one section ends the job at once: it isn't asked again", async () => {
  const id = await newLesson({ text: LONG_TEXT });
  const { requests } = fake((request) => {
    if (sectionOf(request) === 2) throw new Error("usage limit reached");
    return sectionReply(sectionOf(request));
  });
  const outcome = await run(id, { targetQuestionCount: 15 }).catch((error: Error) => ({ status: error.message }));
  assert.notEqual(outcome.status, "done");
  assert.equal(sectionCalls(requests).filter((request) => sectionOf(request) === 2).length, 1);
  assert.equal((await snapshot(id)).quizQuestions.length, 0);
  resetCallLimits(); // A limit error pauses every later call for its cooldown.
});

test("a short set is still one call, on the set's own rule", async () => {
  const id = await newLesson();
  const { writes } = fake(() => set(5));
  assert.equal((await run(id, { targetQuestionCount: 5 })).status, "done");
  assert.equal(writes().length, 1);
  assert.equal(sectionOf(writes()[0]), 0);
  assert.ok(writes()[0].prompt.includes("Répartis les questions du début à la fin du document."));
  assert.equal((await jobResult()).calls, undefined);
});
