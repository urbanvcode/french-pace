// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  cefrTables,
  currentFormat,
  type Competency,
  type ExamName,
} from "../src/lib/exams/formats";
import {
  displayEstimate,
  expressionAnchors,
  isCurrentVersion,
  levels,
  minimumQuestions,
  officialCefr,
  partOfQuestion,
  scoreExam,
  scoringVersion,
  scoringVersions,
  tallyByLevel,
  tallyByPart,
  type LevelEstimate,
  type ScoredItem,
} from "../src/lib/exams/scoring";
import {
  estimateComprehension,
  estimateExpression,
  insufficientEstimate,
} from "../src/lib/exam-scoring";

const exams: ExamName[] = ["tcf", "tef"];
const golden = JSON.parse(
  readFileSync("tests/fixtures/exam-scoring-golden.json", "utf8"),
);
const pick = (e: LevelEstimate) => ({
  status: e.status,
  cefr: e.cefr,
  nclc: e.nclc,
  centralScore: e.centralScore ?? null,
  scoreRange: e.scoreRange,
  nclcRange: e.nclcRange ?? null,
  reason: e.reason ?? null,
});
const parseItems = (text: string): ScoredItem[] =>
  text.split(" ").map((t) => ({
    level: t.slice(0, -1),
    correct: t.endsWith("+"),
  }));
const spread = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => levels[Math.min(5, Math.floor((i * 6) / n))],
  );
const first = (n: number, k: number): ScoredItem[] =>
  spread(n).map((level, i) => ({ level, correct: i < k }));

test("fixtures: every comprehension and expression result is pinned", () => {
  assert.equal(golden.comprehension.length, 157);
  assert.equal(golden.expression.length, 338);
  for (const c of golden.comprehension)
    assert.deepEqual(
      pick(
        scoreExam({
          kind: "comprehension",
          exam: c.exam,
          skill: c.skill,
          items: parseItems(c.items),
          eligible: c.eligible,
        }),
      ),
      c.v3,
      `${c.exam} ${c.skill} ${c.name}`,
    );
  for (const x of golden.expression)
    assert.deepEqual(
      pick(
        scoreExam({
          kind: "expression",
          exam: x.exam,
          skill: x.skill,
          bands: x.bands,
          eligible: x.eligible,
        }),
      ),
      x.v4,
      `${x.exam} ${x.skill} ${x.bands.join(",")}`,
    );
});

test("fixtures (M.2, v4): only tasks two or more levels apart change, and only their range, which then spans the tasks", () => {
  const index = (b: string) => levels.indexOf(b as (typeof levels)[number]);
  let changed = 0;
  for (const x of golden.expression) {
    const known = x.bands.filter((b: string) => index(b) >= 0).map(index);
    const spread = known.length ? Math.max(...known) - Math.min(...known) : 0;
    const same = JSON.stringify(x.v4) === JSON.stringify(x.v3);
    if (!x.eligible || x.v3.status !== "provisional" || spread < 2) {
      assert.ok(same, `${x.exam} ${x.skill} ${x.bands}`);
      continue;
    }
    changed++;
    assert.equal(x.v4.cefr, x.v3.cefr);
    assert.equal(x.v4.nclc, x.v3.nclc);
    assert.equal(x.v4.centralScore, x.v3.centralScore);
    const anchors = expressionAnchors(x.exam, x.skill);
    assert.ok(x.v4.scoreRange[0] <= Math.min(x.v3.scoreRange[0], anchors[Math.min(...known)]));
    assert.ok(x.v4.scoreRange[1] >= Math.max(x.v3.scoreRange[1], anchors[Math.max(...known)]));
  }
  assert.equal(changed, 200);
});

test("fixtures: comprehension is exactly what it was before 13.4", () => {
  for (const c of golden.comprehension) {
    const { nclcRange, reason, ...rest } = c.v3;
    void nclcRange;
    void reason;
    const {
      nclcRange: n2,
      reason: r2,
      ...before
    } = {
      nclcRange: null,
      reason: null,
      ...c.v2,
    };
    void n2;
    void r2;
    assert.deepEqual(rest, before, `${c.exam} ${c.skill} ${c.name}`);
  }
});

test("fixtures: expression changed only for TCF, and only where an average sits between A1 and B1", () => {
  const changed = golden.expression.filter(
    (x: { v2: object; v3: object }) =>
      JSON.stringify({ ...x.v3, nclcRange: undefined, reason: undefined }) !==
      JSON.stringify({ ...x.v2, nclcRange: undefined, reason: undefined }),
  );
  const abilityOf = (bands: string[]) =>
    bands.reduce(
      (s, b) => s + levels.indexOf(b as (typeof levels)[number]),
      0,
    ) / bands.length;
  for (const x of changed) {
    assert.equal(x.exam, "tcf");
    const ability = abilityOf(x.bands);
    assert.ok(ability > 0 && ability < 2, `ability ${ability} for ${x.bands}`);
  }
  // The A2 anchor is the end of the A1 to A2 stretch and the start of the A2 to B1 one, so only
  // averages strictly between A1 and B1 move: 15 band combinations, on each of two skills.
  assert.equal(changed.length, 30);
  const levelChanged = changed.filter(
    (x: {
      v2: { cefr: string; nclc: string };
      v3: { cefr: string; nclc: string };
    }) => x.v2.cefr !== x.v3.cefr || x.v2.nclc !== x.v3.nclc,
  );
  assert.equal(levelChanged.length, 8);
  for (const x of levelChanged) {
    assert.equal(x.v2.cefr, "B1");
    assert.equal(x.v3.cefr, "A2");
    assert.equal(x.v2.nclc, "5");
    assert.equal(x.v3.nclc, "4");
  }
});

test("anchors come from the official bands, written out here apart from the data", () => {
  for (const skill of ["writing", "speaking"] as const) {
    assert.deepEqual(expressionAnchors("tcf", skill), [1, 4, 8, 12, 16, 19]);
    assert.deepEqual(
      expressionAnchors("tef", skill),
      [150, 250, 350, 450, 550, 650],
    );
  }
  // Each anchor sits inside its own level's band, so one level on every task gives that level back.
  for (const exam of exams)
    for (const skill of ["writing", "speaking"] as const)
      expressionAnchors(exam, skill).forEach((anchor, i) =>
        assert.equal(officialCefr(exam, skill, anchor), levels[i]),
      );
});

test("a single level on every task gives that level, and a range that holds its own band's middle", () => {
  for (const exam of exams)
    for (const skill of ["writing", "speaking"] as const)
      levels.forEach((level, i) => {
        const e = estimateExpression(exam, skill, [level, level], true);
        assert.equal(e.status, "provisional");
        assert.equal(e.cefr, level);
        const anchor = expressionAnchors(exam, skill)[i];
        assert.ok(e.scoreRange![0] <= anchor && anchor <= e.scoreRange![1]);
        assert.equal(e.centralScore, anchor);
      });
});

test("TCF A2 on every task: 4/20 (was 5), A2, NCLC 4, range 2 to 6 (was 2 to 7)", () => {
  const e = estimateExpression("tcf", "writing", ["A2", "A2", "A2"], true);
  assert.equal(e.centralScore, 4);
  assert.deepEqual(e.scoreRange, [2, 6]);
  assert.equal(e.cefr, "A2");
  assert.equal(e.nclc, "4");
  assert.deepEqual(e.nclcRange, ["<4", "5"]);
});

test("comprehension: hand-checked cases", () => {
  const perfect = scoreExam({
    kind: "comprehension",
    exam: "tcf",
    skill: "reading",
    items: first(39, 39),
    eligible: true,
  });
  assert.equal(perfect.centralScore, 699);
  assert.deepEqual(perfect.scoreRange, [619, 699]);
  assert.equal(perfect.cefr, "C2");
  assert.equal(perfect.nclc, "10+");
  const none = estimateComprehension("tcf", "listening", first(39, 0), true);
  assert.equal(none.centralScore, 100);
  assert.equal(none.cefr, "<A1");
  assert.deepEqual(none.scoreRange, [20, 180]);
  // Answering every fourth question is chance level on four choices: no better than A2.
  const chance = estimateComprehension(
    "tef",
    "reading",
    spread(40).map((level, i) => ({ level, correct: i % 4 === 0 })),
    true,
  );
  assert.ok(chance.centralScore! < 300, `chance gave ${chance.centralScore}`);
  // More right never lowers the estimate.
  let last = -1;
  for (let k = 0; k <= 39; k++) {
    const c = estimateComprehension(
      "tcf",
      "reading",
      first(39, k),
      true,
    ).centralScore!;
    assert.ok(c >= last, `k=${k}`);
    last = c;
  }
});

test("insufficient states keep their reason, scale and wording", () => {
  const thin = estimateComprehension("tcf", "reading", first(29, 29), true);
  assert.equal(thin.status, "insufficient");
  assert.equal(thin.reason, "too-few-questions");
  assert.equal(minimumQuestions, 30);
  const fewLevels = estimateComprehension(
    "tcf",
    "reading",
    first(39, 39).map((i) => ({
      ...i,
      level: i.level === "C2" || i.level === "C1" ? "B2" : i.level,
    })),
    true,
  );
  assert.equal(fewLevels.reason, "too-few-levels");
  assert.equal(
    estimateComprehension("tef", "listening", first(40, 40), false).reason,
    "withheld",
  );
  const unknown = estimateComprehension(
    "tcf",
    "reading",
    first(39, 39).map((i, n) => (n === 3 ? { ...i, level: "unknown" } : i)),
    true,
  );
  assert.equal(unknown.reason, "unknown-difficulty");
  assert.equal(unknown.explanation, "Difficulté des questions non renseignée.");
  assert.equal(
    estimateExpression("tcf", "writing", [], true).reason,
    "no-tasks",
  );
  assert.equal(
    estimateExpression("tef", "speaking", ["B2", "D9"], true).reason,
    "unknown-band",
  );
  assert.equal(
    estimateExpression("tef", "writing", ["B2", "B2"], false).reason,
    "withheld",
  );
  for (const e of [thin, fewLevels, unknown]) {
    assert.equal(e.cefr, "Estimation insuffisante");
    assert.equal(e.nclc, "—");
    assert.equal(e.scoreRange, null);
    assert.equal(e.centralScore, undefined);
    assert.equal(e.nclcRange, undefined);
    assert.equal(e.version, scoringVersion);
  }
  const text = insufficientEstimate("tcf", "speaking", "Raison");
  assert.equal(text.scale, "/20");
  assert.equal(text.explanation, "Raison");
  assert.equal(text.reason, "withheld");
});

test("the wording never claims an official result", () => {
  const c = estimateComprehension("tcf", "reading", first(39, 25), true);
  assert.match(c.explanation, /ne constitue pas un résultat officiel/);
  const e = estimateExpression("tef", "writing", ["B2", "B2"], true);
  assert.match(e.explanation, /sans calibration officielle/);
});

test("a new estimate stores its version and the data versions it used", () => {
  for (const exam of exams) {
    const e = estimateComprehension(exam, "reading", first(39, 30), true);
    assert.equal(e.version, scoringVersion);
    assert.deepEqual(e.basis, {
      formatVersion: currentFormat(exam).version,
      nclcTable: e.basis!.nclcTable,
      cefrTable: cefrTables[exam][0].id,
    });
    assert.match(e.basis!.nclcTable, new RegExp(`^${exam}-nclc-`));
  }
  assert.equal(scoringVersions[0].id, scoringVersion);
  assert.equal(
    new Set(scoringVersions.map((v) => v.id)).size,
    scoringVersions.length,
  );
  assert.ok(isCurrentVersion(scoringVersion));
  assert.ok(!isCurrentVersion("practice-ability-v2"));
  assert.ok(!isCurrentVersion(undefined));
});

test("the range is an honest model range: the true ability falls in it about nine times in ten", () => {
  // A seeded learner who answers by the model's own curve. This is the model's sensitivity only:
  // it says nothing about question levels the app mislabelled, so it is never shown as a confidence.
  let seed = 7;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  let hit = 0,
    total = 0;
  for (const theta of [1, 2, 3, 4, 5])
    for (let r = 0; r < 80; r++) {
      const items = spread(39).map((level) => {
        const d = levels.indexOf(level) + 0.5;
        const p = 0.25 + 0.75 / (1 + Math.exp(-(theta - d) * 1.6));
        return { level, correct: rng() < p };
      });
      const e = estimateComprehension("tcf", "reading", items, true);
      const truth = 100 + theta * 100;
      total++;
      if (truth >= e.scoreRange![0] && truth <= e.scoreRange![1]) hit++;
    }
  const share = hit / total;
  assert.ok(share > 0.85 && share < 1, `coverage ${share}`);
});

test("breakdown: counts by level and by part, and the tasks as the evaluation gave them", () => {
  const items: ScoredItem[] = [
    { level: "A1", correct: true, part: "Documents du quotidien" },
    { level: "A1", correct: false, part: "Documents du quotidien" },
    { level: "B2", correct: true, part: "Articles de presse" },
    { level: "C2", correct: false },
  ];
  assert.deepEqual(tallyByLevel(items), [
    { level: "A1", correct: 1, total: 2 },
    { level: "B2", correct: 1, total: 1 },
    { level: "C2", correct: 0, total: 1 },
  ]);
  assert.deepEqual(tallyByPart(items), [
    { part: "Documents du quotidien", correct: 1, total: 2 },
    { part: "Articles de presse", correct: 1, total: 1 },
  ]);
  const full = estimateComprehension(
    "tcf",
    "reading",
    first(39, 30).map((i) => ({ ...i, part: i.level === "A1" ? "p1" : "p2" })),
    true,
  );
  const total = full.breakdown!.byLevel!.reduce((s, l) => s + l.total, 0);
  assert.equal(total, 39);
  assert.equal(full.breakdown!.byLevel!.length, 6);
  assert.deepEqual(
    full.breakdown!.byPart!.map((p) => p.part),
    ["p1", "p2"],
  );
  assert.equal(
    full.breakdown!.byPart!.reduce((s, p) => s + p.total, 0),
    39,
  );
  const task = estimateExpression("tcf", "speaking", ["B1", "B2", "B1"], true);
  assert.deepEqual(task.breakdown!.byTask, [
    { task: 1, level: "B1" },
    { task: 2, level: "B2" },
    { task: 3, level: "B1" },
  ]);
  // Counts only: nothing in a breakdown reads as a rate or a verdict.
  assert.ok(
    !JSON.stringify(full.breakdown).match(/percent|rate|ratio|official/i),
  );
  assert.equal(
    estimateComprehension("tcf", "reading", first(20, 20), true).breakdown,
    undefined,
  );
});

test("part of a question comes from the format data", () => {
  assert.equal(
    partOfQuestion("tef", "reading", 1),
    "Documents de la vie quotidienne",
  );
  assert.equal(partOfQuestion("tef", "reading", 40), "Articles de presse");
  assert.equal(
    partOfQuestion("tcf", "listening", 5),
    "Question et réponses orales",
  );
  assert.equal(partOfQuestion("tcf", "listening", 40), null);
  for (const exam of exams)
    for (const skill of ["reading", "listening"] as const) {
      const count = currentFormat(exam)[skill].questionCount;
      for (let n = 1; n <= count; n++)
        assert.ok(partOfQuestion(exam, skill, n), `${exam} ${skill} ${n}`);
    }
});

test("an old attempt shows its stored labels, and today's reading of the same score is beside it", () => {
  // As stored before 13.1: 3/20 was A1 then, and is A2 on the official grid.
  const stored: LevelEstimate = Object.freeze({
    status: "provisional",
    cefr: "A1",
    nclc: "<4",
    centralScore: 3,
    scoreRange: [1, 5] as [number, number],
    scale: "/20",
    explanation: "Projection indicative.",
    version: "practice-ability-v2",
  });
  const copy = JSON.stringify(stored);
  const shown = displayEstimate(stored, "tcf", "writing");
  assert.equal(
    shown.estimate,
    stored,
    "the stored object itself, not a recalculation",
  );
  assert.equal(shown.estimate.cefr, "A1");
  assert.equal(shown.centralScore, 3);
  assert.deepEqual(shown.restated, { cefr: "A2", nclc: "<4" });
  assert.equal(shown.fromEarlierVersion, true);
  assert.equal(JSON.stringify(stored), copy);
  // 100 on /699 was A1, and is below A1 today.
  const reading = displayEstimate(
    {
      ...stored,
      cefr: "A1",
      nclc: "<4",
      centralScore: 100,
      scoreRange: [20, 180],
      scale: "/699",
    },
    "tcf",
    "reading",
  );
  assert.deepEqual(reading.restated, { cefr: "<A1", nclc: "<4" });
  // Same level, different NCLC: still reported, because the NCLC is what an immigration file uses.
  const sameLevel = displayEstimate(
    { ...stored, cefr: "A2", nclc: "<4", centralScore: 4 },
    "tcf",
    "writing",
  );
  assert.deepEqual(sameLevel.restated, { cefr: "A2", nclc: "4" });
  // Different level, same NCLC.
  const sameNclc = displayEstimate(
    { ...stored, cefr: "A1", nclc: "<4", centralScore: 3 },
    "tcf",
    "writing",
  );
  assert.deepEqual(sameNclc.restated, { cefr: "A2", nclc: "<4" });
  // An attempt whose labels still agree has nothing beside it.
  const agree = displayEstimate(
    { ...stored, cefr: "A2", centralScore: 3 },
    "tcf",
    "writing",
  );
  assert.equal(agree.restated, null);
  // A new attempt agrees with itself, for every score on both scales.
  for (const exam of exams)
    for (const skill of ["reading", "speaking"] as const) {
      const e = estimateComprehension(exam, "reading", first(39, 25), true);
      const x = estimateExpression(exam, "speaking", ["B1", "B2"], true);
      const used = skill === "reading" ? e : x;
      const d = displayEstimate(used, exam, skill);
      assert.equal(d.restated, null);
      assert.equal(d.fromEarlierVersion, false);
    }
  // The oldest attempts hold no central score: the middle of their range stands in, as it always did.
  const oldest = displayEstimate(
    { ...stored, centralScore: undefined, scoreRange: [2, 4], cefr: "A2" },
    "tcf",
    "writing",
  );
  assert.equal(oldest.centralScore, 3);
  // No level, nothing to compare; a score outside the scale cannot be compared.
  assert.equal(
    displayEstimate(
      insufficientEstimate("tcf", "writing", "x"),
      "tcf",
      "writing",
    ).restated,
    null,
  );
  assert.equal(
    displayEstimate({ ...stored, centralScore: 99 }, "tcf", "writing").restated,
    null,
  );
});

test("scoring is pure: no input changes, the same input gives the same result", () => {
  const items = Object.freeze(
    first(39, 22).map((i) => Object.freeze({ ...i })),
  );
  const bands = Object.freeze(["B1", "B2"]) as unknown as string[];
  const a = scoreExam({
    kind: "comprehension",
    exam: "tef",
    skill: "listening",
    items: items as ScoredItem[],
    eligible: true,
  });
  const b = scoreExam({
    kind: "comprehension",
    exam: "tef",
    skill: "listening",
    items: items as ScoredItem[],
    eligible: true,
  });
  assert.deepEqual(a, b);
  assert.deepEqual(
    scoreExam({
      kind: "expression",
      exam: "tcf",
      skill: "writing",
      bands,
      eligible: true,
    }),
    scoreExam({
      kind: "expression",
      exam: "tcf",
      skill: "writing",
      bands,
      eligible: true,
    }),
  );
  assert.throws(
    () =>
      scoreExam({
        kind: "comprehension",
        exam: "tcf",
        skill: "writing" as never,
        items: [],
        eligible: true,
      }),
    /compréhension/,
  );
  assert.throws(
    () =>
      scoreExam({
        kind: "expression",
        exam: "tcf",
        skill: "reading" as never,
        bands: [],
        eligible: true,
      }),
    /expression/,
  );
  assert.equal(
    scoreExam({
      kind: "withheld",
      exam: "tef",
      skill: "speaking" as Competency,
      explanation: "Pas d'audio",
    }).scale,
    "/699",
  );
});

test("the old function names go through the one entry point", () => {
  const items = first(40, 31);
  assert.deepEqual(
    estimateComprehension("tef", "reading", items, true),
    scoreExam({
      kind: "comprehension",
      exam: "tef",
      skill: "reading",
      items,
      eligible: true,
    }),
  );
  assert.deepEqual(
    estimateExpression("tcf", "speaking", ["B1"], true),
    scoreExam({
      kind: "expression",
      exam: "tcf",
      skill: "speaking",
      bands: ["B1"],
      eligible: true,
    }),
  );
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

test("scoring stays pure and has one way in", () => {
  const own = readdirSync("src/lib/exams/scoring");
  for (const name of own) {
    const text = readFileSync(`src/lib/exams/scoring/${name}`, "utf8");
    const specifiers = [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const spec of specifiers)
      assert.ok(
        spec === "../formats" || spec.startsWith("./"),
        `${name} imports ${spec}`,
      );
    assert.ok(!/Date\.now|new Date|Math\.random|process\.env/.test(text), name);
  }
  // Nothing outside the folder reaches into its internals: callers use the folder's index.
  for (const file of sourceFiles("src").concat(sourceFiles("tests"))) {
    if (file.startsWith("src/lib/exams/scoring/")) continue;
    const text = readFileSync(file, "utf8");
    assert.ok(
      !/exams\/scoring\/(comprehension|expression|estimate|official|breakdown|display|versions|types)/.test(
        text,
      ),
      `${file} imports a scoring internal`,
    );
  }
  // exam-scoring.ts computes nothing of its own.
  const facade = readFileSync("src/lib/exam-scoring.ts", "utf8");
  assert.ok(!/Math\.(exp|log|round|floor|ceil)/.test(facade));
});

test("results show the labels an attempt was scored with", () => {
  const screen = readFileSync("src/components/exams/ExamResults.tsx", "utf8");
  assert.ok(!/officialCefr|officialNclc/.test(screen));
  assert.match(screen, /displayEstimate/);
});

test("what the graders store on a new attempt: version, data versions and breakdown", async () => {
  const { gradeExam } = await import("../src/lib/exams/session/marking");
  const { markListening } = await import("../src/lib/exam-attempt");
  const levelsOf = spread(39);
  const readingUnits = levelsOf.map((level, i) => ({
    id: `r${i}`,
    type: i < 20 ? "everyday" : "press",
    difficultyLevel: level,
    questions: [
      {
        id: `q${i}`,
        difficultyLevel: level,
        correctOption: "A",
        explanation: "",
        distractorNotes: [],
        evidence: "",
      },
    ],
  }));
  const answers = Object.fromEntries(
    levelsOf.map((_, i) => [`q${i}`, i < 25 ? "A" : "B"]),
  );
  const graded = gradeExam(
    readingUnits as never,
    answers as never,
    "tcf",
    true,
  );
  assert.equal(graded.estimate.status, "provisional");
  assert.equal(graded.estimate.version, scoringVersion);
  assert.equal(
    graded.estimate.basis?.formatVersion,
    currentFormat("tcf").version,
  );
  assert.equal(graded.estimate.breakdown?.byLevel?.length, 6);
  assert.deepEqual(
    graded.breakdown.everyday,
    { correct: 20, total: 20 },
    "the section breakdown is still stored",
  );
  // The old estimate JSON of an unfinished or short series is still insufficient with the same wording.
  const short = gradeExam(
    readingUnits as never,
    answers as never,
    "tcf",
    false,
  );
  assert.equal(short.estimate.status, "insufficient");
  assert.equal(short.estimate.reason, "withheld");
  const listeningUnits = levelsOf.map((level, i) => ({
    plan: { id: `l${i}`, type: i < 10 ? "dialogue" : "report", level },
    questions: [
      {
        id: `lq${i}`,
        difficultyLevel: level,
        answer: 0,
        evidence: "",
        explanation: "",
        distractors: [],
      },
    ],
  }));
  const state = {
    answers: Object.fromEntries(
      levelsOf.map((_, i) => [`lq${i}`, i < 25 ? 0 : 1]),
    ),
    interrupted: false,
    consumed: listeningUnits.map((u) => u.plan.id),
  };
  const marked = markListening(
    { exam: "tef", scope: "full" } as never,
    listeningUnits as never,
    state as never,
  );
  assert.equal(marked.estimate.version, scoringVersion);
  assert.equal(marked.estimate.status, "provisional");
  assert.deepEqual(marked.breakdown.dialogue, { correct: 10, total: 10 });
  const interrupted = markListening(
    { exam: "tef", scope: "full" } as never,
    listeningUnits as never,
    { ...state, interrupted: true } as never,
  );
  assert.equal(interrupted.estimate.reason, "withheld");
});
