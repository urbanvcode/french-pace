import test from "node:test";
import assert from "node:assert/strict";
import { generateGrammarActivity } from "../src/lib/schedule/grammar-activity-workflow";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { GRAMMAR_SECTION_KINDS, GRAMMAR_SECTION_LABELS, GRAMMAR_SECTION_SIZE, type GrammarSectionKind } from "../src/lib/schedule/grammar-sections";

const activity = {
  id: "recall",
  title: "Le plus-que-parfait",
  skill: "grammar",
  minutes: 40,
};
// Distinct words per part and question, so parts never look like copies.
const sentence = (kind: string, i: number, extra = "") =>
  `${extra}Léo ${kind}${i}alpha ${kind}${i}beta ${kind}${i}gamma ${kind}${i}delta ${kind}${i}epsilon.`;
const options = (kind: string, i: number) => [0, 1, 2, 3].map((k) => `${kind}${i}option${k}`);
function choice(kind: string, i: number, questionType: string, extra: Record<string, unknown> = {}) {
  return {
    id: `q${i}`,
    questionType,
    instruction: `Consigne ${kind} ${i}.`,
    sourceText: sentence(kind, i),
    question: `Consigne ${kind} ${i}. ${sentence(kind, i)}`,
    practiceFormat: "choice",
    responseType: "choice",
    options: options(kind, i),
    correctIndex: 0,
    explanation: "La forme convient au contexte.",
    ...extra,
  };
}
function section(kind: GrammarSectionKind) {
  const base = { format: "interactive", title: `Partie ${kind}`, activityMission: "Conseiller un collègue selon une condition.", instructions: "Répondez aux questions.", hints: [] };
  if (kind === "dialogue")
    return {
      ...base,
      questions: [
        {
          id: "q1",
          questionType: "dialogue_completion",
          question: "Complétez le dialogue.",
          practiceFormat: "conversation_gaps",
          responseType: "conversation",
          options: [],
          correctIndex: 0,
          explanation: "Chaque forme suit la condition.",
          turns: [
            { speaker: "A", french: "Si tu {{g1}} le studio, tu paierais plus.", english: "If you took the studio, you would pay more." },
            { speaker: "B", french: "Oui, mais si je {{g2}} en colocation, je partagerais tout.", english: "Yes, but if I lived in a flatshare, I would share everything." },
            { speaker: "A", french: "Si ton budget {{g3}}, tu pourrais choisir.", english: "If your budget grew, you could choose." },
            { speaker: "B", french: "Je {{g4}} demain si le dossier est prêt.", english: "I will sign tomorrow if the file is ready." },
          ],
          gaps: [1, 2, 3, 4].map((g) => ({ id: `g${g}`, options: [`d${g}a`, `d${g}b`, `d${g}c`, `d${g}d`], correctIndex: 0 })),
        },
        choice(kind, 2, "contextual_use"),
        choice(kind, 3, "contextual_use"),
      ],
    };
  const types: Record<string, string[]> = {
    story: ["contrast_choice", "contrast_choice", "contextual_use", "contextual_use"],
    meaning: ["contrast_choice", "contrast_choice", "transformation", "transformation"],
    form: ["form_choice", "form_choice", "form_choice", "form_choice"],
    listen: ["form_choice", "form_choice", "form_choice", "form_choice"],
    correct: ["error_detection", "error_detection", "sentence_correction", "sentence_correction"],
  };
  return {
    ...base,
    ...(kind === "story" ? { story: { title: "Le choix de Léo", text: `${sentence("storytext", 1)} ${sentence("storytext", 2)} ${sentence("storytext", 3)}` } } : {}),
    questions: types[kind].map((type, index) => {
      const i = index + 1;
      if (kind === "listen")
        return choice(kind, i, type, { sourceText: undefined, question: `Écoutez Léo, situation ${i}, et choisissez la phrase entendue.`, audioText: options(kind, i)[0] });
      if (type === "sentence_correction")
        return choice(kind, i, type, { errorSpan: `${kind}${i}gamma`, options: [`${kind}${i}fixed`, `${kind}${i}other`, `${kind}${i}third`, `${kind}${i}fourth`] });
      return choice(kind, i, type);
    }),
  };
}
function reviewed(exercise: ReturnType<typeof section>) {
  const questions = exercise.questions as { id: string; responseType: string; correctIndex: number; gaps?: { id: string; correctIndex: number }[] }[];
  const reasons = ["Bonne forme pour ce contexte.", "Ne suit pas la condition posée.", "Change le moment de l’action.", "Change le degré de certitude."];
  return {
    exercise,
    checks: questions
      .filter((q) => q.responseType === "choice")
      .map((q) => ({ id: q.id, correctIndex: q.correctIndex, optionReasons: reasons, optionReasonsEnglish: ["Right form here.", "Ignores the condition.", "Changes the time.", "Changes the certainty."] })),
    gapChecks: questions.flatMap((q) => (q.gaps || []).map((gap) => ({ id: gap.id, correctIndex: gap.correctIndex, optionReasons: reasons }))),
  };
}
const kindOf = (prompt: string) => GRAMMAR_SECTION_KINDS.find((kind) => prompt.includes(`(code ${kind})`))!;
const author = (calls: string[], edit: (kind: GrammarSectionKind, count: number) => unknown = (kind) => reviewed(section(kind))) =>
  async (prompt: string, phase: "content" | "checking") => {
    const kind = kindOf(prompt);
    calls.push(`${phase}:${kind}`);
    return JSON.stringify(phase === "content" ? section(kind) : edit(kind, calls.filter((call) => call === `checking:${kind}`).length));
  };

test("a 40-minute grammar activity is four different parts, each drafted and independently edited", async () => {
  const calls: string[] = [];
  const plan: GrammarSectionKind[] = ["story", "form", "dialogue", "correct"];
  const result = await generateGrammarActivity("Mission", activity, author(calls), validateActivityExercise, { plan });
  assert.equal(calls.length, 8);
  for (const kind of plan) assert.deepEqual(calls.filter((call) => call.endsWith(`:${kind}`)), [`content:${kind}`, `checking:${kind}`]);
  assert.equal(result.format, "interactive");
  if (result.format !== "interactive") return;
  assert.equal(result.questions.length, plan.reduce((total, kind) => total + GRAMMAR_SECTION_SIZE[kind], 0));
  assert.deepEqual([...new Set(result.questions.map((q) => q.section))], plan.map((kind) => GRAMMAR_SECTION_LABELS[kind]));
  assert.equal(new Set(result.questions.map((q) => q.id)).size, result.questions.length);
  assert.match(result.questions[0].id, /^s1-/);
  assert.ok(result.story, "the story part keeps its story");
  assert.match(result.instructions, /4 parties/);
  const dialogue = result.questions.find((q) => q.responseType === "conversation")!;
  assert.match(dialogue.explanation, /g1 — d1a : Bonne forme/);
  for (const q of result.questions.filter((q) => q.responseType === "choice")) {
    assert.match(q.explanation.split("\n")[q.correctIndex], /Bonne forme/);
    assert.match(q.explanationEnglish.split("\n")[q.correctIndex], /Right form/);
  }
  // Answers are spread over the four positions inside each part.
  const formPart = result.questions.filter((q) => q.section === GRAMMAR_SECTION_LABELS.form);
  assert.equal(new Set(formPart.map((q) => q.correctIndex)).size, 4);
});

test("a part that copies a sentence from an earlier version is rewritten by its editor", async () => {
  const calls: string[] = [];
  const previous = validateActivityExercise(section("form"));
  const reworded = section("form");
  // Same sentences, only the instruction changed: still a copy.
  reworded.questions = reworded.questions.map((q) => ({ ...q, instruction: "Une tout autre consigne.", question: `Une tout autre consigne. ${(q as { sourceText?: string }).sourceText}` }));
  const fresh = section("form");
  fresh.questions = fresh.questions.map((q, i) => ({ ...q, sourceText: sentence("fresh", i + 1), question: `Consigne. ${sentence("fresh", i + 1)}` }));
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind, count) => reviewed(kind !== "form" ? section(kind) : count === 1 ? reworded : fresh)),
    validateActivityExercise,
    { plan: ["meaning", "form"], previous: [previous] },
  );
  assert.deepEqual(calls.filter((call) => call.endsWith(":form")), ["content:form", "checking:form", "checking:form"]);
  assert.ok(result.format === "interactive" && result.questions.some((q) => q.sourceText === sentence("fresh", 1)));
});

test("extra editor checks for replaced draft questions are ignored", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind) => {
      const final = reviewed(section(kind));
      final.checks.push({ ...final.checks[0], id: "q-replaced" });
      return final;
    }),
    validateActivityExercise,
    { plan: ["form", "correct"] },
  );
  assert.equal(calls.length, 4);
  assert.equal(result.format === "interactive" && result.questions.length, 8);
});

test("an inconsistent editor key gets one local correction", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind, count) => {
      const final = reviewed(section(kind));
      if (count === 1) final.checks[0].correctIndex = 2;
      return final;
    }),
    validateActivityExercise,
    { plan: ["form", "meaning"] },
  );
  assert.equal(result.format, "interactive");
  assert.deepEqual(calls.filter((call) => call.endsWith(":form")), ["content:form", "checking:form", "checking:form"]);
});

test("persistent invalid editor output stops at three calls per part", async () => {
  const calls: string[] = [];
  await assert.rejects(
    generateGrammarActivity("Mission", activity, author(calls, (kind) => ({ exercise: section(kind), checks: [] })), validateActivityExercise, { plan: ["form"] }),
  );
  assert.equal(calls.length, 3);
});

test("a listening part must play exactly its correct option", async () => {
  const calls: string[] = [];
  await assert.rejects(
    generateGrammarActivity(
      "Mission",
      activity,
      author(calls, (kind) => {
        const part = section(kind);
        (part.questions[0] as { audioText?: string }).audioText = "Une autre phrase qui ne figure pas dans les options proposées.";
        return reviewed(part);
      }),
      validateActivityExercise,
      { plan: ["listen"] },
    ),
    /audioText doit être exactement la bonne option/,
  );
});

test("final checks that name a part rewrite only that part, once", async () => {
  const calls: string[] = [];
  let validated = 0;
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls),
    (value) => {
      validated++;
      if (validated === 1) throw new Error("questions[id=s2-q1].question : énoncé ambigu.");
      return validateActivityExercise(value);
    },
    { plan: ["form", "correct"] },
  );
  assert.equal(result.format, "interactive");
  assert.equal(validated, 2);
  assert.deepEqual(calls.filter((call) => call.endsWith(":correct")), ["content:correct", "checking:correct", "content:correct", "checking:correct"]);
  assert.deepEqual(calls.filter((call) => call.endsWith(":form")), ["content:form", "checking:form"]);
});

test("final checks that name no part still reject the activity", async () => {
  await assert.rejects(
    generateGrammarActivity("Mission", activity, author([]), () => {
      throw new Error("Invalid final exercise");
    }, { plan: ["form", "correct"] }),
    /Invalid final exercise/,
  );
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
      { plan: ["form", "correct"] },
    ),
    /Connection lost/,
  );
  // One failed call per part written side by side, no retries.
  assert.equal(calls, 2);
});

test("scheduled grammar generation saves a 40-minute activity in parts", async () => {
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
          totalMinutes: 40,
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
        const kind = kindOf(prompt);
        return JSON.stringify(prompt.startsWith("ÉDITION ET VÉRIFICATION") ? reviewed(section(kind)) : section(kind));
      },
    );
    assert.equal(calls, 8);
    assert.equal(result.attempt.status, "in_progress");
    const saved = JSON.parse(
      (await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: result.attempt.id } })).generatedJson,
    );
    assert.equal(new Set(saved.questions.map((q: { section: string }) => q.section)).size, 4);
    assert.ok(saved.questions.length >= 15);
  } finally {
    await db.studySchedule.delete({ where: { id: schedule.id } });
  }
});
