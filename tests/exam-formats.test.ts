// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blueprint, duration, validateUnit } from "../src/lib/competency-exam";
import {
  estimateExpression,
  insufficientEstimate,
  officialCefr,
  officialNclc,
} from "../src/lib/exam-scoring";
import {
  cefrFromScore,
  cefrTables,
  currentFormat,
  examFormats,
  nclcFromScore,
  nclcTables,
  openQuestions,
  scoreMaximum,
  sources,
  type Check,
  type Competency,
  type ExamName,
  type NclcTable,
  type OpenQuestionId,
  type SourceId,
} from "../src/lib/exams/formats";
import { makeBlueprint, publicExam } from "../src/lib/reading-exam";

const exams: ExamName[] = ["tcf", "tef"];
const skills: Competency[] = ["reading", "listening", "writing", "speaking"];
const golden = JSON.parse(
  readFileSync("tests/fixtures/exam-format-golden.json", "utf8"),
);
const allChecks = (): Check[] => [
  ...exams.flatMap((exam) =>
    examFormats[exam].flatMap((format) => [
      format.check,
      format.listeningShortSeries.check,
      format.reading.check,
      format.listening.check,
      format.writing.check,
      format.speaking.check,
      ...format.reading.parts.map((part) => part.check),
      ...format.listening.parts.map((part) => part.check),
      ...format.writing.tasks.map((task) => task.check),
      ...format.speaking.tasks.map((task) => task.check),
    ]),
  ),
  ...exams.flatMap((exam) => nclcTables[exam].map((table) => table.check)),
  ...exams.flatMap((exam) =>
    cefrTables[exam].flatMap((table) =>
      skills.flatMap((skill) => table.bands[skill].map((band) => band.check)),
    ),
  ),
];

// Written out from the official tables, apart from the data, so a slip in either one shows.
// IRCC, TEF Canada, tests after 10 December 2023, then Le français des affaires' 11 and 12.
const tefRows = {
  reading: "306-351 352-392 393-433 434-461 462-502 503-545 546-572 573-614 615-699",
  listening: "306-351 352-392 393-433 434-461 462-502 503-545 546-572 573-614 615-699",
  writing: "268-329 330-378 379-427 428-471 472-511 512-557 558-576 577-618 619-699",
  speaking: "328-386 387-421 422-455 456-493 494-517 518-555 556-591 592-641 642-699",
};
// IRCC, TEF Canada, tests from 1 October 2019 to 10 December 2023.
const tef2019Row = "300-349 350-399 400-449 450-499 500-532 533-565 566-699";
// IRCC, TCF Canada.
const tcfRows = {
  reading: "342-374 375-405 406-452 453-498 499-523 524-548 549-699",
  listening: "331-368 369-397 398-457 458-502 503-522 523-548 549-699",
  writing: "4-5 6-6 7-9 10-11 12-13 14-15 16-20",
  speaking: "4-5 6-6 7-9 10-11 12-13 14-15 16-20",
};
const rowsOf = (table: NclcTable, skill: Competency, top: number) =>
  table.lowerBounds[skill]
    .map((from, i, all) => `${from}-${i + 1 < all.length ? all[i + 1] - 1 : top}`)
    .join(" ");

test("the NCLC tables match the official rows, ranges with no gaps", () => {
  for (const skill of skills) {
    assert.equal(rowsOf(nclcTables.tef[0], skill, 699), tefRows[skill], skill);
    assert.equal(rowsOf(nclcTables.tef[1], skill, 699), tef2019Row, skill);
    assert.equal(
      rowsOf(nclcTables.tcf[0], skill, scoreMaximum("tcf", skill)),
      tcfRows[skill],
      skill,
    );
  }
  assert.equal(nclcTables.tef[0].appliesFrom, "2023-12-11");
  assert.equal(nclcTables.tef[1].appliesTo, "2023-12-10");
});

test("the format values match what the exams' owners state", () => {
  const state = (exam: ExamName) => {
    const f = currentFormat(exam);
    return {
      listening: [
        f.listening.questionCount,
        f.listening.durationSeconds / 60,
        f.listening.choicesPerQuestion,
        f.listening.audioPlays,
      ],
      reading: [
        f.reading.questionCount,
        f.reading.durationSeconds / 60,
        f.reading.choicesPerQuestion,
      ],
      writing: [f.writing.tasks.length, f.writing.durationSeconds / 60],
      speaking: [f.speaking.tasks.length, f.speaking.durationSeconds / 60],
    };
  };
  assert.deepEqual(state("tcf"), {
    listening: [39, 35, 4, 1],
    reading: [39, 60, 4],
    writing: [3, 60],
    speaking: [3, 12],
  });
  assert.deepEqual(state("tef"), {
    listening: [40, 40, 4, 1],
    reading: [40, 60, 4],
    writing: [2, 60],
    speaking: [2, 15],
  });
  const words = (exam: ExamName) =>
    currentFormat(exam).writing.tasks.map((t) => [t.minWords, t.maxWords]);
  assert.deepEqual(words("tcf"), [
    [60, 120],
    [120, 150],
    [120, 180],
  ]);
  assert.deepEqual(words("tef"), [
    [80, null],
    [200, null],
  ]);
  const documents = (exam: ExamName, skill: "writing" | "speaking") =>
    currentFormat(exam)[skill].tasks.map((t) => t.documents);
  assert.deepEqual(documents("tcf", "writing"), [0, 0, 2]);
  assert.deepEqual(documents("tef", "writing"), [1, 1]);
  assert.deepEqual(documents("tef", "speaking"), [1, 1]);
  const times = (exam: ExamName) =>
    currentFormat(exam).speaking.tasks.map((t) => [t.seconds, t.prepSeconds]);
  assert.deepEqual(times("tcf"), [
    [120, 0],
    [210, 120],
    [270, 0],
  ]);
  assert.deepEqual(times("tef"), [
    [300, 0],
    [600, 0],
  ]);
  assert.deepEqual(
    currentFormat("tef").writing.tasks.map((t) => t.seconds),
    [1500, 2100],
  );
  const tcf = currentFormat("tcf");
  assert.equal(
    (tcf.listening.durationSeconds +
      tcf.reading.durationSeconds +
      tcf.writing.durationSeconds +
      tcf.speaking.durationSeconds) /
      60,
    tcf.statedTotalMinutes,
  );
});

test("the data holds together: parts run in order and task times add up", () => {
  for (const exam of exams) {
    const f = currentFormat(exam);
    for (const section of [f.reading, f.listening]) {
      let next = 1;
      for (const part of section.parts) {
        assert.equal(part.firstQuestion, next, `${exam} ${part.type} start`);
        const count = part.lastQuestion - part.firstQuestion + 1;
        assert.equal(count % part.questionsPerUnit, 0, `${exam} ${part.type}`);
        next = part.lastQuestion + 1;
      }
      assert.equal(next - 1, section.questionCount, exam);
    }
    for (const part of f.listening.parts) {
      assert.ok(part.presentation, `${exam} ${part.type}`);
      assert.equal(typeof part.previewSeconds, "number");
      assert.equal(typeof part.responseSeconds, "number");
    }
    assert.equal(
      f.speaking.tasks.reduce((sum, t) => sum + t.seconds + t.prepSeconds, 0),
      f.speaking.durationSeconds,
      `${exam} speaking`,
    );
  }
  const tefWriting = currentFormat("tef").writing;
  assert.equal(
    tefWriting.tasks.reduce((sum, t) => sum + t.seconds, 0),
    tefWriting.durationSeconds,
  );
});

test("exam plans, durations and level tables are the same as before the move", () => {
  for (const key of Object.keys(golden.plans)) {
    const [exam, skill, scope] = key.split("/") as [
      ExamName,
      "listening" | "writing" | "speaking",
      "short" | "full" | "source",
    ];
    const config = { exam, skill, scope, level: "B1", theme: "", instructions: "" } as const;
    // Text, not deep equal: plans go into prompts and stored rows as JSON, key order included.
    assert.equal(JSON.stringify(blueprint(config)), JSON.stringify(golden.plans[key]), key);
    assert.equal(duration(config), golden.durations[key], key);
  }
  for (const exam of exams)
    for (const skill of skills)
      for (let score = 0; score <= scoreMaximum(exam, skill); score++) {
        const lastAtOrBelow = (runs: [number, string][]) =>
          runs.filter(([from]) => from <= score).at(-1)?.[1];
        const key = `${exam}/${skill}`;
        assert.equal(
          officialNclc(exam, skill, score),
          lastAtOrBelow(golden.nclc[key]),
          `${key} ${score}`,
        );
        assert.equal(
          officialCefr(exam, skill, score),
          lastAtOrBelow(golden.cefr[key]),
          `${key} ${score}`,
        );
      }
});

test("the score helpers name the top row, the floor and an older table", () => {
  assert.equal(nclcFromScore("tcf", "writing", 3), "<4");
  assert.equal(nclcFromScore("tcf", "writing", 16), "10+");
  assert.equal(nclcFromScore("tcf", "reading", 699), "10+");
  assert.equal(nclcFromScore("tef", "reading", 546), "10");
  assert.equal(nclcFromScore("tef", "reading", 615), "12");
  assert.equal(nclcFromScore("tef", "reading", 540, nclcTables.tef[1]), "9");
  assert.equal(cefrFromScore("tef", "speaking", 99), "<A1");
  assert.equal(cefrFromScore("tef", "speaking", 100), "A1");
  assert.equal(cefrFromScore("tcf", "writing", 0), "<A1");
  assert.equal(cefrFromScore("tcf", "writing", 20), "C2");
  assert.throws(() => officialNclc("tcf", "speaking", 21), /hors échelle/);
  assert.throws(() => officialNclc("tef", "speaking", 700), /hors échelle/);
  assert.throws(() => officialNclc("tef", "speaking", Number.NaN), /hors échelle/);
  assert.equal(insufficientEstimate("tcf", "speaking", "x").scale, "/20");
  assert.equal(insufficientEstimate("tcf", "reading", "x").scale, "/699");
  assert.equal(insufficientEstimate("tef", "speaking", "x").scale, "/699");
  assert.equal(estimateExpression("tcf", "writing", ["B2"], true).scale, "/20");
});

test("each writing task asks for the documents its format states", () => {
  const unit = (documents: number) => ({
    id: "u1",
    title: "Sujet",
    instructions: "Consigne",
    documents: Array.from({ length: documents }, (_, i) => ({
      title: `Document ${i}`,
      body: `Texte ${i}`,
    })),
  });
  for (const exam of exams) {
    const config = { exam, skill: "writing", scope: "full", level: "B1", theme: "", instructions: "" } as const;
    for (const plan of blueprint(config)) {
      const wanted = currentFormat(exam).writing.tasks.find((t) => t.id === plan.type)!.documents;
      assert.doesNotThrow(() => validateUnit(unit(wanted), plan, config));
      assert.throws(() => validateUnit(unit(wanted + 1), plan, config), /document/);
    }
  }
});

test("every value names a source with a check date, and every doubt is listed", () => {
  const used = new Set<SourceId>();
  const questions = new Set<OpenQuestionId>();
  for (const check of allChecks()) {
    check.sources.forEach((source) => used.add(source));
    if (check.status === "confirmed")
      assert.ok(check.sources.length, "a confirmed value needs a source");
    if ("question" in check && check.question) {
      assert.ok(openQuestions[check.question], check.question);
      questions.add(check.question);
    } else {
      assert.ok(
        check.status === "confirmed" || check.status === "app-choice",
        `${check.status} needs an open question`,
      );
    }
  }
  for (const [id, source] of Object.entries(sources)) {
    assert.ok(used.has(id as SourceId), `${id} is cited by nothing`);
    assert.match(source.url, /^https:\/\//, id);
    assert.match(source.checkedOn, /^\d{4}-\d{2}-\d{2}$/, id);
  }
  // Questions about the exam as a whole, not about one stored value.
  const general: OpenQuestionId[] = [
    "tcf-reply-times",
    "level-spread",
    "express-entry-tef-column",
    "unconfirmed-format-news",
  ];
  for (const id of Object.keys(openQuestions) as OpenQuestionId[]) {
    assert.equal(openQuestions[id].id, id);
    assert.equal(
      questions.has(id),
      !general.includes(id),
      `${id} should be tied to a value, or marked general`,
    );
  }
});

test("the level tables match the official grids", () => {
  const ranges = (exam: ExamName, skill: Competency) => {
    const bands = cefrTables[exam][0].bands[skill];
    return bands
      .map(
        (b, i) =>
          `${b.level} ${b.from}-${i + 1 < bands.length ? bands[i + 1].from - 1 : scoreMaximum(exam, skill)}`,
      )
      .join(", ");
  };
  // France Éducation international, Grilles de niveaux du TCF.
  const tcfScores =
    "A1 101-199, A2 200-299, B1 300-399, B2 400-499, C1 500-599, C2 600-699";
  const tcfNotes = "A1 1-1, A2 2-5, B1 6-9, B2 10-13, C1 14-17, C2 18-20";
  // Le français des affaires, Correspondance Score TEF - Niveau CECR.
  const tefScores =
    "A1 100-199, A2 200-299, B1 300-399, B2 400-499, C1 500-599, C2 600-699";
  assert.equal(ranges("tcf", "reading"), tcfScores);
  assert.equal(ranges("tcf", "listening"), tcfScores);
  assert.equal(ranges("tcf", "writing"), tcfNotes);
  assert.equal(ranges("tcf", "speaking"), tcfNotes);
  for (const skill of skills) assert.equal(ranges("tef", skill), tefScores);
  assert.equal(cefrFromScore("tcf", "reading", 100), "<A1");
  assert.equal(cefrFromScore("tcf", "reading", 101), "A1");
  assert.equal(cefrFromScore("tef", "reading", 100), "A1");
});

test("a TCF expression rating lands on its own level on the official grid", () => {
  for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"])
    for (const skill of ["writing", "speaking"] as const)
      assert.equal(
        estimateExpression("tcf", skill, [level], true).cefr,
        level,
        `${skill} ${level}`,
      );
});

test("the values still in doubt stay marked as doubts", () => {
  assert.equal(
    currentFormat("tef").listening.parts.find((p) => p.type === "reportage")!
      .check.status,
    "conflict",
  );
  assert.ok(
    currentFormat("tcf").listening.parts.every(
      (p) => p.check.status === "unconfirmed",
    ),
  );
  assert.ok(
    currentFormat("tcf").reading.parts.every(
      (p) => p.check.status === "unconfirmed",
    ),
  );
});

test("the reading generator, not moved yet, agrees with the format data", () => {
  for (const exam of exams) {
    const config = {
      exam,
      scope: "full",
      focus: "everyday",
      level: "B1",
      theme: "",
      instructions: "",
    } as const;
    const plan = makeBlueprint(config);
    const section = currentFormat(exam).reading;
    assert.equal(plan.reduce((sum, unit) => sum + unit.count, 0), section.questionCount, exam);
    assert.equal(publicExam("x", config, []).durationSeconds, section.durationSeconds, exam);
    let question = 1;
    for (const unit of plan) {
      const part = section.parts.find(
        (p) => question >= p.firstQuestion && question <= p.lastQuestion,
      )!;
      assert.equal(unit.type, part.type, `${exam} question ${question}`);
      assert.equal(unit.count, part.questionsPerUnit, `${exam} question ${question}`);
      question += unit.count;
    }
  }
});

test("the scoring files keep no copy of the moved values", () => {
  const scoring = readFileSync("src/lib/exam-scoring.ts", "utf8");
  const competency = readFileSync("src/lib/competency-exam.ts", "utf8");
  for (const moved of [/\b342\b/, /\b306\b/, /\b549\b/, /\b615\b/, /canada\.ca/])
    assert.doesNotMatch(scoring, moved);
  for (const moved of [/\b2100\b/, /\b2400\b/, /\b1500\b/, /\b3600\b/, /\b720\b/, /"task1"/, /"sectionA"/, /"picture_dialogue"/])
    assert.doesNotMatch(competency, moved);
});
