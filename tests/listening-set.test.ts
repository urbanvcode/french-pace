// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import samples from "./fixtures/listening-set.json";
import { db } from "../src/lib/db";
import { audioKey, audioOf, firstTurn, isListeningSet, listeningPieces, readAudioKey } from "../src/lib/listening-set/shape";
import { salvage, setQuestionsPrompt, setScriptPrompt, writeListeningSet } from "../src/lib/listening-set/write";
import { heavyWording } from "../src/lib/quiz/plain-questions";
import { isSet } from "../src/lib/reading-set/progress";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import type { Activity } from "../src/lib/schedule/planner";
import { listeningSetExercise } from "../src/lib/server/listening-scripts";
import type { ScriptCall } from "../src/lib/spoken-script/write";

const request = { level: "B1", day: { theme: "Un marché d’hiver" }, pieces: listeningPieces("talk"), dayWords: [], avoid: [], cast: "", places: ["studio", "street"] };
type Sample = (typeof samples)[number];
const idOf = (sample: Sample) => (sample.id === "radio" ? "long" : sample.id);
const scripts = samples.map((sample) => ({ id: idOf(sample), title: sample.title, situation: sample.place, place: "studio", placeNote: sample.place, mode: "in_person", key: "Le fait.", speakers: sample.speakers.map((one) => ({ ...one, role: "Une personne.", wants: "Se faire comprendre.", channel: "direct" })), turns: sample.turns }));
/** Question to its right answer, whatever place it is given. */
const key = new Map(samples.flatMap(({ questions }) => questions.map(({ question, options, answer }) => [question, options[answer]] as const)));
function writer(options: { lose?: string; doubt?: string } = {}) {
  const calls: string[] = [], asked = new Map<string, number>();
  const call: ScriptCall = async (prompt, phase) => {
    calls.push(phase);
    if (phase === "script") {
      const first = calls.filter((name) => name === "script").length === 1;
      return JSON.stringify({ title: "Un marché en plein hiver", mission: "Vous allez écouter sept personnes autour d’un marché.", audios: scripts.filter(({ id }) => prompt.includes(`id "${id}"`)).map((one) => (first && one.id === options.lose ? { ...one, turns: one.turns.slice(0, 1).map((turn) => ({ ...turn, text: "Bonjour." })) } : one)) });
    }
    if (phase === "ear") return JSON.stringify({ lines: [], fixes: [] });
    if (phase === "questions") {
      const wanted = [...prompt.matchAll(/^AUDIO (\d), exactement (\d)/gmu)];
      return JSON.stringify({ audios: wanted.map(([, n, count]) => { const sample = samples[Number(n) - 1], from = asked.get(sample.id) ?? 0; asked.set(sample.id, from + Number(count)); return { n: Number(n), questions: sample.questions.slice(from, from + Number(count)).map(({ question, options: list, answer, proof, why }) => ({ question, english: "x", options: list, correct: answer, why: list.map(() => why), proof, kind: "reason" })) }; }) });
    }
    if (/SANS avoir/u.test(prompt)) return JSON.stringify({ questions: [] });
    const list = JSON.parse(/QUESTIONS[^:]*: (\[.*\])/u.exec(prompt)![1]) as { id: string; question: string; options: string[] }[];
    return JSON.stringify({ texts: [], questions: list.map((item) => ({ id: item.id, valid: item.question === options.doubt ? [0, 1] : [item.options.indexOf(key.get(item.question)!)] })) });
  };
  return { call, calls };
}
const activity = (more: object = {}) => ({ id: "l1", skill: "listening", category: "listening", title: "Écouter", minutes: 50, cefrLevel: "B1", checked: false, brief: { version: "brief-v1", threadId: "t", dayRole: "input", theme: "Un marché", mission: { topic: "Un marché", situation: "Au centre-ville.", task: "Comprendre." }, targets: { words: [] } }, ...more }) as unknown as Activity;

test("seven recordings from one request, each with its own questions", async () => {
  const { call, calls } = writer(), made = await writeListeningSet(request, call, "graine");
  assert.equal(calls.filter((phase) => phase === "script").length, 1, "one request of the stronger model");
  assert.equal(made.audios.length, 7);
  const exercise = validateActivityExercise(listeningSetExercise(made, activity()), "listening");
  assert.ok(isSet(exercise));
  if (exercise.format !== "listening") return;
  assert.ok(exercise.questions.length >= 16);
  for (const question of exercise.questions) {
    const from = firstTurn(exercise, question.passage!), own = audioOf(exercise, question.passage!);
    assert.ok(own.turns[question.evidenceTurnIndex! - from].text.includes(question.evidence!), "the proof is in its own recording");
    assert.equal(question.options[question.correctIndex], key.get(question.question));
  }
  const radio = audioOf(exercise, 6);
  assert.deepEqual(radio.speakers.map(({ name }) => name), ["Julien", "Hélène", "François"]);
  assert.equal(new Set(exercise.speakers.map(({ id }) => id)).size, exercise.speakers.length);
});

test("a recording that can't be played is asked for alone, a doubtful question is left out", async () => {
  const lost = writer({ lose: "counter" }), made = await writeListeningSet(request, lost.call, "graine");
  assert.equal(lost.calls.filter((phase) => phase === "script").length, 2);
  assert.equal(made.audios.length, 7);
  const doubt = samples[6].questions[0].question, less = await writeListeningSet(request, writer({ doubt }).call, "graine");
  assert.equal(less.audios.flatMap(({ questions }) => questions).some(({ question }) => question === doubt), false);
});

test("the prompts stay short, and plain questions are asked for and checked", () => {
  assert.ok(setScriptPrompt(request).length < 5200, String(setScriptPrompt(request).length));
  assert.match(setQuestionsPrompt("B1", [{ n: 1, piece: request.pieces[0], script: scripts[0] as never, kept: [], refused: [] }]), /LA QUESTION EST FACILE À LIRE/u);
  assert.equal(heavyWording("Que va faire Karim ?", ["Attendre une place."]), null);
  assert.match(heavyWording("Pourquoi une nouvelle commande chez l’imprimeur de la rue Principale serait-elle désormais inutile pour le marché de samedi ?", [])!, /mots/u);
});

test("the long one is an interview or a talk, whichever exam it takes after", () => {
  assert.deepEqual([listeningPieces("talk")[6].genre, listeningPieces("talk", true)[6].genre, listeningPieces("story", true)[6].genre], ["Reportage", "Exposé", "Récit"]);
});

test("which activities get one, and how a recording is named", () => {
  assert.equal(isListeningSet(activity()), true);
  assert.equal(isListeningSet(activity({ minutes: 20 })), false);
  assert.equal(isListeningSet(activity({ brief: undefined, minutes: 30 })), false);
  assert.equal(isListeningSet(activity({ brief: undefined, minutes: 45 })), true);
  assert.deepEqual(readAudioKey(audioKey("abc", 3)), { attemptId: "abc", index: 3 });
  assert.deepEqual(readAudioKey("abc"), { attemptId: "abc", index: null });
});

test("heard and corrected one at a time; stopping early counts what was heard", async () => {
  const { correctActivityText, evaluateActivityAttempt, generateActivityAttempt } = await import("../src/lib/server/scheduled-activities");
  const { GET } = await import("../src/app/api/scheduled-activities/audio/versions/route");
  const schedule = await db.studySchedule.create({ data: { title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-21", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}", days: { create: { dateKey: "2026-12-24", weekNumber: 1, dayLabel: "Jour", totalMinutes: 50, activitiesJson: JSON.stringify([activity()]) } } } });
  const { attempt } = await generateActivityAttempt({ scheduleId: schedule.id, activityId: "l1", requestId: crypto.randomUUID(), provider: "gemini", spokenScript: writer().call });
  assert.deepEqual(attempt.doneTexts, []);
  assert.equal(JSON.stringify(attempt.exercise).includes("correctIndex"), false);
  const questions = (attempt.exercise as unknown as { questions: { id: string; passage: number; question: string; options: string[] }[] }).questions;
  const answers = Object.fromEntries(questions.filter(({ passage }) => passage === 4).map(({ id, question, options }, at) => [id, at ? key.get(question)! : options.find((option) => option !== key.get(question))!]));
  const { attempt: first } = await correctActivityText(attempt.id, 4, answers, attempt.revision);
  assert.deepEqual(first.doneTexts, [4]);
  assert.equal(first.results!.review.length, Object.keys(answers).length);
  const { attempt: ended } = await evaluateActivityAttempt(attempt.id, "gemini");
  assert.equal(ended.status, "completed");
  assert.match((ended.feedback as { summary: string }).summary, /1 audio/u);
  const look = async (query: string) => (await GET(new Request(`http://localhost/api/scheduled-activities/audio/versions?${query}`))).json();
  assert.equal((await look(`audios=1&attemptId=${attempt.id}`)).audios.length, 7);
  assert.deepEqual((await look(`attemptId=${audioKey(attempt.id, 6)}`)).versions, []);
});

test("a reply cut short keeps the recordings that came whole", () => {
  const whole = JSON.stringify({ title: "x", audios: scripts });
  assert.equal(salvage(whole.slice(0, whole.length - 400)).length, 6);
  assert.deepEqual(salvage("rien"), []);
});

test("the free voices keep three people of one gender apart, none of them silent", async () => {
  const { defaultListeningVoices, frenchListeningVoice } = await import("../src/lib/listening-audio");
  for (const gender of ["female", "male"] as const) {
    const cast = Object.values(defaultListeningVoices([1, 2, 3].map((n) => ({ id: `s${n}`, name: `P${n}`, gender }))));
    assert.equal(new Set(cast).size, 3);
    assert.equal(cast.some((id) => id.includes("Fabrice")), false);
  }
  assert.equal(frenchListeningVoice("fr-CH-FabriceNeural"), "fr-CA-AntoineNeural");
});
