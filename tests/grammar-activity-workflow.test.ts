import test from "node:test";
import assert from "node:assert/strict";
import { generateGrammarActivity } from "../src/lib/schedule/grammar-activity-workflow";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";

const activity = {
  id: "recall",
  title: "Le plus-que-parfait",
  skill: "grammar",
  minutes: 10,
};
function fixture() {
  return {
    format: "interactive",
    title: "Raconter les préparatifs",
    instructions: "Choisissez la forme adaptée à chaque contexte.",
    hints: [],
    questions: Array.from({ length: 6 }, (_, i) => ({
      id: `q${i + 1}`,
      questionType: ["form_choice", "contrast_choice", "sentence_correction"][
        Math.floor(i / 2)
      ],
      question: `Contexte ${i + 1} : complétez la phrase.`,
      practiceFormat: "choice",
      responseType: "choice",
      options: ["avait préparé", "a préparé", "préparera", "prépare"],
      correctIndex: 0,
      explanation: "Une action antérieure au repère passé.",
    })),
  };
}
function reviewed(exercise = fixture()) {
  return {
    exercise,
    checks: exercise.questions.map((q) => ({
      id: q.id,
      correctIndex: q.correctIndex,
      optionReasonsEnglish: ["Completed before the past reference point.", "Does not mark the required earlier event.", "Places the event in the future.", "Places the event in the present."],
      optionReasons: [
        "Action achevée avant le repère passé.",
        "Ne marque pas l’antériorité demandée.",
        "Situe le fait dans le futur.",
        "Situe le fait dans le présent.",
      ],
    })),
  };
}

test("one draft and independent editor produce six checked questions without another review cycle", async () => {
  const calls: string[] = [];
  const final = reviewed();
  final.exercise.questions[2].question = "Question corrigée par le professeur.";
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    async (_, phase) => {
      calls.push(phase);
      return JSON.stringify(phase === "content" ? fixture() : final);
    },
    validateActivityExercise,
  );
  assert.deepEqual(calls, ["content", "checking"]);
  assert.equal(result.format, "interactive");
  if (result.format !== "interactive") return;
  assert.equal(
    result.questions[2].question,
    final.exercise.questions[2].question,
  );
  assert.match(result.questions[2].explanation, /Situe le fait/);
  assert.equal(new Set(result.questions.map((q) => q.correctIndex)).size, 4);
  for (const q of result.questions) {
    assert.equal(q.options[q.correctIndex], "avait préparé");
    assert.match(q.explanation.split("\n")[q.correctIndex], /Action achevée/);
    assert.match(
      q.explanationEnglish.split("\n")[q.correctIndex],
      /Completed before/,
    );
  }
});

test("an inconsistent editor key gets one local correction and preserves the draft", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    async (_, phase) => {
      calls.push(phase);
      if (phase === "content") return JSON.stringify(fixture());
      const final = reviewed();
      if (calls.length === 2) final.checks[0].correctIndex = 2;
      return JSON.stringify(final);
    },
    validateActivityExercise,
  );
  assert.equal(result.format, "interactive");
  assert.deepEqual(calls, ["content", "checking", "checking"]);
});

test("persistent invalid editor output stops at three calls, never six complete cycles", async () => {
  let calls = 0;
  await assert.rejects(
    generateGrammarActivity(
      "Mission",
      activity,
      async (_, phase) => {
        calls++;
        return JSON.stringify(
          phase === "content" ? fixture() : { exercise: fixture(), checks: [] },
        );
      },
      validateActivityExercise,
    ),
  );
  assert.equal(calls, 3);
});

test("final deterministic quality checks still reject an edited exercise", async () => {
  let validated = 0;
  await assert.rejects(
    generateGrammarActivity(
      "Mission",
      activity,
      async (_, phase) =>
        JSON.stringify(phase === "content" ? fixture() : reviewed()),
      () => {
        validated++;
        throw new Error("Invalid final exercise");
      },
    ),
    /Invalid final exercise/,
  );
  assert.equal(validated, 2);
});

test("provider failure is not treated as another authoring attempt", async () => {
  let calls = 0;
  await assert.rejects(
    generateGrammarActivity(
      "Mission",
      activity,
      async () => {
        calls++;
        throw new Error("Connection lost");
      },
      validateActivityExercise,
    ),
    /Connection lost/,
  );
  assert.equal(calls, 1);
});

test("scheduled grammar generation saves the independently edited exercise in two calls", async () => {
  const { db } = await import("../src/lib/db");
  const { generateActivityAttempt } =
    await import("../src/lib/server/scheduled-activities");
  const schedule = await db.studySchedule.create({
    data: {
      title: "Workflow verification",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-10-28",
      endDate: "2026-10-29",
      profileJson: "{}",
      summaryJson: "{}",
      days: {
        create: {
          dateKey: "2026-10-28",
          weekNumber: 1,
          dayLabel: "Mercredi",
          totalMinutes: 10,
          activitiesJson: JSON.stringify([activity]),
        },
      },
    },
  });
  let calls = 0;
  try {
    const result = await generateActivityAttempt(
      {
        scheduleId: schedule.id,
        activityId: activity.id,
        requestId: crypto.randomUUID(),
        provider: "codex-cli",
      },
      async (prompt) => {
        calls++;
        assert.doesNotMatch(prompt, /REVUE RÉDACTIONNELLE INDÉPENDANTE/);
        return JSON.stringify(calls === 1 ? fixture() : reviewed());
      },
    );
    assert.equal(calls, 2);
    assert.equal(result.attempt.status, "in_progress");
    const saved = await db.scheduledActivityAttempt.findUniqueOrThrow({
      where: { id: result.attempt.id },
    });
    assert.equal(JSON.parse(saved.generatedJson).questions.length, 6);
  } finally {
    await db.studySchedule.delete({ where: { id: schedule.id } });
  }
});
