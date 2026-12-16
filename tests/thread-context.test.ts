// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import type { Activity } from "../src/lib/schedule/planner";
import { briefFormatRules, comprehensionFollowUp, documentOf, validateBriefExercise } from "../src/lib/schedule/thread-context";

const day = generateFullCurriculum({
  track: "exam",
  examType: "tcf",
  currentLevel: "B1",
  targetLevel: "B2",
  hoursPerDay: 3.5,
  startDate: "2026-11-02",
  totalDays: 1,
  selectedWeekdays: [1],
})[0];
const activities = JSON.parse(day.activitiesJson) as Activity[];
const byRole = (role: string) => activities.find((a) => a.brief?.dayRole === role)!;

test("a recall step never asks for typing and never shows its target words", () => {
  const exit = byRole("exit");
  const q = (question: string, practiceFormat: string) => ({ question, practiceFormat });
  assert.throws(
    () => validateBriefExercise(exit, { format: "interactive", questions: [q("Complétez : ___", "typed_gap")] }),
    /aucune réponse à saisir/,
  );
  assert.throws(
    () => validateBriefExercise(exit, { format: "interactive", instructions: "Retrouvez contrat.", questions: [q("Quel mot ?", "choice"), q("Associez", "matching")] }),
    /affiche déjà/,
  );
  assert.doesNotThrow(() =>
    validateBriefExercise(exit, {
      format: "interactive",
      instructions: "Retrouvez les mots du jour sans aide.",
      questions: [q("Document qui fixe les conditions d’un emploi : ___", "choice"), q("Associez chaque définition à son mot.", "matching")],
    }),
  );
});

test("vocabulary steps are exam-like question sets, not writing or typing", () => {
  assert.throws(
    () => validateBriefExercise(byRole("vocabulary"), { format: "writing", instructions: "Écrivez 60 mots." }),
    /exige le format interactive/,
  );
  const onlyChoice = { format: "interactive", questions: [1, 2, 3, 4].map((i) => ({ question: `Q${i}`, practiceFormat: "choice" })) };
  assert.throws(() => validateBriefExercise(byRole("exit"), onlyChoice), /au moins deux formats/);
  for (const format of ["transform", "translation", "repair"])
    assert.throws(
      () => validateBriefExercise(byRole("grammar"), { format: "interactive", questions: [{ question: "Q", practiceFormat: format }] }),
      /aucune réponse à saisir/,
    );
});

test("format rules carry the day's single mission and the input's targets", () => {
  const input = byRole("input");
  const rules = briefFormatRules(input);
  assert.match(rules, new RegExp(input.brief!.mission!.topic));
  for (const w of input.brief!.targets.words) assert.ok(rules.includes(w));
  assert.match(briefFormatRules(byRole("exit")), /RAPPEL SANS INDICE/);
});

test("generation of a practice step receives the day's real document and learner errors", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-thread-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "thread.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "thread.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { generateActivityAttempt } = await import("../src/lib/server/scheduled-activities");
  try {
    const schedule = await db.studySchedule.create({
      data: {
        title: "Programme",
        track: "exam",
        currentLevel: "B1",
        targetLevel: "B2",
        planMode: "pace",
        hoursPerDay: 3.5,
        startDate: day.dateKey,
        endDate: day.dateKey,
        profileJson: "{}",
        summaryJson: "{}",
        days: { create: { dateKey: day.dateKey, weekNumber: 1, dayLabel: "Lundi", totalMinutes: day.totalMinutes, activitiesJson: day.activitiesJson } },
      },
    });
    const input = byRole("input");
    await db.scheduledActivityAttempt.create({
      data: {
        requestId: "input-1",
        scheduleId: schedule.id,
        activityId: input.id,
        activityJson: JSON.stringify(input),
        format: "reading",
        generatedJson: JSON.stringify({
          format: "reading", title: "Une reconversion", instructions: "Lisez le texte et répondez aux questions.",
          passages: [{ title: "Texte A — Reconversion", text: "Le centre propose un contrat de formation de six mois. ".repeat(6) }],
          questions: [1, 2, 3, 4].map(i => ({ id: `q${i}`, question: "Quelle est la durée de la formation ?", practiceFormat: "choice", responseType: "choice", options: ["six mois", "un an", "deux ans", "trois mois"], correctIndex: 0, explanation: "Le texte indique six mois." })),
        }),
        responseJson: JSON.stringify({ q1: "un an" }),
        feedbackJson: JSON.stringify({ summary: "0 réponses correctes sur 1.", nextStep: "Relisez.", answers: [{ questionId: "q1", verdict: "incorrect", correction: "six mois", explanation: "Le texte dit six mois." }] }),
        status: "completed",
        provider: "manual",
        completedAt: new Date(),
      },
    });
    await db.scheduledActivityAttempt.create({ data: {
      requestId: "broken-input", scheduleId: schedule.id, activityId: input.id,
      activityJson: JSON.stringify(input), generatedJson: "{ malformed", provider: "manual", status: "completed",
    } });
    const vocabulary = byRole("vocabulary");
    const result = await generateActivityAttempt({ scheduleId: schedule.id, activityId: vocabulary.id, requestId: "vocab-1", provider: "manual" });
    assert.ok("prompt" in result && result.prompt);
    assert.match(result.prompt!, /un contrat de formation de six mois/);
    assert.match(result.prompt!, /six mois/);
    assert.match(result.prompt!, /FORMAT OBLIGATOIRE : interactive/);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
  }
});

test("recent comprehension mistakes become a targeted re-check on the next document", () => {
  assert.equal(comprehensionFollowUp([]), "");
  const prompt = comprehensionFollowUp([{ question: "Que peut-on déduire ?", response: "B", correction: "Le texte ne le dit pas." }]);
  assert.match(prompt, /au moins deux questions/);
  assert.match(prompt, /Que peut-on déduire/);
});

test("read-aloud text of a typed question never speaks a target word", () => {
  const exercise = {
    format: "interactive",
    questions: [
      { question: "Remettez dans l’ordre.", practiceFormat: "sentence_builder", promptAudioText: "Le règlement est joint au bail." },
      { question: "Remettez dans l’ordre.", practiceFormat: "sentence_builder", promptAudioText: "Le montant mensuel." },
      { question: "Associez.", practiceFormat: "matching" },
    ],
  };
  const vocabulary = { ...byRole("vocabulary"), brief: { ...byRole("vocabulary").brief!, targets: { words: ["un bail"] } } };
  validateBriefExercise(vocabulary, exercise);
  assert.equal(exercise.questions[0].promptAudioText, undefined);
  assert.equal(exercise.questions[1].promptAudioText, "Le montant mensuel.");
});


test("grammar recall rejects answer assembly and lexical matching, while allowing varied decisions in QCM", () => {
  const grammar: Activity = { ...byRole("grammar"), skill: "grammar" };
  for (const practiceFormat of ["matching", "sentence_builder"]) {
    assert.throws(() => validateBriefExercise(grammar, {
      format: "interactive", questions: [{ question: "Choisissez", practiceFormat }],
    }), /décision réelle/);
  }
  assert.doesNotThrow(() => validateBriefExercise(grammar, {
    format: "interactive", questions: Array.from({ length: 6 }, (_, i) => ({ question: `Contexte ${i}`, practiceFormat: "choice", responseType: "choice" })),
  }));
  assert.match(briefFormatRules(grammar), /même verbe/);
  assert.match(briefFormatRules(grammar), /format choice uniquement/);
  assert.doesNotMatch(briefFormatRules(grammar), /au moins deux formats/);
  assert.throws(() => validateBriefExercise({ ...grammar, brief: undefined }, {
    format: "interactive", questions: [{ question: "Assemblez", responseType: "tiles" }],
  }), /décision réelle/);
});

test("document extraction safely ignores malformed partial fields", () => {
  for (const value of [null, [], { passages: "bad" }, { turns: [null, 8] }, { questions: { question: "bad" } }])
    assert.equal(documentOf(value), undefined);
  assert.equal(documentOf({ passages: [null, { text: "Un texte." }] }), "\nUn texte.");
});
