// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import {
  assessInteractiveAnswer,
  type InteractiveQuestion,
} from "../src/lib/interactive-practice";
import { quoteInDocument } from "../src/lib/quiz/checks";

const choice = { responseType: "choice", options: ["a", "b", "c", "d"], correctIndex: 2 } as InteractiveQuestion;
const tiles = { responseType: "tiles", options: [], tokens: ["je", "pars", "demain"], expectedAnswer: "je pars demain" } as InteractiveQuestion;
const matching = { responseType: "matching", options: [], pairs: [{ left: "chat", right: "cat" }, { left: "chien", right: "dog" }, { left: "oiseau", right: "bird" }] } as InteractiveQuestion;
const conversation = {
  responseType: "conversation",
  options: [],
  gaps: [
    { id: "g1", options: ["x1", "y1", "z1", "w1"], correctIndex: 2 },
    { id: "g2", options: ["x2", "y2", "z2", "w2"], correctIndex: 3 },
  ],
} as InteractiveQuestion;
const answer = (items: [string, string][]) => JSON.stringify(items.map(([id, a]) => ({ id, answer: a })));

test("every click format is graded by assessInteractiveAnswer", () => {
  assert.equal(assessInteractiveAnswer(choice, 2).verdict, "correct");
  assert.equal(assessInteractiveAnswer(choice, 0).verdict, "incorrect");
  assert.throws(() => assessInteractiveAnswer(choice, undefined), /Choisissez/);
  assert.equal(assessInteractiveAnswer(tiles, undefined, "je pars demain").verdict, "correct");
  assert.equal(assessInteractiveAnswer(tiles, undefined, "pars je demain").verdict, "incorrect");
  const pairs = (right: string[]) => JSON.stringify(matching.pairs!.map((p, i) => ({ left: p.left, right: right[i] })));
  assert.equal(assessInteractiveAnswer(matching, undefined, pairs(["cat", "dog", "bird"])).verdict, "correct");
  assert.equal(assessInteractiveAnswer(matching, undefined, pairs(["dog", "cat", "bird"])).verdict, "incorrect");
  assert.equal(assessInteractiveAnswer(conversation, undefined, answer([["g1", "z1"], ["g2", "w2"]])).verdict, "correct");
  assert.equal(assessInteractiveAnswer(conversation, undefined, answer([["g1", "z1"], ["g2", "x2"]])).verdict, "incorrect");
  assert.equal(assessInteractiveAnswer(conversation, undefined, answer([["g1", "z1"]])).verdict, "incorrect");
  assert.equal(assessInteractiveAnswer({ responseType: "repeat", options: [], audioText: "Bonjour" } as InteractiveQuestion, undefined, "repeated").verdict, "correct");
});

test("legacy typed rows keep their tolerant grading", () => {
  const text = { responseType: "text", options: [], expectedAnswer: "Nous utilisons une énergie renouvelable" } as InteractiveQuestion;
  assert.equal(assessInteractiveAnswer(text, undefined, "nous utilisons une energie renouvelable").verdict, "partial");
  assert.equal(assessInteractiveAnswer(text, undefined, "autre chose").verdict, "incorrect");
  const gaps = { responseType: "listening_gaps", options: [], blanks: [{ id: "b1", expectedAnswer: "pars" }, { id: "b2", expectedAnswer: "demain" }] } as InteractiveQuestion;
  assert.equal(assessInteractiveAnswer(gaps, undefined, answer([["b1", "pars"], ["b2", "demain"]])).verdict, "correct");
});

test("evidence quotes ignore capitals and final punctuation but keep words and order", () => {
  const doc = "Le soir, il se lève plus tard, mais il aime dîner tôt. Ensuite il lit.";
  // Accepted
  assert.equal(quoteInDocument("il aime dîner tôt", doc), true);
  assert.equal(quoteInDocument("Il aime dîner tôt.", doc), true);
  assert.equal(quoteInDocument("IL LIT !", doc), true);
  // Refused
  assert.equal(quoteInDocument("il aime dîner tard", doc), false, "invented word");
  assert.equal(quoteInDocument("dîner tôt il aime", doc), false, "reordered");
  assert.equal(quoteInDocument("il se lève plus tar", doc), false, "partial word at the end");
  assert.equal(quoteInDocument("l se lève plus tard", doc), false, "partial word at the start");
  assert.equal(quoteInDocument("il se lève tard", doc), false, "dropped word");
  assert.equal(quoteInDocument(" . ", doc), false);
});

test("correct gap answers survive correction: the completed view carries each gap's key", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-activity-test-"));
  const schema = path.join(dir, "schema.prisma"),
    url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const service = await import("../src/lib/server/scheduled-activities");
  try {
    const activity = {
      id: "m1", skill: "vocabulary", title: "Compléter un dialogue", minutes: 12, learningStage: "application", cefrLevel: "B1",
      guidance: "Complétez le dialogue.", focusItems: ["renouvelable"],
    } as const;
    const schedule = await db.studySchedule.create({
      data: {
        title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1,
        startDate: "2026-10-13", endDate: "2026-11-13", profileJson: "{}", summaryJson: "{}",
        days: { create: { dateKey: "2026-10-14", weekNumber: 1, dayLabel: "Mardi", totalMinutes: 12, activitiesJson: JSON.stringify([activity]) } },
      },
    });
    const choiceQ = (i: number) => ({
      id: `c${i}`, question: `Choisissez la bonne forme ${i}.`, practiceFormat: "choice", responseType: "choice",
      options: [`rouge${i}`, `bleu${i}`, `vert${i}`, `noir${i}`], correctIndex: 1, explanation: "La deuxième forme est correcte ici.",
    });
    const dialogue = {
      id: "d1", question: "Complétez le dialogue.", practiceFormat: "conversation_gaps", responseType: "conversation",
      options: [], correctIndex: 0, explanation: "Chaque forme suit la condition.",
      turns: [
        { speaker: "A", french: "Tu {{g1}} le train ?", english: "Do you take the train?" },
        { speaker: "B", french: "Oui, je {{g2}} demain.", english: "Yes, I leave tomorrow." },
        { speaker: "A", french: "Alors nous {{g3}} ensemble.", english: "Then we travel together." },
      ],
      gaps: [
        { id: "g1", options: ["prends", "prend", "prendre", "pris"], correctIndex: 0 },
        { id: "g2", options: ["pars", "part", "partir", "parti"], correctIndex: 2 },
        { id: "g3", options: ["voyageons", "voyager", "voyagez", "voyagent"], correctIndex: 3 },
      ],
    };
    const generated = await service.generateActivityAttempt(
      { scheduleId: schedule.id, activityId: activity.id, requestId: crypto.randomUUID(), provider: "gemini" as const },
      async (prompt) =>
        prompt.startsWith("REVUE RÉDACTIONNELLE INDÉPENDANTE")
          ? JSON.stringify({ approved: true, issues: [] })
          : JSON.stringify({ format: "interactive", title: "Dialogue", instructions: "Complétez chaque lacune.", questions: [dialogue, choiceQ(1), choiceQ(2)] }),
    );
    const id = generated.attempt.id;
    assert.equal(JSON.stringify(generated.attempt.exercise).includes("correctIndex"), false, "no key before correction");
    const responses = {
      d1: answer([["g1", "prends"], ["g2", "partir"], ["g3", "voyagent"]]),
      c1: "bleu1",
      c2: "bleu2",
    };
    await service.saveActivityResponses(id, responses, 0);
    const done = await service.evaluateActivityAttempt(id, "gemini", undefined, async () =>
      JSON.stringify({
        summary: "Bilan complet de la séance.", nextStep: "Continuer la pratique demain.",
        answers: ["d1", "c1", "c2"].map((questionId) => ({
          questionId, verdict: "incorrect", correction: "x", explanation: "Explication suffisante pour cette réponse.", alternatives: [],
        })),
      }),
    );
    // The app grades click answers itself: the model's "incorrect" is overruled.
    assert.deepEqual(done.attempt.feedback?.answers.map((a: { verdict: string }) => a.verdict), ["correct", "correct", "correct"]);
    assert.equal(done.attempt.feedback?.answers[0].correction, "Lacune 1 : prends · Lacune 2 : partir · Lacune 3 : voyagent");
    // The correction table compares each submitted word with the key carried by the question.
    const view = done.attempt.exercise;
    if (view?.format !== "interactive") throw new Error("interactive expected");
    const gaps = (view.questions.find((q) => q.id === "d1") as { gaps?: { id: string; options: string[]; correctIndex?: number }[] }).gaps!;
    const expected = gaps.map((g) => g.options[g.correctIndex ?? 0]);
    assert.deepEqual(expected, ["prends", "partir", "voyagent"], "each gap shows its own correct option, not the first");
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    if (path.resolve(dir).startsWith(path.resolve(tmpdir()) + path.sep) && path.basename(dir).startsWith("frenchprep-activity-test-")) rmSync(dir, { recursive: true, force: true });
  }
});
