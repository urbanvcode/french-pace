// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("sentence explanations persist, reuse across providers and coalesce concurrent requests", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-context-help-"));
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
  const {
    wordContextHelp,
    cachedContextHelp,
    contextHelpKey,
    normalizedContextHelp,
    sameSense,
    CONTEXT_CHECK_TIMEOUT_MESSAGE,
  } =
    await import("../src/lib/server/word-context-help");
  const sentence = "Vous économisez en achetant votre billet en ligne.";
  const help = {
    construction: "en achetant",
    role: "gérondif présent",
    meaning: "by buying",
    explanation: "Le gérondif indique le moyen utilisé pour économiser.",
  };
  let calls = 0;
  const generate = async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return JSON.stringify(help);
  };
  try {
    const results = await Promise.all([
      wordContextHelp("achetant", sentence, "gemini", undefined, generate),
      wordContextHelp("achetant", sentence, "gemini", undefined, generate),
    ]);
    assert.equal(calls, 1);
    assert.ok(results.every((result) => "help" in result));
    await db.$disconnect();
    assert.deepEqual(await cachedContextHelp("achetant", sentence), help);
    const reopened = await wordContextHelp(
      "ACHETANT",
      sentence,
      "manual",
      undefined,
      generate,
    );
    assert.ok("cached" in reopened && reopened.cached);
    assert.equal(calls, 1);
    assert.equal(await db.vocabularyItem.count(), 0);
    assert.equal(
      await db.practiceSession.count({ where: { kind: "word_context_help" } }),
      1,
    );
    assert.notEqual(
      contextHelpKey("achetant", sentence),
      contextHelpKey("achetant", "Une personne achetant un billet attend."),
    );
    const manual = await wordContextHelp(
      "se",
      "Elle se prépare.",
      "manual",
      undefined,
      generate,
    );
    assert.ok("prompt" in manual);
    assert.equal(calls, 1);
    await wordContextHelp(
      "se",
      "Elle se prépare.",
      "manual",
      JSON.stringify({ ...help, construction: "se prépare" }),
      generate,
    );
    assert.equal(calls, 1);
    assert.ok(await cachedContextHelp("se", "Elle se prépare."));
    await assert.rejects(
      wordContextHelp("y", "Il y va.", "manual", "invalid JSON", generate),
    );
    assert.equal(await cachedContextHelp("y", "Il y va."), null);
    const revised = {
      ...help,
      explanation: "Le moyen d’économiser est d’acheter en ligne.",
    };
    const forced = await wordContextHelp(
      "achetant",
      sentence,
      "gemini",
      undefined,
      async () => {
        calls++;
        return JSON.stringify(revised);
      },
      true,
    );
    assert.ok("cached" in forced && !forced.cached);
    assert.equal(calls, 2);
    // H.1: a recheck with the same sense keeps the first answer word for word, and says so.
    assert.ok("recheck" in forced && forced.recheck === "same");
    assert.deepEqual(await cachedContextHelp("achetant", sentence), help);
    const other = { ...help, meaning: "while purchasing goods" };
    const changed = await wordContextHelp(
      "achetant",
      sentence,
      "gemini",
      undefined,
      async () => {
        calls++;
        return JSON.stringify(other);
      },
      true,
    );
    assert.ok("recheck" in changed && changed.recheck === "changed");
    assert.deepEqual("previous" in changed && changed.previous, help);
    assert.deepEqual(await cachedContextHelp("achetant", sentence), other);
    // A check that runs out of time fails with the message saying so, and saves nothing.
    await assert.rejects(
      wordContextHelp(
        "vient",
        "Il vient de partir.",
        "gemini",
        undefined,
        () => new Promise((resolve) => setTimeout(() => resolve(JSON.stringify(help)), 500)),
        false,
        50,
      ),
      (error: Error) => error.message === CONTEXT_CHECK_TIMEOUT_MESSAGE,
    );
    assert.equal(await cachedContextHelp("vient", "Il vient de partir."), null);
    // The lemma is the dictionary's: « avocats » is avocat, « s'agit » is s'agir.
    const lawyers = await normalizedContextHelp("avocats", {
      ...help,
      grammar: { partOfSpeech: "nom", canonical: "avocats", label: "masculin pluriel" },
    });
    assert.equal(lawyers.grammar?.canonical, "avocat");
    const agit = await normalizedContextHelp("s'agit", {
      ...help,
      grammar: { partOfSpeech: "verbe", canonical: "agir", label: "présent" },
    });
    assert.equal(agit.grammar?.canonical, "s'agir");
    assert.ok(sameSense({ ...help, meaning: "lawyers" }, { ...help, meaning: "The lawyers" }));
    assert.ok(!sameSense({ ...help, meaning: "lawyers" }, { ...help, meaning: "avocado" }));
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
