// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
          responseType: "conversation", speakerNames: { A: "Léo", B: "Samira" },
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
  // A message, a story or a notice to complete: one author, five gaps, one question.
  if (kind === "message" || kind === "story_gaps" || kind === "notice" || kind === "words")
    return {
      ...base,
      questions: [
        {
          id: "q1",
          questionType: "phrase_completion",
          question: "Complétez le texte.",
          practiceFormat: "conversation_gaps",
          responseType: "conversation",
          textLayout: kind === "message" ? "message" : "text",
          ...(kind === "message" ? { speakerNames: { A: "Léo", B: "Mme Martin" } } : { textTitle: `Titre ${kind}` }),
          options: [],
          correctIndex: 0,
          explanation: "Chaque forme suit la condition.",
          turns: [1, 2, 3, 4, 5].map((g) => ({ speaker: "A", french: `${kind}${g}alpha {{g${g}}} ${kind}${g}beta ${kind}${g}gamma.`, english: `Paragraph ${g}.` })),
          gaps: [1, 2, 3, 4, 5].map((g) => ({ id: `g${g}`, options: [`${kind}${g}a`, `${kind}${g}b`, `${kind}${g}c`, `${kind}${g}d`], correctIndex: 0 })),
        },
        choice(kind, 2, kind === "story_gaps" ? "contrast_choice" : "contextual_use"),
        choice(kind, 3, kind === "story_gaps" ? "contrast_choice" : "contextual_use"),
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
  const questions = exercise.questions as { id: string; responseType: string; options: string[]; correctIndex: number; gaps?: { id: string; options: string[]; correctIndex: number }[] }[];
  const reasons = ["Bonne forme pour ce contexte.", "Ne suit pas la condition posée.", "Change le moment de l’action.", "Change le degré de certitude."];
  return {
    exercise,
    checks: questions
      .filter((q) => q.responseType === "choice")
      .map((q) => ({ id: q.id, correctIndex: q.correctIndex, answer: q.options[q.correctIndex], optionReasons: reasons, optionReasonsEnglish: ["Right form here.", "Ignores the condition.", "Changes the time.", "Changes the certainty."] })),
    gapChecks: questions.flatMap((q) => (q.gaps || []).map((gap) => ({ id: gap.id, correctIndex: gap.correctIndex, answer: gap.options[gap.correctIndex], optionReasons: reasons }))),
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
  assert.match(dialogue.explanation, /Lacune 1 — d1a : Bonne forme/);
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
  (reworded as { questions: unknown[] }).questions = reworded.questions.map((q) => ({ ...q, instruction: "Une tout autre consigne.", question: `Une tout autre consigne. ${(q as { sourceText?: string }).sourceText}` }));
  const fresh = section("form");
  (fresh as { questions: unknown[] }).questions = fresh.questions.map((q, i) => ({ ...q, sourceText: sentence("fresh", i + 1), question: `Consigne. ${sentence("fresh", i + 1)}` }));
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

test("missing response types and an empty check for the dialogue itself do not fail a part", async () => {
  // As in the first live reset: the editor dropped every responseType and
  // added {"id":"q1","optionReasons":[]} for the dialogue question.
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind) => {
      const final = reviewed(section(kind)) as { exercise: { questions: Record<string, unknown>[] }; checks: unknown[] };
      for (const question of final.exercise.questions) delete question.responseType;
      final.checks.unshift({ id: "q1", correctIndex: 0, optionReasons: [], optionReasonsEnglish: [] });
      return final;
    }),
    validateActivityExercise,
    { plan: ["meaning", "dialogue"] },
  );
  assert.equal(calls.length, 4);
  assert.ok(result.format === "interactive" && result.questions.some((q) => q.responseType === "conversation"));
});

test("a dialogue with every gap in the adviser's lines, two per sentence, is untangled instead of failing", async () => {
  // The live dialogue: B gives both pieces of advice, each with linked gaps.
  const calls: string[] = [];
  const advice = (kind: GrammarSectionKind) => {
    const part = section(kind);
    if (kind !== "dialogue") return reviewed(part);
    const dialogue = part.questions[0] as { turns: { speaker: string; french: string; english: string }[] };
    dialogue.turns = [
      { speaker: "A", french: "La colocation coûte moins cher, mais j’hésite encore.", english: "The flatshare is cheaper, but I am still hesitating." },
      { speaker: "B", french: "Si tu {{g1}} une chambre près du bureau, tu {{g2}} moins de temps dans les transports.", english: "If you rented a room near the office, you would spend less time commuting." },
      { speaker: "A", french: "Et pour le logement seul, il faut aussi prévoir la caution.", english: "And for living alone, you also need the deposit." },
      { speaker: "B", french: "Oui. Si tu {{g3}} davantage d’argent, tu {{g4}} plus facilement un appartement seul.", english: "Yes. If you had more money, you would find a flat more easily." },
    ];
    return reviewed(part);
  };
  const result = await generateGrammarActivity("Mission", activity, author(calls, advice), validateActivityExercise, { plan: ["form", "dialogue"] });
  assert.equal(calls.length, 4);
  const dialogue = result.format === "interactive" ? result.questions.find((q) => q.responseType === "conversation") : undefined;
  assert.deepEqual(dialogue?.gaps?.map((gap) => gap.id), ["g1", "g3"]);
  assert.match(dialogue?.turns?.[1].french || "", /\{\{g1\}\} une chambre près du bureau, tu d2a moins/);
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

test("a part that stays invalid gets one fresh attempt, then stops: three calls each", async () => {
  const calls: string[] = [];
  await assert.rejects(
    generateGrammarActivity("Mission", activity, author(calls, (kind) => ({ exercise: section(kind), checks: [] })), validateActivityExercise, { plan: ["form"] }),
  );
  assert.equal(calls.length, 6);
});

test("a part that keeps failing is left out when two good parts remain", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind) => (kind === "listen" ? { exercise: section(kind), checks: [] } : reviewed(section(kind)))),
    validateActivityExercise,
    { plan: ["form", "listen", "correct"] },
  );
  assert.equal(calls.filter((call) => call.endsWith(":listen")).length, 6);
  assert.ok(result.format === "interactive");
  if (result.format !== "interactive") return;
  assert.deepEqual([...new Set(result.questions.map((q) => q.section))], [GRAMMAR_SECTION_LABELS.form, GRAMMAR_SECTION_LABELS.correct]);
  assert.match(result.instructions, /2 parties/);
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
    // Four parts, two of them whole texts to complete, which count once each.
    assert.ok(saved.questions.length >= 12);
    assert.ok(saved.questions.filter((q: { responseType: string }) => q.responseType === "conversation").length >= 2);
  } finally {
    await db.studySchedule.delete({ where: { id: schedule.id } });
  }
});

test("a correction question without errorSpan gets the passage its options replace", async () => {
  const { errorSpanFor } = await import("../src/lib/schedule/grammar-activity-workflow");
  // Both from a live editor answer that left errorSpan out.
  assert.equal(
    errorSpanFor("Si tu déménages plus près, tu économiserais du temps chaque semaine.", [
      "tu économiseras du temps chaque semaine",
      "tu économisais du temps chaque semaine",
      "tu économiserait du temps chaque semaine",
      "tu économisé du temps chaque semaine",
    ]),
    "tu économiserais du temps chaque semaine",
  );
  assert.equal(errorSpanFor("Si Nora trouverait une colocation, elle déménagera en juin.", ["trouvera", "trouve", "trouvait", "a trouvé"]), "trouverait");
});

test("a faulty form offered again as a distractor is still found as the passage to correct", async () => {
  const { errorSpanFor } = await import("../src/lib/schedule/grammar-activity-workflow");
  // From a live answer: « garderait » is both the error and a distractor.
  assert.equal(errorSpanFor("S’il partage les frais avec un colocataire, il garderait davantage d’argent pour ses sorties.", ["gardera", "garderait", "gardait", "a gardé"]), "garderait");
  assert.equal(errorSpanFor("S’il vivait plus près du centre, il économisera sur ses trajets.", ["économiserait", "économisait", "a économisé", "économise"]), "économisera");
});

test("a part the final checks still reject after its rewrite is left out", async () => {
  const calls: string[] = [];
  let validated = 0;
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls),
    (value) => {
      validated++;
      const exercise = validateActivityExercise(value);
      if (exercise.format === "interactive" && exercise.questions.some((q) => q.section === GRAMMAR_SECTION_LABELS.listen))
        throw new Error("Question s2-q2 : énoncé répété.");
      return exercise;
    },
    { plan: ["form", "listen", "correct"] },
  );
  assert.equal(validated, 3);
  assert.ok(result.format === "interactive" && !result.questions.some((q) => q.section === GRAMMAR_SECTION_LABELS.listen));
});

test("a message, a story to complete and a notice are gap texts with their own layout", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity("Mission", activity, author(calls), validateActivityExercise, { plan: ["message", "story_gaps", "notice"] });
  assert.equal(calls.length, 6);
  assert.ok(result.format === "interactive");
  if (result.format !== "interactive") return;
  const texts = result.questions.filter((q) => q.responseType === "conversation");
  assert.deepEqual(texts.map((q) => q.textLayout), ["message", "text", "text"]);
  assert.deepEqual(texts.map((q) => q.gaps?.length), [5, 5, 5]);
  assert.equal(texts[0].speakerNames?.B, "Mme Martin");
  assert.match(texts[0].explanation, /Lacune 1 — message1a : Bonne forme/);
  assert.deepEqual([...new Set(result.questions.map((q) => q.section))], ["Le message", "Le récit à compléter", "L’annonce"]);
});

test("a gap whose written answer is not the keyed option is sent back, as in the live « calculeras » key", async () => {
  const calls: string[] = [];
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author(calls, (kind, count) => {
      const final = reviewed(section(kind)) as { gapChecks: { answer: string }[] };
      // First edit: the right form is « calcules », but the key points at another option.
      if (kind === "message" && count === 1) final.gapChecks[0].answer = "calcules";
      return final;
    }),
    validateActivityExercise,
    { plan: ["form", "message"] },
  );
  assert.deepEqual(calls.filter((call) => call.endsWith(":message")), ["content:message", "checking:message", "checking:message"]);
  assert.ok(result.format === "interactive");
});

test("a translation never shows gap codes", async () => {
  const result = await generateGrammarActivity(
    "Mission",
    activity,
    author([], (kind) => {
      const part = section(kind);
      if (kind === "dialogue") (part.questions[0] as { turns: { english: string }[] }).turns[0].english = "If you {{g1}} the studio, you {{g4}} pay more.";
      return reviewed(part);
    }),
    validateActivityExercise,
    { plan: ["form", "dialogue"] },
  );
  const dialogue = result.format === "interactive" ? result.questions.find((q) => q.responseType === "conversation") : undefined;
  assert.equal(dialogue?.turns?.[0].english, "If you … the studio, you … pay more.");
});
