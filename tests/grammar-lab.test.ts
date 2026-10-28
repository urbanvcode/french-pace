import test from "node:test";
import assert from "node:assert/strict";
import { LAB_DEMOS, demoLesson, S } from "../src/lib/grammar-lab/fixtures";
import {
  annotationRange,
  labLessonSchema,
  labFamilies,
  labCheckSchema,
  gradeLabCheck,
  publicLabLesson,
  publicLabCheck,
  normalizeLabAnswer,
  type GrammarLabLesson,
} from "../src/lib/grammar-lab/schema";
import {
  assertLabTeachingIntegrity,
  validateAdditionalChecks,
} from "../src/lib/grammar-lab/quality";
import {
  generateLabLesson,
  reviewLabContent,
  renewLabExamples,
} from "../src/lib/grammar-lab/generation";
import {
  upgradeLabBackup,
  labBackupTables,
} from "../src/lib/grammar-lab/backup";

const copy = (id = "demo-past-contrast") =>
  structuredClone(demoLesson(id)!.lesson);
test("reviewed fixtures cover every grammar family, operation and CEFR level", () => {
  const families = new Set(LAB_DEMOS.flatMap((d) => d.lesson.plan.families));
  for (const family of labFamilies) assert.ok(families.has(family), family);
  assert.deepEqual(
    [...new Set(LAB_DEMOS.map((d) => d.lesson.plan.level))].sort(),
    ["A1", "A2", "B1", "B2", "C1", "C2"],
  );
  assert.deepEqual(
    [
      ...new Set(
        LAB_DEMOS.flatMap((d) =>
          d.lesson.steps.flatMap((s) => s.blocks.map((b) => b.type)),
        ),
      ),
    ].sort(),
    [
      "agreement",
      "comparison",
      "construction",
      "explanation",
      "replacement",
      "table",
      "timeline",
      "transformation",
    ],
  );
  for (const fixture of LAB_DEMOS)
    assert.doesNotThrow(
      () => assertLabTeachingIntegrity(fixture.lesson),
      fixture.id,
    );
});
test("independent past tense formulas reconstruct their own sentences exactly", () => {
  const patterns = copy()
    .steps.flatMap((s) => s.blocks)
    .find((b) => b.type === "construction");
  assert.ok(patterns?.type === "construction");
  assert.equal(patterns.patterns.length, 2);
  for (const p of patterns.patterns)
    assert.equal(p.parts.map((p) => p.text).join(""), p.example.text);
  const broken = copy();
  const block = broken.steps[2].blocks.find((b) => b.type === "construction")!;
  assert.ok(block.type === "construction");
  block.patterns[0].parts[2].text += " Imparfait : radical + terminaison";
  assert.equal(labLessonSchema.safeParse(broken).success, false);
  const cause = copy("demo-cause-consequence").steps[2].blocks[0];
  assert.ok(cause.type === "construction");
  assert.equal(
    cause.patterns[0].parts.map((p) => p.text).join(""),
    "Je reste parce qu’il pleut.",
  );
});
test("concept spans support separate tenses, discontinuous negation and explicit repeated occurrences", () => {
  const sentence = S("Il en prend et en garde.", "", [["en", "en", 2]]);
  assert.deepEqual(annotationRange(sentence, sentence.annotations[0]), {
    start: 15,
    end: 17,
    conceptId: "en",
  });
  const past = copy().steps[0].blocks[0];
  assert.ok(past.type === "comparison");
  assert.deepEqual(
    new Set(past.sides[0].example.annotations.map((a) => a.conceptId)),
    new Set(["imparfait", "passe-compose"]),
  );
  const negation = copy("demo-negation").steps[0].blocks[0];
  assert.ok(negation.type === "comparison");
  assert.deepEqual(
    negation.sides[0].example.annotations.map((a) => a.text),
    ["ne", "pas"],
  );
  const bad = copy();
  const b = bad.steps[0].blocks[0];
  assert.ok(b.type === "comparison");
  b.sides[0].example.annotations[0].text = "not in source";
  assert.equal(labLessonSchema.safeParse(bad).success, false);
});
test("tables respect their purpose and the actual persons of the mood", () => {
  const imperative = copy("demo-imperative");
  const table = imperative.steps[2].blocks[0];
  assert.ok(table.type === "table");
  assert.equal(table.rows.length, 3);
  assert.equal(labLessonSchema.safeParse(imperative).success, true);
  table.rows = [table.rows[0], table.rows[0], table.rows[0]];
  assert.equal(labLessonSchema.safeParse(imperative).success, false);
  const present = copy("demo-present");
  const p = present.steps[2].blocks[0];
  assert.ok(p.type === "table");
  p.rows[1].key = "je";
  assert.equal(labLessonSchema.safeParse(present).success, false);
  const pronouns = copy("demo-y-en");
  pronouns.steps[2].blocks.push({
    ...copy("demo-present").steps[2].blocks[0],
    id: "unrelated",
    conceptIds: ["y"],
    objectiveIds: ["objectif"],
  });
  pronouns.plan.steps[2].operations.push("table");
  assert.equal(labLessonSchema.safeParse(pronouns).success, false);
  const nonfinite = copy("demo-nonfinite").steps[2].blocks[0];
  assert.ok(
    nonfinite.type === "table" &&
      nonfinite.purpose === "inventory" &&
      !nonfinite.paradigm,
  );
});
test("corrections, completed gaps and coverage reject the audited structural defects", () => {
  const same = copy("demo-dont");
  const block = same.steps[2].blocks[0];
  assert.ok(block.type === "replacement");
  same.steps[2].blocks = [
    {
      type: "transformation",
      id: "wrong",
      title: "Corriger",
      conceptIds: ["dont"],
      objectiveIds: ["objectif"],
      relation: "correction",
      note: "Correction",
      steps: [
        {
          instruction: "Corriger",
          before: block.mappings[0].after,
          after: block.mappings[0].after,
        },
      ],
    },
  ];
  same.plan.steps[2].operations = ["transformation"];
  assert.equal(labLessonSchema.safeParse(same).success, false);
  const yen = copy("demo-y-en");
  const check = yen.steps[2].checks[0];
  check.sentence = "Tu vas au cinéma ? Oui, ___ vais.";
  assert.equal(labLessonSchema.safeParse(yen).success, false);
  const absent = copy();
  absent.steps.forEach((s) => (s.checks = []));
  assert.equal(labLessonSchema.safeParse(absent).success, false);
  const unknown = copy();
  unknown.steps[1].checks[0].conceptIds = ["unexplained"];
  assert.equal(labLessonSchema.safeParse(unknown).success, false);
  const wrong = copy("demo-dont");
  wrong.steps[3].checks[0].kind = "repair";
  wrong.steps[3].checks[0].sentence =
    "Le film dont j’ai aimé l’histoire est triste.";
  assert.throws(() => assertLabTeachingIntegrity(wrong), /DONT/);
});
test("grading protects accents, tense endings, answer variants and matching uniqueness", () => {
  const check = copy().steps[2].checks[0];
  assert.equal(gradeLabCheck(check, { answer: "préparions" }).correct, true);
  assert.equal(gradeLabCheck(check, { answer: "préparons" }).correct, false);
  assert.equal(gradeLabCheck(check, { answer: "preparions" }).correct, false);
  const final = copy().steps[3].checks[0];
  assert.equal(
    gradeLabCheck(final, {
      answer: "Je marchais dans la rue quand je suis tombée.",
    }).correct,
    true,
  );
  const preposition = copy("demo-verb-construction").steps[2].checks[0];
  assert.equal(gradeLabCheck(preposition, { answer: "a" }).correct, false);
  assert.equal(gradeLabCheck(preposition, { answer: "à" }).correct, true);
  const matching = copy("demo-verb-construction").steps[3].checks[0];
  assert.throws(
    () =>
      gradeLabCheck(matching, {
        pairs: [
          { left: matching.pairs[0].left, right: matching.pairs[0].right },
          { left: matching.pairs[0].left, right: matching.pairs[1].right },
        ],
      }),
    /chaque association/,
  );
  assert.equal(normalizeLabAnswer("J’y vais."), normalizeLabAnswer("J'y vais"));
  const gap = labCheckSchema.safeParse({
    ...check,
    kind: "choice",
    options: [
      { text: "a", feedback: "Verbe" },
      { text: "à", feedback: "Préposition" },
    ],
    correctIndex: 1,
  });
  assert.equal(gap.success, true);
});
test("public lessons never reveal unseen answers or distractor explanations", () => {
  const serialized = JSON.stringify(publicLabLesson(copy()));
  for (const secret of [
    "expectedAnswer",
    "correctIndex",
    "acceptedAnswers",
    "feedbackRules",
    "firstCorrect",
  ])
    assert.equal(serialized.includes(`"${secret}"`), false, secret);
  for (const step of publicLabLesson(copy()).steps)
    for (const check of step.checks)
      assert.ok(check.options.every((o) => Object.keys(o).join() === "text"));
});
test("format-specific public fields cannot leak typed solutions and ordered tokens are shuffled", () => {
  const gap = copy().steps[2].checks[0];
  gap.tokens = [gap.expectedAnswer];
  gap.options = [
    {
      text: gap.expectedAnswer,
      feedback: "A model accidentally used the wrong field.",
    },
  ];
  const publicGap = publicLabCheck(gap);
  assert.deepEqual(publicGap.tokens, []);
  assert.deepEqual(publicGap.options, []);
  const order = copy("demo-present").steps[3].checks[0];
  order.tokens = ["Ils", "parlent", "français."];
  order.sentence = order.expectedAnswer;
  const publicOrder = publicLabCheck(order);
  assert.equal(publicOrder.sentence, "");
  assert.notDeepEqual(publicOrder.tokens, order.tokens);
  assert.deepEqual(publicLabCheck(order).tokens, publicOrder.tokens);
  assert.equal(
    gradeLabCheck(order, { answer: "Ils parlent français." }).correct,
    true,
  );
});
test("additional practice keeps objective links and rejects reused question ids", () => {
  const lesson = copy();
  const check = structuredClone(lesson.steps[3].checks[0]);
  assert.throws(
    () => validateAdditionalChecks(lesson, [check]),
    /nouveaux identifiants/,
  );
  check.id = "extra-question";
  assert.equal(validateAdditionalChecks(lesson, [check], 1).length, 1);
  check.objectiveId = "untaught";
  assert.throws(() => validateAdditionalChecks(lesson, [check]), /objectifs/);
});
test("generation plans, validates, independently reviews and does not activate drafts", async () => {
  const lesson = copy(),
    calls: string[] = [],
    stages: string[] = [];
  const result = await generateLabLesson(
    { topic: lesson.plan.topic, level: "B1", context: "" },
    async (prompt) => {
      calls.push(prompt);
      return JSON.stringify(
        calls.length === 1
          ? lesson.plan
          : calls.length === 2
            ? { steps: lesson.steps }
            : { approved: true, issues: [] },
      );
    },
    async (stage) => {
      stages.push(stage);
    },
  );
  assert.equal(result.lesson.plan.title, lesson.plan.title);
  assert.equal(calls.length, 3);
  assert.deepEqual(stages, [
    "Préparer le parcours",
    "Rédiger la leçon",
    "Vérifier la pédagogie",
  ]);
  assert.equal(result.metadata.review?.approved, true);
});
test("editorial failures repair the complete draft and preserve the validated plan", async () => {
  const lesson = copy();
  let call = 0;
  const prompts: string[] = [];
  const result = await generateLabLesson(
    { topic: lesson.plan.topic, level: "B1", context: "" },
    async (prompt) => {
      call++;
      prompts.push(prompt);
      return JSON.stringify(
        call === 1
          ? lesson.plan
          : call === 2 || call === 4
            ? { steps: lesson.steps }
            : call === 3
              ? {
                  approved: false,
                  issues: [
                    {
                      path: "steps.1",
                      problem: "Ambiguïté dans une consigne",
                      fix: "Préciser l’intention",
                    },
                  ],
                }
              : { approved: true, issues: [] },
      );
    },
  );
  assert.equal(call, 5);
  assert.ok(prompts[3].includes("Préciser l’intention"));
  assert.deepEqual(result.lesson.plan, lesson.plan);
});
test("a broken independent reviewer stops instead of endlessly rewriting content", async () => {
  const lesson = copy();
  let call = 0;
  await assert.rejects(
    generateLabLesson(
      { topic: lesson.plan.topic, level: "B1", context: "" },
      async () => {
        call++;
        return JSON.stringify(
          call === 1
            ? lesson.plan
            : call === 2
              ? { steps: lesson.steps }
              : { summary: "missing verdict" },
        );
      },
    ),
    /verdict exploitable/,
  );
  assert.equal(call, 4);
  await assert.rejects(
    reviewLabContent(lesson, async () =>
      JSON.stringify({
        approved: true,
        issues: [{ path: "x", problem: "x", fix: "x" }],
      }),
    ),
    /verdict exploitable/,
  );
});

test("example refresh preserves the teaching scaffold and changes only its selected block", async () => {
  const lesson = copy(),
    target = lesson.steps[0].blocks[0];
  assert.ok(target.type === "comparison");
  const replacement = structuredClone(target);
  replacement.sides[0].example = S(
    "Nous lisions quand le téléphone a sonné.",
    "We were reading when the phone rang.",
    [
      ["lisions", "imparfait"],
      ["a sonné", "passe-compose"],
    ],
  );
  let calls = 0;
  const result = await renewLabExamples(lesson, target.id, async () =>
    JSON.stringify(
      ++calls === 1 ? replacement : { approved: true, issues: [] },
    ),
  );
  assert.equal(calls, 2);
  assert.deepEqual(result.lesson.plan, lesson.plan);
  assert.deepEqual(result.lesson.steps.slice(1), lesson.steps.slice(1));
  assert.deepEqual(lesson.steps[0].blocks[0], target);
  assert.notDeepEqual(result.lesson.steps[0].blocks[0], target);
  const modified = structuredClone(replacement);
  modified.takeaway = "A different teaching rule";
  await assert.rejects(
    renewLabExamples(lesson, target.id, async () => JSON.stringify(modified)),
    /Conservez les règles/,
  );
});
test("v1–v4 backups gain empty isolated tables; v5 keeps lab revisions and sessions", () => {
  for (const version of [1, 2, 3, 4]) {
    const db = upgradeLabBackup(version, { grammarLesson: [{ id: "legacy" }] });
    for (const name of labBackupTables) assert.deepEqual(db[name], []);
    assert.deepEqual(db.grammarLesson, [{ id: "legacy" }]);
  }
  const data = {
    grammarLabLesson: [{ id: "lab" }],
    grammarLabRevision: [{ id: "revision" }],
    grammarLabSession: [{ id: "session" }],
  };
  assert.deepEqual(upgradeLabBackup(5, data), data);
});
