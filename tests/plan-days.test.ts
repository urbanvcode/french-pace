// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import { GRAMMAR_TOPICS } from "../src/lib/grammar-topics";
import { listeningPieces, withDocument } from "../src/lib/listening-set/shape";
import { setTextsPrompt } from "../src/lib/reading-set/prompt";
import { wordKey, type DayStory } from "../src/lib/schedule/day-story";
import { auditProgramme, engineState, grammarChoices, seedHistory, type DayFrame } from "../src/lib/schedule/engine";
import { missionForPrompt } from "../src/lib/schedule/format-contract";
import { GRAMMAR_PATH, RECOGNISE_ONLY } from "../src/lib/schedule/grammar-path";
import { isWritten, planWrittenDays } from "../src/lib/schedule/plan-days";
import type { Activity } from "../src/lib/schedule/planner";
import { usesWord } from "../src/lib/schedule/vocabulary-ladder";
import { daysPrompt, readDays, type DaysRequest } from "../src/lib/schedule/write-days";

const config = { track: "exam" as const, examType: "tcf", currentLevel: "B1", targetLevel: "B2", hoursPerDay: 3.5, startDate: "2027-01-04", totalDays: 42, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7] };
const activities = (day: { activitiesJson: string }) => JSON.parse(day.activitiesJson) as Activity[];
const places = ["La gare", "Le marché", "Un voisin", "La piscine", "Le chantier", "Une valise", "Le four", "Un vélo", "La crèche", "Le permis", "Un concert", "La fuite", "Le stage", "Une amende"];
const written = (frame: DayFrame, n: number, over: Partial<Record<string, unknown>> = {}) => ({
  date: frame.date, topic: `${places[n % places.length]} numéro${n}`, setting: "quartier",
  situation: "Vous aviez tout prévu pour ce soir et votre voisine vient de vous appeler, assez gênée.",
  document: { kind: frame.inputSkill === "reading" ? "courriel" : "appel", who: "Nadia, votre voisine, qui n’ose pas dire non", facts: ["Le train de 18 h est supprimé", "Il reste une place dans la voiture de Marc", "Marc part une heure plus tôt"] },
  task: "Appelez Marc et trouvez avec lui une solution qui convienne à tout le monde.", twist: "Marc a déjà promis la place à quelqu’un.",
  words: Array.from({ length: 8 }, (_, w) => `faire la chose ${n} ${String.fromCharCode(97 + w)}`),
  grammar: frame.grammar[Math.floor(n / 2) % 2].id, link: null,
  titles: { input: "Nadia n’ose pas le dire", vocabulary: "Quand tout change au dernier moment", grammar: "Comprendre pourquoi", output: "Trouver une place" }, ...over,
});
const reply = (prompt: string, frames: DayFrame[]) => JSON.stringify({ days: frames.filter(({ date }) => prompt.includes(`"date":"${date}"`)).map((frame) => written(frame, Number(frame.date.slice(-2)))) });

test("the grammar path holds every topic once, starts with what a B2 needs and ends with what one only reads", () => {
  assert.equal(new Set(GRAMMAR_PATH.map(({ id }) => id)).size, GRAMMAR_TOPICS.length);
  const at = (id: string) => GRAMMAR_PATH.findIndex((topic) => topic.id === id);
  for (const id of ["opposition-concession", "y-en", "indirect-speech", "relative-pronoun-dont"]) assert.ok(at(id) >= 0 && at(id) < 10, id);
  for (const id of RECOGNISE_ONLY) assert.ok(at(id) > at("nominalization"), id);
});

test("a new programme goes on from what earlier ones taught", () => {
  const first = generateFullCurriculum({ ...config, totalDays: 14 });
  const earlier = first.map((day) => ({ dateKey: day.dateKey, activities: activities(day).map((a) => ({ ...a, checked: true })) }));
  const next = generateFullCurriculum({ ...config, startDate: "2027-01-18", totalDays: 21, earlier, knownWords: ["un défi"] });
  const newWords = (days: typeof first) => days.flatMap(activities).filter((a) => a.learningStage === "discovery" && a.skill === "vocabulary").flatMap((a) => a.focusItems!.map(wordKey));
  const taught = new Set(newWords(first));
  assert.deepEqual(newWords(next).filter((word) => taught.has(word)), []);
  const found = (days: typeof first) => days.flatMap(activities).filter((a) => a.learningStage === "discovery" && a.skill === "grammar").map((a) => a.grammarTopicId);
  assert.deepEqual(found(next).filter((id) => found(first).includes(id)), []);
});

test("a topic already met three times isn't offered again, one begun comes first", () => {
  const state = engineState(), grammar = (id: string, n: number) => ({ id: `${id}${n}`, skill: "grammar", title: id, minutes: 30, grammarTopicId: id, conceptId: id, brief: { dayRole: "grammar" } }) as unknown as Activity;
  seedHistory(state, "2027-01-01", [1, 2, 3].map((n) => grammar("y-en", n)));
  seedHistory(state, "2027-01-02", [grammar("purpose", 1)]);
  const choices = grammarChoices(state, config, "B2").map(({ id }) => id);
  assert.equal(choices[0], "purpose");
  assert.ok(!choices.includes("y-en"));
});

test("written days become the programme's, and dates, minutes and ids stay the engine's", async () => {
  let frames: DayFrame[] = [];
  const probe = generateFullCurriculum({ ...config, onFrame: (frame) => frames.push(frame) });
  const { days, written: done } = await planWrittenDays({ config, from: config.startDate, learner: {}, call: async (prompt) => reply(prompt, frames) });
  auditProgramme(days);
  assert.equal(done.length, 14);
  assert.deepEqual(days.map(({ dateKey, totalMinutes }) => [dateKey, totalMinutes]), probe.map(({ dateKey, totalMinutes }) => [dateKey, totalMinutes]));
  assert.deepEqual(days.filter(({ activitiesJson }) => isWritten(activitiesJson)).map(({ dateKey }) => dateKey), done);
  for (const day of days.slice(0, 14)) {
    const all = activities(day), input = all.find((a) => a.brief?.dayRole === "input")!, output = all.find((a) => a.brief?.dayRole === "output")!, vocabulary = all.find((a) => a.brief?.dayRole === "vocabulary")!;
    assert.equal(vocabulary.focusItems!.length, 6);
    // The facts are for the activity that writes the document; the learner finds them by listening.
    for (const text of all.flatMap((a) => [a.title, a.guidance, ...(a.steps ?? []), a.deliverable])) { assert.doesNotMatch(text!, /18 h|promis la place/u); }
    assert.equal(output.brief!.mission!.twist, "Marc a déjà promis la place à quelqu’un.");
    assert.equal(input.brief!.mission!.twist, undefined);
    assert.ok(input.brief!.mission!.document!.facts.length === 3);
  }
  frames = [];
});

test("only a weak day is asked for again, and one still missing keeps a situation of the bank", async () => {
  const frames: DayFrame[] = [];
  generateFullCurriculum({ ...config, onFrame: (frame) => frames.push(frame) });
  const asked: string[] = [];
  const { days, written: done, faults } = await planWrittenDays({ config, from: config.startDate, days: 4, learner: {}, call: async (prompt) => {
    asked.push(prompt);
    return JSON.stringify({ days: frames.slice(0, 4).map((frame, n) => written(frame, n, n === 2 ? { situation: "Court." } : {})) });
  } });
  assert.equal(asked.length, 2);
  assert.match(asked[1], /REFUSÉE : 2027-01-06/u);
  assert.deepEqual(done, ["2027-01-04", "2027-01-05", "2027-01-07"]);
  assert.equal(faults.length, 1);
  assert.ok(activities(days[2]).length > 0);
  auditProgramme(days);
});

test("a known expression is never new, and a grammar point is not taken more often than it needs", () => {
  const frames: DayFrame[] = [];
  generateFullCurriculum({ ...config, totalDays: 6, onFrame: (frame) => frames.push(frame) });
  const request: DaysRequest = { frames, exam: "TCF Canada", targetLevel: "B2", before: [], known: new Set([wordKey("la chose déjà vue"), wordKey("faire la chose 0 a")]), recentWords: [] };
  const same = frames[0].grammar[0], { stories } = readDays({ days: frames.map((frame, n) => written(frame, n, { grammar: same.id })) }, frames, request);
  assert.ok(!stories[0].words.includes("faire la chose 0 a"));
  assert.equal(stories[0].words.length, 6);
  assert.equal(stories.filter(({ grammarTopicId }) => grammarTopicId === same.id).length, same.left);
  assert.match(daysPrompt({ ...request, wish: "plus de téléphone", avoid: ["la guerre"] }), /plus de téléphone[\s\S]*la guerre|la guerre[\s\S]*plus de téléphone/u);
  assert.equal(wordKey("Se mettre d’accord"), wordKey("mettre d'accord"));
});

test("the planned document is one of the seven, whole, and the others stay free", () => {
  const document: DayStory["document"] = { kind: "message vocal", who: "Nadia, pressée", facts: ["Le devis expire vendredi", "Il manque une signature", "Le propriétaire est absent"] };
  const pieces = withDocument(listeningPieces("talk"), document);
  assert.deepEqual(pieces.filter(({ what }) => what.includes("Le devis expire vendredi")).map(({ id, size }) => [id, size]), [["voicemail", "medium"]]);
  assert.deepEqual(withDocument(listeningPieces("talk")), listeningPieces("talk"));
  const prompt = setTextsPrompt({ level: "B1", mission: "{}", document: { ...document, kind: "courriel" }, context: "", words: [], avoid: [], cast: "" });
  assert.equal(prompt.split("Le devis expire vendredi").length, 2);
  assert.match(prompt, /5\. courriel\. C’EST LE DOCUMENT DU JOUR/u);
});

test("the surprise is for the speaking or writing activity alone", () => {
  const brief = { dayRole: "input", mission: { topic: "t", twist: "secret" } };
  assert.ok(!JSON.stringify(missionForPrompt({ skill: "reading", brief } as unknown as Activity)).includes("secret"));
  assert.ok(JSON.stringify(missionForPrompt({ skill: "speaking", brief } as unknown as Activity)).includes("secret"));
});

test("an expression is recognised in use, conjugated or not, and a wrong one isn't", () => {
  for (const [text, word] of [
    ["La famille s’est retrouvée sans rien.", "se retrouver sans rien"], ["Ils ont mis deux manteaux de côté.", "mettre de côté"], ["Il en a vraiment besoin.", "en avoir besoin"],
    ["On tiendra compte de votre avis.", "tenir compte de"], ["Je me débrouillais.", "se débrouiller"], ["Elle ne lui en veut pas.", "ne pas en vouloir à quelqu’un"], ["Il loue un studio.", "louer"], ["Les charges sont élevées.", "les charges"],
  ]) assert.ok(usesWord(text, word), word);
  assert.ok(!usesWord("Ils ont rangé deux manteaux.", "mettre de côté"));
  assert.ok(!usesWord("Il vend un studio.", "louer"));
});
