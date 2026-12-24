// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { blindPrompt, solvePrompt } from "../src/lib/reading-set/prompt";
import { checkSet, isSet, setExercise } from "../src/lib/reading-set/progress";
import { SET_LEAST, SET_SHAPE, isReadingSet } from "../src/lib/reading-set/shape";
import { textFaults, writeReadingSet, type SetText } from "../src/lib/reading-set/write";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";
import { WRITTEN } from "./fixtures/reading-set";

const PLAN = { title: "La médiathèque du quartier", mission: "Comprendre ce que chacun attend d’une médiathèque." };
const request = { level: "B1", mission: "{}", context: "", words: [], avoid: [], cast: "" };
const key = new Map(WRITTEN.flatMap((text) => text.questions.map((question) => [question.question, question.options[0]] as const)));
/** Writes the fixture, and reads it as an honest reader would. `twist` changes one reader's mind. */
function writer(twist: { doubt?: string; guess?: string; onRepair?: (prompt: string) => unknown; drop?: string } = {}) {
  const phases: string[] = [];
  const call = async (prompt: string, phase: string) => {
    phases.push(phase);
    if (phase === "solving") {
      const asked = JSON.parse(/^QUESTIONS[^:]*: (\[.*\])$/mu.exec(prompt)![1]) as { id: string; question: string; options: string[] }[];
      if (prompt.includes("SANS avoir les textes")) return JSON.stringify({ questions: asked.map(({ id, question, options }) => ({ id, pick: question === twist.guess ? options.indexOf(key.get(question)!) : -1, clue: "la plus longue" })) });
      return JSON.stringify({ texts: [], questions: asked.map(({ id, question, options }) => ({ id, valid: question === twist.doubt ? [0, 1] : [Math.max(0, options.indexOf(key.get(question) ?? options.find((option) => option.startsWith("Juste"))!))], problem: "" })) });
    }
    if (phase === "repairing") return JSON.stringify(twist.onRepair?.(prompt) ?? {});
    if (phase === "texts") {
      const left = [...prompt.matchAll(/^(\d)\. /gmu)].map((match) => Number(match[1])), first = phases.filter((name) => name === "texts").length === 1;
      return JSON.stringify({ ...PLAN, texts: WRITTEN.filter(({ n }) => left.includes(n)).map(({ n, genre, title, text }) => ({ n, genre, title, text: first && title === twist.drop ? "Trop court." : text })) });
    }
    const wanted = [...prompt.matchAll(/^TEXTE (\d),/gmu)].map((match) => Number(match[1]));
    return JSON.stringify({ texts: WRITTEN.filter(({ n }) => wanted.includes(n)) });
  };
  return { call, phases };
}

test("a long reading is four short texts, two medium ones and a long one, with 25 questions or more", async () => {
  assert.deepEqual(SET_SHAPE.map(({ size }) => size), ["short", "short", "short", "short", "medium", "medium", "long"]);
  const { call, phases } = writer(), set = await writeReadingSet(request, call, "graine");
  const exercise = checkSet(validateActivityExercise(setExercise(set)));
  assert.equal(exercise.questions.length, 28);
  assert.ok(exercise.questions.length >= SET_LEAST);
  assert.equal(phases.includes("repairing"), false);
  // The right answers are spread out, and every explanation follows its options.
  const places = [0, 1, 2, 3].map((place) => exercise.questions.filter((question) => question.correctIndex === place).length);
  assert.ok(places.every((count) => count >= 4 && count <= 10), places.join());
  for (const question of exercise.questions) assert.equal(question.options[question.correctIndex], key.get(question.question));
});

test("the two readers never see the key, the reasons or the proofs", () => {
  const texts = [{ n: 1, text: WRITTEN[0] as unknown as SetText }];
  for (const prompt of [solvePrompt(texts), blindPrompt(texts)]) {
    assert.doesNotMatch(prompt, /"correct"|"proof"|"why"/u);
    assert.equal(prompt.includes(WRITTEN[0].questions[0].why[0]), false);
  }
  assert.equal(blindPrompt(texts).includes("Un point de prêt provisoire"), false, "one of them has no text at all");
});

test("a question two readers answer differently, or guess, is replaced alone", async () => {
  const doubt = WRITTEN[4].questions[1].question, guess = WRITTEN[6].questions[2].question, repaired: string[] = [];
  const { call } = writer({
    doubt, guess,
    onRepair: (prompt) => {
      repaired.push(prompt);
      const long = prompt.includes("Laissez-nous un peu de silence");
      return { questions: [{ question: long ? "Pourquoi l’auteur demande-t-il une porte ?" : "Que montre la fin du courriel ?", english: "?", options: ["Juste celle-ci, vraiment.", "Une autre idée du texte.", "Encore une autre lecture.", "Une dernière mauvaise piste."], correct: 0, why: ["a a", "b b", "c c", "d d"], proof: long ? "Je demande une porte, une vraie, qui ferme" : "nous aimerions beaucoup vous y faire figurer", kind: "purpose" }] };
    },
  });
  const set = await writeReadingSet(request, call, "graine");
  assert.equal(repaired.length, 2);
  const asked = set.texts.flatMap((text) => text.questions.map(({ question }) => question));
  assert.equal(asked.length, 28);
  assert.equal(asked.includes(doubt) || asked.includes(guess), false);
  assert.equal(set.texts[4].text, WRITTEN[4].text, "the text itself stays");
});

test("code refuses a copied answer, a false proof and a set of plain facts", () => {
  const base = WRITTEN[4] as unknown as SetText, faults = (change: Partial<SetText["questions"][number]>, at = 0) => textFaults({ ...base, questions: base.questions.map((question, index) => (index === at ? { ...question, ...change } : question)) }, 5, "B1");
  assert.deepEqual([...faults({}).questions], []);
  assert.match(faults({ proof: "Ces mots ne sont pas dans le courriel." }).questions.get(0)!.join(), /citation exacte/u);
  assert.match(faults({ options: ["notre nouvelle salle n’en compte que douze", "b", "c", "d"] }).questions.get(0)!.join(), /recopie/u);
  const plain = { ...base, questions: base.questions.map((question) => ({ ...question, kind: "detail" as const })) };
  assert.ok(textFaults(plain, 5, "B1").questions.size >= 3, "at most one question only asks to find something");
});

const plan = (minutes: number, more: object = {}) => ({ id: "r1", skill: "reading", category: "reading", title: "Lecture", minutes, cefrLevel: "B1", checked: false, brief: { version: "brief-v1", threadId: "t", dayRole: "input", theme: "Vie locale", targets: { words: [] }, operation: "recognise", sourceActivityIds: [], successEvidence: "x" }, ...more }) as unknown as Activity;
test("only a long planned slot gets one", () => {
  assert.equal(isReadingSet(plan(50)), true);
  assert.equal(isReadingSet(plan(25)), false);
  assert.equal(isReadingSet(plan(50, { brief: undefined })), false, "one made on demand keeps the texts asked for");
});

test("texts are corrected one at a time: answers, mistakes and the score follow, and stopping early counts what was read", async () => {
  const { activityAttemptView, correctActivityText, evaluateActivityAttempt, generateActivityAttempt, saveActivityResponses } = await import("../src/lib/server/scheduled-activities");
  const schedule = await db.studySchedule.create({ data: { title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-21", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}", days: { create: [{ dateKey: "2026-12-25", weekNumber: 1, dayLabel: "Jour", totalMinutes: 60, activitiesJson: JSON.stringify([plan(50)]) }] } } });
  const make = async () => (await generateActivityAttempt({ scheduleId: schedule.id, activityId: "r1", requestId: crypto.randomUUID(), provider: "gemini", readingSet: writer().call })).attempt;
  const made = await make(), id = made.id;
  assert.equal(made.exercise?.format, "reading");
  assert.deepEqual(made.doneTexts, []);
  assert.equal(made.results, null);
  assert.equal(JSON.stringify(made.exercise).includes("correctIndex"), false, "no key leaves before a correction");
  type Shown = { id: string; passage: number; question: string; options: string[] };
  const questions = (made.exercise as unknown as { questions: Shown[] }).questions, of = (passage: number) => questions.filter((question) => question.passage === passage);
  const right = (question: Shown) => key.get(question.question)!, wrong = (question: Shown) => question.options.find((option) => option !== right(question))!;
  const answers = (passage: number, miss = 0) => Object.fromEntries(of(passage).map((question, index) => [question.id, index < miss ? wrong(question) : right(question)]));

  // Two texts saved one after the other: neither erases the other.
  await saveActivityResponses(id, answers(0, 1), 0);
  await saveActivityResponses(id, answers(6), 1);
  assert.equal(Object.keys((await activityAttemptView(id)).responses).length, 9);
  await assert.rejects(correctActivityText(id, 1, {}, 2), /Répondez à toutes/u);
  const { attempt: first } = await correctActivityText(id, 0, answers(0, 1), 2);
  assert.deepEqual(first.doneTexts, [0]);
  assert.equal(first.status, "in_progress");
  assert.equal(first.results!.review.length, 3, "only the text that was read is told");
  assert.deepEqual(first.results!.review.map(({ number }) => number), [1, 2, 3]);
  assert.equal("__texts" in first.responses, false);
  const kept = () => db.practiceSession.findMany({ where: { metaJson: { contains: "Médiathèque des Tilleuls" }, kind: { not: "scheduled_activity" } } });
  const mistakes = await kept();
  assert.equal(mistakes.length, 1, "the mistake is kept at once");
  assert.equal(mistakes[0].metaJson!.includes("Laissez-nous un peu de silence"), false, "with its own text only");
  // A corrected answer can't be improved afterwards.
  await saveActivityResponses(id, answers(0), first.revision);
  assert.equal((await activityAttemptView(id)).responses[of(0)[0].id], wrong(of(0)[0]));

  const { attempt: stopped } = await evaluateActivityAttempt(id, "gemini");
  assert.equal(stopped.status, "completed");
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } }), session = await db.practiceSession.findUniqueOrThrow({ where: { id: row.practiceSessionId! } });
  assert.deepEqual([session.score, session.questionCount], [2, 3]);
  assert.equal((await kept()).length, 1, "ending doesn't keep it twice");
  const { loadAnswerAnalysis } = await import("../src/lib/server/answer-analysis");
  assert.equal((await loadAnswerAnalysis("activity", id)).questions.length, 3);

  // Read to the end, it ends by itself.
  let whole = await make();
  assert.equal(isSet(JSON.parse((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: whole.id } })).generatedJson)), true);
  for (let passage = 0; passage < 7; passage++) ({ attempt: whole } = await correctActivityText(whole.id, passage, answers(passage), whole.revision));
  assert.equal(whole.status, "completed");
  assert.equal(whole.results!.review.length, 28);
});

test("a text that can't be kept is asked for alone; a remark changes a few words, never the text", async () => {
  const { applyMend, writeFewTexts } = await import("../src/lib/reading-set/write");
  const { withTexts } = await import("../src/lib/server/reading-sets");
  const { call, phases } = writer({ drop: WRITTEN[3].title }), set = await writeReadingSet(request, call, "graine");
  assert.equal(phases.filter((phase) => phase === "texts").length, 2);
  assert.equal(set.texts[3].text, WRITTEN[3].text);
  assert.equal(applyMend("Il a venu hier soir.", { from: "a venu", to: "est venu" }), "Il est venu hier soir.");
  assert.equal(applyMend("Il est venu.", { from: "Il", to: "mot ".repeat(30) }), "Il est venu.");
  assert.equal(applyMend("Oui et oui et non.", { from: "et", to: "ou" }), "Oui et oui et non.", "never when it could be two places");
  const one = { genre: "Courriel", title: "Une place en trop", text: Array.from({ length: 200 }, (_, at) => `mot${at}`).join(" ") };
  let calls = 0;
  const few = { level: "B1", count: 1, words: { min: 180, max: 240 }, day: {}, dayWords: ["négocier"], avoid: [] };
  assert.deepEqual(await writeFewTexts(few, async (prompt) => { calls++; assert.match(prompt, /seulement s’ils viennent tout seuls/u); return JSON.stringify({ texts: [calls === 1 ? { ...one, text: one.text.slice(0, 300) } : one] }); }), [one]);
  assert.equal(await writeFewTexts(few, async () => "rien"), null);
  assert.deepEqual(withTexts({ passages: [{ title: "x", text: "changé", englishTranslation: "y" }] }, [one]), { passages: [{ englishTranslation: "y", ...one }] });
});
