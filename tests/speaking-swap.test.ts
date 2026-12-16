// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { speakingActivity, tcfSpeakingExercise } from "./fixtures/speaking-activity";
import {
  emptySpeakingProgress,
  modelOptionIndex,
  speakingScript,
  type PublicSpeakingExercise,
} from "../src/lib/schedule/speaking-content";
import {
  canSwapRoles,
  checkSpeakingSwap,
  emptySwapProgress,
  momentReady,
  speakingSwapPrompt,
  swappedExercise,
  swappedScript,
  type SpeakingSwap,
} from "../src/lib/schedule/speaking-swap";

const exercise = tcfSpeakingExercise;
const partnerLines = exercise.turns.map((turn) => turn.partnerFrench!);
const n = exercise.turns.length;

/** An adaptation as the AI would write it: the model way is the partner's line itself. */
function sampleSwap(): SpeakingSwap {
  return {
    role: "Vous êtes Camille, à l’accueil de l’association.",
    goal: "Renseigner la personne qui appelle.",
    activityMission: "Répondre aux questions sur l’atelier de cuisine.",
    turns: partnerLines.map((line, index) => {
      const words = line.split(" ");
      const key = words.slice(0, 3);
      return {
        intent: `Répondre ${index + 1}`,
        cueEnglish: "Answer the caller.",
        options: [
          { french: line, english: "model", fits: true, note: "Simple et direct." },
          { french: `Alors, ${line.charAt(0).toLocaleLowerCase("fr")}${line.slice(1)}`, english: "variant", fits: true, note: "Plus familier." },
          { french: "Je ne travaille pas ici.", english: "trap", fits: false, note: "Vous refusez d’aider." },
        ],
        keyPhrase: {
          french: key.join(" "),
          english: "key",
          tiles: key,
          distractors: ["xylophone", "zèbre"],
        },
        sayIt: "Souriez en le disant.",
      };
    }),
    phraseBank: Array.from({ length: 6 }, (_, index) => ({
      french: `Expression ${index + 1}`,
      english: `Phrase ${index + 1}`,
      use: "Pour accueillir.",
    })),
  };
}

test("only scenes with a partner line at every moment can be swapped", () => {
  assert.equal(canSwapRoles(exercise), true);
  assert.equal(canSwapRoles({ ...exercise, partner: undefined }), false);
  assert.equal(
    canSwapRoles({ ...exercise, turns: exercise.turns.map((turn, i) => (i === 2 ? { ...turn, partnerFrench: undefined } : turn)) }),
    false,
  );
});

test("swapped, the learner says each partner line; the partner leads with the learner's previous line and closes the scene", () => {
  const script = speakingScript(exercise);
  const { exercise: swapped, closing } = swappedExercise(exercise as PublicSpeakingExercise, script);
  assert.equal(swapped.turns.length, n, "no moment lost or invented");
  assert.equal(swapped.turns[0].partnerFrench, undefined, "the learner speaks first");
  for (let i = 1; i < n; i++)
    assert.equal(swapped.turns[i].partnerFrench, exercise.turns[i - 1].options[modelOptionIndex(exercise.turns[i - 1])].french);
  const last = exercise.turns[n - 1];
  assert.equal(closing?.french, last.options[modelOptionIndex(last)].french);
  // Lines only: one way, the partner's line as written, nothing to rebuild, no extras.
  for (const [i, turn] of swapped.turns.entries()) {
    assert.deepEqual(turn.options.map((o) => o.french), [partnerLines[i]]);
    assert.equal(turn.keyPhrase, undefined);
    assert.equal(turn.sayIt, undefined);
    assert.equal(turn.followUp, undefined);
    assert.equal(momentReady(turn, emptySwapProgress(n).turns[i]), true);
  }
  // The side panel keeps the original until the adaptation exists.
  assert.equal(swapped.role, exercise.role);
});

test("the swapped script keeps the order and recordings and flips who plays which side", () => {
  const script = speakingScript(exercise);
  const { exercise: swapped } = swappedExercise(exercise as PublicSpeakingExercise, script);
  const flipped = swappedScript(script, swapped, emptySwapProgress(n));
  assert.equal(flipped.length, script.length);
  flipped.forEach((line, index) => {
    assert.equal(line.speakerId, script[index].speakerId, "each line keeps its voice");
    assert.equal(line.audioIndex, script[index].audioIndex, "and its place in the recording");
    assert.equal(line.text, script[index].text);
    assert.equal(line.text, line.modelText, "as written, the recording still holds it");
  });
  // The learner's moments are the partner's lines, turn i; the other lines lead into the next moment.
  const mine = flipped.filter((line) => line.speakerId === "partner");
  assert.deepEqual(mine.map((line) => line.turn), [...Array(n).keys()]);
  const theirs = flipped.filter((line) => line.speakerId === "you");
  assert.deepEqual(theirs.map((line) => line.turn), [...Array(n).keys()].map((i) => i + 1));
  assert.equal(theirs.at(-1)!.turn, n, "the closing line comes after the last moment");
});

test("with the adaptation, a chosen variant replaces the learner's line and the panel speaks from the other side", () => {
  const adaptation = checkSpeakingSwap(sampleSwap(), partnerLines);
  const script = speakingScript(exercise);
  const { exercise: swapped } = swappedExercise(exercise as PublicSpeakingExercise, script, adaptation);
  assert.equal(swapped.role, adaptation.role);
  assert.equal(swapped.goal, adaptation.goal);
  assert.equal(swapped.activityMission, adaptation.activityMission);
  assert.equal(swapped.phraseBank.length, 6);
  const progress = emptySwapProgress(n);
  // Moment 2: the trap, then the variant.
  progress.turns[1] = { ...progress.turns[1], tried: [2, 1] };
  const flipped = swappedScript(script, swapped, progress);
  const line = flipped.find((item) => item.speakerId === "partner" && item.turn === 1)!;
  assert.match(line.text, /^Alors, /);
  assert.equal(line.modelText, partnerLines[1], "the recording still names the original line");
  assert.equal(line.intent, "Répondre 2");
  // Not ready until the key phrase is rebuilt or shown.
  assert.equal(momentReady(swapped.turns[1], progress.turns[1]), false);
  assert.equal(momentReady(swapped.turns[1], { ...progress.turns[1], revealed: true }), true);
});

test("the adaptation's model way must be the partner's line word for word, one moment per line", () => {
  const swap = sampleSwap();
  // Casing and spacing are forgiven, and the original spelling is restored for the audio.
  swap.turns[0].options[0].french = partnerLines[0].toLocaleUpperCase("fr");
  swap.turns[0].keyPhrase.french = swap.turns[0].keyPhrase.tiles.join(" ").toLocaleUpperCase("fr");
  swap.turns[0].keyPhrase.tiles = swap.turns[0].keyPhrase.tiles.map((tile) => tile.toLocaleUpperCase("fr"));
  assert.equal(checkSpeakingSwap(swap, partnerLines).turns[0].options[0].french, partnerLines[0]);
  const reworded = sampleSwap();
  reworded.turns[2].options[0].french = "Une tout autre réplique.";
  assert.throws(() => checkSpeakingSwap(reworded, partnerLines), /Moment 3/);
  const short = sampleSwap();
  short.turns.pop();
  assert.throws(() => checkSpeakingSwap(short, partnerLines), /exactement/);
  const noTrap = sampleSwap();
  noTrap.turns[0].options[2].fits = true;
  assert.throws(() => checkSpeakingSwap(noTrap, partnerLines), /piège/);
});

test("the prompt gives each moment the line to keep and what came before", () => {
  const prompt = speakingSwapPrompt(exercise, "B1");
  for (const line of partnerLines) assert.ok(prompt.includes(JSON.stringify(line).slice(1, -1)));
  assert.match(prompt, /MOT POUR MOT/);
  assert.match(prompt, new RegExp(`exactement ${n} moments`));
});

test("the swapped role keeps its own record: one AI call, and progress that never touches the original", async () => {
  const { db } = await import("../src/lib/db");
  const service = await import("../src/lib/server/speaking-swap");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Swap",
      track: "exam",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-12-01",
      endDate: "2026-12-01",
      profileJson: "{}",
      summaryJson: "{}",
    },
  });
  const original = JSON.stringify(emptySpeakingProgress(exercise));
  const attempt = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: speakingActivity.id,
      activityJson: JSON.stringify(speakingActivity),
      format: "speaking",
      generatedJson: JSON.stringify(exercise),
      responseJson: original,
      status: "in_progress",
      provider: "gemini",
    },
  });
  try {
    assert.deepEqual(await service.savedSpeakingSwap(attempt.id), { adaptation: null, progress: null });
    let calls = 0;
    const first = await service.adaptSpeakingSwap(attempt.id, "gemini", async () => {
      calls++;
      return JSON.stringify(sampleSwap());
    });
    await service.adaptSpeakingSwap(attempt.id, "gemini", async () => {
      calls++;
      return "{}";
    });
    assert.equal(calls, 1, "made once, then kept");
    const progress = emptySwapProgress(n);
    progress.turns[0].spoken = true;
    progress.stagesDone = ["build", "simulate"];
    const saved = await service.saveSpeakingSwapProgress(attempt.id, progress);
    assert.deepEqual(saved.stagesDone, ["build"], "Simuler keeps the exam's role");
    const stored = await service.savedSpeakingSwap(attempt.id);
    assert.deepEqual(stored.adaptation, first);
    assert.equal(stored.progress?.turns[0].spoken, true);
    await assert.rejects(
      service.saveSpeakingSwapProgress(attempt.id, emptySwapProgress(n - 1)),
      /incompatible/,
    );
    const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    assert.equal(row.responseJson, original, "the original role's progress is untouched");
  } finally {
    await db.studySchedule.delete({ where: { id: schedule.id } });
  }
});

after(async () => {
  const { db } = await import("../src/lib/db");
  await db.$disconnect();
});
