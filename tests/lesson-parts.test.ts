import test, { after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as analyze } from "../src/app/api/analyze/route";
import { POST as transcript } from "../src/app/api/transcript/route";
import {
  ensureLessonSentences,
  failLessonPart,
  saveAnalysis,
  saveAnalysisByParts,
  saveLessonPart,
} from "../src/lib/lessons";
import { missingLessonParts, partialLessonNote, statusFromParts, lessonParts } from "../src/lib/lesson-parts";
import { sampleAnalysis, sampleText } from "../src/lib/sample";

// Chunk 7.2: lessons saved one part at a time on sentence IDs that never change.

const created: string[] = [];
after(async () => {
  await db.lesson.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

/** The sample lesson with one sentence row per sample sentence, as an import leaves it. */
async function newLesson(analysisStatus = "pending") {
  const lesson = await db.lesson.create({
    data: {
      title: "Leçon 7.2",
      sourceType: "text",
      rawText: sampleText,
      analysisStatus,
      sentences: {
        create: sampleAnalysis.sentences.map((s, orderIndex) => ({
          orderIndex,
          frenchText: s.frenchText,
          englishText: "",
          startTimeMs: orderIndex * 1000,
          endTimeMs: orderIndex * 1000 + 900,
        })),
      },
    },
  });
  created.push(lesson.id);
  return lesson.id;
}

const snapshot = async (lessonId: string) => {
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    include: {
      sentences: { orderBy: { orderIndex: "asc" } },
      quizQuestions: { orderBy: { id: "asc" } },
      vocabularies: { orderBy: { id: "asc" } },
      connectors: { orderBy: { id: "asc" } },
      parts: { orderBy: { part: "asc" } },
    },
  });
  return lesson;
};
const withBadConnector = () => {
  const analysis = structuredClone(sampleAnalysis) as unknown as { connectors: { category: string }[] };
  analysis.connectors[0].category = "not-a-category";
  return analysis;
};
const post = (body: unknown) =>
  new Request("http://x/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("all parts saved make the lesson ready, and each is written where the page reads it", async () => {
  const id = await newLesson();
  const result = await saveAnalysisByParts(id, sampleAnalysis);
  assert.equal(result.status, "ready");
  assert.deepEqual(result.missing, []);
  const lesson = await snapshot(id);
  assert.equal(lesson.quizQuestions.length, sampleAnalysis.quizQuestions.length);
  assert.equal(lesson.connectors.length, sampleAnalysis.connectors.length);
  assert.equal(lesson.vocabularies.length, sampleAnalysis.vocabularies.length);
  assert.ok(lesson.sentences.every((s) => s.englishText));
  // Same stored form as the old save: the evidence joins the explanation, the notes are JSON.
  assert.match(lesson.quizQuestions[0].explanation, /« .+ »$/);
  assert.equal(typeof JSON.parse(lesson.quizQuestions[0].distractorNotes), "object");
});

test("a failed part leaves the finished parts saved and the lesson partial", async () => {
  const id = await newLesson();
  const result = await saveAnalysisByParts(id, withBadConnector());
  assert.equal(result.status, "partial");
  assert.deepEqual(result.missing, ["connectors"]);
  const lesson = await snapshot(id);
  assert.equal(lesson.analysisStatus, "partial");
  assert.equal(lesson.quizQuestions.length, sampleAnalysis.quizQuestions.length);
  assert.equal(lesson.vocabularies.length, sampleAnalysis.vocabularies.length);
  assert.ok(lesson.sentences.every((s) => s.englishText));
  assert.equal(lesson.connectors.length, 0);
  assert.equal(lesson.parts.find((p) => p.part === "connectors")?.status, "failed");
  assert.ok(lesson.parts.find((p) => p.part === "connectors")?.error);
});

test("retrying a part keeps sentence IDs and touches no other part", async () => {
  const id = await newLesson();
  const sentenceIds = (await snapshot(id)).sentences.map((s) => s.id);
  await saveAnalysisByParts(id, withBadConnector());
  const before = await snapshot(id);
  assert.deepEqual(before.sentences.map((s) => s.id), sentenceIds);

  // A different analysis on the retry: only the missing part may take anything from it.
  const retry = structuredClone(sampleAnalysis);
  retry.quizQuestions[0].questionFrench = "Autre question ?";
  retry.vocabularies[0].english = "changed";
  retry.sentences[0].englishText = "changed";
  const result = await saveAnalysisByParts(id, retry);
  assert.equal(result.status, "ready");
  const lesson = await snapshot(id);
  assert.deepEqual(lesson.sentences, before.sentences);
  assert.deepEqual(lesson.quizQuestions, before.quizQuestions);
  assert.deepEqual(lesson.vocabularies, before.vocabularies);
  assert.equal(lesson.connectors.length, sampleAnalysis.connectors.length);
});

test("translations go on by ID and leave the French and timing alone", async () => {
  const id = await newLesson();
  const before = await snapshot(id);
  const [first, second] = before.sentences;
  const saved = await saveLessonPart(id, "translations", [
    { sentenceId: first.id, englishText: "One." },
    { sentenceId: second.id, englishText: "Two." },
  ]);
  // Not finished: other sentences have none, so it can take batches.
  assert.equal(saved.status, "pending");
  const lesson = await snapshot(id);
  assert.equal(lesson.analysisStatus, "pending");
  assert.equal(lesson.sentences[0].englishText, "One.");
  assert.deepEqual(
    lesson.sentences.map(({ id, frenchText, startTimeMs, endTimeMs, orderIndex }) => ({ id, frenchText, startTimeMs, endTimeMs, orderIndex })),
    before.sentences.map(({ id, frenchText, startTimeMs, endTimeMs, orderIndex }) => ({ id, frenchText, startTimeMs, endTimeMs, orderIndex })),
  );
  const rest = before.sentences.slice(2).map((s) => ({ sentenceId: s.id, englishText: "Later." }));
  assert.equal((await saveLessonPart(id, "translations", rest)).status, "done");
});

test("a translation for another lesson's sentence saves nothing", async () => {
  const id = await newLesson();
  const other = await newLesson();
  const [mine] = (await snapshot(id)).sentences;
  const [theirs] = (await snapshot(other)).sentences;
  await assert.rejects(
    saveLessonPart(id, "translations", [
      { sentenceId: mine.id, englishText: "Mine." },
      { sentenceId: theirs.id, englishText: "Theirs." },
    ]),
  );
  assert.equal((await snapshot(id)).sentences[0].englishText, "");
  assert.equal((await snapshot(other)).sentences[0].englishText, "");
});

test("an analysis missing one translation fails that part without the placeholder", async () => {
  const id = await newLesson();
  const analysis = structuredClone(sampleAnalysis) as { sentences: { frenchText: string; englishText: string }[] };
  analysis.sentences[analysis.sentences.length - 1].englishText = "";
  analysis.sentences[analysis.sentences.length - 1].frenchText = "";
  const result = await saveAnalysisByParts(id, analysis);
  const lesson = await snapshot(id);
  assert.ok(result.missing.includes("translations"));
  assert.equal(lesson.parts.find((p) => p.part === "translations")?.status, "failed");
  assert.ok(lesson.sentences.every((s) => s.englishText !== "Translation not available."));
});

test("a lesson without sentence rows gets them once, and running again keeps them", async () => {
  const lesson = await db.lesson.create({ data: { title: "Sans lignes", sourceType: "text", rawText: "Un.\n\n  Deux.  \n\nTrois." } });
  created.push(lesson.id);
  const first = await ensureLessonSentences(lesson.id);
  assert.deepEqual(first.map((s) => s.frenchText), ["Un.", "Deux.", "Trois."]);
  assert.deepEqual((await ensureLessonSentences(lesson.id)).map((s) => s.id), first.map((s) => s.id));
});

test("a lesson already ready is left exactly as it was, as every old lesson is", async () => {
  const id = await newLesson();
  await saveAnalysis(id, sampleAnalysis);
  const before = await snapshot(id);
  assert.equal(before.parts.length, 0);
  const broken = { ...withBadConnector(), quizQuestions: [] };
  const result = await saveAnalysisByParts(id, broken);
  assert.equal(result.status, "ready");
  const lesson = await snapshot(id);
  assert.deepEqual({ ...lesson, updatedAt: null }, { ...before, updatedAt: null });
});

test("one part saved on a ready lesson doesn't lower it to partial", async () => {
  const id = await newLesson();
  await saveAnalysis(id, sampleAnalysis);
  await saveLessonPart(id, "connectors", sampleAnalysis.connectors);
  assert.equal((await snapshot(id)).analysisStatus, "ready");
});

test("a retry that fails doesn't undo a finished part", async () => {
  const id = await newLesson();
  await saveAnalysisByParts(id, withBadConnector());
  const before = await snapshot(id);
  await assert.rejects(saveLessonPart(id, "questions", []));
  await failLessonPart(id, "questions", new Error("later failure"));
  const lesson = await snapshot(id);
  assert.deepEqual(lesson.quizQuestions, before.quizQuestions);
  assert.equal(lesson.parts.find((p) => p.part === "questions")?.status, "done");
});

test("questions with repeated options fail the questions part, with the old check", async () => {
  const id = await newLesson();
  const analysis = structuredClone(sampleAnalysis);
  analysis.quizQuestions[0].optionB = analysis.quizQuestions[0].optionA;
  const result = await saveAnalysisByParts(id, analysis);
  assert.deepEqual(result.missing, ["questions"]);
  assert.equal((await snapshot(id)).quizQuestions.length, 0);
});

test("retrying vocabulary keeps a kept word and doesn't list it twice", async () => {
  const id = await newLesson();
  await saveLessonPart(id, "vocabulary", sampleAnalysis.vocabularies);
  const words = (await snapshot(id)).vocabularies;
  const kept = await db.vocabularyItem.update({ where: { id: words[0].id }, data: { saved: true } });
  const list = await db.vocabularyList.create({ data: { name: `7.2 ${id}` } });
  await db.vocabularyListWord.create({ data: { listId: list.id, wordId: words[1].id } });
  await saveLessonPart(id, "vocabulary", sampleAnalysis.vocabularies);
  const after = (await snapshot(id)).vocabularies;
  assert.equal(after.length, sampleAnalysis.vocabularies.length);
  assert.ok(after.some((w) => w.id === kept.id));
  assert.ok(after.some((w) => w.id === words[1].id), "a word in a list stays");
  await db.vocabularyList.delete({ where: { id: list.id } });
});

test("deleting a lesson removes its part rows", async () => {
  const id = await newLesson();
  await saveAnalysisByParts(id, withBadConnector());
  await db.lesson.delete({ where: { id } });
  assert.equal(await db.lessonPart.count({ where: { lessonId: id } }), 0);
});

test("the note names only what is missing, in French, with no technical wording", () => {
  assert.equal(
    partialLessonNote(["vocabulary"]),
    "Cette leçon est prête en partie. Le vocabulaire n’est pas encore disponible ; le reste peut déjà être étudié.",
  );
  assert.equal(
    partialLessonNote(["questions", "translations", "connectors"]),
    "Cette leçon est prête en partie. Les questions, les traductions et les connecteurs ne sont pas encore disponibles ; le reste peut déjà être étudié.",
  );
  for (const part of lessonParts) assert.doesNotMatch(partialLessonNote([part]), /partial|failed|erreur|analyse|IA\b/i);
});

test("status follows the parts: none, some, all", () => {
  assert.equal(statusFromParts([]), "pending");
  assert.equal(statusFromParts([{ part: "questions", status: "failed" }]), "pending");
  assert.equal(statusFromParts([{ part: "questions", status: "done" }]), "partial");
  assert.equal(statusFromParts(lessonParts.map((part) => ({ part, status: "done" }))), "ready");
  assert.deepEqual(missingLessonParts([{ part: "questions", status: "done" }, { part: "connectors", status: "failed" }]), [
    "translations",
    "vocabulary",
    "connectors",
  ]);
});

test("on legacy the route stays all or nothing, and replaces sentence rows as before", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "legacy";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const bad = await newLesson();
  const refused = await analyze(post({ lessonId: bad, response: JSON.stringify(withBadConnector()) }));
  assert.equal(refused.ok, false);
  const untouched = await snapshot(bad);
  assert.equal(untouched.analysisStatus, "pending");
  assert.equal(untouched.quizQuestions.length, 0);
  assert.equal(untouched.parts.length, 0);

  const good = await newLesson();
  const before = (await snapshot(good)).sentences.map((s) => s.id);
  const saved = await analyze(post({ lessonId: good, response: JSON.stringify(sampleAnalysis) }));
  assert.equal(saved.ok, true, await saved.clone().text());
  assert.deepEqual(await saved.json(), { id: good });
  const lesson = await snapshot(good);
  assert.equal(lesson.analysisStatus, "ready");
  assert.equal(lesson.parts.length, 0);
  assert.notDeepEqual(lesson.sentences.map((s) => s.id), before);
});

test("on v2 the route saves by parts, and refuses only when no part could be saved", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const id = await newLesson();
  const ids = (await snapshot(id)).sentences.map((s) => s.id);
  const saved = await analyze(post({ lessonId: id, response: JSON.stringify(withBadConnector()) }));
  assert.equal(saved.ok, true, await saved.clone().text());
  assert.deepEqual(await saved.json(), { id, status: "partial", missing: ["connectors"] });
  const lesson = await snapshot(id);
  assert.deepEqual(lesson.sentences.map((s) => s.id), ids);

  const empty = await newLesson();
  const refused = await analyze(post({ lessonId: empty, response: JSON.stringify({ cefrLevel: "B1" }) }));
  assert.equal(refused.ok, false);
  assert.match((await refused.json()).error, /la source importée est conservée/);
  assert.equal((await snapshot(empty)).analysisStatus, "pending");
});

test("a partial lesson's transcript can't be replaced, which would remove its sentences", async () => {
  const id = await newLesson();
  await saveAnalysisByParts(id, withBadConnector());
  const before = (await snapshot(id)).sentences;
  const response = await transcript(
    new Request("http://x/api/transcript", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lessonId: id, text: "Un autre texte." }),
    }),
  );
  assert.equal(response.ok, false);
  assert.deepEqual((await snapshot(id)).sentences, before);
});

// Two saves of one lesson at the same moment: nothing lost, doubled or marked wrongly.
const stateOf = async (id: string) => {
  const lesson = await snapshot(id);
  return {
    status: lesson.analysisStatus,
    parts: Object.fromEntries(lesson.parts.map((p) => [p.part, p.status])),
    sentenceIds: lesson.sentences.map((s) => s.id),
    blank: lesson.sentences.filter((s) => !s.englishText).length,
    questions: lesson.quizQuestions.length,
    words: lesson.vocabularies.length,
    connectors: lesson.connectors.length,
  };
};
const complete = {
  status: "ready",
  parts: { connectors: "done", questions: "done", translations: "done", vocabulary: "done" },
  blank: 0,
  questions: sampleAnalysis.quizQuestions.length,
  words: sampleAnalysis.vocabularies.length,
  connectors: sampleAnalysis.connectors.length,
};

test("two saves at the same moment leave one full set of each part", async () => {
  for (let round = 0; round < 10; round++) {
    const id = await newLesson();
    const sentenceIds = (await snapshot(id)).sentences.map((s) => s.id);
    await Promise.all([saveAnalysisByParts(id, sampleAnalysis), saveAnalysisByParts(id, sampleAnalysis)]);
    assert.deepEqual(await stateOf(id), { ...complete, sentenceIds });
  }
});

test("a good save and a bad save at the same moment don't undo the good one", async () => {
  for (let round = 0; round < 10; round++) {
    const id = await newLesson();
    const sentenceIds = (await snapshot(id)).sentences.map((s) => s.id);
    await Promise.all([saveAnalysisByParts(id, withBadConnector()), saveAnalysisByParts(id, sampleAnalysis)]);
    assert.deepEqual(await stateOf(id), { ...complete, sentenceIds });
  }
});

test("two saves on a lesson with no sentence rows make one set of sentences", async () => {
  for (let round = 0; round < 10; round++) {
    const lesson = await db.lesson.create({ data: { title: "Sans lignes", sourceType: "text", rawText: sampleText } });
    created.push(lesson.id);
    await Promise.all([saveAnalysisByParts(lesson.id, sampleAnalysis), saveAnalysisByParts(lesson.id, sampleAnalysis)]);
    const after = await snapshot(lesson.id);
    assert.deepEqual(after.sentences.map((s) => s.orderIndex), [...new Set(after.sentences.map((s) => s.orderIndex))]);
    assert.equal(after.quizQuestions.length, sampleAnalysis.quizQuestions.length);
  }
});

test("two analyses through the route at the same moment, on v2", async (t) => {
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = "v2";
  t.after(() => delete process.env.FRENCHPREP_ENGINE_LINK_LESSON);
  const id = await newLesson();
  const sentenceIds = (await snapshot(id)).sentences.map((s) => s.id);
  const body = { lessonId: id, response: JSON.stringify(sampleAnalysis) };
  const responses = await Promise.all([analyze(post(body)), analyze(post(body))]);
  assert.deepEqual(responses.map((r) => r.ok), [true, true]);
  assert.deepEqual(await stateOf(id), { ...complete, sentenceIds });
});
