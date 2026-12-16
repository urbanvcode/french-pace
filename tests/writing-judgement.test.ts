// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.2: the one writing judgement, on fake replies. No live call.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import {
  activityResult,
  examFromManualReply,
  examManualPrompt,
  examTaskCriterionLabel,
  finalizeJudgement,
  freeFromReply,
  freePrompt,
  judgeActivity,
  judgeExamTask,
  judgeFree,
  judgePractice,
  judgementPrompt,
  judgementVersion,
  nclcForLevel,
  practiceFromReply,
  practicePrompt,
  targetGap,
  type ExamUnit,
} from "../src/lib/writing/judgement/server";
import {
  readEvaluation,
  rigorousEvaluationSchema,
} from "../src/lib/writing/evaluation";
import {
  freeWritingSchema,
  readFreeWriting,
} from "../src/lib/writing/free-writing";
import {
  activityJudgementExtension,
  activityWrittenEvaluationSchema,
} from "../src/lib/writing/activity-evaluation";

const text =
  "Bonjour Paul, je t’écris pour te proposer un déjeuner samedi. Je suis aller au marché hier, donc il pleuvait.";
const task = {
  instructions: "Proposez un déjeuner à un ami.",
  targetCefr: "B2",
  examType: "tcf",
  promptType: "tcf_task1",
  minWords: 60,
  maxWords: 120,
};
const crit = (score: number, band = "B1") => ({
  score,
  band,
  explanation: "Explication claire.",
  evidence: "Bonjour Paul",
});
function reply(over: Record<string, unknown> = {}) {
  return {
    onTopic: {
      verdict: "on_topic",
      reason: "Le texte propose bien un déjeuner.",
    },
    level: {
      cefr: "A2",
      evidence: "Phrases simples, erreur d'auxiliaire et de participe.",
    },
    criteria: {
      task: crit(14),
      register: crit(13),
      coherence: crit(10),
      vocabulary: crit(11),
      accuracy: crit(8, "A2"),
    },
    requirements: [
      {
        requirement: "Proposer un déjeuner",
        status: "met",
        evidence: "te proposer un déjeuner",
      },
    ],
    corrections: [
      {
        original: "Je suis aller",
        corrected: "Je suis allé",
        explanation: "Après être, le participe passé.",
        kind: "error",
        category: "tense",
      },
      {
        original: "donc il pleuvait",
        corrected: "alors qu'il pleuvait",
        explanation:
          "« donc » annonce une conséquence ; ici ce n'en est pas une.",
        kind: "error",
        category: "connector",
      },
    ],
    connectorAudit: "« donc » est mal employé.",
    taskAchievement: "La proposition est claire.",
    summary: "Le message est clair ; revoyez le passé composé.",
    nextSteps: ["Revoyez le passé composé avec être."],
    rewrite: "Bonjour Paul, je t’écris pour te proposer un déjeuner samedi.",
    ...over,
  };
}
/** The JSON schema lists every level as an allowed value, so it is left out when looking for a level. */
const withoutSchemaLine = (prompt: string) =>
  prompt
    .split("\n")
    .filter((line) => !line.includes('"$schema"'))
    .join("\n");
const practiceInput = {
  text,
  task: {
    instructions: task.instructions,
    exam: "tcf" as const,
    type: "tcf_task1",
    minWords: 60,
    maxWords: 120,
  },
};

test("the target level is never part of the judgement: the prompt is the same at any target", () => {
  const atB2 = practicePrompt(text, task);
  const atA1 = practicePrompt(text, { ...task, targetCefr: "A1" });
  assert.equal(atB2, atA1);
  const withoutSchema = withoutSchemaLine(atB2);
  assert.doesNotMatch(withoutSchema, /niveau cible|targetCefr|B2/);
});

test("the mission's level is left out of Activity's prompt", () => {
  const extension = activityJudgementExtension({
    id: "m",
    skill: "grammar",
    title: "Accords",
    objective: "Accorder",
    cefrLevel: "C1",
    minutes: 10,
  } as never);
  const prompt = judgementPrompt({ text, task: null }, extension);
  assert.doesNotMatch(prompt, /cefrLevel/);
  assert.doesNotMatch(withoutSchemaLine(prompt), /"C1"/);
});

test("a judgement gives level, NCLC from the level, fixed criteria, categories and spans", () => {
  const j = finalizeJudgement(reply(), practiceInput, false);
  assert.equal(j.judgementVersion, judgementVersion);
  assert.equal(j.level, "A2");
  assert.equal(j.nclc, nclcForLevel("A2"));
  assert.deepEqual(Object.keys(j.criteria).sort(), [
    "accuracy",
    "coherence",
    "register",
    "task",
    "vocabulary",
  ]);
  assert.equal(j.corrections[0].category, "tense");
  assert.equal(
    text.slice(j.corrections[0].span.start, j.corrections[0].span.end),
    "Je suis aller",
  );
  assert.equal(j.corrections[1].category, "connector");
  assert.equal(j.offTopicNote, null);
});

test("NCLC rises with the level and is read from the official table", () => {
  const values = (["A1", "A2", "B1", "B2", "C1", "C2"] as const).map(
    nclcForLevel,
  );
  // C2's anchor sits in the table's open top level, so it reads the same as C1.
  for (let i = 1; i < values.length; i++)
    assert.ok(values[i] >= values[i - 1], values.join(","));
  assert.deepEqual(new Set(values.slice(0, 5)).size, 5, values.join(","));
  assert.ok(values.every((value) => value >= 1 && value <= 12));
});

test("a quote with other apostrophes or case is found and copied from the text", () => {
  const j = finalizeJudgement(
    reply({
      corrections: [
        {
          original: "je t'écris",
          corrected: "je vous écris",
          explanation: "Registre.",
          kind: "suggestion",
          category: "register",
        },
      ],
    }),
    practiceInput,
    false,
  );
  assert.equal(j.corrections[0].original, "je t’écris");
});

test("a quote not in the text is sent back for repair, then dropped on the last round instead of refusing", () => {
  const bad = reply({
    corrections: [
      {
        original: "Je suis aller",
        corrected: "Je suis allé",
        explanation: "Participe.",
        kind: "error",
        category: "tense",
      },
      {
        original: "invente; aussi",
        corrected: "x",
        explanation: "Inventé.",
        kind: "error",
        category: "other",
      },
    ],
  });
  assert.throws(
    () => finalizeJudgement(bad, practiceInput, false),
    /passage absent/,
  );
  const j = finalizeJudgement(bad, practiceInput, true);
  assert.equal(j.corrections.length, 1);
  assert.equal(j.droppedQuotes, 1);
});

test("an unknown category is kept as other rather than refusing the reply", () => {
  const j = finalizeJudgement(
    reply({
      corrections: [
        {
          original: "Je suis aller",
          corrected: "Je suis allé",
          explanation: "Participe.",
          kind: "error",
          category: "auxiliaire",
        },
      ],
    }),
    practiceInput,
    false,
  );
  assert.equal(j.corrections[0].category, "other");
});

test("off-topic: A1 shown, criteria capped at 4, the language's level kept and said plainly", () => {
  const j = finalizeJudgement(
    reply({
      onTopic: { verdict: "off_topic", reason: "Le texte parle d'un film." },
      level: { cefr: "B2", evidence: "Langue variée et précise." },
    }),
    practiceInput,
    false,
  );
  assert.equal(j.level, "A1");
  assert.equal(j.languageLevel.cefr, "B2");
  assert.ok(
    Object.values(j.criteria).every(
      (value) => value!.score <= 4 && value!.band === "A1",
    ),
  );
  assert.match(j.offTopicNote!, /ne répond pas à la consigne.*niveau B2/);
  const practice = practiceFromReply(
    reply({
      onTopic: { verdict: "off_topic", reason: "Un film." },
      level: { cefr: "B2", evidence: "Langue variée et précise." },
    }),
    text,
    task,
  );
  assert.ok(practice.totalScore <= 20);
  assert.equal(practice.estimatedCefr, "A1");
});

test("partly on topic changes nothing by rule", () => {
  const j = finalizeJudgement(
    reply({ onTopic: { verdict: "partly", reason: "Il manque l'heure." } }),
    practiceInput,
    false,
  );
  assert.equal(j.level, "A2");
  assert.equal(j.offTopicNote, null);
});

test("with a task, five criteria and requirements are required; without, task and register drop", () => {
  const { task: _task, ...four } = reply().criteria;
  assert.throws(
    () => finalizeJudgement(reply({ criteria: four }), practiceInput, false),
    /task manque/,
  );
  assert.throws(
    () => finalizeJudgement(reply({ requirements: [] }), practiceInput, false),
    /requirements/,
  );
  const free = finalizeJudgement(
    reply({ onTopic: { verdict: "on_topic", reason: "Clair." } }),
    { text, task: null },
    false,
  );
  assert.equal(free.criteria.task, undefined);
  assert.equal(free.criteria.register, undefined);
  assert.equal(free.onTopic.verdict, "no_task");
  assert.deepEqual(free.requirements, []);
  assert.doesNotMatch(freePrompt(text), /CONSIGNE \(/);
});

test("Practice on the core: one call, schemaVersion 2's shape, the gap to the target worked out after", async () => {
  let calls = 0;
  const saved = await judgePractice(text, task, async (prompt) => {
    calls++;
    assert.doesNotMatch(withoutSchemaLine(prompt), /B2/);
    return JSON.stringify(reply());
  });
  assert.equal(calls, 1);
  rigorousEvaluationSchema.parse(saved);
  assert.equal(saved.estimatedCefr, "A2");
  assert.equal(saved.scoreGrammar, 40);
  assert.equal(saved.totalScore, 14 + 13 + 10 + 11 + 8);
  assert.equal(
    saved.targetGap?.line,
    "Objectif du sujet : B2. Votre texte : A2, 2 niveaux en dessous.",
  );
  const reread = readEvaluation(JSON.stringify(saved))!;
  assert.equal(reread.judgement?.level, "A2");
  assert.equal(reread.targetGap?.gap, -2);
});

test("the gap reads one level, at the level, above", () => {
  assert.match(targetGap("B1", "A2")!.line, /un niveau en dessous/);
  assert.match(targetGap("B1", "B1")!.line, /au niveau visé/);
  assert.match(targetGap("B1", "C1")!.line, /2 niveaux au-dessus/);
  assert.equal(targetGap("free", "B1"), null);
});

test("a bad quote costs one repair round and then a correct reply goes through", async () => {
  const replies = [
    reply({
      corrections: [
        {
          original: "absent du texte",
          corrected: "x",
          explanation: "Inventé.",
          kind: "error",
          category: "other",
        },
      ],
    }),
    reply(),
  ];
  const prompts: string[] = [];
  const saved = await judgeFree(text, async (prompt) => {
    prompts.push(prompt);
    return JSON.stringify(replies.shift());
  });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /RÉPARATION/);
  freeWritingSchema.parse(saved);
  assert.equal(saved.levelEvidence, reply().level.evidence);
  assert.equal(saved.scoreCoherence, 50);
});

test("a quote still missing after repair is dropped, so the learner never sees an error", async () => {
  const bad = reply({
    corrections: [
      {
        original: "absent du texte",
        corrected: "x",
        explanation: "Inventé.",
        kind: "error",
        category: "other",
      },
    ],
  });
  let calls = 0;
  const saved = await judgeFree(text, async () => {
    calls++;
    return JSON.stringify(bad);
  });
  assert.equal(calls, 2);
  assert.equal(saved.corrections.length, 0);
  assert.equal(saved.judgement.droppedQuotes, 1);
});

const mission = {
  id: "m",
  skill: "grammar",
  title: "Accords",
  objective: "Accorder",
  cefrLevel: "B1",
  minutes: 10,
} as never;
const assessment = {
  skill: "grammar",
  goal: "Employer le passé composé.",
  overall: "attained",
  targets: [
    {
      target: "passé composé",
      status: "met",
      evidence: "Je suis aller",
      explanation: "Présent.",
    },
  ],
  nextPractice: "Réécrivez la phrase au passé composé.",
};

test("Activity stores the text's level, never the mission's (failed before M.2: B1 for every text)", async () => {
  const extension = activityJudgementExtension(mission);
  const saved = await judgeActivity(
    text,
    "Racontez votre journée.",
    extension,
    async () =>
      JSON.stringify({
        ...reply({
          level: { cefr: "C1", evidence: "Structures complexes et précises." },
        }),
        activityAssessment: assessment,
      }),
  );
  activityWrittenEvaluationSchema.parse(saved);
  assert.equal(saved.estimatedCefr, "C1");
  assert.equal(saved.activityAssessment.overall, "attained");
});

test("Activity's quote check: a near quote is accepted, an absent one gets one repair then is emptied", async () => {
  const extension = activityJudgementExtension(mission);
  const near = {
    ...assessment,
    targets: [{ ...assessment.targets[0], evidence: "je SUIS aller" }],
  };
  let calls = 0;
  const first = await judgeActivity(text, "Racontez.", extension, async () => {
    calls++;
    return JSON.stringify({ ...reply(), activityAssessment: near });
  });
  assert.equal(calls, 1);
  assert.equal(first.activityAssessment.targets[0].evidence, "Je suis aller");
  const absent = {
    ...assessment,
    targets: [{ ...assessment.targets[0], evidence: "nous sommes allés" }],
  };
  calls = 0;
  const second = await judgeActivity(text, "Racontez.", extension, async () => {
    calls++;
    return JSON.stringify({ ...reply(), activityAssessment: absent });
  });
  assert.equal(calls, 2);
  assert.equal(second.activityAssessment.targets[0].evidence, "");
  assert.equal(second.activityAssessment.targets[0].status, "partial");
  assert.equal(second.activityAssessment.overall, "developing");
});

test("Activity refuses a mission result for another skill", async () => {
  const extension = activityJudgementExtension(mission);
  await assert.rejects(
    judgeActivity(text, "Racontez.", extension, async () =>
      JSON.stringify({
        ...reply(),
        activityAssessment: { ...assessment, skill: "vocabulary" },
      }),
    ),
  );
});

const unit: ExamUnit = {
  id: "u3",
  type: "task3",
  instructions: "Comparez les deux documents.",
  documents: [{ title: "A", body: "Texte A" }],
  min: 120,
  max: 180,
};

test("Exam: fixed criteria with fixed labels on every read (failed before M.2: 0 of 18 texts kept their labels)", async () => {
  const one = await judgeExamTask("tcf", unit, text, async () =>
    JSON.stringify(reply()),
  );
  const two = await judgeExamTask("tcf", unit, text, async () =>
    JSON.stringify(reply({ criteria: { ...reply().criteria, task: crit(5) } })),
  );
  assert.deepEqual(
    one.criteria.map((c) => c.label),
    two.criteria.map((c) => c.label),
  );
  assert.deepEqual(
    one.criteria.map((c) => c.label),
    [
      "Comparaison des documents et opinion",
      "Registre et destinataire",
      "Organisation",
      "Vocabulaire",
      "Grammaire et orthographe",
    ],
  );
  assert.equal(
    examTaskCriterionLabel("tcf", "task1"),
    "Respect de la consigne",
  );
  assert.equal(examTaskCriterionLabel("tef", "sectionA"), "Suite de l'article");
});

test("Exam: a wrong connector is a correction the task keeps (failed before M.2: no corrections at all)", async () => {
  const judged = await judgeExamTask("tcf", unit, text, async () =>
    JSON.stringify(reply()),
  );
  assert.ok(
    judged.corrections.some(
      (c) => c.category === "connector" && c.original === "donc il pleuvait",
    ),
  );
  assert.equal(judged.nextSteps.length, 1);
});

test("Exam: a reply with four criteria is repaired, not refused (failed before M.2: the route threw)", async () => {
  const { register: _register, ...four } = reply().criteria;
  const replies = [reply({ criteria: four }), reply()];
  let calls = 0;
  const judged = await judgeExamTask("tcf", unit, text, async () => {
    calls++;
    return JSON.stringify(replies.shift());
  });
  assert.equal(calls, 2);
  assert.equal(judged.criteria.length, 5);
});

test("Exam: broken JSON gets a repair round", async () => {
  const replies = ["{ pas du json", JSON.stringify(reply())];
  const judged = await judgeExamTask("tcf", unit, text, async () =>
    replies.shift()!,
  );
  assert.equal(judged.cefr, "A2");
});

test("Exam: an off-topic task gets A1 and says the language's level", async () => {
  const judged = await judgeExamTask("tcf", unit, text, async () =>
    JSON.stringify(
      reply({
        onTopic: { verdict: "off_topic", reason: "Autre sujet." },
        level: { cefr: "B2", evidence: "Langue variée et sûre." },
      }),
    ),
  );
  assert.equal(judged.cefr, "A1");
  assert.match(judged.summary, /niveau B2/);
});

test("Exam manual mode: one prompt for all tasks, each reply checked by the core", () => {
  const units = [
    { unit: { ...unit, id: "u1", type: "task1" }, text },
    { unit, text },
  ];
  const prompt = examManualPrompt("tcf", units);
  assert.match(prompt, /TÂCHE "u1"/);
  assert.match(prompt, /TÂCHE "u3"/);
  const tasks = examFromManualReply("tcf", units, {
    tasks: [
      { id: "u1", ...reply() },
      { id: "u3", ...reply() },
    ],
  });
  assert.deepEqual(
    tasks.map((t) => t.id),
    ["u1", "u3"],
  );
  assert.throws(
    () =>
      examFromManualReply("tcf", units, { tasks: [{ id: "u1", ...reply() }] }),
    /u3/,
  );
});

test("Activity's result shape carries the core's head", () => {
  const j = finalizeJudgement(reply(), practiceInput, false);
  const stored = activityResult(j, assessment);
  assert.equal(stored.judgement.judgementVersion, judgementVersion);
});

// Old saved corrections of every earlier shape still open.
const legacy = {
  estimatedCefr: "B1",
  estimatedNclc: 5,
  scoreGrammar: 70,
  scoreVocabulary: 65,
  scoreCoherence: 60,
  taskAchievement: "Correct.",
  summary: "Bien.",
  corrections: [
    {
      original: "Je suis aller",
      corrected: "Je suis allé",
      explanation: "Participe.",
    },
  ],
  connectorAudit: "Simple.",
  nextSteps: ["Relisez."],
  rewrite: "Texte.",
};
const v2 = {
  ...legacy,
  schemaVersion: 2,
  criteria: Object.fromEntries(
    ["task", "register", "coherence", "vocabulary", "accuracy"].map((key) => [
      key,
      { score: 12, explanation: "Assez bien.", evidence: "Bonjour" },
    ]),
  ),
  requirements: [
    { requirement: "Inviter", status: "met", evidence: "proposer" },
  ],
  corrections: [{ ...legacy.corrections[0], kind: "error" }],
  length: { count: 20, min: 60, max: 120, status: "short" },
  assignment: task,
};
const v3 = {
  ...legacy,
  schemaVersion: 3,
  corrections: [{ ...legacy.corrections[0], kind: "error" }],
  activityAssessment: assessment,
};
const freeOld = {
  ...legacy,
  corrections: [{ ...legacy.corrections[0], kind: "error" }],
  levelEvidence: "Phrases simples, peu d'indices.",
};

test("old saved corrections of every shape still open", () => {
  assert.equal(readEvaluation(JSON.stringify(legacy))?.estimatedCefr, "B1");
  const two = readEvaluation(JSON.stringify(v2))!;
  assert.equal(two.schemaVersion, 2);
  assert.equal(two.totalScore, 60);
  assert.equal(two.judgement, undefined);
  assert.equal(two.targetGap, undefined);
  const three = readEvaluation(JSON.stringify(v3))!;
  assert.equal(three.activityAssessment?.overall, "attained");
  assert.equal(
    three.estimatedCefr,
    "B1",
    "an old Activity result keeps the level it was stored with",
  );
  assert.equal(
    readFreeWriting(JSON.stringify(freeOld))?.levelEvidence,
    freeOld.levelEvidence,
  );
  assert.equal(readFreeWriting("{not json"), null);
  assert.equal(readFreeWriting(JSON.stringify({ hello: 1 })), null);
});

test("new results open through the same readers", () => {
  const practice = practiceFromReply(reply(), text, task);
  assert.equal(readEvaluation(JSON.stringify(practice))?.schemaVersion, 2);
  const free = freeFromReply(reply(), text);
  assert.equal(readFreeWriting(JSON.stringify(free))?.judgement?.level, "A2");
  const stored = readEvaluation(
    JSON.stringify(
      activityResult(
        finalizeJudgement(reply(), practiceInput, false),
        assessment,
      ),
    ),
  )!;
  assert.equal(stored.schemaVersion, 3);
  assert.equal(stored.judgement?.level, "A2");
});

test("nothing outside the judgement folder reaches its inner files", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (path.endsWith("writing/judgement")) continue;
        walk(path);
      } else if (
        /\.(ts|tsx)$/.test(entry.name) &&
        /judgement\/(?!index"|server")[a-z-]+"/.test(readFileSync(path, "utf8"))
      )
        offenders.push(path);
    }
  };
  walk("src");
  assert.deepEqual(offenders, []);
});

/** Every file a module reaches through relative and `@/` imports, from source. */
function reachable(start: string) {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const dir = file.slice(0, file.lastIndexOf("/"));
    // Type-only imports vanish from the bundle, so they don't count.
    for (const [, spec] of readFileSync(file, "utf8").matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gms)) {
      const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? new URL(spec, `file:///${dir}/`).pathname.slice(1) : null;
      if (!base) continue;
      const found = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((candidate) => {
        try {
          readFileSync(candidate);
          return true;
        } catch {
          return false;
        }
      });
      if (found) visit(found);
    }
  };
  visit(start);
  return [...seen];
}

test("the browser-safe entry never reaches the AI queue (a writing page broke on node:async_hooks when it did)", () => {
  for (const start of ["src/lib/writing/judgement/index.ts", "src/lib/writing/evaluation.ts", "src/components/writing/WritingEvaluation.tsx", "src/components/answer-analysis/PatternsView.tsx"]) {
    const files = reachable(start);
    assert.deepEqual(files.filter((file) => /lib\/ai\/(validated-json|request-queue|client)\.ts$/.test(file)), [], start);
  }
});

// M.2 follow-up (writing-judgement-v2): fewer wrong corrections, one quote per fault.

test("v2: a punctuation choice is never stored as an error, only as a suggestion", () => {
  const punctuated = "Mais le bureau est bien aussi, il y a les amis. Je suis aller au marché.";
  const j = finalizeJudgement(
    reply({
      corrections: [
        { original: "aussi, il y a", corrected: "aussi ; il y a", explanation: "Point-virgule.", kind: "error", category: "punctuation" },
        { original: "suis aller", corrected: "suis allé", explanation: "Participe.", kind: "error", category: "tense" },
      ],
    }),
    { ...practiceInput, text: punctuated },
    false,
  );
  assert.deepEqual(j.corrections.map((c) => [c.category, c.kind]), [["punctuation", "suggestion"], ["tense", "error"]]);
});

test("v2: a quote found more than once in the text is sent back once, so the right place is marked", () => {
  const twice = "Le matin, le bus est en retard. Je prends le meilleur saison pour voyager.";
  const ambiguous = reply({ corrections: [{ original: "le", corrected: "la", explanation: "Saison est féminin.", kind: "error", category: "gender" }] });
  assert.throws(() => finalizeJudgement(ambiguous, { ...practiceInput, text: twice }, false), /plusieurs fois/);
  // On the last round it is kept at its first place rather than lost.
  assert.equal(finalizeJudgement(ambiguous, { ...practiceInput, text: twice }, true).corrections.length, 1);
  const whole = reply({ corrections: [{ original: "le meilleur saison", corrected: "la meilleure saison", explanation: "Saison est féminin.", kind: "error", category: "gender" }] });
  const j = finalizeJudgement(whole, { ...practiceInput, text: twice }, false);
  assert.equal(twice.slice(j.corrections[0].span.start, j.corrections[0].span.end), "le meilleur saison");
});

test("v2: the prompt says punctuation is style, accepted usage stands, and a quote is the whole word group", () => {
  const prompt = practicePrompt(text, task);
  assert.match(prompt, /ponctuation[^.]*suggestion/i);
  assert.match(prompt, /l'usage admet deux formes/);
  assert.match(prompt, /groupe de mots entier/);
  assert.equal(judgementVersion, "writing-judgement-v2");
});
