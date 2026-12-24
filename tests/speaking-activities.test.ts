// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  speakingActivity,
  tcfSpeakingExercise,
  tefSpeakingExercise,
} from "./fixtures/speaking-activity";
import {
  activityExerciseSignature,
  activityGenerationPrompt,
  compactRecentExercise,
  validateActivityExercise,
} from "../src/lib/schedule/activity-content";
import {
  checkedSpeakingProgress,
  emptySpeakingProgress,
  mergeSpeakingProgress,
  modelOptionIndex,
  normalizeSpeakingTaskMetadata,
  scoreSpeakingExercise,
  speakingExerciseSchema,
  speakingMomentReady,
  speakingScript,
  spokenChunks,
  validateSpeakingExercise,
} from "../src/lib/schedule/speaking-content";
import {
  activitySpeakingTask,
  speakingTaskCatalog,
  speakingTaskSpec,
  speakingFormatReminder,
} from "../src/lib/schedule/speaking-task";
import {
  generateActivityJson,
  activityRepairPrompt,
} from "../src/lib/schedule/activity-generation";
import { supportsScheduledPractice } from "../src/lib/schedule/activity-launch";
import {
  onDemandActivity,
  onDemandSchema,
} from "../src/lib/schedule/on-demand";
import { depthLadderGuidance } from "../src/lib/schedule/depth-ladder";
import { activityAudioExercise } from "../src/lib/activity-audio-exercise";
import {
  activityAudioScenario,
  dialogueBlocks,
} from "../src/lib/server/activity-audio-versions";
import { activityVoiceCast } from "../src/lib/activity-voice-cast";
import { reviewActivityEditorial } from "../src/lib/schedule/activity-editorial";
import { checkSpeakingNotes } from "../src/lib/speaking-notes";

test("planned speaking review uses the oral contract and checks replies against the English cue", async () => {
  await reviewActivityEditorial(
    tcfSpeakingExercise,
    {
      ...speakingActivity,
      brief: {
        version: "brief-v1",
        threadId: "oral",
        dayRole: "output",
        theme: "Cuisine",
        targets: { words: [] },
        operation: "produce",
        sourceActivityIds: [],
        successEvidence: "Poser des questions précises.",
      },
    },
    async (prompt) => {
      assert.match(prompt, /CONTRAT D’EXPRESSION ORALE/);
      assert.match(prompt, /format racine speaking est obligatoire/);
      assert.match(prompt, /cueEnglish/);
      assert.match(prompt, /scénario fictif/);
      assert.doesNotMatch(
        prompt,
        /CONTRAT DE CETTE ÉTAPE : formats sans saisie uniquement/,
      );
      return JSON.stringify({ approved: true, issues: [], critical: false });
    },
  );
});

test("the editorial review sees the day's source documents, so their facts are not called invented", async () => {
  let seen = "";
  await reviewActivityEditorial(
    tcfSpeakingExercise,
    speakingActivity,
    async (prompt) => {
      seen = prompt;
      return JSON.stringify({ approved: true, issues: [], critical: false });
    },
    [],
    "Mme Diallo : les portions de viande étaient souvent peu terminées.",
  );
  assert.match(seen, /DOCUMENTS SOURCE DU JOUR/);
  assert.match(seen, /portions de viande étaient souvent peu terminées/);
  assert.match(seen, /ne le signale jamais comme inventé/);
});

test("speaking task metadata comes from the selected planner task when the model writes a consigne", () => {
  for (const fixture of [tcfSpeakingExercise, tefSpeakingExercise]) {
    const activity = { ...speakingActivity, speakingTask: fixture.task };
    const value = {
      ...fixture,
      task: "Répondez aux questions de votre interlocuteur.",
    };
    assert.throws(() => validateActivityExercise(value));
    const normalized = normalizeSpeakingTaskMetadata(value, activity);
    const exercise = validateActivityExercise(normalized);
    assert.deepEqual(exercise, fixture);
    assert.equal(value.task, "Répondez aux questions de votre interlocuteur.");
    assert.deepEqual(
      validateActivityExercise(
        normalizeSpeakingTaskMetadata(
          { ...fixture, task: undefined },
          activity,
        ),
      ),
      fixture,
    );
  }
  const legacy: typeof speakingActivity = {
    ...speakingActivity,
    speakingTask: undefined,
    lessonDraft: {
      skill: "speaking",
      level: "B1",
      theme: "Déménagement",
      exam: "tcf",
      task: "task2",
    },
  };
  assert.deepEqual(
    validateActivityExercise(
      normalizeSpeakingTaskMetadata(
        { ...tcfSpeakingExercise, task: "Racontez votre expérience." },
        legacy,
      ),
    ),
    tcfSpeakingExercise,
  );
  assert.equal(normalizeSpeakingTaskMetadata(null, speakingActivity), null);
  const other = { ...tcfSpeakingExercise, task: "Une consigne" };
  assert.equal(
    normalizeSpeakingTaskMetadata(other, {
      ...speakingActivity,
      skill: "listening",
    }),
    other,
  );
  assert.equal(
    normalizeSpeakingTaskMetadata(tefSpeakingExercise, speakingActivity),
    tefSpeakingExercise,
  );
  assert.throws(
    () => validateSpeakingExercise(tefSpeakingExercise, speakingActivity),
    /tâche orale/,
  );
  const malformed = {
    ...tcfSpeakingExercise,
    task: { exam: "invalid", task: "task2" },
  };
  assert.throws(() =>
    validateActivityExercise(
      normalizeSpeakingTaskMetadata(malformed, speakingActivity),
    ),
  );
  assert.match(
    activityGenerationPrompt(speakingActivity, [], "metadata"),
    /"task":\{"exam":"tcf","task":"task2"\}/,
  );
});

test("speaking validation requires two natural ways, one trap and a key phrase from the model", () => {
  for (const fixture of [tcfSpeakingExercise, tefSpeakingExercise])
    assert.equal(validateActivityExercise(fixture).format, "speaking");
  const change = (mutate: (draft: typeof tcfSpeakingExercise) => void) => {
    const draft = structuredClone(tcfSpeakingExercise);
    mutate(draft);
    assert.throws(() => validateActivityExercise(draft));
  };
  change((draft) => {
    draft.turns[0].options.forEach((option) => (option.fits = false));
  });
  change((draft) => {
    draft.turns[0].options.forEach((option) => (option.fits = true));
  });
  change((draft) => {
    draft.turns[0].options[1] = { ...draft.turns[0].options[0] };
  });
  change((draft) => {
    draft.turns[0].keyPhrase = {
      french: "Je voudrais proposer",
      tiles: ["Je", "voudrais", "proposer"],
      distractors: [],
    };
  });
  change((draft) => {
    draft.turns[0].options.pop();
  });
  change((draft) => {
    draft.turns[0].keyPhrase.tiles.reverse();
  });
  change((draft) => {
    draft.turns[0].keyPhrase.distractors.push(
      draft.turns[0].keyPhrase.tiles[0],
    );
  });
  change((draft) => {
    draft.phraseBank = draft.phraseBank.slice(0, 5);
  });
  change((draft) => {
    draft.checklist = draft.checklist.slice(0, 3);
  });
  change((draft) => {
    draft.task.task = "unknown";
  });
  change((draft) => {
    delete draft.turns[0].partnerFrench;
  });
  assert.throws(() =>
    validateSpeakingExercise(tefSpeakingExercise, speakingActivity),
  );
  const monologue = {
    ...tcfSpeakingExercise,
    partner: undefined,
    task: { exam: "tcf" as const, task: "task3" },
    turns: tcfSpeakingExercise.turns.map(
      ({ partnerFrench, partnerEnglish, ...turn }) => turn,
    ),
  };
  assert.equal(validateActivityExercise(monologue).format, "speaking");
});

test("activities saved before variants upgrade to one natural way and two traps", () => {
  const legacy = {
    ...tcfSpeakingExercise,
    turns: tcfSpeakingExercise.turns.map((turn) => {
      const { intent, sayIt, ...rest } = turn;
      void intent;
      void sayIt;
      return {
        ...rest,
        options: turn.options.map(({ french, english }) => ({
          french,
          english,
        })),
        correctIndex: modelOptionIndex(turn),
        why: "Formulation polie et précise.",
      };
    }),
  };
  const upgraded = validateActivityExercise(legacy);
  if (upgraded.format !== "speaking") throw new Error("Missing speaking");
  const turn = upgraded.turns[0];
  assert.equal(turn.options.filter((option) => option.fits).length, 1);
  assert.equal(
    turn.options[modelOptionIndex(turn)].note,
    "Formulation polie et précise.",
  );
  assert.equal(turn.intent, tcfSpeakingExercise.turns[0].cueEnglish);
  const progress = checkedSpeakingProgress(upgraded, {
    turns: upgraded.turns.map(() => ({
      choice: null,
      tiles: [],
      tilesCorrect: false,
      tilesChecked: false,
      revealed: false,
    })),
    selfChecks: [false, false, false, false],
    stagesDone: ["build"],
  });
  assert.deepEqual(progress.turns[0].tried, []);
  assert.equal(progress.turns[0].spoken, false);
});

test("oral catalog and older planner drafts resolve each task and exam", () => {
  for (const exam of ["tcf", "tef", "general"] as const)
    for (const task of speakingTaskCatalog[exam].tasks) {
      assert.equal(speakingTaskSpec({ exam, task: task.id }).id, task.id);
      assert.deepEqual(
        activitySpeakingTask({
          ...speakingActivity,
          speakingTask: { exam, task: task.id },
        }),
        { exam, task: task.id },
      );
      assert.deepEqual(
        activitySpeakingTask({
          ...speakingActivity,
          speakingTask: undefined,
          lessonDraft: {
            skill: "speaking",
            theme: "Oral",
            level: "B1",
            exam,
            task: task.id,
          },
        }),
        { exam, task: task.id },
      );
    }
  const legacy = (exam: string, instructions: string) =>
    activitySpeakingTask({
      ...speakingActivity,
      speakingTask: undefined,
      lessonDraft: {
        skill: "speaking",
        theme: "Oral",
        level: "B1",
        exam,
        instructions,
      },
    });
  assert.equal(legacy("tcf", "Défendez votre point de vue").task, "task3");
  assert.equal(legacy("tcf", "Tâche 3").task, "task3");
  assert.equal(legacy("tef", "Section B").task, "sectionB");
  assert.equal(legacy("tef", "Convaincre un ami").task, "sectionB");
  assert.equal(legacy("general", "Raconter une expérience").task, "story");
  assert.equal(speakingTaskSpec({ exam: "tcf", task: "task2" }).prepSec, 120);
  assert.equal(
    speakingTaskSpec({ exam: "tef", task: "sectionB" }).timeSec,
    600,
  );
  assert.ok(supportsScheduledPractice(speakingActivity));
  for (const category of ["simulation", "exam"])
    assert.equal(
      supportsScheduledPractice({ ...speakingActivity, category }),
      false,
    );
});

test("speaking generation and one repair retain the final format reminder", async () => {
  const prompt = activityGenerationPrompt(speakingActivity, [], "variant");
  assert.ok(prompt.endsWith(speakingFormatReminder(speakingActivity)));
  assert.match(prompt, /B1/);
  assert.ok(
    activityRepairPrompt(speakingActivity, "tiles", "draft", prompt).endsWith(
      speakingFormatReminder(speakingActivity),
    ),
  );
  let calls = 0;
  const result = await generateActivityJson(
    prompt,
    speakingActivity,
    async (repair, repairing) => {
      calls++;
      assert.equal(repairing, calls > 1);
      if (calls === 1)
        return JSON.stringify({
          ...tcfSpeakingExercise,
          turns: tcfSpeakingExercise.turns.map((turn) => ({
            ...turn,
            options: turn.options.map((option) => ({ ...option, fits: false })),
          })),
        });
      assert.ok(repair.endsWith(speakingFormatReminder(speakingActivity)));
      return JSON.stringify(tcfSpeakingExercise);
    },
    validateActivityExercise,
  );
  assert.equal(calls, 2);
  assert.equal(result.format, "speaking");
  assert.ok("turns" in compactRecentExercise(tcfSpeakingExercise));
  assert.notEqual(
    activityExerciseSignature(tcfSpeakingExercise),
    activityExerciseSignature(tefSpeakingExercise),
  );
  assert.match(
    depthLadderGuidance(speakingActivity, [{ exercise: tcfSpeakingExercise }]),
    /Deux tiers.*un tiers/,
  );
  const deeper = depthLadderGuidance(speakingActivity, [
    {
      exercise: tcfSpeakingExercise,
      verdicts: {
        "turn-0": "incorrect",
        "turn-1": "correct",
        "revealed:2": "revealed",
        "unchecked:1": "unchecked",
      },
    },
  ]);
  assert.match(deeper, /choisi le piège/);
  assert.match(deeper, /Question 1/);
  assert.doesNotMatch(deeper, /Question 2/);
  assert.ok(deeper.includes(tcfSpeakingExercise.turns[2].keyPhrase.french));
  assert.ok(deeper.includes(tcfSpeakingExercise.checklist[1]));
  assert.match(deeper, /n’a pas su reconstruire/);
});

test("custom speaking requires matching skill, format and task", () => {
  const input = {
    requestId: randomUUID(),
    dateKey: "2026-11-02",
    skill: "speaking",
    format: "speaking",
    speakingExam: "tef",
    speakingTask: "sectionA",
    level: "B1",
    minutes: 20,
  };
  assert.deepEqual(onDemandActivity(onDemandSchema.parse(input)).speakingTask, {
    exam: "tef",
    task: "sectionA",
  });
  for (const patch of [
    { format: "interactive" },
    { skill: "reading" },
    { speakingTask: "task2" },
  ])
    assert.equal(
      onDemandSchema.safeParse({ ...input, ...patch }).success,
      false,
    );
});

test("scoring counts first-try ways and memory rebuilds; traps, reveals and self-checks earn nothing", () => {
  const exercise = tcfSpeakingExercise;
  const model = (index: number) => modelOptionIndex(exercise.turns[index]);
  const trap = (index: number) =>
    exercise.turns[index].options.findIndex((option) => !option.fits);
  const progress = emptySpeakingProgress(exercise);
  progress.turns = exercise.turns.map((turn, index) => ({
    tried: [model(index)],
    tiles: turn.keyPhrase.tiles.map((_, id) => id),
    tilesCorrect: false,
    tilesChecked: true,
    revealed: false,
    spoken: index < 2,
  }));
  const correct = scoreSpeakingExercise(exercise, progress);
  assert.equal(correct.score, 12);
  assert.equal(correct.spoken, 2);
  progress.turns[0].tried = [trap(0), model(0)];
  progress.turns[1].tiles.reverse();
  progress.turns[2].revealed = true;
  progress.turns[3].tilesCorrect = true;
  progress.turns[3].tiles = [];
  progress.selfChecks.fill(true);
  const scored = scoreSpeakingExercise(exercise, progress);
  assert.equal(scored.score, 8);
  assert.equal(scored.firstTry, 5);
  assert.deepEqual(scored.revealedTurns, [2]);
  assert.deepEqual(scored.uncheckedChecks, []);
  assert.deepEqual(scored.selfChecks, [true, true, true, true]);
  assert.equal(scored.answers[0].verdict, "incorrect");
  assert.equal(scored.answers[0].alternatives.length, 1);
  // The script follows the learner's own choice of natural way.
  const variant = exercise.turns[4].options.findIndex(
    (option, index) => option.fits && index !== model(4),
  );
  progress.turns[4].tried = [variant];
  const line = speakingScript(exercise, progress).find(
    (item) => item.turn === 4 && item.speakerId === "you",
  )!;
  assert.equal(line.text, exercise.turns[4].options[variant].french);
  assert.equal(line.modelText, exercise.turns[4].options[model(4)].french);
  progress.turns[0].tiles = [999];
  assert.throws(() => checkedSpeakingProgress(exercise, progress));
  progress.turns[0].tiles = [];
  progress.turns[0].tried = [model(0), trap(0)];
  assert.throws(() => checkedSpeakingProgress(exercise, progress));
});

test("cached audio positions stay aligned while moments are still open", () => {
  const full = speakingScript(tcfSpeakingExercise);
  const open = {
    turns: tcfSpeakingExercise.turns.map((turn, index) =>
      index < 2
        ? turn
        : {
            ...turn,
            options: turn.options.map(({ french, english }) => ({
              french,
              english,
            })),
          },
    ),
  };
  const page = speakingScript(open);
  assert.ok(page.length < full.length);
  for (const line of page) {
    const same = full.find(
      (item) => item.turn === line.turn && item.speakerId === line.speakerId,
    )!;
    assert.equal(line.audioIndex, same.audioIndex);
    assert.equal(line.audioIndex, full.indexOf(same));
  }
});

test("saves can add tries and reveals but never undo them", () => {
  const exercise = tcfSpeakingExercise;
  const trap = exercise.turns[0].options.findIndex((option) => !option.fits);
  const model = modelOptionIndex(exercise.turns[0]);
  const before = emptySpeakingProgress(exercise);
  before.turns[0].tried = [trap];
  before.turns[1].revealed = true;
  const next = emptySpeakingProgress(exercise);
  next.turns[0].tried = [model];
  const merged = mergeSpeakingProgress(exercise, before, next);
  assert.deepEqual(merged.turns[0].tried, [trap, model]);
  assert.equal(merged.turns[1].revealed, true);
  const again = emptySpeakingProgress(exercise);
  again.turns[0].tried = [0, 1, 2];
  assert.deepEqual(
    mergeSpeakingProgress(exercise, merged, again).turns[0].tried,
    [trap, model],
  );
});

test("speaking audio preserves dialogue order and records distinct learner answer choices", () => {
  const exercise = activityAudioExercise(tcfSpeakingExercise);
  const scenario = activityAudioScenario(tcfSpeakingExercise);
  const modelLines = speakingScript(tcfSpeakingExercise).map(
    (line) => line.modelText,
  );
  const choices = [
    ...new Set(
      tcfSpeakingExercise.turns.flatMap((turn) =>
        turn.options.map((option) => option.french.trim()),
      ),
    ),
  ];
  assert.equal(scenario.turns.length, modelLines.length + choices.length);
  assert.deepEqual(
    scenario.turns.slice(0, modelLines.length).map((turn) => turn.text),
    modelLines,
  );
  assert.deepEqual(
    scenario.turns
      .slice(modelLines.length)
      .map(({ speakerId, text }) => ({ speakerId, text })),
    choices.map((text) => ({ speakerId: "you", text })),
  );
  assert.deepEqual(
    activityAudioExercise(tcfSpeakingExercise, false).turns.map(
      (turn) => turn.text,
    ),
    modelLines,
  );
  const cast = activityVoiceCast(
    exercise.speakers,
    [
      {
        id: "female",
        name: "Camille",
        gender: "female",
        language: "fr",
        accent: "France",
      },
      {
        id: "male",
        name: "Marc",
        gender: "male",
        language: "fr",
        accent: "France",
      },
    ],
    {},
  );
  const blocks = dialogueBlocks(
    scenario.turns.map((turn) => ({
      text: turn.text,
      voiceId: cast[turn.speakerId],
    })),
  );
  assert.equal(blocks.flat()[0].voiceId, "female");
  assert.equal(blocks.flat()[1].voiceId, "male");
  assert.equal(
    blocks.flat()[1].text,
    tcfSpeakingExercise.turns[0].options[
      modelOptionIndex(tcfSpeakingExercise.turns[0])
    ].french,
  );
});

test("planned speaking generates, saves, resumes, finishes without AI and repeats in JSON storage", async () => {
  const { db } = await import("../src/lib/db");
  const service = await import("../src/lib/server/scheduled-activities");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Oral",
      track: "exam",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-02",
      endDate: "2026-11-02",
      profileJson: "{}",
      summaryJson: "{}",
      examType: "tcf",
      days: {
        create: {
          dateKey: "2026-11-02",
          weekNumber: 1,
          dayLabel: "Lundi",
          totalMinutes: 20,
          activitiesJson: JSON.stringify([speakingActivity]),
        },
      },
    },
  });
  let generationCalls = 0;
  const generated = await service.generateActivityAttempt(
    {
      scheduleId: schedule.id,
      activityId: speakingActivity.id,
      requestId: randomUUID(),
      provider: "gemini",
    },
    async (prompt) => {
      generationCalls++;
      return prompt.startsWith("REVUE RÉDACTIONNELLE")
        ? JSON.stringify({ approved: true, issues: [], critical: false })
        : JSON.stringify({
            ...tcfSpeakingExercise,
            task: "Répondez aux questions de votre interlocuteur.",
          });
    },
  );
  assert.equal(generated.attempt.status, "in_progress");
  assert.equal(generationCalls, 2);
  if (generated.attempt.exercise?.format !== "speaking")
    throw new Error("Missing speaking exercise");
  const hidden = generated.attempt.exercise.turns[0];
  assert.ok(
    hidden.options.every(
      (option) => !("fits" in option) && !("note" in option),
    ),
  );
  assert.ok(!("keyPhrase" in hidden));
  assert.ok(!("sayIt" in hidden));
  const trap = (index: number) =>
    tcfSpeakingExercise.turns[index].options.findIndex(
      (option) => !option.fits,
    );
  const model = (index: number) =>
    modelOptionIndex(tcfSpeakingExercise.turns[index]);
  const progress = emptySpeakingProgress(tcfSpeakingExercise);
  progress.turns[0].tried = [trap(0)];
  await service.saveActivityResponses(generated.attempt.id, progress, 0);
  let resumed = await service.activityAttemptView(generated.attempt.id);
  if (resumed.exercise?.format !== "speaking")
    throw new Error("Missing speaking exercise");
  // A tried trap explains itself; untried ways stay open.
  assert.equal(resumed.exercise.turns[0].options[trap(0)].fits, false);
  assert.equal(resumed.exercise.turns[0].options[model(0)].fits, undefined);
  assert.equal(resumed.exercise.turns[0].keyPhrase, undefined);
  // A later step opened early asks for the model lines, one per moment; the attempt itself still hides them.
  assert.deepEqual(
    (await service.speakingModelLines(generated.attempt.id)).map((line) => line.french),
    resumed.exercise.turns.map((turn, index) => turn.options[model(index)].french),
  );
  await assert.rejects(
    service.saveActivityResponses(generated.attempt.id, progress, 0),
    /autre onglet/,
  );
  progress.turns[0].tried = [trap(0), model(0)];
  await service.saveActivityResponses(generated.attempt.id, progress, 1);
  resumed = await service.activityAttemptView(generated.attempt.id);
  if (resumed.exercise?.format !== "speaking")
    throw new Error("Missing speaking exercise");
  assert.ok(resumed.exercise.turns[0].keyPhrase);
  assert.ok(resumed.exercise.turns[0].options.every((option) => option.note));
  await assert.rejects(
    service.evaluateActivityAttempt(generated.attempt.id, "gemini"),
    /chaque moment/,
  );
  progress.turns = tcfSpeakingExercise.turns.map((turn, index) => ({
    // A later save cannot erase the earlier trap.
    tried: [model(index)],
    tiles: turn.keyPhrase.tiles.map((_, id) => id),
    tilesCorrect: true,
    tilesChecked: true,
    revealed: false,
    spoken: true,
  }));
  progress.selfChecks[0] = true;
  progress.stagesDone = ["build", "repeat", "roleplay", "simulate"];
  await service.saveActivityResponses(generated.attempt.id, progress, 2);
  const result = await service.evaluateActivityAttempt(
    generated.attempt.id,
    "gemini",
    undefined,
    async () => {
      throw new Error("No AI evaluation permitted");
    },
  );
  assert.equal(result.attempt.status, "completed");
  assert.equal(result.attempt.feedback.score, 11, "first trap is preserved");
  assert.equal(result.attempt.feedback.firstTry, 5);
  assert.equal(result.attempt.feedback.spoken, 6);
  assert.equal(result.attempt.feedback.selfChecks[0], true);
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: generated.attempt.id },
  });
  assert.equal(
    (
      await db.practiceSession.findUniqueOrThrow({
        where: { id: row.practiceSessionId! },
      })
    ).score,
    11,
  );
  const repeated = await service.repeatActivityAttempt({
    sourceId: row.id,
    requestId: randomUUID(),
  });
  assert.deepEqual(
    repeated.attempt.speakingProgress,
    emptySpeakingProgress(tcfSpeakingExercise),
  );
  await assert.rejects(
    service.saveActivityResponses(row.id, progress, 3),
    /modifiée/,
  );
  const { resetGranularData } =
    await import("../src/lib/server/granular-data-reset");
  await db.$transaction((tx) => resetGranularData(tx, "speaking-results"));
  assert.equal(
    await db.scheduledActivityAttempt.count({ where: { id: row.id } }),
    0,
  );
  assert.equal(
    await db.scheduledActivityAttempt.count({
      where: { id: repeated.attempt.id },
    }),
    1,
  );
  await db.$transaction((tx) => resetGranularData(tx, "speaking"));
  assert.equal(
    await db.scheduledActivityAttempt.count({ where: { format: "speaking" } }),
    0,
  );
  assert.equal(
    await db.practiceSession.count({ where: { kind: "scheduled_activity" } }),
    0,
  );
});

const sampleNotes = {
  grammar: [
    {
      text: "Pourriez-vous",
      title: "Le conditionnel de politesse",
      explanation: "Pouvoir au conditionnel adoucit une demande.",
    },
    {
      text: "Combien coûte",
      title: "La question avec combien",
      explanation: "Combien + verbe pour demander un prix.",
    },
  ],
  vocabulary: [
    { french: "horaires", english: "timetable" },
    { french: "atelier", english: "workshop" },
    { french: "ingrédients", english: "ingredients" },
    { french: "inscription", english: "registration" },
  ],
};

test("grammar and vocabulary notes must quote the activity", () => {
  const source =
    "Pourriez-vous préciser les horaires ? Combien coûte cet atelier ? Les ingrédients… conditions d’inscription.";
  assert.equal(checkSpeakingNotes(sampleNotes, source).grammar.length, 2);
  assert.throws(
    () =>
      checkSpeakingNotes(
        {
          ...sampleNotes,
          vocabulary: [
            ...sampleNotes.vocabulary,
            { french: "tablier", english: "apron" },
          ],
        },
        source,
      ),
    /tablier/,
  );
});

test("speaking notes are prepared once per activity version and reused", async () => {
  const { db } = await import("../src/lib/db");
  const service = await import("../src/lib/server/speaking-notes");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Notes",
      track: "exam",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-03",
      endDate: "2026-11-03",
      profileJson: "{}",
      summaryJson: "{}",
    },
  });
  const attempt = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: speakingActivity.id,
      activityJson: JSON.stringify(speakingActivity),
      format: "speaking",
      generatedJson: JSON.stringify(tcfSpeakingExercise),
      status: "in_progress",
      provider: "gemini",
    },
  });
  assert.equal(await service.savedSpeakingNotes(attempt.id), null);
  let calls = 0;
  const first = await service.speakingNotes(attempt.id, "gemini", async () => {
    calls++;
    return JSON.stringify(sampleNotes);
  });
  assert.equal(first.vocabulary.length, 4);
  await service.speakingNotes(attempt.id, "gemini", async () => {
    calls++;
    return "{}";
  });
  assert.equal(calls, 1);
  assert.deepEqual(await service.savedSpeakingNotes(attempt.id), first);
  await db.studySchedule.delete({ where: { id: schedule.id } });
});

after(async () => {
  const { db } = await import("../src/lib/db");
  await db.$disconnect();
});

test("a second expression is rebuilt like the first, counts in the score and keeps the moment open until done", () => {
  const original = tcfSpeakingExercise.turns[0];
  const at = modelOptionIndex(original);
  const phrase = "connaître le prix de l’atelier";
  const first = {
    ...original,
    options: original.options.map((option, position) =>
      position === at ? { ...option, french: `${option.french} Je voudrais aussi ${phrase}.` } : option,
    ),
    keyPhrase2: { french: phrase, tiles: phrase.split(" "), distractors: ["zèbre"] },
  };
  const exercise = { ...tcfSpeakingExercise, turns: tcfSpeakingExercise.turns.map((turn, index) => (index === 0 ? first : turn)) };
  validateSpeakingExercise(exercise);
  assert.throws(
    () => validateSpeakingExercise({ ...exercise, turns: [{ ...first, keyPhrase2: { ...first.keyPhrase, distractors: [] } }, ...exercise.turns.slice(1)] }),
    /deux endroits différents/u,
  );
  const progress = emptySpeakingProgress(exercise);
  progress.turns[0] = { ...progress.turns[0], tried: [modelOptionIndex(first)], tiles: first.keyPhrase.tiles.map((_, id) => id), tilesChecked: true };
  assert.equal(speakingMomentReady(exercise.turns[0], progress.turns[0]), false, "the second expression is still open");
  progress.turns[0].second = { tiles: [0, 1, 2, 3, 4], tilesCorrect: false, tilesChecked: true, revealed: false };
  assert.equal(speakingMomentReady(exercise.turns[0], progress.turns[0]), true);
  const score = scoreSpeakingExercise(exercise, progress);
  assert.equal(score.total, exercise.turns.length * 2 + 1);
  assert.equal(score.rebuilt, 2);
  const merged = mergeSpeakingProgress(exercise, { ...progress, turns: progress.turns.map((answer, index) => (index === 0 ? { ...answer, second: { ...answer.second!, revealed: true } } : answer)) }, progress);
  assert.equal(merged.turns[0].second?.revealed, true, "a reveal is never taken back");
});

test("Répéter takes a long line by its steps or sentences; a short one stays whole", () => {
  assert.deepEqual(spokenChunks("Bonjour, je voudrais un renseignement."), ["Bonjour, je voudrais un renseignement."]);
  const long =
    "Je pense que le télétravail aide beaucoup les équipes calmes. Par exemple, mon collègue avance plus vite quand il reste chez lui le mardi. Bref. Cela dit, il faut garder un jour commun au bureau pour parler des projets ensemble et rester informé.";
  assert.deepEqual(spokenChunks(long), [
    "Je pense que le télétravail aide beaucoup les équipes calmes.",
    "Par exemple, mon collègue avance plus vite quand il reste chez lui le mardi.",
    "Bref. Cela dit, il faut garder un jour commun au bureau pour parler des projets ensemble et rester informé.",
  ]);
  const parts = [
    { french: "Je pense que le télétravail aide beaucoup les équipes calmes. Par exemple, mon collègue avance plus vite quand il reste chez lui le mardi." },
    { french: "Bref. Cela dit, il faut garder un jour commun au bureau pour parler des projets ensemble et rester informé." },
  ];
  assert.deepEqual(spokenChunks(long, parts), parts.map((part) => part.french));
});
