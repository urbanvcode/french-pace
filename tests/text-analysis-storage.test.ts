// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { segmentAnalysis, analysisChunks } from "../src/lib/text-analysis";
import { analysisSentence } from "./fixtures/text-analysis";

test("analysis persistence, leases, repair, cancellation, deletion and vocabulary isolation", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-analysis-test-"));
  const schema = path.join(dir, "schema.prisma"), url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { advanceAnalysis, analysisInclude } = await import("../src/lib/server/text-analysis");
  const { resetGranularData } = await import("../src/lib/server/granular-data-reset");
  const create = (provider = "gemini") => {
    const source = "Je lis un livre.";
    return db.textAnalysis.create({ data: { requestId: crypto.randomUUID(), title: "Lecture", source, provider, chunks: { create: [...analysisChunks(segmentAnalysis(source)).map((c, position) => ({ position, sourceJson: JSON.stringify(c) })), { position: 1, kind: "summary", sourceJson: "[]" }] } }, include: analysisInclude });
  };
  const summary = { title: "Lecture", translation: "I read a book.", meaning: { fr: "Une lecture.", en: "Reading." } };
  try {
    const row = await create(), sentence = analysisSentence(segmentAnalysis(row.source)[0]);
    let calls = 0;
    const call = async () => { calls++; return calls === 1 ? "{ broken" : JSON.stringify({ sentences: [sentence] }); };
    const partial = await advanceAnalysis(row.id, undefined, call);
    assert.equal(calls, 2); assert.ok(partial.chunks[0].resultJson); assert.equal(partial.status, "paused");
    assert.equal(await db.vocabularyItem.count(), 0);
    const complete = await advanceAnalysis(row.id, undefined, async () => JSON.stringify(summary));
    assert.equal(complete.status, "complete");
    await advanceAnalysis(row.id, undefined, async () => { throw new Error("Must not regenerate"); });
    const failed = await create(); let failures = 0;
    await assert.rejects(advanceAnalysis(failed.id, undefined, async () => { failures++; return "{}"; }));
    assert.equal(failures, 3); assert.equal((await db.textAnalysis.findUniqueOrThrow({ where: { id: failed.id } })).status, "failed");
    const manual = await create("manual"); const prompted = await advanceAnalysis(manual.id);
    assert.ok("prompt" in prompted && prompted.prompt?.includes("tokens"));
    await advanceAnalysis(manual.id, JSON.stringify({ sentences: [sentence] }));
    const concurrent = await create();
    let release!: (value: string) => void;
    let started!: () => void;
    const began = new Promise<void>(resolve => { started = resolve; });
    const waiting = advanceAnalysis(concurrent.id, undefined, () => { started(); return new Promise(resolve => { release = resolve; }); });
    await began;
    await assert.rejects(advanceAnalysis(concurrent.id, undefined, async () => "{}"), /déjà en cours/);
    await db.textAnalysis.update({ where: { id: concurrent.id }, data: { status: "paused", leaseToken: null, leaseUntil: null } });
    release(JSON.stringify({ sentences: [sentence] })); await assert.rejects(waiting, /arrêtée/);
    assert.equal((await db.textAnalysis.findUniqueOrThrow({ where: { id: concurrent.id }, include: analysisInclude })).chunks[0].resultJson, null);
    const deleted = await create();
    let releaseDeleted!: (value: string) => void; let startedDeleted!: () => void;
    const beganDeleted = new Promise<void>(resolve => { startedDeleted = resolve; });
    const late = advanceAnalysis(deleted.id, undefined, () => { startedDeleted(); return new Promise(resolve => { releaseDeleted = resolve; }); });
    await beganDeleted; await db.textAnalysis.delete({ where: { id: deleted.id } }); releaseDeleted(JSON.stringify({ sentences: [sentence] })); await assert.rejects(late);
    assert.equal(await db.textAnalysisChunk.count({ where: { analysisId: deleted.id } }), 0);
    const word = await db.vocabularyItem.create({ data: { french: "lire", english: "read", saved: true, status: "mastered", repetitions: 4 } });
    await db.$transaction(tx => resetGranularData(tx, "text-analysis"));
    assert.equal(await db.textAnalysis.count(), 0); assert.equal(await db.textAnalysisChunk.count(), 0);
    assert.equal((await db.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } })).repetitions, 4);
  } finally {
    await db.$disconnect(); delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    const resolved = path.resolve(dir), root = path.resolve(tmpdir()) + path.sep;
    if (resolved.startsWith(root) && path.basename(resolved).startsWith("frenchprep-analysis-test-")) rmSync(resolved, { recursive: true, force: true });
  }
});
