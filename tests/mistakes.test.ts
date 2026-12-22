// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterReview, comesBack, shuffleStep, type MistakeMeta } from "../src/lib/mistakes";
import type { AtelierStep } from "../src/lib/atelier/schema";
import { modernListeningExercise } from "./fixtures/listening-modern";

const meta = { misses: 1, wins: 0, lastWinKey: "", lastMissKey: "2026-12-22", dueKey: "2026-12-23" } as MistakeMeta;

test("a mistake is cleared on three different days, never on the day it was missed", () => {
  assert.equal(afterReview(meta, true, "2026-12-22").meta.wins, 0, "the same day proves nothing");
  const one = afterReview(meta, true, "2026-12-23");
  assert.deepEqual([one.meta.wins, one.meta.dueKey, one.beaten], [1, "2026-12-26", false]);
  assert.equal(afterReview(one.meta, true, "2026-12-23").meta.wins, 1, "once a day");
  const lost = afterReview(one.meta, false, "2026-12-26");
  assert.deepEqual([lost.meta.wins, lost.meta.misses, lost.meta.dueKey], [1, 2, "2026-12-27"]);
  const two = afterReview(lost.meta, true, "2026-12-27");
  assert.equal(afterReview(two.meta, true, "2027-01-03").beaten, true);
  assert.deepEqual([comesBack("2026-12-23", "2026-12-22"), comesBack("2026-12-26", "2026-12-23"), comesBack("2026-12-01", "2026-12-23")], ["demain", "dans 3 jours", "aujourd’hui"]);
});

test("choices change places and keep their key and notes", () => {
  const step: AtelierStep = { id: "q", point: "q", text: "", result: "r", moves: [{ kind: "choice", ask: "?", options: ["a", "b", "c", "d"], correct: 2, why: "w", wrong: ["na", "nb", "", "nd"] }] };
  const move = shuffleStep(step, "seed").moves[0];
  assert.ok(move.kind === "choice");
  assert.equal(move.options[move.correct], "c");
  assert.notDeepEqual(move.options, ["a", "b", "c", "d"]);
  move.options.forEach((option, index) => assert.equal(move.wrong![index], option === "c" ? "" : `n${option}`));
});

test("wrong answers of a finished activity are kept, asked again, cleared or put aside", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-mistakes-test-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { finishRound, markMistake, mistakesDueCount, mistakesIn, mistakesOverview, playRound, recordMistakes, seedMistakes, startRound } = await import("../src/lib/server/mistakes");
  try {
    // A listening attempt: the first choice question wrong, everything else right.
    const exercise = structuredClone(modernListeningExercise);
    const asked = exercise.questions.find((question) => question.responseType === "choice")!;
    const wrong = asked.options[(asked.correctIndex + 1) % asked.options.length];
    const row = {
      scheduleId: "s1",
      schemaVersion: 0,
      generatedJson: JSON.stringify(exercise),
      activityJson: JSON.stringify({ id: "a1", skill: "listening", title: "Choisir une sortie", minutes: 20 }),
      responseJson: JSON.stringify({ [asked.id]: wrong }),
      feedbackJson: JSON.stringify({ answers: exercise.questions.map((question) => ({ questionId: question.id, verdict: question.id === asked.id ? "incorrect" : "correct", correction: "x", explanation: "Parce que." })) }),
    };
    const found = mistakesIn(row, "2026-12-22");
    assert.equal(found.length, 1);
    assert.deepEqual([found[0].meta.given, found[0].meta.answer, found[0].meta.context[0].kind], [wrong, asked.options[asked.correctIndex], "audio"]);
    assert.equal(await recordMistakes(db, row, "2026-12-22"), 1);
    assert.equal(await recordMistakes(db, row, "2026-12-22"), 0, "the same question missed twice is one mistake");
    let overview = await mistakesOverview("2026-12-22");
    assert.deepEqual([overview.mistakes.length, overview.mistakes[0].misses, overview.due], [1, 2, 0]);
    assert.equal(await mistakesDueCount("2026-12-23"), 1);

    // Asked again at once; the key stays on the server until the answer is in.
    const round = await startRound(undefined, "2026-12-23");
    assert.equal(round.items[0].step.moves[0].correct, undefined);
    assert.equal(round.items[0].before, undefined);
    await assert.rejects(finishRound(round.id, "2026-12-23"), /toutes les questions/u);
    const at = round.items[0].step.moves[0].options!.indexOf(asked.options[asked.correctIndex]);
    const played = await playRound(round.id, { key: "m1.0", answer: String(at) });
    assert.equal(played.progress.answers["m1.0"].right, true);
    assert.equal(played.items[0].before, wrong, "last time's answer is told once this one is in");
    assert.equal((await startRound(undefined, "2026-12-23")).id, round.id, "a round left halfway is found again");
    const done = await finishRound(round.id, "2026-12-23");
    assert.deepEqual([done.result![0].won, done.result![0].wins, done.result![0].dueKey], [true, 1, "2026-12-26"]);
    assert.deepEqual((await finishRound(round.id, "2026-12-23")).result, done.result, "finished once");

    // Understood, back, then put aside as unfair: it never returns.
    const { id } = overview.mistakes[0];
    await markMistake(id, "understood", "2026-12-23");
    assert.equal((await mistakesOverview("2026-12-30")).due, 0);
    await markMistake(id, "active", "2026-12-23");
    assert.equal((await mistakesOverview("2026-12-23")).due, 1);
    const aside = await startRound([id], "2026-12-23");
    await markMistake(id, "unfair", "2026-12-23");
    assert.deepEqual((await finishRound(aside.id, "2026-12-23")).result, []);
    assert.equal(await recordMistakes(db, row, "2026-12-24"), 0);
    overview = await mistakesOverview("2026-12-30");
    assert.equal(overview.mistakes.length, 0);
    assert.equal(await seedMistakes("2026-12-30"), 0);
    assert.equal(await db.practiceSession.count({ where: { kind: "mistake_seed" } }), 1);
    await seedMistakes("2026-12-30");
    assert.equal(await db.practiceSession.count({ where: { kind: "mistake_seed" } }), 1, "the first visit happens once");
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
