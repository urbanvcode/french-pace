// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("learning help persists validated results, coalesces requests and separates actions and context", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-learning-help-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url),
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
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { learningHelp, learningHelpKey } =
    await import("../src/lib/server/learning-help");
  const input = {
    action: "simplify" as const,
    text: "Pourtant, nous avons décidé de continuer.",
    context: "La route était longue. Pourtant, nous avons décidé de continuer.",
  };
  const help = {
    kind: "simplify",
    simpleFrench:
      "Même si la route était longue, nous avons choisi de continuer.",
    english: "Although the road was long, we chose to continue.",
    explanation: "Pourtant exprime une opposition.",
  };
  let calls = 0;
  const generate = async (prompt: string) => {
    calls++;
    assert.ok(prompt.includes("N’invente jamais un événement"));
    await new Promise((resolve) => setTimeout(resolve, 25));
    return JSON.stringify(help);
  };
  try {
    const results = await Promise.all([
      learningHelp(input, "gemini", generate),
      learningHelp(input, "gemini", generate),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(results[0].help, help);
    await db.$disconnect();
    assert.equal((await learningHelp(input, "openai", generate)).cached, true);
    assert.equal(calls, 1);
    assert.equal(
      await db.practiceSession.count({ where: { kind: "learning_help" } }),
      1,
    );
    assert.notEqual(
      learningHelpKey(input),
      learningHelpKey({ ...input, action: "grammar" }),
    );
    assert.notEqual(
      learningHelpKey(input),
      learningHelpKey({ ...input, context: "Un autre contexte." }),
    );
    const invalid = { ...input, action: "examples" as const };
    let invalidCalls = 0;
    await assert.rejects(
      learningHelp(invalid, "gemini", async () => {
        invalidCalls++;
        return JSON.stringify({ kind: "examples", examples: [] });
      }),
    );
    assert.equal(invalidCalls, 2);
    assert.equal(
      await db.practiceSession.count({
        where: { reference: learningHelpKey(invalid) },
      }),
      0,
    );
    const examples = {
      kind: "examples",
      examples: Array.from({ length: 3 }, (_, i) => ({
        french: `Nous continuons pendant ${i + 1} heures.`,
        english: "We continue.",
        note: "Durée de l’action.",
      })),
    };
    assert.deepEqual(
      (
        await learningHelp(invalid, "gemini", async () =>
          JSON.stringify(examples),
        )
      ).help,
      examples,
    );
    assert.equal(await db.vocabularyItem.count(), 0);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
