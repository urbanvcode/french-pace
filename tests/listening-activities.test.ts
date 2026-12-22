// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { listeningActivity } from "./fixtures/listening-activity";
import {
  modernListeningExercise as listeningExercise,
  approvedListeningReview,
} from "./fixtures/listening-modern";
import { assessListeningTask } from "../src/lib/listening-tasks";
import {
  activityGenerationPrompt,
  activityExerciseSignature,
  validateActivityExercise,
} from "../src/lib/schedule/activity-content";
import { scheduledActivityLink } from "../src/lib/schedule/activity-launch";
import {
  onDemandSchema,
  onDemandActivity,
} from "../src/lib/schedule/on-demand";
import {
  listeningTypes,
  validateListeningExercise,
} from "../src/lib/schedule/listening-content";

const testPath = path.join(
  mkdtempSync(path.join(tmpdir(), "frenchprep-listening-")),
  "test.db",
);
process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${testPath.replaceAll("\\", "/")}`;
const source = new DatabaseSync(process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE!, {
    readOnly: true,
  }),
  target = new DatabaseSync(testPath);
for (const row of source
  .prepare(
    "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END",
  )
  .all() as Array<{ sql: string }>)
  target.exec(row.sql);
source.close();
target.close();

test("scheduled listening launches in Activities and generation preserves the mission and deliverable", () => {
  assert.match(
    scheduledActivityLink(listeningActivity, "plan")!,
    /tab=activities/,
  );
  assert.equal(
    scheduledActivityLink(
      {
        ...listeningActivity,
        lessonDraft: {
          skill: "listening",
          theme: "Examen",
          level: "B1",
          exam: "tcf",
          listeningScope: "full",
        },
      },
      "plan",
    ),
    null,
  );
  const prompt = activityGenerationPrompt(listeningActivity, [], "variant");
  assert.match(prompt, /format racine est obligatoirement "listening"/);
  assert.match(prompt, /Résumé chronologique des options/);
  assert.match(prompt, /obligations de budget/);
  assert.match(prompt, /female ou male/);
  assert.equal(validateActivityExercise(listeningExercise).format, "listening");
  assert.notEqual(
    activityExerciseSignature(validateActivityExercise(listeningExercise)),
    activityExerciseSignature(
      validateActivityExercise({
        ...listeningExercise,
        turns: [
          ...listeningExercise.turns,
          { speakerId: "lea", text: "À samedi !" },
        ],
      }),
    ),
  );
});

test("listening rejects invented evidence, unknown speakers, duplicate questions and unsupported tasks", () => {
  for (const candidate of [
    {
      ...listeningExercise,
      questions: listeningExercise.questions.map((q) => ({
        ...q,
        evidence: "Un fait absent.",
      })),
    },
    {
      ...listeningExercise,
      turns: [{ speakerId: "unknown", text: "Bonjour." }],
    },
    {
      ...listeningExercise,
      speakers: [...listeningExercise.speakers, listeningExercise.speakers[0]],
    },
    {
      ...listeningExercise,
      questions: listeningExercise.questions.map((q) => ({ ...q, id: "same" })),
    },
    {
      ...listeningExercise,
      questions: listeningExercise.questions.map((q) => ({
        ...q,
        practiceFormat: "repair",
      })),
    },
  ])
    assert.throws(() => validateActivityExercise(candidate));
});

test("listening missions require their summary deliverable and dictation uses exact heard text", () => {
  const validated = validateActivityExercise(listeningExercise);
  if (validated.format !== "listening") throw new Error("Expected listening");
  assert.doesNotThrow(() =>
    validateListeningExercise(validated, listeningActivity),
  );
  assert.throws(
    () =>
      validateListeningExercise(
        {
          ...validated,
          questions: validated.questions.filter((q) => q.purpose !== "summary"),
        },
        listeningActivity,
      ),
    /livrable demande un résumé/,
  );
  const dictation = {
    ...listeningExercise,
    listeningType: "dictation",
    questions: listeningExercise.questions
      .filter((q) => q.responseType === "choice")
      .slice(0, 4)
      .map((q, index) => ({
        ...q,
        question: `Transcrivez la réplique ${index + 1}.`,
        practiceFormat: "typed_gap",
        responseType: "text",
        options: [],
        correctIndex: 0,
        expectedAnswer: listeningExercise.turns[index].text,
      })),
  };
  // A stored dictation still reads; a new draft can't be one, as its answers are typed.
  assert.doesNotThrow(() => validateListeningExercise(dictation as never));
  assert.throws(() => validateActivityExercise(dictation), /Réponses par clic uniquement/);
  assert.throws(
    () =>
      validateListeningExercise({
        ...dictation,
        questions: dictation.questions.map((q) => ({
          ...q,
          expectedAnswer: "Une phrase inventée.",
        })),
      } as never),
    /extrait exact/,
  );
});

test("all six listening activities are available on demand with format constraints", () => {
  const staged = validateActivityExercise({
    ...listeningExercise,
    scene: { setting: "cafe", description: "Une discussion au café" },
    turns: listeningExercise.turns.map((turn) => ({
      ...turn,
      emotion: "curious",
      pauseAfterMs: 450,
    })),
  });
  assert.equal(staged.format === "listening" && staged.scene?.setting, "cafe");
  assert.throws(() =>
    validateActivityExercise({
      ...listeningExercise,
      scene: { setting: "unknown", description: "Unknown scene" },
    }),
  );
  for (const listeningType of listeningTypes) {
    const input = {
      requestId: crypto.randomUUID(),
      dateKey: "2026-10-22",
      skill: "listening",
      format: "listening",
      level: "B1",
      minutes: 15,
      listeningType,
    };
    const activity = onDemandActivity(onDemandSchema.parse(input));
    assert.equal(activity.listeningType, listeningType);
    assert.equal(activity.requestedFormat, "listening");
    assert.match(
      activityGenerationPrompt(activity, [], "variant"),
      new RegExp(`TYPE CHOISI : ${listeningType}`),
    );
    assert.equal(
      onDemandSchema.safeParse({ ...input, format: "interactive" }).success,
      false,
    );
    assert.equal(
      onDemandSchema.safeParse({ ...input, skill: "grammar" }).success,
      false,
    );
  }
});

test("listening attempts generate, save, resume, correct and repeat without creating lessons", async () => {
  // Generated dialogues must sound spoken (checkSpokenDialogue); the shared
  // fixture's lines are quoted as evidence, so markers are appended after them.
  const endings = [" Ben, ça te va ?", " Bon, tu préfères quoi ?", " Du coup, on y va ?"];
  const spokenExercise = {
    ...listeningExercise,
    turns: listeningExercise.turns.map((turn, i) => ({
      ...turn,
      text: turn.text + (endings[i] || ""),
    })),
  };
  const { db } = await import("../src/lib/db");
  const service = await import("../src/lib/server/scheduled-activities");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Écoute",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-10-22",
      endDate: "2026-10-22",
      profileJson: "{}",
      summaryJson: "{}",
      days: {
        create: {
          dateKey: "2026-10-22",
          weekNumber: 1,
          dayLabel: "Jeudi",
          totalMinutes: 33,
          activitiesJson: JSON.stringify([listeningActivity]),
        },
      },
    },
  });
  assert.equal((await service.listScheduledActivities(schedule.id)).length, 1);
  let calls = 0;
  let reviews = 0;
  const input = {
    scheduleId: schedule.id,
    activityId: listeningActivity.id,
    requestId: crypto.randomUUID(),
    provider: "gemini" as const,
  };
  let audioPrepared = 0;
  const { attempt } = await service.generateActivityAttempt(
    input,
    async (prompt) => {
      if (prompt.startsWith("CONTRÔLE QUALITÉ")) {
        reviews++;
        assert.equal(
          await db.practiceSession.count(),
          0,
          "Do not publish or create practice before review passes",
        );
        return JSON.stringify({
          ...approvedListeningReview,
          answerSupport: reviews > 1,
          issues:
            reviews === 1
              ? ["La réponse doit être mieux justifiée par le dialogue."]
              : [],
        });
      }
      calls++;
      if (calls === 2)
        return JSON.stringify({
          ...spokenExercise,
          questions: spokenExercise.questions.map((q, i) =>
            i ? q : { ...q, evidence: "Une citation absente du dialogue." },
          ),
        });
      if (calls === 3)
        return JSON.stringify({
          ...spokenExercise,
          turns: spokenExercise.turns.map((turn, i) =>
            i ? turn : { ...turn, speakerId: "unknown" },
          ),
        });
      return calls === 1
        ? '{"format":"listening",'
        : JSON.stringify(spokenExercise);
    },
    async (exercise, onProgress) => {
      assert.equal(exercise.format, "listening");
      const snapshot = await service.activityGenerationProgress(
        input.requestId,
      );
      assert.equal(snapshot.stage, "audio");
      assert.ok(
        (
          await db.scheduledActivityAttempt.findUniqueOrThrow({
            where: { requestId: input.requestId },
          })
        ).generatedJson,
      );
      onProgress({
        stage: "synthesizing",
        completed: 2,
        total: exercise.turns.length,
        cachedTurns: 0,
        startedAt: Date.now(),
        speakerName: "Léa",
        engine: "qwen-1.7b",
        device: "gpu",
      });
      const duringAudio = await service.activityGenerationProgress(
        input.requestId,
      );
      assert.equal(duringAudio.audio?.completed, 2);
      assert.equal(duringAudio.audio?.device, "gpu");
      audioPrepared++;
    },
  );
  assert.equal(calls, 5);
  assert.equal(reviews, 2);
  assert.equal(
    audioPrepared,
    0,
    "Content generation must never initiate speech synthesis",
  );
  assert.equal(
    (await service.activityGenerationProgress(input.requestId)).stage,
    "ready",
  );
  const beforeSnapshot = await db.scheduledActivityAttempt.count();
  assert.equal(
    (await service.activityGenerationProgress(crypto.randomUUID())).stage,
    "queued",
  );
  assert.equal(
    await db.scheduledActivityAttempt.count(),
    beforeSnapshot,
    "Progress reads must not create or restart an activity",
  );
  assert.equal(attempt.exercise?.format, "listening");
  if (attempt.exercise?.format !== "listening")
    throw new Error("Missing audio exercise");
  assert.ok(!("correctIndex" in attempt.exercise.questions[0]));
  assert.ok(!("evidence" in attempt.exercise.questions[0]));
  assert.equal(await db.lesson.count(), 0);
  const same = await service.generateActivityAttempt(input, async () => {
    throw new Error("Must reuse");
  });
  assert.equal(same.attempt.id, attempt.id);
  const responses = Object.fromEntries(
    listeningExercise.questions.map((q) => [
      q.id,
      q.task
        ? JSON.stringify(
            q.task.kind === "chronology"
              ? { order: q.task.correctOrder }
              : { categories: q.task.correctCategories },
          )
        : q.responseType === "text"
          ? q.expectedAnswer || ""
          : q.options[q.correctIndex],
    ]),
  );
  await service.saveActivityResponses(attempt.id, responses, 0);
  const resumed = await service.activityAttemptView(attempt.id);
  assert.deepEqual(resumed.responses, responses);
  await assert.rejects(
    service.saveActivityResponses(attempt.id, responses, 0),
    /autre onglet/,
  );
  const feedback = {
    summary: "Vous avez compris les étapes et les contraintes.",
    nextStep: "Réécoutez les recommandations.",
    answers: listeningExercise.questions.map((q) => ({
      questionId: q.id,
      verdict: "correct",
      correction: q.task
        ? assessListeningTask(q.task, responses[q.id]).correction
        : q.responseType === "text"
          ? q.expectedAnswer
          : q.options[q.correctIndex],
      explanation: q.explanation,
      alternatives: [],
    })),
  };
  const wrong = structuredClone(feedback);
  wrong.answers[0].verdict = "incorrect";
  await assert.rejects(
    service.evaluateActivityAttempt(
      attempt.id,
      "manual",
      JSON.stringify(wrong),
    ),
    /choix enregistré/,
  );
  const evaluated = await service.evaluateActivityAttempt(
    attempt.id,
    "gemini",
    undefined,
    async (prompt) => {
      assert.match(prompt, /document sonore fourni/);
      return JSON.stringify(feedback);
    },
  );
  assert.equal(evaluated.attempt.status, "completed");
  assert.equal(
    (await service.activityHistory(schedule.id, listeningActivity.id)).length,
    1,
  );
  const repeated = await service.repeatActivityAttempt({
    sourceId: attempt.id,
    requestId: crypto.randomUUID(),
  });
  assert.notEqual(repeated.attempt.id, attempt.id);
  assert.deepEqual(repeated.attempt.responses, {});
  assert.equal(repeated.attempt.exercise?.format, "listening");
  assert.equal(await db.lesson.count(), 0);
});

after(async () => {
  const { db } = await import("../src/lib/db");
  await db.$disconnect();
});

test("on-demand listening permits transcription recognition in either response mode", () => {
  const input = {
    requestId: crypto.randomUUID(),
    dateKey: "2026-10-22",
    skill: "listening",
    format: "listening",
    listeningType: "chronology",
    level: "B1",
    minutes: 15,
    listeningQuestionMode: "mcq",
  };
  const parsed = onDemandSchema.parse(input);
  const activity = onDemandActivity(parsed);
  assert.equal(activity.listeningType, "chronology");
  assert.equal(activity.listeningQuestionMode, "mcq");
  assert.match(activityGenerationPrompt(activity, [], "mcq"), /QCM UNIQUEMENT/);
  assert.equal(
    onDemandSchema.safeParse({ ...input, listeningType: "dictation" }).success,
    true,
  );
  assert.equal(
    onDemandSchema.safeParse({
      ...input,
      listeningType: "dictation",
      listeningQuestionMode: "mixed",
    }).success,
    true,
  );
  const { listeningQuestionMode: _mode, ...legacy } = input;
  assert.equal(
    onDemandActivity(onDemandSchema.parse(legacy)).listeningQuestionMode,
    "mixed",
  );
});

test("on-demand listening saves multiple objectives and selects a compatible primary type", () => {
  const input = {
    requestId: crypto.randomUUID(),
    dateKey: "2026-10-22",
    skill: "listening",
    format: "listening",
    level: "B1",
    minutes: 15,
    listeningObjectives: ["dictation", "comparison", "details"],
  };
  const activity = onDemandActivity(onDemandSchema.parse(input));
  assert.deepEqual(activity.listeningObjectives, [
    "dictation",
    "comparison",
    "details",
  ]);
  assert.equal(activity.listeningType, "comparison");
  assert.match(activity.guidance!, /Comparer deux options/);
  assert.match(activity.guidance!, /Dictée courte/);
  // Legacy response-mode metadata remains readable after removal of the selector.
  assert.equal(
    onDemandSchema.safeParse({ ...input, listeningQuestionMode: "mcq" })
      .success,
    true,
  );
  assert.equal(
    onDemandSchema.safeParse({ ...input, listeningObjectives: [] }).success,
    false,
  );
  assert.equal(
    onDemandSchema.safeParse({
      ...input,
      listeningObjectives: ["details", "details"],
    }).success,
    false,
  );
});

test("on-demand listening refuses objectives the chosen document cannot carry", () => {
  const base = {
    requestId: "3b919f1e-fb3d-4988-a3a1-839d2b6dc618",
    dateKey: "2026-10-28",
    skill: "listening",
    format: "listening",
    level: "B1",
    minutes: 15,
  };
  assert.throws(
    () => onDemandSchema.parse({ ...base, listeningPresentation: "argument", listeningObjectives: ["details", "chronology"] }),
    /ne convient pas/,
  );
  assert.throws(
    () => onDemandSchema.parse({ ...base, listeningPresentation: "news", listeningObjectives: ["announcement"] }),
    /ne convient pas/,
  );
  assert.doesNotThrow(() =>
    onDemandSchema.parse({ ...base, listeningPresentation: "news", listeningObjectives: ["details", "chronology"] }),
  );
  assert.doesNotThrow(() =>
    onDemandSchema.parse({ ...base, listeningPresentation: "dialogue", listeningObjectives: ["announcement", "chronology"] }),
  );
});

test("a listening draft with invented labels keeps its dialogue: the labels are put right", () => {
  const draft = structuredClone(listeningExercise) as unknown as { turns: Record<string, unknown>[]; questions: Record<string, unknown>[] };
  draft.turns = draft.turns.map((turn, index) => ({ ...turn, intent: ["inform", "Propose", "explain", "decide"][index] }));
  draft.questions = draft.questions.map((question, index) => ({ ...question, listeningObjective: index === 0 ? "identify the date" : index === 1 ? "chronological order" : "details" }));
  const read = validateActivityExercise(draft, "listening") as unknown as { turns: { text: string; intent?: string }[]; questions: { listeningObjective?: string }[] };
  assert.deepEqual(read.turns.map((turn) => turn.intent), ["narrate", "propose", "narrate", "decide"]);
  assert.deepEqual(read.turns.map((turn) => turn.text), draft.turns.map((turn) => turn.text));
  // An unknown one is left out, never guessed; one that says what it is keeps its meaning.
  assert.deepEqual(read.questions.slice(0, 3).map((question) => question.listeningObjective), [undefined, "chronology", "details"]);
});
