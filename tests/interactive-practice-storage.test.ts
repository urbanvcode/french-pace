// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
test("interactive practice persists text, scores, hidden solutions and revision completion in isolation", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-interactive-test-"));
  writeFileSync(path.join(dir, "isolated.db"), "");
  const schema = path.join(dir, "schema.prisma");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace(
      "file:./dev.db",
      "file:./isolated.db",
    ),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schema,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  const db = new PrismaClient({
    datasources: {
      db: {
        url: `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`,
      },
    },
  });
  const globalDb = globalThis as typeof globalThis & {
    prismaV4?: PrismaClient;
  };
  const original = globalDb.prismaV4;
  globalDb.prismaV4 = db;
  try {
    const { answerPractice } = await import("../src/lib/practice");
    const { answerRevision, getRevisionSession, finishRevision } =
      await import("../src/lib/revision");
    const question = {
      id: "q",
      kind: "grammar",
      title: "Accord",
      question: "Corrigez : Elle est allé.",
      responseType: "text" as const,
      options: [],
      correctIndex: 0,
      expectedAnswer: "Elle est allée.",
      explanation: "Le participe s’accorde avec elle.",
    };
    const grammar = await db.practiceSession.create({
      data: { kind: "grammar", questionsJson: JSON.stringify([question]) },
    });
    assert.equal(
      (await answerPractice(grammar.id, "q", undefined, "Elle est allée"))
        .correct,
      true,
    );
    assert.equal(
      (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: grammar.id },
        })
      ).status,
      "completed",
    );
    assert.equal(
      (await db.practiceAnswer.findFirstOrThrow()).responseText,
      "Elle est allée",
    );
    const revision = await db.practiceSession.create({
      data: {
        kind: "grammar",
        reference: "revision",
        questionsJson: JSON.stringify([question]),
      },
    });
    const before = await getRevisionSession(revision.id);
    assert.equal("expectedAnswer" in before.questions[0], false);
    await answerRevision({
      sessionId: revision.id,
      questionId: "q",
      responseText: "Elle est allé",
    });
    const after = await getRevisionSession(revision.id);
    assert.equal(after.questions[0].answer?.correct, false);
    assert.equal(after.questions[0].answer?.responseText, "Elle est allé");
    assert.equal(after.questions[0].expectedAnswer, "Elle est allée.");
    const partialQuestion = {
      ...question,
      id: "accent",
      expectedAnswer: "Elle est allée.",
    };
    const partialSession = await db.practiceSession.create({
      data: {
        kind: "grammar",
        reference: "revision",
        questionsJson: JSON.stringify([partialQuestion]),
      },
    });
    const partial = await answerRevision({
      sessionId: partialSession.id,
      questionId: "accent",
      responseText: "Elle est allee",
    });
    assert.equal(partial.correct, true);
    assert.equal(partial.verdict, "partial");
    assert.equal(partial.score, 1);
    assert.equal(
      (await getRevisionSession(partialSession.id)).questions[0].answer
        ?.verdict,
      "partial",
    );
    assert.equal(
      (await answerPractice(grammar.id, "q", undefined, "Elle est allee"))
        .verdict,
      "incorrect",
    );
    assert.equal(
      (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: grammar.id },
        })
      ).score,
      0,
    );
    const finished = await finishRevision(revision.id);
    assert.equal(finished.ok, true);
    const { readQuizMeta, quizRevision } =
      await import("../src/lib/quiz-attempts");
    const saved = await db.practiceSession.findUniqueOrThrow({
      where: { id: grammar.id },
    });
    const events = readQuizMeta(saved.metaJson).quizAttempts;
    assert.equal(events.length, 2);
    assert.equal(events[0].correct, true);
    assert.equal(events[1].correct, false);
    assert.equal(events[1].responseText, "Elle est allee");
    const { explainQuizResponse } =
      await import("../src/lib/server/quiz-diagnosis");
    const context = {
      question,
      responseText: "Elle est allee",
      correct: false,
      lessonContext: "Accord avec être",
      level: "A2",
    };
    const hash = await quizRevision(question);
    let calls = 0;
    const call = async () => {
      calls++;
      return JSON.stringify({
        status: "explained",
        diagnosis:
          "La forme choisie conserve l’accord mais il manque un accent.",
        rule: "Le participe passé allée conserve son accent aigu.",
        evidence: ["Le sujet elle commande le féminin."],
        minimalChange: {
          before: "allee",
          after: "allée",
          reason: "Rétablissez l’accent du participe passé.",
        },
        nextStep: "Vérifiez l’accent et l’accord avant de valider.",
      });
    };
    const [first, concurrent] = await Promise.all([
      explainQuizResponse(context, hash, "gemini", call),
      explainQuizResponse(context, hash, "gemini", call),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(first.diagnosis, concurrent.diagnosis);
    assert.equal(
      (await explainQuizResponse(context, hash, "gemini", call)).cached,
      true,
    );
    assert.equal(calls, 1);
    assert.equal(
      (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: grammar.id },
        })
      ).score,
      0,
    );
  } finally {
    globalDb.prismaV4 = original;
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
