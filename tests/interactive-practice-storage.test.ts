import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client-frenchprep-v3";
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
    prismaV2?: PrismaClient;
  };
  const original = globalDb.prismaV2;
  globalDb.prismaV2 = db;
  try {
    const { answerPractice } = await import("../src/lib/practice");
    const { answerRevision, getRevisionSession, finishRevision } =
      await import("../src/lib/revision");
    const question = {
      id: "q",
      kind: "grammar",
      title: "Accord",
      question: "Corrigez : Elle est allé.",
      responseType: "text",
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
      "partial",
    );
    assert.equal(
      (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: grammar.id },
        })
      ).score,
      1,
    );
    const finished = await finishRevision(revision.id);
    assert.equal(finished.ok, true);
  } finally {
    globalDb.prismaV2 = original;
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
