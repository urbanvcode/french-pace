// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  backgroundKinds,
  callFromTelemetry,
  callsFromSavedReplies,
  classifyErrorText,
  featureOfRoute,
  hotSpots,
  kindOfPrompt,
  normaliseRequest,
  percentile,
  queueWaitSummary,
  reviewerLoop,
  shapeOfReply,
  summariseCalls,
  summariseRequests,
  weekOf,
  type RawRequestRow,
} from "../src/lib/ai/usage-report";
import { filterTelemetryFile, readQueueDatabase, readTelemetry } from "../src/lib/ai/usage-report-io";
import { assembleSide, renderSide } from "../src/lib/ai/usage-report-render";

const row = (over: Partial<RawRequestRow> & { meta?: RawRequestRow["meta"] }): RawRequestRow => ({
  createdAt: Date.parse("2026-11-03T10:00:00Z"),
  completedAt: null,
  status: "completed",
  seed: { path: "/api/vocabulary/search", method: "POST", body: "{}" },
  meta: {},
  ...over,
});

test("error text is sorted into the audit's types", () => {
  const cases: [string, string][] = [
    ["requestId: Invalid UUID", "bug"],
    ["EBUSY: resource busy or locked, rmdir 'x'", "bug"],
    ["Cannot read properties of undefined (reading 'has')", "bug"],
    ["Aucune source trouvée sur ce sujet.", "nosource"],
    ["L’activité n’a pas pu être validée après 6 tentatives. Dernier problème : editorialQuality : Q2 : la question", "reviewer"],
    ["Détail : Contrôle qualité de l’écoute : missionFit : x", "reviewer"],
    ['{"error":{"code":503,"message":"high demand","status":"UNAVAILABLE"}}', "provider"],
    ["You’ve hit your usage limit.", "provider"],
    ["fetch failed", "provider"],
    ["Le service est très sollicité en ce moment. Réessayez dans un instant", "provider"],
    ["Invalid JSON. Paste the complete JSON response.", "malformed"],
    ["La réponse reçue est vide ou incomplète. Réessayez", "malformed"],
    ["Détail : checks : Too big: expected array to have exactly 6 items", "shape"],
    ["word.register: Invalid option: expected one of x", "shape"],
    ["Mots de l’activité manquants : les charges.", "rule"],
    ["Détail : Annotations qui se chevauchent.", "rule"],
    ["Question s3-q2 : énoncé répété.", "rule"],
    ["Quelque chose d’inattendu", "unclassified"],
  ];
  for (const [text, type] of cases) assert.equal(classifyErrorText(text), type, text);
});

test("routes and prompt openings name their feature and kind", () => {
  assert.equal(featureOfRoute("/api/scheduled-activities", "generate"), "activity-generation");
  assert.equal(featureOfRoute("/api/easy-news/cmv5pdfpe0001k65cxuqps7d7/study-pack"), "news");
  assert.equal(featureOfRoute("/api/grammar-lab/studio/lessons/generate"), "studio-lesson");
  assert.equal(kindOfPrompt("REVUE RÉDACTIONNELLE INDÉPENDANTE. Inspecte"), "editorial-review");
  assert.equal(kindOfPrompt("Relecture pédagogique indépendante d’une leçon de français Studio."), "studio-review");
  assert.equal(kindOfPrompt("Relecture pédagogique indépendante d’un quiz de français."), "quiz-review");
  assert.equal(kindOfPrompt("Une phrase inconnue"), null);
});

test("old rows: a cleared row keeps what it saved, and a row with no trace has an unknown end", () => {
  const finished = normaliseRequest(row({ status: "deleted", completedAt: 5, meta: { response: '{"ok":1}', responseStatus: 200 } }));
  assert.equal(finished.outcome, "ok");
  assert.equal(finished.clearedWithoutHistory, true);
  const failed = normaliseRequest(row({ status: "deleted", meta: { error: "fetch failed" } }));
  assert.equal(failed.outcome, "failed");
  assert.equal(failed.errorType, "provider");
  const lost = normaliseRequest(row({ status: "deleted" }));
  assert.equal(lost.outcome, "unknown");
});

test("new rows: « Effacer » keeps the earlier status and a retry keeps its history", () => {
  const cleared = normaliseRequest(row({ status: "deleted", meta: { clearedFrom: "failed", error: "Question q1 : énoncé répété." } }));
  assert.equal(cleared.outcome, "failed");
  assert.equal(cleared.clearedWithoutHistory, false);
  const stopped = normaliseRequest(row({ status: "deleted", meta: { clearedFrom: "stopped" } }));
  assert.equal(stopped.outcome, "stopped");
  const retried = normaliseRequest(
    row({
      meta: {
        attempts: [
          { at: "2026-11-03T10:01:00Z", status: "failed", error: "fetch failed" },
          { at: "2026-11-03T10:02:00Z", status: "stopped" },
        ],
      },
    }),
  );
  assert.equal(retried.outcome, "ok");
  assert.deepEqual(retried.attempts, [{ status: "failed", errorType: "provider" }, { status: "stopped" }]);
  const [summary] = summariseRequests([retried]);
  assert.equal(summary.retried, 1);
  assert.equal(summary.keptAttempts, 2);
  assert.equal(summary.failed, 0);
});

test("background rows: kind from the prompt, feature from a named call, review verdicts and repair origin", () => {
  const bg = (prompt: string, result?: unknown, extra: Record<string, unknown> = {}) =>
    normaliseRequest(
      row({
        status: "completed",
        completedAt: Date.parse("2026-11-03T10:00:30Z"),
        seed: { path: "", method: "DIRECT", body: JSON.stringify({ provider: "codex-cli", prompt, options: {}, ...extra }) },
        meta: { startedAt: Date.parse("2026-11-03T10:00:02Z"), response: result === undefined ? undefined : JSON.stringify({ result: JSON.stringify(result) }) },
      }),
    );
  const review = bg("REVUE RÉDACTIONNELLE INDÉPENDANTE. x VERSION CORRIGÉE APRÈS REVUE.", { approved: false, issues: ["a"] });
  assert.equal(review.kind, "editorial-review");
  assert.deepEqual(review.review, { approved: false, critical: null, reChecked: true });
  assert.equal(review.waitSec, 2);
  const repair = bg("RÉPARATION CIBLÉE D’ACTIVITÉ. x\nDÉFAUT À CORRIGER : editorialQuality : Q2 : y");
  assert.equal(repair.repairFromReviewer, true);
  assert.equal(bg("RÉPARATION CIBLÉE D’ACTIVITÉ. x\nDÉFAUT À CORRIGER : questions.4 : expectedAnswer").repairFromReviewer, false);
  const named = bg("not a known opening", undefined, { feature: "word-card" });
  assert.equal(named.feature, "word-card");
  const loop = reviewerLoop([review, repair]);
  assert.equal(loop.editorialAfterRepair.rejected, 1);
  assert.equal(loop.repairsFromReviewer, 1);
  assert.equal(backgroundKinds([review, repair]).kinds.length, 2);
});

test("saved replies become calls timed by their gaps", () => {
  assert.equal(shapeOfReply('{"approved":true,"issues":[]}'), "review");
  assert.equal(shapeOfReply('{"issues":[],"supported":true}'), "review");
  assert.equal(shapeOfReply('{"title":"x"}'), "document");
  assert.equal(shapeOfReply("{cut off"), "unparsed");
  const calls = callsFromSavedReplies({ createdAt: 0, feature: "activity-generation" }, [
    { createdAt: 40_000, reference: "a", shape: "document" },
    { createdAt: 52_000, reference: "a", shape: "review" },
    { createdAt: 90_000, reference: "a", shape: "document" },
  ]);
  assert.deepEqual(calls.map((c) => [c.feature, c.seconds]), [["activity-draft", 40], ["activity-review", 12], ["activity-repair", 38]]);
});

test("percentiles, weeks and hot spots", () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(percentile([10, 20, 30], 0.5), 20);
  assert.equal(percentile([0, 100], 0.9), 90);
  assert.equal(weekOf(Date.parse("2026-11-05T12:00:00Z")), "2026-11-02");
  assert.equal(weekOf(Date.parse("2026-11-01T23:59:00Z")), "2026-10-26");
  const many = (feature: string, n: number, failed: number) =>
    Array.from({ length: n }, (_, i) => ({ ...normaliseRequest(row({ status: i < failed ? "failed" : "completed", seed: { path: feature, method: "POST", body: "{}" }, meta: i < failed ? { error: "fetch failed" } : {} })) }));
  const rows = [...many("/api/vocabulary/search", 30, 1), ...many("/api/vocabulary/daily", 30, 9), ...many("/api/analyze", 2, 2)];
  assert.deepEqual(hotSpots(summariseRequests(rows)).map((r) => r.feature), ["word-series"]);
});

test("queue wait counts single-call rows only", () => {
  const single = { ...normaliseRequest(row({ meta: { startedAt: Date.parse("2026-11-03T10:00:03Z") } })), savedCalls: 1 };
  const multi = { ...normaliseRequest(row({ meta: { startedAt: Date.parse("2026-11-03T10:09:00Z") } })), savedCalls: 4 };
  assert.deepEqual(queueWaitSummary([single, multi]), { rows: 1, totalSec: 3, maxSec: 3, averageSec: 3 });
});

test("telemetry: profile filter, old lines without a feature, per-profile export and delete", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "usage-report-"));
  const file = path.join(dir, "generation-calls.jsonl");
  const line = (extra: object) =>
    JSON.stringify({ at: "2026-11-05T10:00:00.000Z", provider: "codex-cli", model: null, task: "assessment", reasoning: null, queueWaitMs: 1500, durationMs: 20000, promptChars: 10, outputChars: 5, outcome: "ok", ...extra });
  fs.writeFileSync(
    file,
    [line({ feature: "activity-draft", profile: "default" }), line({ feature: "word-card", profile: "other" }), line({ outcome: "error", errorKind: "rate_limit" }), "not json", ""].join("\n"),
  );
  const all = readTelemetry([file]);
  assert.equal(all.lines, 3);
  assert.equal(all.skipped, 1);
  const calls = readTelemetry([file], { profile: "default" }).calls;
  assert.deepEqual(calls.map((c) => c.feature), ["activity-draft", "task:assessment"]);
  const rows = summariseCalls(all.calls);
  assert.equal(rows.find((r) => r.feature === "task:assessment")!.failuresByKind.rate_limit, 1);
  assert.equal(callFromTelemetry(JSON.parse(line({ outcome: "replayed" }))).outcome, "replayed");
  const exported = filterTelemetryFile(file, "other", "export");
  assert.equal(exported.exported.length, 1);
  assert.equal(fs.readFileSync(file, "utf8").includes("word-card"), true);
  const deleted = filterTelemetryFile(file, "other", "delete");
  assert.equal(deleted.removed, 1);
  assert.equal(fs.readFileSync(file, "utf8").includes("word-card"), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the study database is read only, an until time reproduces a snapshot, and the report holds no text", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "usage-report-"));
  const file = path.join(dir, "study.sqlite");
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE PracticeSession (id TEXT PRIMARY KEY, kind TEXT, reference TEXT, questionsJson TEXT, metaJson TEXT, status TEXT, completedAt INTEGER, createdAt INTEGER)");
  const insert = db.prepare("INSERT INTO PracticeSession (id, kind, reference, questionsJson, metaJson, status, completedAt, createdAt) VALUES (?,?,?,?,?,?,?,?)");
  const secret = "PRIVATE-LEARNER-TEXT";
  insert.run("ai-1", "ai_request_queue", null, JSON.stringify({ path: "/api/scheduled-activities", method: "POST", body: JSON.stringify({ action: "generate", topic: secret }) }), JSON.stringify({ label: "Activité de pratique", error: `fetch failed ${secret}` }), "deleted", null, 1000);
  insert.run("ai-2", "ai_request_queue", null, JSON.stringify({ path: "/api/vocabulary/search", method: "POST", body: "{}" }), JSON.stringify({ label: "Fiche", response: "{}", responseStatus: 200 }), "completed", 9000, 5000);
  insert.run("ai-1-call-0-abc", "ai_queue_checkpoint", "ai-1", "{}", JSON.stringify({ output: JSON.stringify({ title: secret }) }), "completed", null, 4000);
  db.close();
  const before = fs.readFileSync(file);
  const all = readQueueDatabase(file);
  assert.equal(all.rows.length, 2);
  assert.equal(all.savedReplies, 1);
  assert.equal(readQueueDatabase(file, { until: 2000 }).rows.length, 1);
  assert.deepEqual(fs.readFileSync(file), before, "reading must not change the database");
  const side = assembleSide({ title: "t", note: "n", rows: all.rows, calls: all.calls, learnerJobs: all.learnerJobs });
  const text = `${renderSide(side, { compare: true })}${JSON.stringify(side)}`;
  assert.equal(text.includes(secret), false);
  assert.equal(side.errorsSaved, 1);
  assert.equal(side.outcomes.ok, 1);
  assert.equal(side.learnerActivity.requests, 1);
  // It really is opened read only: writing through the same kind of handle fails.
  const guard = new DatabaseSync(file, { readOnly: true });
  assert.throws(() => guard.exec("DELETE FROM PracticeSession"));
  guard.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
