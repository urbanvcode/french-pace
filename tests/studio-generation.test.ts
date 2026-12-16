// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { generatedStudioFixture } from "./helpers/studio-generated-fixture";
import {
  validateStudioGenerated,
  generateStudioLesson,
  studioAuthorResponse,
  alignStudioConcepts,
  studioTeachingSchema,
  finalizeStudioLesson,
} from "../src/lib/grammar-lab/studio-generation";
import { validateStudioWritingReview } from "../src/lib/grammar-lab/studio-writing";
import { publicStudioLesson } from "../src/lib/grammar-lab/studio-public";
test("Studio teaching validation rejects missing concepts, invalid spans and irrelevant conjugation", () => {
  const fixture = generatedStudioFixture();
  assert.doesNotThrow(() => validateStudioGenerated(fixture));
  const visible = publicStudioLesson(fixture);
  assert.equal(visible.practice.questions, undefined);
  // The in-lesson checks are shown; the separate quiz keys are not.
  assert.deepEqual(visible.practice.options, fixture.practice.options);
  assert.deepEqual(
    visible.practice.manipulation.answers,
    fixture.practice.manipulation.answers,
  );
  assert.equal(visible.practice.production, fixture.practice.production);
  const annotation = structuredClone(fixture);
  annotation.situation.dialogue[0].sentence.annotations = [
    { text: "absent", conceptId: "y", occurrence: 0 },
  ];
  assert.throws(() => validateStudioGenerated(annotation), /Annotation/);
  const unchanged = structuredClone(fixture);
  unchanged.traps.items[0].before = unchanged.traps.items[0].after.text;
  assert.throws(() => validateStudioGenerated(unchanged), /correction/);
  // Pronoun lessons never show a table; an authored request is dropped.
  const pronouns = structuredClone(fixture) as any;
  pronouns.construction.conjugation = { paradigm: "Présent", verbs: ["aller"] };
  assert.equal(validateStudioGenerated(pronouns).construction.conjugation, undefined);
  // Tense lessons must request one.
  const tense = structuredClone(fixture) as any;
  tense.category = "temps";
  assert.throws(() => validateStudioGenerated(tense), /construction\.conjugation/);
  // A time axis has exactly one reference moment.
  const axis = structuredClone(fixture) as any;
  axis.introduction.visual = {
    type: "events",
    title: "Avant le repère",
    events: [
      { when: "before", label: "Le départ", text: "était parti", concept: fixture.concepts[0].id },
      { when: "before", label: "L’arrivée", text: "est arrivé", concept: fixture.concepts[1].id },
    ],
    caption: "Le départ précède l’arrivée.",
  };
  assert.throws(() => validateStudioGenerated(axis), /when=reference/);
  axis.introduction.visual.events[1].when = "reference";
  axis.introduction.visual.events.reverse();
  assert.deepEqual(
    (validateStudioGenerated(axis).introduction.visual as any).events.map((e: any) => e.when),
    ["before", "reference"],
  );
});
test("tense lessons display lexicon tables, never authored forms", async () => {
  const lesson = structuredClone(generatedStudioFixture()) as any;
  lesson.category = "temps";
  lesson.construction.conjugation = {
    paradigm: "Plus-que-parfait",
    verbs: ["parler", "partir"],
  };
  const final = await finalizeStudioLesson(validateStudioGenerated(lesson));
  const [avoir, etre] = final.construction.conjugation!.tables;
  assert.equal(avoir.auxiliary, "avoir");
  assert.deepEqual(
    avoir.rows.map((r) => `${r.person} ${r.auxiliary} ${r.form}`),
    [
      "j’ avais parlé",
      "tu avais parlé",
      "il/elle/on avait parlé",
      "nous avions parlé",
      "vous aviez parlé",
      "ils/elles avaient parlé",
    ],
  );
  assert.equal(etre.auxiliary, "être");
  assert.equal(etre.rows[3].form, "parti·e·s");
  lesson.construction.conjugation.verbs = ["blorquer"];
  await assert.rejects(
    finalizeStudioLesson(validateStudioGenerated(lesson)),
    /introuvable dans le lexique pour blorquer/,
  );
});
test("Studio authoring repairs bounded defects and rejects unusable independent reviews", async () => {
  const fixture = generatedStudioFixture(),
    plan = {
      title: fixture.title,
      titleEnglish: "Y and EN",
      topic: fixture.title,
      level: fixture.level,
      summary: fixture.introduction.definition,
      estimatedMinutes: 10,
      families: ["pronoun"],
      objectives: [{ id: "replace", text: fixture.objective }],
      concepts: fixture.concepts,
      prerequisites: [],
      steps: ["notice", "form", "apply"].map((id) => ({
        id,
        title: "Remplacer le groupe",
        intent: "Choisir le pronom adapté au complément.",
        objectiveIds: ["replace"],
        conceptIds: ["y", "en"],
        operations: ["replacement"],
        depth: "core",
      })),
      recap: ["Identifiez le groupe remplacé."],
    };
  const responses = [
    JSON.stringify(plan),
    JSON.stringify({ ...fixture, level: "A1" }),
    JSON.stringify({
      level: "B1",
      concepts: fixture.concepts
        .map((c) => ({
          ...c,
          description: c.description + " Détail reformulé.",
        }))
        .reverse(),
    }),
    JSON.stringify({ approved: true, issues: [] }),
  ];
  let calls = 0;
  const result = await generateStudioLesson(
    { topic: fixture.title, level: "B1", context: "" },
    fixture.id,
    async () => {
      calls++;
      return responses.shift()!;
    },
  );
  assert.equal(calls, 4);
  assert.equal(result.lesson.id, fixture.id);
  assert.equal(result.lesson.practice.questions, undefined);
  const reviewRepairResponses = [
    JSON.stringify(plan),
    JSON.stringify({ ...fixture, level: "A1" }),
    JSON.stringify({ level: "B1" }),
    JSON.stringify({
      approved: false,
      issues: [
        {
          path: "lesson.usage.takeaway",
          problem: "La formulation est ambiguë.",
          fix: "Clarifier la portée.",
        },
      ],
    }),
    JSON.stringify({
      usage: { takeaway: "Le choix dépend du complément repris." },
    }),
    JSON.stringify({
      approved: false,
      issues: [
        {
          path: "lesson.signals.caution",
          problem: "Préciser un indice.",
          fix: "Ne pas donner de règle automatique.",
        },
      ],
    }),
    JSON.stringify({
      signals: {
        caution:
          "Un indice aide à interpréter le contexte sans imposer automatiquement une forme.",
      },
    }),
    JSON.stringify({ approved: true, issues: [] }),
  ];
  let repairCalls = 0;
  const repaired = await generateStudioLesson(
    { topic: fixture.title, level: "B1", context: "" },
    fixture.id,
    async () => {
      repairCalls++;
      return reviewRepairResponses.shift()!;
    },
  );
  assert.equal(repairCalls, 8);
  assert.equal(
    repaired.lesson.usage.takeaway,
    "Le choix dépend du complément repris.",
  );
  let rejected = 0;
  await assert.rejects(() =>
    generateStudioLesson(
      { topic: fixture.title, level: "B1", context: "" },
      fixture.id,
      async () => {
        rejected++;
        return rejected === 1
          ? JSON.stringify(plan)
          : rejected === 2
            ? JSON.stringify(fixture)
            : "{}";
      },
    ),
  );
  assert.equal(rejected, 4);
});
test("production review quotes only the submitted text and cannot contradict its criteria", () => {
  const valid = {
    status: "revise",
    summary: "La quantité est conservée mais le pronom doit changer.",
    checks: [
      {
        target: "EN pour la quantité",
        evidence: "J’y achète trois.",
        status: "revise",
        explanation: "Ici, EN reprend les pommes.",
      },
    ],
    changes: [
      { before: "J’y", after: "J’en", reason: "EN reprend ce qu’on compte." },
    ],
    nextStep: "Identifiez le groupe repris avant de choisir le pronom.",
  };
  assert.doesNotThrow(() =>
    validateStudioWritingReview(valid, "J’y achète trois."),
  );
  assert.throws(() => validateStudioWritingReview(valid, "Je vais au marché."));
  assert.throws(() =>
    validateStudioWritingReview(
      { ...valid, status: "target_met" },
      "J’y achète trois.",
    ),
  );
});

test("full-lesson questions share exercise answer normalization without inventing missing answers", () => {
  const fixture = generatedStudioFixture();
  const q = fixture.practice.questions!.find(
    (item) => item.responseType === "text",
  )!;
  assert.ok(q?.expectedAnswer);
  const expected = q.expectedAnswer;
  const aliased = structuredClone(fixture) as unknown as {
    practice: { questions: Record<string, unknown>[] };
  };
  const target = aliased.practice.questions.find((item) => item.id === q.id)!;
  delete target.expectedAnswer;
  target.correctAnswer = expected;
  const result = validateStudioGenerated(aliased);
  assert.equal(
    result.practice.questions!.find((item) => item.id === q.id)!.expectedAnswer,
    expected,
  );
  const absent = structuredClone(aliased);
  const missing = absent.practice.questions.find((item) => item.id === q.id)!;
  for (const field of [
    "correctAnswer",
    "answerFrench",
    "answer",
    "correctedSentence",
    "acceptedAnswers",
    "expectedAnswer",
  ])
    delete missing[field];
  missing.options = [];
  delete missing.blanks;
  assert.throws(() => validateStudioGenerated(absent), /expectedAnswer/);
});
import { normalizeStudioAnnotations } from "../src/lib/grammar-lab/studio-annotations";

test("highlights coalesce only same-concept overlap and retain repeated or discontinuous spans", () => {
  const sentence = {
    text: "J’y vais et j’y reste.",
    english: "",
    annotations: [
      { text: "J’y", conceptId: "y", occurrence: 0 },
      { text: "y", conceptId: "y", occurrence: 0 },
      { text: "y", conceptId: "y", occurrence: 1 },
    ],
  };
  const normalized = normalizeStudioAnnotations(sentence);
  assert.deepEqual(normalized.annotations, [
    sentence.annotations[0],
    sentence.annotations[2],
  ]);
  const fixture = generatedStudioFixture();
  fixture.situation.dialogue[0].sentence = sentence;
  assert.doesNotThrow(() => validateStudioGenerated(fixture));
  fixture.situation.dialogue[0].sentence.annotations.push({
    text: "y vais",
    conceptId: "en",
    occurrence: 0,
  });
  assert.doesNotThrow(() => validateStudioGenerated(fixture));
  fixture.situation.dialogue[0].sentence.annotations.at(-1)!.conceptId =
    "unknown";
  assert.throws(() => validateStudioGenerated(fixture), /concept/i);
});

test("partial author repairs preserve nested sections but cannot replace a lesson with a review verdict", () => {
  const fixture = generatedStudioFixture();
  const patched = studioAuthorResponse(
    { construction: { detail: "Explication corrigée." } },
    fixture,
  );
  const result = validateStudioGenerated(patched);
  assert.equal(result.construction.detail, "Explication corrigée.");
  assert.deepEqual(result.workedExamples, fixture.workedExamples);
  assert.deepEqual(result.construction.formulas, fixture.construction.formulas);
  assert.throws(() =>
    validateStudioGenerated(
      studioAuthorResponse({ approved: true, issues: [] }, fixture),
    ),
  );
  assert.throws(() =>
    validateStudioGenerated(studioAuthorResponse({}, fixture)),
  );
  assert.throws(() =>
    validateStudioGenerated(studioAuthorResponse({ level: "B1" })),
  );
  assert.doesNotThrow(() =>
    validateStudioGenerated(studioAuthorResponse({ lesson: fixture })),
  );
});

test("plan concepts accept reordered or reworded metadata but reject changed IDs and families", () => {
  const fixture = generatedStudioFixture();
  const changed = structuredClone(fixture);
  changed.concepts = changed.concepts
    .map((c) => ({ ...c, label: c.label + " reformulé" }))
    .reverse();
  const result = validateStudioGenerated(
    alignStudioConcepts(changed, fixture.concepts),
  );
  assert.deepEqual(result.concepts, fixture.concepts);
  changed.concepts[0].id = "unexpected";
  assert.throws(
    () => alignStudioConcepts(changed, fixture.concepts),
    /Concept IDs.*Manquants.*Inattendus/,
  );
  const wrongFamily = structuredClone(fixture);
  wrongFamily.concepts[0].family = "tense";
  assert.throws(
    () => alignStudioConcepts(wrongFamily, fixture.concepts),
    /Famille du concept/,
  );
});

test("concept references written as a plan label resolve to the plan ID", () => {
  const fixture = generatedStudioFixture();
  const cited = structuredClone(fixture);
  const formula = cited.construction.formulas[0];
  const target = fixture.concepts.find((c) => c.id === formula.concept)!;
  formula.concept = `L’${target.label.toLowerCase()}`;
  const result = validateStudioGenerated(
    alignStudioConcepts(cited, fixture.concepts),
  );
  assert.equal(result.construction.formulas[0].concept, target.id);
  // A near name for a display tag resolves when one concept clearly fits.
  const near = structuredClone(fixture);
  near.concepts = near.concepts.map((c, i) =>
    i === 0 ? { ...c, label: "Repères temporels" } : c,
  );
  near.construction.formulas[0].concept = "Repère passé";
  assert.equal(
    validateStudioGenerated(alignStudioConcepts(near, near.concepts))
      .construction.formulas[0].concept,
    near.concepts[0].id,
  );
  // A combined tag keeps the concept it names first.
  near.concepts = near.concepts.map((c, i) =>
    i === 1 ? { ...c, label: "Participe passé" } : c,
  );
  near.construction.formulas[0].concept = "Participe passé + repère temporel";
  assert.equal(
    validateStudioGenerated(alignStudioConcepts(near, near.concepts))
      .construction.formulas[0].concept,
    near.concepts[1].id,
  );
  // A display tag naming no plan concept is dropped, not fatal…
  formula.concept = "Notion inventée";
  assert.equal(
    validateStudioGenerated(alignStudioConcepts(cited, fixture.concepts))
      .construction.formulas[0].concept,
    undefined,
  );
  // …but a sentence highlight with an unknown concept still fails.
  const highlight = structuredClone(fixture);
  highlight.construction.formulas[0].example.annotations[0].conceptId =
    "Notion inventée";
  assert.throws(
    () => validateStudioGenerated(alignStudioConcepts(highlight, fixture.concepts)),
  );
});

import {
  studioReviewSpanEvidence,
  reviewStudioContent,
} from "../src/lib/grammar-lab/studio-review";

test("pedagogical review receives exact substring positions while grammar findings still block approval", async () => {
  const content = {
    lesson: {
      workedExamples: [
        {
          sentence: {
            text: "Il disait qu’il finirait.",
            english: "",
            annotations: [],
          },
          breakdown: [{ text: "ait", occurrence: 1, role: "Terminaison" }],
        },
      ],
    },
  };
  const [evidence] = studioReviewSpanEvidence(content);
  assert.equal(
    evidence.path,
    "lesson.workedExamples[0].breakdown[0].occurrence",
  );
  assert.equal(
    evidence.start,
    content.lesson.workedExamples[0].sentence.text.lastIndexOf("ait"),
  );
  assert.equal(evidence.occurrence, 1);
  await assert.rejects(
    () =>
      reviewStudioContent(content, async (prompt) => {
        assert.match(prompt, /sous-chaînes exactes/);
        assert.ok(prompt.includes(JSON.stringify([evidence])));
        return JSON.stringify({
          approved: false,
          issues: [
            {
              path: "lesson.practice.questions[0].options[0]",
              problem:
                "La condition ne situe pas nécessairement le fait dans le passé.",
              fix: "Décrire une condition envisagée.",
            },
          ],
        });
      }),
    /condition/,
  );
});

test("identical spans may carry multiple teaching concepts without partial-overlap ambiguity", () => {
  const fixture = generatedStudioFixture();
  fixture.concepts.push({
    id: "position",
    label: "Position du pronom",
    description: "La place du pronom devant le verbe.",
    family: "pronoun",
  });
  const example = fixture.workedExamples![0];
  example.sentence.annotations.push({
    ...example.sentence.annotations[0],
    conceptId: "position",
  });
  assert.doesNotThrow(() => validateStudioGenerated(fixture));
});

test("duplicate feedback answers normalize to one rule without changing grammar-sensitive accents", () => {
  const fixture = generatedStudioFixture();
  const question = fixture.practice.questions!.find(
    (q) => q.responseType === "text",
  )!;
  question.feedbackRules = [
    {
      answer: "Paul était fatigué.",
      explanation: "État décrit à l’imparfait.",
      explanationEnglish: "An ongoing state.",
    },
    {
      answer: "Paul était fatigué.",
      explanation: "Duplicate feedback.",
      explanationEnglish: "Duplicate.",
    },
    {
      answer: "Paul été fatigué.",
      explanation: "La forme du verbe ne convient pas.",
      explanationEnglish: "The verb form differs.",
    },
  ];
  const result = validateStudioGenerated(fixture);
  const rules = result.practice.questions!.find(
    (q) => q.id === question.id,
  )!.feedbackRules!;
  assert.equal(rules.length, 2);
  assert.equal(rules[0].answer, "Paul était fatigué.");
  assert.equal(rules[1].answer, "Paul été fatigué.");
});

import { studioSourceFragment } from "../src/lib/grammar-lab/studio-annotations";

test("morphological notation resolves only unambiguous literal source fragments", () => {
  const sentence = {
    text: "Elle fera une annonce demain.",
    english: "",
    annotations: [],
  };
  assert.equal(studioSourceFragment(sentence, "fer-", 0), "fer");
  assert.equal(studioSourceFragment(sentence, "-ra", 0), "ra");
  assert.equal(studioSourceFragment(sentence, "absent-", 0), "absent-");
  assert.equal(studioSourceFragment(sentence, "fer-", 1), "fer-");
  assert.equal(
    studioSourceFragment(
      { ...sentence, text: "Elle fera et refera le calcul." },
      "fer-",
      0,
    ),
    "fer-",
  );
  assert.equal(
    studioSourceFragment(
      { ...sentence, text: "Le radical est fer-." },
      "fer-",
      0,
    ),
    "fer-",
  );
  const normalized = normalizeStudioAnnotations({
    ...sentence,
    annotations: [
      { text: "fer-", conceptId: "stem", occurrence: 0 },
      { text: "fera", conceptId: "future", occurrence: 0 },
    ],
  });
  assert.equal(normalized.annotations[0].text, "fer");
  assert.equal(normalized.annotations[1].text, "fera");
});

test("annotation repair receives every missing source span in one validation pass", () => {
  const fixture = generatedStudioFixture();
  fixture.situation.dialogue[0].sentence.annotations = [
    { text: "premier-absent", conceptId: "y", occurrence: 0 },
  ];
  fixture.situation.dialogue[1].sentence.annotations = [
    { text: "deuxieme-absent", conceptId: "en", occurrence: 0 },
  ];
  assert.throws(
    () => validateStudioGenerated(fixture),
    (error: Error) =>
      error.message.includes("premier-absent") &&
      error.message.includes("deuxieme-absent"),
  );
});

test("lesson authoring discards unsolicited malformed quizzes and leaves quiz creation independent", () => {
  const fixture = generatedStudioFixture();
  const candidate = {
    ...fixture,
    practice: { ...fixture.practice, questions: [{ id: "q1" }] },
  };
  const lesson = validateStudioGenerated(studioTeachingSchema.parse(candidate));
  assert.equal(lesson.practice.questions, undefined);
  assert.equal(lesson.title, fixture.title);
  assert.equal(lesson.workedExamples?.length, 3);
});

test("fresh quiz schema requires task fields in both JSON schema and validation", async () => {
  const { freshGrammarExerciseSetSchema } =
    await import("../src/lib/generated-content");
  const { z } = await import("zod");
  const fixture = generatedStudioFixture();
  const set = {
    titleFrench: "Mise en pratique",
    instructionsFrench: "Choisissez la réponse adaptée.",
    questions: fixture.practice.questions!,
  };
  assert.doesNotThrow(() => freshGrammarExerciseSetSchema.parse(set));
  const schema = z.toJSONSchema(freshGrammarExerciseSetSchema) as any;
  for (const key of [
    "instruction",
    "sourceText",
    "answerMode",
    "learningObjective",
    "grammarTargets",
  ]) {
    assert.ok(schema.properties.questions.items.required.includes(key));
    const missing = structuredClone(set);
    delete (missing.questions[0] as any)[key];
    assert.equal(
      freshGrammarExerciseSetSchema.safeParse(missing).success,
      false,
    );
  }
});

test("reviewed plan definitions can be repaired without changing concept identities or restoring stale wording", async () => {
  const { repairStudioPlanConcepts } =
    await import("../src/lib/grammar-lab/studio-plan-repair");
  const { labPlanSchema } = await import("../src/lib/grammar-lab/schema");
  const fixture = generatedStudioFixture();
  const plan = labPlanSchema.parse({
    title: fixture.title,
    titleEnglish: "Y and EN",
    topic: fixture.title,
    level: fixture.level,
    summary: fixture.introduction.definition,
    estimatedMinutes: 10,
    families: ["pronoun"],
    objectives: [{ id: "replace", text: fixture.objective }],
    concepts: fixture.concepts,
    prerequisites: [],
    steps: ["notice", "form", "apply"].map((id) => ({
      id,
      title: "Remplacer le groupe",
      intent: "Choisir le pronom adapté au complément.",
      objectiveIds: ["replace"],
      conceptIds: ["y", "en"],
      operations: ["replacement"],
      depth: "core",
    })),
    recap: ["Identifiez le groupe remplacé."],
  });
  const description =
    "Y reprend un lieu ou un complément non humain introduit par à, selon la construction enseignée.";
  const concepts = plan.concepts.map((concept, index) =>
    index === 0 ? { ...concept, description } : concept,
  );
  const responses = [
    plan,
    fixture,
    {
      approved: false,
      issues: [
        {
          path: "plan.concepts[0].description; lesson.concepts[0].description",
          problem: "La définition doit préciser le complément repris.",
          fix: description,
        },
      ],
    },
    { concepts: [...concepts].reverse() },
    {
      introduction: {
        definition:
          "Y et EN reprennent des compléments selon leur construction et leur sens.",
      },
    },
    { approved: true, issues: [] },
  ];
  const prompts: string[] = [],
    stages: string[] = [];
  const result = await generateStudioLesson(
    { topic: fixture.title, level: "B1", context: "" },
    fixture.id,
    async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify(responses.shift());
    },
    (stage) => {
      stages.push(stage);
    },
  );
  assert.equal(prompts.length, 6);
  assert.ok(stages.includes("Corriger les définitions du plan"));
  assert.ok(prompts[4].split("\nRépare précisément")[0].includes(description));
  assert.equal(result.metadata.plan.concepts[0].description, description);
  assert.equal(result.lesson.concepts[0].description, description);
  assert.deepEqual(
    result.lesson.concepts.map(({ id, family }) => ({ id, family })),
    fixture.concepts.map(({ id, family }) => ({ id, family })),
  );
  assert.equal(result.metadata.review.approved, true);
  assert.equal(plan.concepts[0].description, fixture.concepts[0].description);
  let calls = 0;
  await assert.rejects(
    () =>
      repairStudioPlanConcepts(plan, "Clarifier la définition.", async () => {
        calls++;
        return JSON.stringify({
          concepts: plan.concepts.map((concept, index) =>
            index === 0 ? { ...concept, id: "invented" } : concept,
          ),
        });
      }),
    /identifiants et familles/,
  );
  assert.equal(calls, 2);
});
