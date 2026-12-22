// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BADGES, BADGE_FAMILIES, badgePicture, tierFor } from "../src/lib/badges/catalogue";
import { ALL_STAMPS, stampPicture, stampsWon, type StampFacts } from "../src/lib/badges/stamps";
import { DEFI_LIVES, defiStreak, isRight, pointsFor, scoreRun, starsFor, themeOf, type ScoredQuestion } from "../src/lib/defi-rules";
import { existsSync } from "node:fs";

test("the catalogue has 80 badges in five collections, each stage with its two pictures, and rising steps", () => {
  assert.equal(ALL_BADGES.length, 80);
  assert.equal(BADGE_FAMILIES.length, 5);
  assert.equal(new Set(ALL_BADGES.map((b) => b.id)).size, 80);
  assert.equal(new Set(ALL_BADGES.map((b) => b.name)).size, 80);
  for (const badge of ALL_BADGES) {
    for (const stage of [1, 2, 3, 4, 5])
      for (const large of [false, true]) assert.ok(existsSync(`public${badgePicture(badge, stage, large)}`), `${badge.id} has its picture for stage ${stage}`);
    for (let i = 1; i < 5; i++) assert.ok(badge.steps[i] > badge.steps[i - 1], `${badge.id} steps rise`);
  }
});

test("a badge keeps its id, so nothing already won is lost", () => {
  const ids = new Set(ALL_BADGES.map((b) => b.id));
  for (const id of ["v-etincelle", "v-de-retour", "f-lavande", "f-elephant", "g-ticket", "g-combo", "g-decembre", "k-premiere-scene", "k-montmartre", "k-administration"]) assert.ok(ids.has(id), id);
});

const NOTHING: StampFacts = { launch: "2026-12-08", activities: [], study: [], words: [], streak: {}, tutorMessages: 0, articles: 0, mistakesBeaten: 0, freeSessions: 0, notes: 0, wordsOfDay: 0 };
const wins = (facts: Partial<StampFacts>) => [...stampsWon({ ...NOTHING, ...facts })].sort();
const at = (text: string) => new Date(text);
const word = (french: string, day = "2026-12-10", rest = {}) => ({ french, favorite: false, createdAt: at(`${day}T10:00:00`), ...rest });

test("32 stamps, each with its picture; none is won by doing nothing", () => {
  assert.equal(ALL_STAMPS.length, 32);
  assert.equal(new Set(ALL_STAMPS.map((s) => s.id)).size, 32);
  for (const stamp of ALL_STAMPS) assert.ok(existsSync(`public${stampPicture(stamp.id)}`), stamp.id);
  assert.deepEqual(wins({}), []);
});

test("stamps for activities: alone, two in a day, the four skills, caught up", () => {
  const one = (day: string, skill: string, rest = {}) => ({ at: at(`${day}T10:00:00`), skill, helped: true, ...rest });
  assert.deepEqual(wins({ activities: [one("2026-12-10", "grammar")] }), []);
  assert.deepEqual(wins({ activities: [one("2026-12-10", "grammar", { helped: false })] }), ["velo"]);
  assert.deepEqual(wins({ activities: [one("2026-12-10", "grammar"), one("2026-12-10", "grammar")] }), ["cerises"]);
  assert.deepEqual(wins({ activities: ["listening", "reading", "writing", "speaking"].map((skill) => one("2026-12-10", skill)) }), ["cerises", "coquillage", "trefle"]);
  assert.deepEqual(wins({ activities: [one("2026-12-12", "grammar", { day: "2026-12-10" })] }), ["filet"]);
  assert.deepEqual(wins({ activities: [one("2026-12-10", "grammar", { day: "2026-12-10" })] }), []);
});

test("stamps for the hour and the French days", () => {
  assert.deepEqual(wins({ study: [at("2026-12-15T12:30:00")] }), ["sandwich"]);
  assert.deepEqual(wins({ study: [at("2026-12-15T14:00:00")] }), []);
  assert.deepEqual(wins({ study: [at("2026-12-13T09:00:00")] }), ["croissant"]);
  assert.deepEqual(wins({ study: [at("2026-12-14T09:00:00")] }), ["escargot"]);
  assert.deepEqual(wins({ study: [at("2026-12-18T18:05:00")] }), ["souliers"]);
  assert.deepEqual(wins({ study: [at("2026-12-15T23:10:00")] }), ["lune"]);
  for (const [day, id] of [["2027-01-06", "galette"], ["2027-02-02", "crepe"], ["2027-04-01", "avril"], ["2027-05-01", "muguet"], ["2028-06-21", "accordeon"], ["2027-07-14", "cocarde"], ["2026-12-31", "reveillon"]])
    assert.deepEqual(wins({ study: [at(`${day}T15:00:00`)] }), [id]);
});

test("stamps for words: they count from the start of the game, the alphabet over the whole collection", () => {
  assert.deepEqual(wins({ words: [word("éviter")] }), ["pousse"]);
  assert.deepEqual(wins({ words: [word("éviter", "2026-12-01")] }), []);
  assert.deepEqual(wins({ words: [word("éviter", "2026-12-01", { favorite: true })] }), ["coeur"]);
  assert.deepEqual(wins({ words: [word("un œuf")] }), ["oeuf", "pousse"]);
  assert.deepEqual(wins({ words: [word("anticonstitutionnellement")] }), ["pousse", "teckel"]);
  assert.deepEqual(wins({ words: [word("se rendre compte de quelque chose")] }), ["pousse"]);
  assert.deepEqual(wins({ words: [word("poser un lapin", "2026-12-10", { partOfSpeech: "locution verbale" })] }), ["lapin", "pousse"]);
  assert.deepEqual(wins({ words: ["a", "b", "c", "d", "e"].map((x) => word(x)) }), ["macarons", "pousse"]);
  assert.deepEqual(wins({ words: Array.from({ length: 7 }, (_, i) => word("x", `2026-12-${10 + i}`)) }), ["baguette", "pousse"]);
  assert.deepEqual(wins({ words: Array.from({ length: 7 }, (_, i) => word("x", `2026-12-${10 + i + (i > 3 ? 1 : 0)}`)) }), ["pousse"]);
  const letters = [..."bcdfghijklmnopqrstuvwxyz"].map((x) => word(`${x}a`, "2026-01-01"));
  assert.deepEqual(wins({ words: [...letters, word("l’arbre", "2026-01-01")] }), []);
  assert.deepEqual(wins({ words: [...letters, word("l’arbre", "2026-01-01"), word("une école", "2026-01-01")] }), ["crayons"]);
});

test("stamps for the rest: coming back, the tutor, an article, a beaten mistake", () => {
  assert.deepEqual(wins({ streak: { "2026-12-10": "missed", "2026-12-11": "done" } }), ["parapluie"]);
  assert.deepEqual(wins({ streak: { "2026-12-10": "missed", "2026-12-11": "missed", "2026-12-12": "done" } }), ["parapluie"]);
  assert.deepEqual(wins({ streak: { "2026-12-01": "missed", "2026-12-02": "done" } }), []);
  assert.deepEqual(wins({ tutorMessages: 1, articles: 1, mistakesBeaten: 1, freeSessions: 1, notes: 1, wordsOfDay: 1 }), ["avion", "cage", "gomme", "journal", "perroquet", "pomme"]);
});

test("a badge's tier is how many steps its count has passed", () => {
  const steps: [number, number, number, number, number] = [3, 5, 7, 10, 14];
  assert.equal(tierFor(steps, 0), 0);
  assert.equal(tierFor(steps, 3), 1);
  assert.equal(tierFor(steps, 9), 3);
  assert.equal(tierFor(steps, 99), 5);
});

test("stars: three need 90 % and a combo, two need 70 %", () => {
  assert.equal(starsFor(8, 8, 8), 3);
  assert.equal(starsFor(8, 8, 4), 2);
  assert.equal(starsFor(6, 8, 3), 2);
  assert.equal(starsFor(3, 8, 2), 1);
  assert.equal(starsFor(0, 0, 0), 1);
});

test("the défi streak runs back from today, or from yesterday while today waits", () => {
  assert.equal(defiStreak(["2026-12-06", "2026-12-07", "2026-12-08"], "2026-12-08"), 3);
  assert.equal(defiStreak(["2026-12-06", "2026-12-07"], "2026-12-08"), 2);
  assert.equal(defiStreak(["2026-12-05", "2026-12-07"], "2026-12-08"), 1);
  assert.equal(defiStreak(["2026-12-01"], "2026-12-08"), 0);
});

test("the weekly theme holds for the whole week and changes the next", () => {
  assert.equal(themeOf("2026-12-07").id, themeOf("2026-12-13").id);
  assert.notEqual(themeOf("2026-12-07").id, themeOf("2026-12-14").id);
});

test("points: 100, a speed bonus up to 50, the combo up to × 3, the boss doubled", () => {
  assert.equal(pointsFor(false, 0, 0, 15000), 0);
  assert.equal(pointsFor(true, 1, 15000, 15000), 100);
  assert.equal(pointsFor(true, 1, 0, 15000), 150);
  assert.equal(pointsFor(true, 3, 15000, 15000), 150);
  assert.equal(pointsFor(true, 20, 15000, 15000), 300);
  assert.equal(pointsFor(true, 1, 15000, 15000, true), 200);
});

test("word order is right only in the sentence's own order, whatever the shuffle", () => {
  const q: ScoredQuestion = { id: "o", type: "order", choices: ["mange", "Je", "pomme", "une"], answer: -1, solution: ["Je", "mange", "une", "pomme"] };
  assert.ok(isRight(q, [1, 0, 3, 2]));
  assert.ok(!isRight(q, [0, 1, 3, 2]));
  assert.ok(!isRight(q, -1));
});

test("lives: each miss costs one, and after the third the rest isn't counted", () => {
  const qs: ScoredQuestion[] = Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, type: "choice", choices: ["a", "b"], answer: 0 }));
  const answers = { q0: { a: 0, ms: 15000 }, q1: { a: 1, ms: 1 }, q2: { a: -1, ms: 15000 }, q3: { a: 1, ms: 1 }, q4: { a: 0, ms: 1 }, q5: { a: 0, ms: 1 } };
  const run = scoreRun(qs, answers);
  assert.equal(DEFI_LIVES, 3);
  assert.equal(run.lives, 0);
  assert.equal(run.right, 1);
  assert.equal(run.answered, 4);
  assert.equal(run.points, 100);
});
