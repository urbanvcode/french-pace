// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { atelierFinished, atelierResults, closedStep, emptyProgress, firstPlaces, missedSteps, stepAgain, toFix, gradeMove, knownPoints, moveKey, moveOrder, publicAtelier, publicStep, readProgress, scoredSteps, stepsOf, validAnswer, type AtelierProgress } from "../src/lib/atelier/engine";
import { atelierIssues, explanationIssues, stepIssues } from "../src/lib/atelier/check";
import { ATELIER_GAMES, gameById, pickGame } from "../src/lib/atelier/games";
import { allSteps, atelierSchema, type Atelier, type AtelierMove, type AtelierStep } from "../src/lib/atelier/schema";
import { mixOptions, lastResort, onlyGuessable, spareWords, writeAtelier } from "../src/lib/atelier/write";
import { tenseForm, withoutForm, writtenForm } from "../src/lib/atelier/tense-forms";
import { recallSchedule } from "../src/lib/ai/srs";
import type { Activity } from "../src/lib/schedule/planner";

type TypeMove = Extract<AtelierMove, { kind: "type" }>;
const typed = (answer: string, choices: string[], accepted: string[] = []): TypeMove => ({ kind: "type", ask: "Écrivez la forme qui convient.", answer, accepted, choices, why: "La situation décide." });
const gap = (id: string, point: string, text: string, answer: string, choices: string[]): AtelierStep => ({ id, point, text, result: text.replace("___", answer), moves: [typed(answer, choices)] });

const grammar: Atelier = atelierSchema.parse({
  format: "atelier",
  skill: "grammar",
  game: "pourquoi",
  title: "La panne d’ascenseur",
  instructions: "Tarek rentre chez lui un soir de pluie et l’ascenseur tombe en panne.",
  points: [
    { id: "a", label: "Le décor, l’action en cours", rule: "L’imparfait décrit ce qui était en cours.", example: "Il pleuvait." },
    { id: "b", label: "Ce qui arrive", rule: "Le passé composé fait avancer le récit.", example: "La lumière s’est éteinte." },
  ],
  discover: {
    steps: [1, 2].map((n) => ({
      id: `d${n}`, point: "a", text: `Quand il est entré, elle chantait, ${n}.\nQuand il est entré, elle a chanté, ${n}.`, result: `Quand il est entré, elle chantait, ${n}.`,
      moves: [{ kind: "choice", ask: n === 1 ? "Quelle phrase dit qu’elle avait déjà commencé ?" : "Quelle phrase dit qu’elle a commencé ensuite ?", options: ["La phrase 1", "La phrase 2", "Les deux"], correct: n - 1, why: "L’imparfait décrit une action déjà commencée ; le passé composé, une action qui suit.", wrong: n === 1 ? ["", "Là, elle commence ensuite.", "Une seule le dit."] : ["Là, elle chantait déjà.", "", "Une seule le dit."] }],
    })),
  },
  play: {
    steps: [
      ["p1", "a", "Dehors, il ___ très fort.", ["pleuvait", "a plu"]],
      ["p2", "b", "Soudain, quelqu’un ___ à la porte.", ["a frappé", "frappait"]],
      ["p3", "a", "Tarek ___ faim depuis midi.", ["avait", "a eu"]],
    ].map(([id, point, text, options]) => ({
      id, point, text, result: (text as string).replace("___", (options as string[])[0]),
      moves: [
        { kind: "choice", ask: "Quelle forme ?", options, correct: 0, why: "La phrase le montre.", wrong: ["", "L’autre forme."] },
        { kind: "choice", ask: "Pourquoi pas l’autre ?", options: ["L’indice le dit.", "C’est plus ancien."], correct: 0, why: "L’indice décide.", wrong: ["", "Rien n’est plus ancien."] },
      ],
    })),
  },
  use: {
    steps: [gap("u1", "a", "Ce soir-là, Nora ___ un manteau rouge.", "portait", ["portait", "a porté", "porta"]), gap("u2", "b", "Puis elle ___ la fenêtre.", "a fermé", ["a fermé", "fermait", "ferma"])],
    production: { prompt: "Racontez une panne.", checklist: ["Un décor.", "Un événement."], model: "Il pleuvait quand la lumière s’est éteinte." },
  },
});
const size = { discover: 2, play: 3, use: 2 };

const answerAll = (atelier: Atelier, wrong: string[] = []): AtelierProgress => ({
  ...emptyProgress(),
  answers: Object.fromEntries(
    allSteps(atelier).flatMap((step) =>
      step.moves.map((move, index) => {
        const key = moveKey(step.id, index);
        const right = move.kind === "type" ? move.answer : String(move.kind === "multi" ? move.correct.join() : move.correct);
        const answer = wrong.includes(key) ? (move.kind === "type" ? "zut" : "1") : right;
        return [key, { answer, helped: false, ...gradeMove(move, answer) }];
      }),
    ),
  ),
});
/** A solver that agrees with every key, except where `doubt` names a step whose rival also works. */
const solve = (prompt: string, atelier: { steps: AtelierStep[] }, doubt: string[] = []) => {
  // The guess test: this reader finds no surface clue.
  if (prompt.includes("ITEMS : ")) return JSON.stringify({ moves: [] });
  const asked: { id: string }[] = JSON.parse(/QUESTIONS : (\[.*\])\nJSON/su.exec(prompt)![1]);
  return JSON.stringify({
    steps: asked.map(({ id }) => ({
      id,
      problem: "",
      moves: atelier.steps.find((step) => step.id === id)!.moves.map((move) => ({
        valid: doubt.includes(id) ? [0, 1] : move.kind === "type" ? [move.choices.findIndex((choice) => choice === move.answer)] : move.kind === "multi" ? move.correct : [move.correct],
      })),
    })),
  });
};

test("typed answers forgive accents but never a different form", () => {
  const move = typed("a regardé", ["a regardé", "regardait"]);
  assert.deepEqual(gradeMove(move, " A regardé. "), { right: true });
  assert.equal(gradeMove(move, "a regarde").right, false, "the é makes the participle");
  assert.deepEqual(gradeMove(typed("élève", ["élève", "maître"]), "eleve"), { right: true, accents: true });
  assert.equal(gradeMove(typed("à", ["à", "a"]), "a").right, false, "a rival form is not a missing accent");
  assert.equal(gradeMove(typed("j’arrivais", ["j’arrivais", "je suis arrivé"]), "j'arrivais").right, true);
  assert.equal(validAnswer(grammar.play.steps[0].moves[0], "7"), false);
  assert.equal(validAnswer(move, "  "), false);
});

test("keys stay on the server until their question is answered; a gap shows its word bank", () => {
  const hidden = publicAtelier(grammar, emptyProgress());
  const moves = [...hidden.discover.steps, ...hidden.play.steps, ...hidden.use.steps].flatMap((step) => [step, ...step.moves]);
  for (const item of moves) for (const key of ["correct", "answer", "why", "result"]) assert.equal(key in item, false, key);
  assert.equal(hidden.use.production.model, "");
  // A gap's choices are its word bank, there from the start; its answer still waits.
  assert.deepEqual(hidden.use.steps[0].moves[0].choices, ["portait", "a porté", "porta"]);
  assert.equal(hidden.use.steps[0].moves[0].answer, undefined);
});

test("an explanation never answers the question that follows it", () => {
  const first = { ...emptyProgress(), answers: { "p1.0": { answer: "0", right: true, helped: false } } };
  assert.equal(publicAtelier(grammar, first).play.steps[0].moves[0].why, "");
  const both = { ...first, answers: { ...first.answers, "p1.1": { answer: "0", right: true, helped: false } } };
  assert.equal(publicAtelier(grammar, both).play.steps[0].moves[0].why, "La phrase le montre.");
});

test("results name the exact point missed and leave the first round out", () => {
  const progress = answerAll(grammar, ["d1.0", "p1.0", "u1.0"]);
  assert.equal(atelierFinished(grammar, progress), true);
  const [decor, event] = atelierResults(grammar, scoredSteps(grammar, progress), progress);
  assert.deepEqual([decor.right, decor.total, decor.recall, decor.weak], [3, 5, "missed", true]);
  assert.deepEqual([event.right, event.total, event.recall, event.weak], [3, 3, "typed", false]);
  assert.equal(decor.missed[1].answer, "portait");
});

test("a word known from the quick check leaves the game, never the typing", () => {
  const words: Atelier = {
    ...grammar,
    skill: "vocabulary",
    points: Array.from({ length: 6 }, (_, n) => ({ id: `w${n}`, label: `mot${n}`, rule: "Une définition.", example: "Un exemple." })),
    discover: { ...grammar.discover, steps: Array.from({ length: 6 }, (_, n) => ({ ...grammar.discover.steps[0], id: `d${n}`, point: `w${n}` })) },
    play: { steps: Array.from({ length: 6 }, (_, n) => ({ ...grammar.play.steps[0], id: `p${n}`, point: `w${n}` })) },
    use: { ...grammar.use, steps: Array.from({ length: 6 }, (_, n) => ({ ...grammar.use.steps[0], id: `u${n}`, point: `w${n}` })) },
  };
  const progress = { ...emptyProgress(), answers: { "d0.0": { answer: "0", right: true, helped: false }, "d1.0": { answer: "1", right: false, helped: false }, "d2.0": { answer: "0", right: true, helped: false } } };
  assert.deepEqual([...knownPoints(words, progress)], ["w0", "w2"]);
  assert.deepEqual(stepsOf(words, progress, "play").map((step) => step.point), ["w1", "w3", "w4", "w5"]);
  assert.equal(stepsOf(words, progress, "use").length, 6);
});

test("every game has its own rules, and the same one never comes twice in a row", () => {
  assert.equal(ATELIER_GAMES.length, 15);
  const played: { game: string; activityId: string }[] = [];
  for (let n = 0; n < 14; n++) played.unshift({ game: pickGame({ skill: "grammar", topic: "Le passé composé", played, activityId: "x" }).id, activityId: "x" });
  assert.equal(new Set(played.slice(-7).map((row) => row.game)).size, 7, "all seven before any returns");
  for (let n = 1; n < played.length; n++) assert.notEqual(played[n].game, played[n - 1].game);
  assert.notEqual(pickGame({ skill: "grammar", topic: "Les pronoms relatifs", played: [], activityId: "x" }).id, "film");
});

test("the checks refuse a wrong auxiliary, a key that breaks its sentence and one use all along", () => {
  assert.deepEqual(atelierIssues(grammar, size).issues, []);
  const wrong = gap("u9", "b", "Puis elle ___ chez elle.", "a allée", ["a allée", "allait"]);
  assert.notEqual(stepIssues(wrong, grammar.points).length, 0);
  assert.match(stepIssues({ ...grammar.use.steps[0], result: "Autre chose." }, grammar.points).join(), /ne correspond pas/u);
  const same = { ...grammar, play: { steps: grammar.play.steps.map((step) => ({ ...step, point: "a" })) } };
  assert.match(atelierIssues(same, size).issues.join(), /mélange les emplois rivaux/u);
});

const request = {
  skill: "grammar" as const, game: gameById("pourquoi")!, level: "B1", title: "Le passé", guidance: "", theme: "", topic: "Passé composé et imparfait",
  words: { theme: [], saved: [], pick: 0, invent: 0 }, size, recall: false, weak: [], used: [], cast: "",
};
test("a question a second reader answers two ways is written again, and only that one", async () => {
  const fair = gap("u1", "a", "Quand je l’ai vue, Nora ___ un manteau rouge.", "portait", ["portait", "a porté", "porta"]);
  const phases: string[] = [];
  let repaired = false;
  const atelier = await writeAtelier(request, async (prompt, phase) => {
    if (phase === "guessing") return JSON.stringify({ moves: [] });
    phases.push(phase);
    if (phase === "writing") return JSON.stringify(grammar);
    if (phase === "repairing") {
      repaired = true;
      assert.match(prompt, /u1 : moves\[0\] : un correcteur sans corrigé accepte/u);
      return JSON.stringify({ use: [fair] });
    }
    const steps = allSteps(grammar).map((step) => (repaired && step.id === "u1" ? fair : step));
    if (repaired) assert.doesNotMatch(prompt, /"id":"p1"/u, "what passed is not read again");
    return solve(prompt, { steps }, repaired ? [] : ["u1"]);
  }, "seed");
  assert.deepEqual(phases, ["writing", "solving", "repairing", "solving"]);
  assert.equal(atelier.use.steps[0].text, fair.text);
  assert.equal(atelier.use.steps.length, 2);
});

test("a draft that only misses its last brackets is kept, and its two readings run together", async () => {
  const phases: string[] = [];
  let open = 0;
  let together = 0;
  await writeAtelier(request, async (prompt, phase) => {
    phases.push(phase);
    if (phase === "writing") return JSON.stringify(grammar).replace(/\}+$/u, "}");
    together = Math.max(together, ++open);
    await new Promise((resolve) => setTimeout(resolve, 20));
    open--;
    return phase === "guessing" ? JSON.stringify({ moves: [] }) : solve(prompt, { steps: allSteps(grammar) });
  }, "seed");
  assert.deepEqual(phases, ["writing", "solving", "guessing"], "nothing is written twice");
  assert.equal(together, 2);
});

test("a gap of « Utiliser » written as a plain choice is kept as a gap", async () => {
  const draft = structuredClone(grammar);
  for (const step of draft.use.steps) {
    const [move] = step.moves;
    assert.ok(move.kind === "type");
    step.moves = [{ kind: "choice", ask: "Quelle forme ?", options: move.choices, correct: move.choices.indexOf(move.answer), why: move.why, wrong: move.choices.map((choice) => (choice === move.answer ? "" : "Une autre forme.")) }];
  }
  let written = 0;
  const atelier = await writeAtelier(request, async (prompt, phase) => {
    if (phase === "guessing") return JSON.stringify({ moves: [] });
    if (phase === "solving") return solve(prompt, { steps: allSteps(grammar) });
    written++;
    return JSON.stringify(draft);
  }, "seed");
  assert.equal(written, 1);
  assert.deepEqual(atelier.use.steps.map((step) => step.moves[0].kind), grammar.use.steps.map(() => "type"));
});

test("a reader who skips questions is asked again for those only", async () => {
  let turns = 0;
  await writeAtelier(request, async (prompt, phase) => {
    if (phase !== "solving") return JSON.stringify(grammar);
    const all = JSON.parse(solve(prompt, { steps: allSteps(grammar) }));
    if (turns++) assert.equal(all.steps.length, 4);
    return JSON.stringify({ steps: turns === 1 ? all.steps.slice(0, 3) : all.steps });
  }, "seed");
  assert.equal(turns, 2);
});

test("after two repairs a shorter atelier of fair questions is kept", async () => {
  const wide = { ...grammar, use: { ...grammar.use, steps: [...grammar.use.steps, gap("u3", "a", "Les voisins ___ quand le bruit a commencé.", "dormaient", ["dormaient", "ont dormi", "dormirent"]), gap("u4", "b", "Enfin, le gardien ___ la lumière.", "a rallumé", ["a rallumé", "rallumait", "ralluma"])] } };
  const atelier = await writeAtelier({ ...request, size: { ...size, use: 4 } }, async (prompt, phase) => (phase === "solving" ? solve(prompt, { steps: allSteps(wide) }, ["u1", "u2"]) : phase === "writing" ? JSON.stringify(wide) : "{}"), "seed");
  assert.deepEqual(atelier.use.steps.map((step) => step.id), ["u3", "u4"]);
});

test("nothing is kept when the questions never become fair", async () => {
  await assert.rejects(
    writeAtelier(request, async (prompt, phase) => (phase === "solving" ? solve(prompt, { steps: allSteps(grammar) }, ["u1", "u2"]) : phase === "writing" ? JSON.stringify(grammar) : "{}"), "seed", 2),
    /n’a pas pu être validée/u,
  );
});

test("a typed word waits longer than a clicked one, a helped one less, a missed one comes back", () => {
  const now = new Date("2026-12-10T12:00:00");
  const card = { repetitions: 2, intervalDays: 6, easeFactor: 2.5, lastReviewedAt: new Date("2026-12-04T12:00:00"), nextReviewDate: now };
  const days = (recall: Parameters<typeof recallSchedule>[1]) => recallSchedule(card, recall, now)!.data.nextReviewDate.getTime();
  assert.ok(days("typed") > days("clicked") && days("clicked") > days("helped") && days("helped") > days("missed"));
  assert.equal(recallSchedule({ ...card, lastReviewedAt: now }, "typed", now), null, "twice the same day adds nothing");
});

test("an atelier is played, marked, remembered, and its weak points are beaten in La Revanche", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-atelier-test-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { generateActivityAttempt, activityAttemptView } = await import("../src/lib/server/scheduled-activities");
  const { anotherAtelierExample, atelierExample, playAtelierMove, retryAtelierMove, reviewAtelierProduction, finishAtelier, keepWeakPoints, saveAtelierProduction } = await import("../src/lib/server/ateliers");
  const { startRevanche, playRevanche, finishRevanche, revancheOverview, removeWeakPoint } = await import("../src/lib/server/revanche");
  try {
    const activity: Activity = { id: "g1", skill: "grammar", title: "Raconter au passé", minutes: 12, learningStage: "application", cefrLevel: "B1", focusItems: ["passé composé", "imparfait"] };
    const schedule = await db.studySchedule.create({
      data: {
        title: "Programme", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-10", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}",
        days: { create: { dateKey: "2026-12-10", weekNumber: 1, dayLabel: "Jeudi", totalMinutes: 12, activitiesJson: JSON.stringify([activity]) } },
      },
    });
    // Whatever game comes up, the writer answers with one that suits it: the test fixes it to « Pourquoi pas l’autre ? ».
    for (const game of ["film", "deux-sens", "reparer"]) await db.atelierPlay.create({ data: { scheduleId: "old", activityId: "old", skill: "grammar", game, usedJson: "[]" } });
    const big: Atelier = {
      ...grammar,
      play: { steps: [...grammar.play.steps, { ...grammar.play.steps[1], id: "p4", text: "Puis le gardien ___.", result: "Puis le gardien est arrivé.", moves: [{ ...grammar.play.steps[1].moves[0], options: ["est arrivé", "arrivait"] } as AtelierMove, grammar.play.steps[1].moves[1]] }] },
      use: { ...grammar.use, steps: [...grammar.use.steps, gap("u3", "a", "Les voisins ___ quand le bruit a commencé.", "dormaient", ["dormaient", "ont dormi", "dormirent"])] },
    };
    const made = await generateActivityAttempt({
      scheduleId: schedule.id, activityId: "g1", requestId: crypto.randomUUID(), provider: "gemini",
      atelier: async (prompt, phase) => (phase === "solving" ? solve(prompt, { steps: allSteps(big) }) : JSON.stringify(big)),
    });
    const id = made.attempt.id;
    assert.equal(made.attempt.exercise?.format, "atelier");
    const stored = atelierSchema.parse(JSON.parse((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).generatedJson));
    assert.equal(stored.game, "pourquoi");

    // Another example: new words only, kept, shown from then on, and what was written meanwhile stays.
    const first = stored.use.production.model;
    const asked: string[] = [];
    const other = await anotherAtelierExample(id, "gemini", async (prompt) => {
      asked.push(prompt);
      if (asked.length === 1) return JSON.stringify({ example: first });
      await saveAtelierProduction(id, "Il faisait froid hier.");
      return JSON.stringify({ example: "Je lisais dans le salon quand le chauffage s’est arrêté." });
    });
    assert.equal(asked.length, 2);
    assert.match(asked[0], /Un décor/u);
    assert.ok(asked[0].includes(first));
    assert.equal(other.model, "Je lisais dans le salon quand le chauffage s’est arrêté.");
    assert.equal((await atelierExample(id)).model, other.model);
    assert.equal(JSON.parse((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).responseJson).production, "Il faisait froid hier.");
    await saveAtelierProduction(id, "");

    await assert.rejects(playAtelierMove(id, { key: "p1.1", answer: "0" }), /première question/u);
    await assert.rejects(finishAtelier(id), /trois manches/u);
    const keyOf = (move: AtelierMove) => (move.kind === "type" ? move.answer : String(move.correct));
    for (const step of allSteps(stored))
      for (const [index, move] of step.moves.entries()) {
        const miss = step.id === "u1" || step.id === "u3";
        await playAtelierMove(id, { key: moveKey(step.id, index), answer: miss ? "a porté" : keyOf(move) });
      }
    // The first answer is the one that counts.
    assert.equal((await playAtelierMove(id, { key: "u1.0", answer: "portait" })).progress.answers["u1.0"].right, false);
    // Asked again: a wrong answer changes nothing, a right one is noted beside the first.
    assert.deepEqual((await retryAtelierMove(id, { key: "u1.0", answer: "porta" })).progress.fixed, undefined);
    const again = await retryAtelierMove(id, { key: "u1.0", answer: "portait" });
    assert.equal(again.right, true);
    assert.deepEqual(again.progress.fixed, ["u1.0"]);
    assert.equal(again.progress.answers["u1.0"].right, false);
    await assert.rejects(retryAtelierMove(id, { key: "u2.0", answer: "a fermé" }), /pas à reprendre/u);
    // The correction outlives the next saves, beside the text it was about.
    await reviewAtelierProduction(id, "Il pleuvait quand je suis sorti hier.", "gemini", async () => JSON.stringify({ verdict: "good", corrected: "Il pleuvait quand je suis sorti hier.", notes: [] }));
    await saveAtelierProduction(id, "Il pleuvait quand je suis sorti.");
    const kept = JSON.parse((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).responseJson);
    assert.equal(kept.review.verdict, "good");
    assert.equal(kept.reviewed, "Il pleuvait quand je suis sorti hier.");
    assert.equal(kept.production, "Il pleuvait quand je suis sorti.");
    await finishAtelier(id);
    await finishAtelier(id);
    const done = await activityAttemptView(id);
    assert.equal(done.status, "completed");
    const weak = await db.weakPoint.findMany();
    assert.deepEqual(weak.map((point) => [point.label, point.misses, point.status]), [["Le décor, l’action en cours", 1, "active"]]);
    assert.equal(await keepWeakPoints(await db.scheduledActivityAttempt.findMany()), 0, "a finished atelier is not noted twice");

    // Three wins on three different days beat the point; a second win the same day adds nothing.
    const sentences = ["Le chat ___ sur le lit.", "Marie ___ au téléphone.", "Le soleil ___ ce matin-là."];
    const verbs = [["dormait", "a dormi"], ["parlait", "a parlé"], ["brillait", "a brillé"]];
    let turn = 0;
    const play = async (today: string, right: boolean) => {
      turn++;
      const steps = sentences.map((text, n) => gap(`x${n}`, "p1", text.replace("___", `___ encore, jour ${turn}, ${"abcdefgh"[turn].repeat(12)}${n}`), verbs[n][0], verbs[n]));
      const session = await startRevanche("gemini", async (prompt, phase) => {
        if (phase !== "solving") return JSON.stringify({ steps });
        return solve(prompt, { steps: steps.map((step, n) => ({ ...step, id: `r0-${n}` })) });
      }, today);
      assert.equal(session.steps.length, 3);
      for (const step of session.steps) {
        const verb = verbs[sentences.findIndex((text) => text.split("___")[0] === step.text.split("___")[0])];
        await playRevanche(session.id, { key: moveKey(step.id, 0), answer: right ? verb[0] : verb[1] });
      }
      return (await finishRevanche(session.id, today)).result![0];
    };
    assert.equal((await play("2026-12-11", true)).wins, 1);
    assert.equal((await play("2026-12-11", true)).wins, 1);
    const lost = await play("2026-12-13", false);
    assert.deepEqual([lost.won, lost.wins], [false, 1]);
    assert.equal((await db.weakPoint.findFirstOrThrow()).dueKey, "2026-12-14");
    assert.equal((await play("2026-12-14", true)).wins, 2);
    assert.equal((await play("2026-12-19", true)).beaten, true);
    const overview = await revancheOverview("2026-12-20");
    assert.deepEqual([overview.due, overview.points[0].status], [0, "beaten"]);
    assert.deepEqual(overview.next, []);
    // A backlog stays a short round: three mistakes, the same ones the page shows.
    for (const n of [1, 2, 3, 4, 5]) await db.weakPoint.create({ data: { skill: "grammar", key: `k${n}`, label: `Point ${n}`, rule: "Règle.", examplesJson: JSON.stringify([{ sentence: "Elle avait vérifié.", given: "Samir : vérifiait.", answer: "avait vérifié", why: "" }]), dueKey: "2026-12-20" } });
    const full = await revancheOverview("2026-12-20");
    assert.deepEqual([full.due, full.next.length], [5, 3]);
    assert.deepEqual(full.points.find((point) => point.id === full.next[0])!.mistake, { given: "vérifiait", answer: "avait vérifié" });
    await db.weakPoint.deleteMany({ where: { key: { startsWith: "k" }, label: { startsWith: "Point " } } });
    await removeWeakPoint(overview.points[0].id);
    assert.equal((await revancheOverview("2026-12-20")).points.length, 0);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an extra right option is taken out in code, with no rewrite, when two choices stay", async () => {
  const three = structuredClone(grammar);
  three.play.steps[0].moves[0] = { ...three.play.steps[0].moves[0], options: [...(three.play.steps[0].moves[0] as { options: string[] }).options, "rangera"].slice(0, 4), correct: 0 } as (typeof three.play.steps)[number]["moves"][number];
  const options = (three.play.steps[0].moves[0] as { options: string[] }).options;
  assert.ok(options.length >= 3);
  const phases: string[] = [];
  const atelier = await writeAtelier(request, async (prompt, phase) => {
    if (phase === "guessing") return JSON.stringify({ moves: [] });
    phases.push(phase);
    if (phase !== "solving") return JSON.stringify(three);
    const out = JSON.parse(solve(prompt, { steps: allSteps(three) }));
    for (const step of out.steps) if (step.id === three.play.steps[0].id) step.moves[0].valid = [0, options.length - 1];
    return JSON.stringify(out);
  }, "seed");
  assert.deepEqual(phases, ["writing", "solving"], "no rewrite");
  const mended = allSteps(atelier).find((step) => step.id === three.play.steps[0].id)!.moves[0] as { options: string[]; correct: number };
  assert.ok(!mended.options.includes(options.at(-1)!), "the rival that also fits is gone");
  assert.equal(mended.options[mended.correct], options[0]);
});

test("in vocabulary, a typed word that also fits is accepted instead of sinking the question", async () => {
  const { solveBlind } = await import("../src/lib/atelier/write");
  const step = gap("u9", "a", "Chaque mois, elle reçoit son ___ le 28.", "salaire", ["salaire", "revenu", "loyer"]);
  const reply = JSON.stringify({ steps: [{ id: "u9", problem: "", moves: [{ valid: [0, 1] }] }] });
  assert.equal((await solveBlind([structuredClone(step)], "s", async () => reply)).length, 1, "strict by default");
  const kept = structuredClone(step);
  assert.deepEqual(await solveBlind([kept], "s", async () => reply, { typedAlso: true }), []);
  const move = kept.moves[0] as Extract<AtelierMove, { kind: "type" }>;
  assert.ok(move.accepted.includes("revenu"));
  assert.ok(!move.choices.includes("revenu"));
});

test("a turn's gap is answered before a question about its word, and a multi-pick says how many to choose", () => {
  const step: AtelierStep = {
    id: "t1",
    point: "p",
    label: "renouvelable",
    text: "Une énergie ___ sur le toit.",
    result: "Une énergie renouvelable sur le toit.",
    moves: [
      { kind: "multi", ask: "Quels mots vont avec énergie renouvelable ?", options: ["solaire", "éolienne", "salariale", "au charbon"], correct: [0, 1], why: "On dit énergie solaire, éolienne." },
      typed("renouvelable", ["renouveler", "renouvelés", "renouvelable"]),
    ],
  };
  assert.deepEqual(moveOrder(step), [1, 0]);
  const shown = publicStep(step, emptyProgress());
  assert.equal(shown.moves[0].count, 2);
  assert.equal(shown.moves[1].answer, undefined);
});

test("a gap shows no first-letter hint and asks to choose, not to write", () => {
  const step: AtelierStep = {
    id: "u1",
    point: "p",
    text: "Gaspard aide à protéger ___ (b...) et ___ (rendre) autour du bâtiment, ___ (c…).",
    result: "",
    moves: [{ ...typed("la biodiversité", ["la biodiversité", "la production"]), ask: "Écrivez le mot qui manque." }],
  };
  const shown = publicStep(step, emptyProgress());
  assert.equal(shown.text, "Gaspard aide à protéger ___ et ___ (rendre) autour du bâtiment, ___.");
  assert.equal(shown.moves[0].ask, "Choisissez le mot qui manque.");
});

test("a gap never shows its own word in brackets; an infinitive to conjugate stays", () => {
  const step = (text: string, answer: string, choices: string[]): AtelierStep => ({ id: "u1", point: "p", text, result: "", moves: [typed(answer, choices)] });
  const seen = (one: AtelierStep) => publicStep(one, emptyProgress()).text;
  assert.equal(seen(step("Samuel veut ___ (se former) à la sécurité.", "se former", ["compétence", "se former", "une équipe"])), "Samuel veut ___ à la sécurité.");
  assert.equal(seen(step("Elle cherche ___ (un salaire).", "un salaire", ["un stage", "un salaire"])), "Elle cherche ___.");
  // « mission » and « une mission » can both be offered: each gap has its own form of the word.
  assert.equal(seen(step("Brice reçoit encore une ___ (une mission) au centre.", "mission", ["compétence", "une mission", "mission", "un stage"])), "Brice reçoit encore une ___ au centre.");
  assert.equal(seen(step("Hier, il ___ (partir) tôt.", "est parti", ["est parti", "partait", "partira"])), "Hier, il ___ (partir) tôt.");
  assert.equal(seen(step("Demain, je ___ (partir).", "partirai", ["partirai", "partais", "partirais"])), "Demain, je ___ (partir).");
});

test("a vocabulary gap offers each word once, and its article gives nothing away", async () => {
  const { fairGaps, fairProgress } = await import("../src/lib/atelier/fair-gaps");
  const bank = ["compétence", "une mission", "mission", "un stage", "se former"];
  const use = (id: string, text: string, answer: string, result: string): AtelierStep => ({ id, point: "p", text, result, moves: [typed(answer, bank)] });
  const points = ["une mission", "une compétence", "se former"].map((label, index) => ({ id: `p${index}`, label, rule: "r", example: "e" }));
  const steps = [
    use("u1", "Le centre confie à Brice ___ : aider.", "une mission", "Le centre confie à Brice une mission : aider."),
    use("u2", "Brice reçoit encore une ___ au centre.", "mission", "Brice reçoit encore une mission au centre."),
    use("u3", "Cette ___ protège les habitants.", "compétence", "Cette compétence protège les habitants."),
    use("u4", "Samuel veut ___ .", "se former", "Samuel veut se former ."),
  ];
  const fair = fairGaps({ skill: "vocabulary", points, use: { bank: [], steps } } as unknown as Atelier);
  const learned = ["une compétence", "une mission", "un stage", "se former"];
  const seen = fair.use.steps.map((step) => [step.text, step.moves[0].kind === "type" && step.moves[0].answer, step.moves[0].kind === "type" && step.moves[0].choices]);
  assert.deepEqual(seen, [
    [steps[0].text, "une mission", learned],
    ["Brice reçoit encore ___ au centre.", "une mission", learned],
    [steps[2].text, "compétence", ["compétence", "mission", "stage", "se former"]],
    [steps[3].text, "se former", learned],
  ]);
  // Every gap filled still reads as its sentence, and doing it twice changes nothing.
  for (const step of fair.use.steps) assert.equal(step.moves[0].kind === "type" && step.text.replace("___", step.moves[0].answer), step.result);
  assert.deepEqual(fairGaps(fair), fair);
  // « une mission » was marked wrong beside « encore une ___ »: it is right now; a wrong word stays wrong.
  const before = { ...emptyProgress(), answers: { "u2.0": { answer: "une mission", right: false, helped: false }, "u3.0": { answer: "mission", right: false, helped: false } } };
  const after = fairProgress(fair, before);
  assert.deepEqual([after.answers["u2.0"].right, after.answers["u3.0"].right], [true, false]);
});

test("elimination: past forms among future ones, adverb hints and two-option banks are refused", async () => {
  const { eliminationIssues } = await import("../src/lib/atelier/check");
  const base = structuredClone(grammar);
  const atelier = {
    ...base,
    skill: "grammar" as const,
    use: {
      ...base.use,
      steps: [
        { id: "u1", point: base.points[0].id, text: "À 9 h, Lina ___ (déjà, partir) : son bureau sera vide.", result: "À 9 h, Lina sera partie : son bureau sera vide.", moves: [{ kind: "type" as const, ask: "Choisissez la forme qui convient.", answer: "sera partie", accepted: [], choices: ["sera partie", "partait"], why: "Le bureau sera vide." }] },
      ],
    },
  };
  const found = eliminationIssues(atelier).map((issue) => issue.text).join("\n");
  assert.match(found, /parenthèse/u);
  assert.match(found, /3 ou 4 options/u);
  assert.match(found, /au passé/u);
});

test("vocabulary De mémoire shares one bank across every gap", async () => {
  const { shareBank } = await import("../src/lib/atelier/write");
  const base = structuredClone(grammar);
  const step = (id: string, answer: string, choices: string[]) => ({ id, point: base.points[0].id, text: "Il ___ ici.", result: `Il ${answer} ici.`, moves: [{ kind: "type" as const, ask: "Choisissez le mot qui manque.", answer, accepted: [], choices, why: "Le sens." }] });
  const atelier = { ...base, skill: "vocabulary" as const, use: { ...base.use, bank: ["une prime", "le salaire"], steps: [step("u1", "le salaire", ["le salaire", "le solde"]), step("u2", "postuler", ["postuler", "appliquer"])] } };
  shareBank(atelier);
  const [one, two] = atelier.use.steps.map((item) => (item.moves[0].kind === "type" ? item.moves[0].choices : []));
  assert.deepEqual(one, two);
  assert.deepEqual(new Set(one), new Set(["le salaire", "postuler", "une prime"]));
});

test("the word of the day is tinted whole, article or not", async () => {
  const { findWord } = await import("../src/lib/atelier/find-word");
  const sentence = "Ilyes branche son vélo électrique à une borne installée près de l’entrée.";
  const span = findWord(sentence, "une borne");
  assert.ok(span);
  assert.equal(sentence.slice(span[0], span[1]), "borne");
  const other = "Il faut s’inscrire avant lundi.";
  const reflexive = findWord(other, "s’inscrire");
  assert.ok(reflexive);
  assert.equal(other.slice(reflexive[0], reflexive[1]), "s’inscrire");
});

test("a gap goes first only when the other question shows its word; then every option must show it", async () => {
  const { eliminationIssues } = await import("../src/lib/atelier/check");
  const family: AtelierStep = {
    id: "f1",
    point: grammar.points[0].id,
    text: "La ___ des déchets commence lundi.",
    result: "La suppression des déchets commence lundi.",
    moves: [
      { kind: "choice", ask: "De quoi la phrase a-t-elle besoin ?", options: ["le nom : l’action", "le verbe : agir", "l’adjectif : qui qualifie"], correct: 0, why: "Après « la »." },
      typed("suppression", ["suppression", "supprimer", "supprimé"]),
    ],
  };
  assert.deepEqual(moveOrder(family), [0, 1]);
  const better: AtelierStep = {
    id: "d1",
    point: grammar.points[0].id,
    text: "Il veut ___ les sachets.",
    result: "Il veut supprimer les sachets.",
    moves: [
      { kind: "choice", ask: "Laquelle dit la même chose, en plus précis ?", options: ["Il veut distribuer les sacs.", "Il veut supprimer les sacs.", "Il veut remplacer les sacs."], correct: 1, why: "Les enlever." },
      typed("supprimer", ["supprimer", "distribuer", "remplacer"]),
    ],
  };
  assert.deepEqual(moveOrder(better), [1, 0]);
  const found = eliminationIssues({ ...structuredClone(grammar), play: { ...grammar.play, steps: [better] } }).map((issue) => issue.text);
  assert.ok(found.some((text) => text.startsWith("d1 : moves[0] : le trou donne")));
});

test("the guess test sends back a question whose surface clue leads to the key", async () => {
  const { guessTest } = await import("../src/lib/atelier/write");
  const step = structuredClone(grammar.play.steps[0]);
  const move = step.moves[0];
  assert.equal(move.kind, "choice");
  const key = move.kind === "choice" ? move.correct : 0;
  let asked = "";
  const issues = await guessTest([step], async (prompt) => {
    asked = prompt;
    return JSON.stringify({ moves: [{ id: step.id, move: 0, pick: key, clue: "la seule longue" }, { id: step.id, move: 1, pick: -1, clue: "" }] });
  });
  assert.doesNotMatch(asked, new RegExp(step.text.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "u"));
  assert.equal(issues.length, 1);
  assert.match(issues[0].issue, /se devine sans lire la question \(la seule longue\)/u);
});

test("vocabulary gaps can't be answered by elimination: a word comes back, and the extra words wear no tell-tale article", async () => {
  const { shareBank } = await import("../src/lib/atelier/write");
  const { balanceIssues } = await import("../src/lib/atelier/check");
  const base = structuredClone(grammar);
  const step = (id: string, point: string, answer: string) => ({ id, point, text: "Il ___ ici.", result: `Il ${answer} ici.`, moves: [{ kind: "type" as const, ask: "Choisissez le mot qui manque.", answer, accepted: [], choices: [answer], why: "Le sens." }] });
  const [a, b] = base.points;
  const once = { ...base, skill: "vocabulary" as const, use: { ...base.use, bank: ["une caisse", "un panier"], steps: [step("u1", a.id, "borne"), step("u2", b.id, "supprimer"), step("u3", "x", "déchets")] } };
  shareBank(once);
  const bank = once.use.steps[0].moves[0].kind === "type" ? once.use.steps[0].moves[0].choices : [];
  assert.ok(bank.includes("caisse") && bank.includes("panier"), bank.join());
  assert.ok(balanceIssues(once).some((issue) => issue.startsWith("use : chaque mot ne sert qu’une fois")));
  const twice = { ...once, use: { ...once.use, steps: [...once.use.steps, step("u4", a.id, "borne")] } };
  assert.ok(!balanceIssues(twice).some((issue) => issue.startsWith("use :")));
});

test("a missed question asked again: only what was missed is open, in a new order, with nothing told ahead", () => {
  const progress = answerAll(grammar, ["p1.1", "p2.0", "u1.0"]);
  const steps = publicAtelier(grammar, progress);
  assert.deepEqual(missedSteps(steps.play.steps, progress).map((step) => step.id), ["p1", "p2"]);
  const p1 = steps.play.steps[0];
  for (const seed of ["a", "b", "c", "d", "e"]) {
    const { step, places, answers } = stepAgain(p1, progress, seed);
    // Its first question was right: it stays answered, where it was.
    assert.deepEqual(Object.keys(answers), ["p1.0"]);
    assert.equal(places[0], undefined);
    assert.notDeepEqual(step.moves[1].options, p1.moves[1].options);
    assert.equal(step.moves[1].options![step.moves[1].correct as number], "L’indice le dit.");
    assert.equal(firstPlaces(String(step.moves[1].correct), places[1]), "0", "marked by its first place");
    const closed = closedStep(step, answers);
    assert.deepEqual([closed.moves[1].correct, closed.moves[1].why], [undefined, undefined]);
    assert.equal(closed.moves[0].correct, 0);
  }
  // A gap is answered with its word: its bank turns, its answer waits.
  const gapAgain = stepAgain(steps.use.steps[0], progress, "a");
  assert.deepEqual([...gapAgain.step.moves[0].choices!].sort(), ["a porté", "porta", "portait"]);
  assert.notEqual(gapAgain.step.moves[0].choices![0], "portait");
  assert.deepEqual(gapAgain.places, {});
  assert.equal(closedStep(gapAgain.step, gapAgain.answers).moves[0].answer, undefined);
  // Once put right it is no longer to do, and the score's answer is the first one still.
  const later = { ...progress, fixed: ["p1.1"] };
  assert.equal(toFix("p1.1", later), false);
  assert.equal(toFix("p2.0", later), true);
  assert.equal(later.answers["p1.1"].right, false);
});

const abonnement: AtelierStep = {
  id: "d4", point: "d", text: "Avec son abonnement actuel, Louise peut utiliser les machines pendant toute la semaine.", result: "Avec son abonnement actuel, Louise peut utiliser les machines pendant toute la semaine.",
  moves: [{ kind: "choice", ask: "Que veut dire « un abonnement » ici ?", options: ["un reçu remis après chaque paiement", "un accès payé valable plusieurs mois", "un cours réservé pour une seule séance"], correct: 1, why: "Louise peut utiliser les machines régulièrement pendant la semaine." }],
};

test("an explanation that only retells its sentence is refused, and so is a wrong choice left without a word", () => {
  const issues = explanationIssues(abonnement);
  assert.match(issues[0], /redit la phrase/u);
  assert.match(issues[1], /une note par option/u);
  const good = { ...abonnement, moves: [{ ...abonnement.moves[0], why: "Un abonnement se paie pour profiter d’un service pendant une période ; ici, « pendant toute la semaine » montre cette durée.", wrong: ["Un reçu prouve seulement un paiement.", "", "Un cours pour une seule séance, c’est une réservation."] }] } as AtelierStep;
  assert.deepEqual(explanationIssues(good), []);
});

test("an older atelier explains a word with its own definition, and a new one with its reason and the wrong choice", () => {
  const points = [{ id: "d", label: "un abonnement", rule: "Une formule payée pour accéder régulièrement à un service.", example: "…" }];
  const progress = { ...readProgress(""), answers: { [moveKey("d4", 0)]: { answer: "2", right: false, helped: false } } };
  const told = { points, skill: "vocabulary" as const, round: "discover" as const };
  assert.equal(publicStep(abonnement, progress, told).moves[0].why, "« un abonnement » : une formule payée pour accéder régulièrement à un service.");
  assert.equal(publicStep(abonnement, progress, { ...told, explains: true }).moves[0].why, abonnement.moves[0].why);
  const noted = { ...abonnement, moves: [{ ...abonnement.moves[0], wrong: ["reçu", "", "réservation"] }] } as AtelierStep;
  assert.equal("wrong" in publicStep(noted, readProgress(""), told).moves[0], false, "nothing leaves before the answer");
  // The notes follow their options when these are mixed.
  const mixed = mixOptions(noted, [], "graine").moves[0];
  assert.equal(mixed.kind === "choice" && mixed.options.findIndex((option) => option.startsWith("un cours")), mixed.kind === "choice" && mixed.wrong!.indexOf("réservation"));
});

test("the rule sheet builds each tense by itself, and never adds two together", () => {
  assert.equal(tenseForm("L’imparfait")?.model, "je parlais");
  assert.equal(tenseForm("Conditionnel")?.model, "je parlerais");
  assert.equal(tenseForm("imparfait et plus-que-parfait"), null);
  assert.deepEqual(writtenForm([{ label: "radical du futur", sample: "pourr-" }, { label: "terminaison", sample: "-ais" }, { label: "exemple assemblé", sample: "pourrais" }]), { pieces: ["radical du futur", "terminaison"], model: "pourrais" });
  assert.equal(withoutForm("L’action en cours dans le récit (imparfait)", "imparfait"), "L’action en cours dans le récit");
  assert.equal(withoutForm("La durée (depuis, pendant)", "imparfait"), "La durée (depuis, pendant)");
});

test("« Les mots qui vont ensemble » asks for what its checks accept", () => {
  const step = (answer: string, text: string): AtelierStep => ({
    id: "p1", point: "p0", label: "un salaire", text, result: text.replace("___", answer),
    moves: [
      { kind: "multi", ask: "Lesquels vont avec « un salaire » ?", options: ["négocier un salaire", "toucher un salaire", "conduire un salaire", "réussir un salaire", "verser un salaire"], correct: [0, 1, 4], why: "Un salaire se négocie et se verse ; on peut aussi dire « percevoir un salaire »." },
      { kind: "type", ask: "Complétez.", answer, accepted: [], choices: [answer, "un horaire", "un contrat"], why: "Un salaire est l’argent reçu pour un travail." },
    ],
  });
  const good = step("un salaire", "Avant de signer, Hamza veut négocier ___ plus élevé.");
  // Several answers are right in a pick of several: saying so is no contradiction.
  assert.deepEqual(stepIssues(good, [{ id: "p0" }]), []);
  const atelier = (one: AtelierStep) => ({ ...grammar, skill: "vocabulary" as const, game: "ensemble", play: { steps: [one] } });
  const refused = (one: AtelierStep) => atelierIssues(atelier(one), size).issues.filter((issue) => issue.includes("le trou donne"));
  assert.deepEqual(refused(good), []);
  assert.equal(refused(step("négocier", "Hamza veut ___ son salaire.")).length, 1, "the companion word would give its pair away");
  assert.deepEqual(moveOrder(good), [1, 0], "the word first, then what goes with it");
  assert.match(gameById("ensemble")!.contract, /answer = le mot visé/u);
});

test("a long set is written in two halves on the same points; the second never tells them again, and may fail alone", async () => {
  const { writeLongAtelier } = await import("../src/lib/atelier/write");
  const heard = (id: string, point: string, text: string, answer: string, choices: string[]) => ({ ...gap(id, point, text, answer, choices), audio: text.replace("___", answer) });
  const half = {
    title: "x", instructions: "x", points: [],
    play: { steps: [heard("p1", "a", "Le vent ___ dans les arbres depuis midi.", "soufflait", ["soufflait", "a soufflé"]), heard("p2", "b", "D’un coup, la porte ___ derrière nous.", "a claqué", ["a claqué", "claquait"]), heard("p3", "b", "Ensuite, mon frère ___ la fenêtre.", "a ouvert", ["a ouvert", "ouvrait"]), gap("p4", "a", "Dehors, il ___ très fort.", "pleuvait", ["pleuvait", "a plu"])] },
    use: { steps: [gap("u1", "a", "À cette époque, nous ___ près du port.", "habitions", ["habitions", "avons habité", "habitâmes"]), gap("u2", "b", "Hier, Lina ___ son vélo en dix minutes.", "a réparé", ["a réparé", "réparait", "répara"])], production: grammar.use.production },
  };
  half.play.steps[3] = { ...half.play.steps[3], audio: "Dehors, il pleuvait très fort." };
  const run = async (broken: boolean) => {
    const prompts: string[] = [];
    const atelier = await writeLongAtelier(request, { game: gameById("dictee")!, play: 4, use: 2 }, async (prompt, phase) => {
      if (phase === "guessing") return JSON.stringify({ moves: [] });
      if (phase === "solving") return solve(prompt, { steps: prompt.includes("soufflait") || prompt.includes("habitions") ? [...half.play.steps, ...half.use.steps] : allSteps(grammar) });
      prompts.push(prompt);
      if (prompt.includes("Tu n’écris AUCUNE question")) return JSON.stringify({ title: grammar.title, instructions: grammar.instructions, points: grammar.points });
      if (prompt.includes("DEUXIÈME MOITIÉ")) return broken ? "{}" : JSON.stringify(half);
      return JSON.stringify(grammar);
    }, "seed");
    return { atelier, prompts };
  };
  const { atelier, prompts } = await run(false);
  const second = prompts.find((prompt) => prompt.includes("DEUXIÈME MOITIÉ"))!;
  assert.match(second, /N’écris PAS discover/u);
  assert.ok(second.includes("Le décor, l’action en cours"), "both halves are given the same points");
  assert.equal(atelier.discover.steps.length, 2);
  assert.deepEqual(atelier.play.steps.map(({ game }) => game ?? "own"), ["own", "own", "own", "dictee", "dictee", "dictee"], "a sentence the first half already had is left out");
  assert.equal(atelier.use.steps.length, 4);
  assert.equal(new Set(allSteps(atelier).map(({ id }) => id)).size, allSteps(atelier).length);
  assert.equal((await run(true)).atelier.play.steps.length, 3, "a second half that can't be made leaves a whole set");
});

test("once its repairs are spent, a vocabulary set may lose a first question or two, never the whole set", () => {
  const floors = { discover: 8, play: 6, use: 6 }, of = (skill: "grammar" | "vocabulary", discover: number) => lastResort({ skill, size: { discover, play: 8, use: 8 } }, { ...floors, discover }).discover;
  assert.deepEqual([of("vocabulary", 8), of("vocabulary", 6), of("vocabulary", 4), of("grammar", 3)], [6, 5, 3, 3]);
});

test("gaps with two words that serve nowhere can't be answered by elimination", () => {
  const use = (choices: string[]) => ({ use: { steps: ["un bail", "une clé"].map((answer) => ({ moves: [{ kind: "type", answer, choices }] })) } }) as unknown as Atelier;
  assert.equal(spareWords(use(["un bail", "une clé", "un loyer", "une cour"])), true);
  assert.equal(spareWords(use(["un bail", "une clé", "un loyer"])), false);
});

test("a question that is only guessable may come back at the end, one that is wrong never does", () => {
  const guess = (id: string) => `${id} : moves[0] se devine sans lire la question (option plus longue) ; rends les options égales`;
  assert.deepEqual(onlyGuessable([guess("p1"), guess("p2"), "p2 : moves[0] : un correcteur sans corrigé accepte deux réponses", "use contient 5 steps, il en faut 8", guess("d3")]), ["p1", "d3"]);
});
