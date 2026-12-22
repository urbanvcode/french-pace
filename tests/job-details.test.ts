// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import {
  changeAIQueue,
  listAIQueueJobs,
  reportAIQueueStage,
  reportAIQueueStep,
  runAIJob,
  runAIQueue,
  withAIQueue,
} from "../src/lib/ai/request-queue";
import { requestTelemetry } from "../src/lib/ai/request-jobs";
import { describeJob } from "../src/lib/generation/api/jobs";
import {
  NOTICE_AFTER_MS,
  jobEventsBetween,
  publishJobEvents,
  recentJobEvents,
  strongerJobEvent,
  subscribeJobEvents,
  withJobTitle,
  withoutJobTitle,
  worthANotice,
  type JobEvent,
} from "../src/lib/job-events";
import { elapsedLine, formatElapsed, jobListItems, jobProgress, jobReason, type JobListItem } from "../src/lib/job-list";
import { ENGINE_STEPS, engineStepOf, pushStep, stepName, stepsOfParts, stepsOfTrail } from "../src/lib/job-steps";
import { listWordAddJobs } from "../src/lib/server/word-add-queue";
import { TUTOR_TURN_OWNER } from "../src/lib/tutor/request";

const test = (name: string, run: () => Promise<void> | void) => base(name, { timeout: 30_000 }, run);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(what: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${what}`);
}
function held() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { opened, open };
}
const post = () =>
  new Request(`http://127.0.0.1:3000/api/test/${randomUUID()}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "test" }),
  });
const snapshot = async () => ({
  jobs: await listAIQueueJobs(),
  words: await listWordAddJobs(),
  settings: { paused: false, autoClose: false },
});
const item = async (title: string) => jobListItems(await snapshot()).find((row) => row.title === title);

afterEach(async () => {
  await changeAIQueue("delete");
  await changeAIQueue("resume");
  await db.generationJob.deleteMany();
  await db.practiceSession.deleteMany({ where: { kind: { in: ["ai_request_queue", "word_add_queue"] } } });
});

// ---- Steps ------------------------------------------------------------------------------

test("a stage loses the feature's name, and a stage with no name is its own step", () => {
  assert.equal(stepName("Studio · Enregistrer la leçon"), "Enregistrer la leçon");
  assert.equal(stepName("Enregistrer"), "Enregistrer");
  assert.equal(stepName("A · B · C"), "B · C");
});

test("steps with no plan list only what was reached, and the last one is current", () => {
  const trail = pushStep(pushStep(undefined, "Plan"), "Rédaction");
  assert.deepEqual(stepsOfTrail(trail, "processing"), [
    { label: "Plan", state: "done" },
    { label: "Rédaction", state: "running" },
  ]);
  assert.deepEqual(stepsOfTrail(trail, "failed").at(-1), { label: "Rédaction", state: "failed" });
  assert.deepEqual(stepsOfTrail(trail, "stopped").at(-1), { label: "Rédaction", state: "todo" });
  assert.ok(stepsOfTrail(trail, "completed").every((step) => step.state === "done"));
  assert.deepEqual(stepsOfTrail(undefined, "processing"), []);
});

test("a step reached again is current, not done", () => {
  const trail = pushStep(pushStep(pushStep(undefined, "A"), "B"), "A");
  assert.deepEqual(stepsOfTrail(trail, "processing"), [
    { label: "B", state: "done" },
    { label: "A", state: "running" },
  ]);
});

test("steps with a plan show what's ahead, and a plan once given stays", () => {
  const trail = pushStep(pushStep(undefined, ENGINE_STEPS[0], ENGINE_STEPS), ENGINE_STEPS[1]);
  assert.deepEqual(trail.plan, ENGINE_STEPS);
  assert.deepEqual(stepsOfTrail(trail, "processing").map((step) => step.state), ["done", "running", "todo"]);
  assert.deepEqual(stepsOfTrail(trail, "failed").map((step) => step.state), ["done", "failed", "todo"]);
});

test("an engine job's parts name the step it's on, the furthest along when several run", () => {
  assert.equal(engineStepOf([]), undefined);
  assert.equal(engineStepOf(["document"]), "Rédaction");
  assert.equal(engineStepOf(["document", "review"]), "Vérification");
  assert.equal(engineStepOf(["questions~r1"]), "Vérification");
  assert.equal(engineStepOf(["attempt"]), "Enregistrement");
  assert.equal(engineStepOf(["assemble", "review/0"]), "Enregistrement");
});

test("steps from parts list only what the recipe reached", () => {
  const parts = [
    { key: "core", status: "completed" },
    { key: "review", status: "running" },
  ];
  assert.deepEqual(stepsOfParts(parts, "processing"), [
    { label: "Rédaction", state: "done" },
    { label: "Vérification", state: "running" },
  ]);
  assert.deepEqual(stepsOfParts([{ key: "core", status: "failed" }], "failed"), [{ label: "Rédaction", state: "failed" }]);
  assert.deepEqual(stepsOfParts([{ key: "core", status: "pending" }], "stopped"), [{ label: "Rédaction", state: "todo" }]);
  assert.ok(stepsOfParts(parts, "completed").every((step) => step.state === "done"));
  assert.deepEqual(stepsOfParts([], "processing"), []);
});

// ---- Words a learner reads ---------------------------------------------------------------

test("time reads in plain words, and only once a job has started", () => {
  // Written with ordinary spaces here, and checked to have none in the real thing just below.
  const plain = (text: string | undefined) => text?.replaceAll("\u00a0", " ");
  for (const ms of [0, 59_400, 72_000, 3_725_000]) assert.doesNotMatch(formatElapsed(ms), / /u, "held together");
  assert.equal(plain(formatElapsed(0)), "0 s");
  assert.equal(plain(formatElapsed(59_400)), "59 s");
  assert.equal(plain(formatElapsed(72_000)), "1 min 12 s");
  assert.equal(plain(formatElapsed(3_725_000)), "1 h 02 min");
  assert.equal(plain(formatElapsed(-5)), "0 s");
  const at = 1_000_000;
  assert.equal(elapsedLine({ status: "queued" }, at), undefined);
  assert.equal(elapsedLine({ status: "queued", startedAt: at }, at), undefined, "put back in the queue, not running");
  assert.equal(plain(elapsedLine({ status: "processing", startedAt: at - 12_000 }, at)), "12 s jusqu’ici");
  assert.equal(plain(elapsedLine({ status: "paused", startedAt: at - 12_000 }, at)), "12 s jusqu’ici");
  assert.equal(plain(elapsedLine({ status: "completed", startedAt: at - 72_000, endedAt: at }, at + 999_000)), "Terminé en 1 min 12 s");
  assert.equal(plain(elapsedLine({ status: "failed", startedAt: at - 72_000, endedAt: at }, at + 999_000)), "Arrêté après 1 min 12 s");
});

test("the ring reads the steps, then a counted line, then a quarter", () => {
  assert.equal(jobProgress({ steps: [{ label: "A", state: "done" }, { label: "B", state: "running" }] }), 0.5);
  assert.equal(jobProgress({ progress: "Plan · 1 sur 4" }), 0.25);
  assert.equal(jobProgress({ progress: "Plan · 3 sur 4" }), 0.75);
  assert.equal(jobProgress(undefined), 0.25);
});

test("a reason is a sentence for a learner, never what the system said", () => {
  assert.match(jobReason("JSON invalide dans la réponse"), /vérifications/u);
  const codes = jobReason('L’activité n’a pas pu être validée après 6 essais de rédaction et de correction. Dernier problème : turns.7.intent : Invalid option: expected one of "question"|"reassure"');
  assert.match(codes, /vérifications/u);
  assert.doesNotMatch(codes, /turns|Invalid|\|/u);
  assert.match(jobReason("Cannot read properties of undefined (reading 'get')"), /mise à jour/u);
  const raw = jobReason('{"error":{"message":"Gemini said HTTP 500"}}');
  assert.doesNotMatch(raw, /Gemini|HTTP|\{/u);
  assert.equal(jobReason("Le texte est trop long."), "Le texte est trop long.");
});

// ---- Every kind of job, from real rows ---------------------------------------------------

test("a request: its name stays, its stages become steps, and its time starts when it runs", async () => {
  const gate = held();
  const route = withAIQueue("Grammar Studio · Nouvelle série", async () => {
    await reportAIQueueStage("Studio · Préparer une nouvelle série");
    await reportAIQueueStage("Studio · Vérifier les questions");
    await gate.opened;
    return Response.json({ id: "x" });
  });
  const pending = route(post());
  const title = "Grammar Studio · Nouvelle série";
  await until("the second step", async () => (await item(title))?.steps?.length === 2);
  const running = (await item(title))!;
  assert.deepEqual(running.steps, [
    { label: "Préparer une nouvelle série", state: "done" },
    { label: "Vérifier les questions", state: "running" },
  ]);
  assert.equal(running.progress, "Vérifier les questions");
  assert.equal(running.status, "processing");
  assert.ok(running.startedAt && Math.abs(Date.now() - running.startedAt) < 15_000, "started just now");
  assert.equal(running.endedAt, undefined);

  // The saved label still carries the stage, as the usage report reads it.
  const row = await db.generationJob.findFirstOrThrow({ where: { recipe: "ai-request" } });
  assert.equal(requestTelemetry(row).label, "Studio · Vérifier les questions");

  gate.open();
  await pending;
  const done = (await item(title))!;
  assert.equal(done.status, "completed");
  assert.ok(done.steps!.every((step) => step.state === "done"));
  assert.ok(done.endedAt && done.endedAt >= done.startedAt!);
});

test("a request's time isn't reset by each of its calls, and a retry starts it again", async () => {
  const route = withAIQueue("Deux appels", async () => {
    await reportAIQueueStage("Deux appels · Rédiger");
    return Response.json({ error: "Panne d’essai." }, { status: 500 });
  });
  await route(post());
  const row = await db.generationJob.findFirstOrThrow({ where: { recipe: "ai-request" } });
  const first = requestTelemetry(row).runStartedAt!;
  assert.ok(first);
  const failed = (await item("Deux appels"))!;
  assert.equal(failed.status, "failed");
  assert.equal(failed.error, "Panne d’essai.");
  assert.deepEqual(failed.steps, [{ label: "Rédiger", state: "failed" }]);
  assert.ok(failed.endedAt);

  await db.generationJob.update({
    where: { id: row.id },
    data: { telemetryJson: JSON.stringify({ ...requestTelemetry(row), runStartedAt: first - 60_000 }) },
  });
  await changeAIQueue("retry", row.id);
  const again = await db.generationJob.findUniqueOrThrow({ where: { id: row.id } });
  const telemetry = requestTelemetry(again);
  assert.equal(telemetry.runStartedAt, undefined, "a new try has no time until it runs");
  assert.equal(telemetry.steps, undefined, "and its steps start again");
  assert.equal(telemetry.finishedAt, undefined);
});

test("a worker sets the time a job starts, and one resumed after a pause keeps its own", async () => {
  const seed = (label: string, kept?: number) =>
    db.generationJob.create({
      data: {
        id: `job-${randomUUID()}`,
        owner: "ai-request",
        recipe: "ai-request",
        provider: "test",
        status: "queued",
        deadlineAt: new Date(Date.now() + 86_400_000),
        // A direct job with no prompt ends at once and pays for nothing.
        telemetryJson: JSON.stringify({ label, ...(kept ? { runStartedAt: kept } : {}), input: { path: "", method: "DIRECT", body: "{}", contentType: "application/json" } }),
        parts: { create: { key: "request", inputHash: "", status: "pending" } },
      },
    });
  const startedAt = Date.now() - 600_000;
  const resumed = await seed("Reprise", startedAt);
  const fresh = await seed("Nouvelle");
  const before = Date.now();
  await runAIQueue("http://127.0.0.1:9");
  await until("both to end", async () => (await item("Reprise"))?.status === "failed" && (await item("Nouvelle"))?.status === "failed");
  assert.equal(requestTelemetry(await db.generationJob.findUniqueOrThrow({ where: { id: resumed.id } })).runStartedAt, startedAt);
  const set = requestTelemetry(await db.generationJob.findUniqueOrThrow({ where: { id: fresh.id } })).runStartedAt!;
  assert.ok(set >= before, "set when it ran");
});
test("a saved start reaches the list", async () => {
  const id = `job-${randomUUID()}`;
  const startedAt = Date.now() - 600_000;
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "test",
      status: "queued",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({ label: "Reprise", runStartedAt: startedAt, input: { path: "/api/none", method: "POST", body: "{}", contentType: "application/json" } }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  assert.equal((await item("Reprise"))!.startedAt, startedAt);
});

test("a follower's step is written only when it changes, and leaves the name alone", async () => {
  let writes = 0;
  const gate = held();
  const route = withAIQueue("Activité", async () => {
    for (const step of ["Rédaction", "Rédaction", undefined, "Vérification", "Vérification"]) {
      const before = await db.generationJob.findFirstOrThrow({ where: { recipe: "ai-request" } });
      // Far enough apart for a write's time to show.
      await sleep(5);
      await reportAIQueueStep(step, ENGINE_STEPS);
      const after = await db.generationJob.findFirstOrThrow({ where: { recipe: "ai-request" } });
      if (before.updatedAt.getTime() !== after.updatedAt.getTime()) writes++;
    }
    await gate.opened;
    return Response.json({});
  });
  const pending = route(post());
  await until("the step", async () => (await item("Activité"))?.steps?.[1]?.state === "running");
  assert.equal(writes, 2);
  const row = (await item("Activité"))!;
  assert.equal(row.progress, "Vérification · 2 sur 3");
  assert.deepEqual(row.steps!.map((step) => step.state), ["done", "running", "todo"]);
  gate.open();
  await pending;
});

test("a step outside any job does nothing", async () => {
  await reportAIQueueStep("Rédaction");
  await reportAIQueueStage("Studio · Rien");
  assert.equal(await db.generationJob.count(), 0);
});

test("a direct job has a time from the start", async () => {
  let seen: JobListItem | undefined;
  await runAIJob("Sans route", async () => {
    seen = await item("Sans route");
  });
  assert.ok(seen?.startedAt);
  const done = (await item("Sans route"))!;
  assert.ok(done.endedAt);
});

test("a queued request has no time yet", async () => {
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "test",
      status: "paused",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({ label: "Pas encore", input: { path: "/api/none", method: "POST", body: "{}", contentType: "application/json" } }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  const row = (await item("Pas encore"))!;
  assert.equal(row.startedAt, undefined);
  assert.equal(elapsedLine(row, Date.now()), undefined);
  assert.equal(row.steps, undefined);
});

test("the tutor's own turn never reaches the list or an event; other jobs do", async () => {
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: TUTOR_TURN_OWNER,
      recipe: "ai-request",
      provider: "test",
      status: "completed",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({ label: "Tuteur", input: { path: "/api/tutor", method: "POST", body: "{}", contentType: "application/json", owner: TUTOR_TURN_OWNER } }),
      parts: { create: { key: "request", inputHash: "", status: "completed" } },
    },
  });
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "test",
      status: "completed",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({ label: "Explication", input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" } }),
      parts: { create: { key: "request", inputHash: "", status: "completed" } },
    },
  });
  const items = jobListItems(await snapshot());
  assert.deepEqual(items.map((row) => row.title), ["Explication"]);
  assert.equal(jobEventsBetween(new Map(), items, 0).events.length, 1);
});

test("a word on its AI request takes that request's steps and time, under the word", async () => {
  const wordId = `word-add-${randomUUID()}`;
  await db.practiceSession.create({
    data: { id: wordId, kind: "word_add_queue", status: "processing", questionsJson: JSON.stringify({ query: "bouleverser", contextSentence: "", provider: "test" }), metaJson: "{}" },
  });
  const startedAt = Date.now() - 5_000;
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: wordId,
      recipe: "ai-request",
      provider: "test",
      status: "pausing",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        label: "Fiche",
        runStartedAt: startedAt,
        steps: { seen: ["Rédaction"] },
        input: { path: "/api/x", method: "POST", body: "{}", contentType: "application/json", owner: wordId },
      }),
      parts: { create: { key: "request", inputHash: "", status: "running" } },
    },
  });
  const items = jobListItems({ ...(await snapshot()) });
  assert.equal(items.length, 1, "the request shows as the word, not as its own row");
  assert.equal(items[0].kind, "Mot");
  assert.equal(items[0].title, "bouleverser");
  assert.equal(items[0].startedAt, startedAt);
  assert.deepEqual(items[0].steps, [{ label: "Rédaction", state: "running" }]);
});

test("a finished word opens its card and says when it ended", async () => {
  const completedAt = new Date();
  await db.practiceSession.create({
    data: {
      id: `word-add-${randomUUID()}`,
      kind: "word_add_queue",
      status: "completed",
      completedAt,
      questionsJson: JSON.stringify({ query: "juge", contextSentence: "", provider: "test" }),
      metaJson: JSON.stringify({ startedAt: completedAt.getTime() - 3_000, saved: { id: "w 1", french: "juger" } }),
    },
  });
  const row = (await item("juger"))!;
  assert.match(row.href!, /open=w%201/u);
  assert.equal(row.endedAt! - row.startedAt!, 3_000);
  assert.equal(elapsedLine(row, Date.now()), "Terminé en 3\u00a0s");
});

test("an engine word reads its steps and time from its parts", async () => {
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "word-add",
      recipe: "word-add",
      provider: "test",
      status: "processing",
      deadlineAt: new Date(Date.now() + 600_000),
      telemetryJson: JSON.stringify({ input: { query: "réussir", contextSentence: "" } }),
      parts: {
        create: [
          { key: "core", inputHash: "", status: "completed" },
          { key: "review", inputHash: "", status: "running" },
        ],
      },
    },
  });
  const words = await listWordAddJobs();
  const word = words.find((row) => row.id === id)!;
  assert.deepEqual(word.steps!.map((step) => step.state), ["done", "running"]);
  assert.ok(word.runStartedAt);
  assert.equal(word.endedAt, undefined);
});

test("a staged job shows every stage and starts with its first part", () => {
  const recipe = {
    stages: [
      { key: "outline", label: "Plan" },
      { key: "draft", label: "Rédaction" },
    ],
    title: () => "Texte",
  } as unknown as Parameters<typeof describeJob>[2];
  const started = new Date(Date.now() - 4_000);
  const view = describeJob(
    { id: "j", recipe: "test", status: "processing", telemetryJson: "{}", updatedAt: new Date() },
    [{ key: "outline", status: "running", outputJson: null, defectsJson: "[]", createdAt: started }],
    recipe,
    null,
  );
  assert.equal(view.startedAt, started.toISOString());
  const [row] = jobListItems({ jobs: [], words: [], staged: [view], settings: { paused: false, autoClose: false } });
  assert.deepEqual(row.steps, [
    { label: "Plan", state: "running" },
    { label: "Rédaction", state: "todo" },
  ]);
  assert.equal(row.progress, "Plan · 0 sur 2");
  assert.equal(row.startedAt, started.getTime());
  assert.equal(row.endedAt, undefined);
  const waiting = describeJob({ id: "j", recipe: "test", status: "queued", telemetryJson: "{}", updatedAt: new Date() }, [], recipe, null);
  assert.equal(waiting.startedAt, undefined);
});

test("an old row stays read-only with what it knew, and a bad date is left out", async () => {
  const old = await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "completed",
      completedAt: new Date(),
      questionsJson: JSON.stringify({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }),
      metaJson: JSON.stringify({ label: "Ancienne", startedAt: Date.now() - 1_000 }),
    },
  });
  const row = (await item("Ancienne"))!;
  assert.equal(row.id, old.id);
  assert.equal(row.archived, true);
  assert.ok(row.startedAt && row.endedAt);
  assert.equal(row.steps, undefined);
  const [odd] = jobListItems({
    jobs: [{ id: "x", label: "Mock", status: "completed", createdAt: "", runStartedAt: 5, endedAt: "pas une date" }],
    words: [],
    settings: { paused: false, autoClose: false },
  });
  assert.equal(odd.startedAt, 5);
  assert.equal(odd.endedAt, undefined);
});

// ---- One source for finished and failed jobs ---------------------------------------------

const row = (over: Partial<JobListItem>): JobListItem => ({ id: "a", target: "ai", title: "Leçon", status: "processing", ...over });

test("the first read only learns the list, so a reload announces nothing old", () => {
  const first = jobEventsBetween(null, [row({ status: "completed" }), row({ id: "b", status: "failed" })], 0);
  assert.deepEqual(first.events, []);
  assert.equal(first.known.get("a"), "completed");
  assert.deepEqual(jobEventsBetween(first.known, [row({ status: "completed" })], 1).events, []);
});

test("a job ending says so once, with what a reader needs", () => {
  const { known } = jobEventsBetween(null, [row({})], 0);
  const { known: after, events } = jobEventsBetween(known, [row({ status: "completed", href: "/x", startedAt: 100, endedAt: 700 })], 900);
  assert.deepEqual(events, [{ id: "a", kind: "ready", title: "Leçon", target: "ai", status: "completed", href: "/x", elapsedMs: 600, at: 900 }]);
  assert.deepEqual(jobEventsBetween(after, [row({ status: "completed" })], 1000).events, []);
});

test("a failure says why; a retry that fails again says so again", () => {
  const { known } = jobEventsBetween(null, [row({})], 0);
  const failed = jobEventsBetween(known, [row({ status: "failed", error: "Panne." })], 1);
  assert.equal(failed.events[0].kind, "failed");
  assert.equal(failed.events[0].error, "Panne.");
  const retried = jobEventsBetween(failed.known, [row({ status: "queued" })], 2);
  assert.deepEqual(retried.events, []);
  assert.equal(jobEventsBetween(retried.known, [row({ status: "failed" })], 3).events.length, 1);
});

test("a job that began and ended between two reads still counts; stopping and old rows don't", () => {
  const known = new Map<string, string>();
  assert.equal(jobEventsBetween(known, [row({ status: "completed" })], 0).events.length, 1);
  assert.equal(jobEventsBetween(known, [row({ status: "stopped" })], 0).events.length, 0);
  assert.equal(jobEventsBetween(known, [row({ status: "failed", archived: true })], 0).events.length, 0);
});

test("every listener hears an event, whoever else is listening, and it's kept for later readers", () => {
  const heard: string[] = [];
  const stopA = subscribeJobEvents((event) => heard.push(`a:${event.id}`));
  const stopB = subscribeJobEvents((event) => heard.push(`b:${event.id}`));
  const event: JobEvent = { id: "shared", kind: "ready", title: "T", target: "ai", status: "completed", at: 1 };
  publishJobEvents([event]);
  stopA();
  publishJobEvents([{ ...event, id: "later" }]);
  stopB();
  publishJobEvents([{ ...event, id: "none" }]);
  assert.deepEqual(heard, ["a:shared", "b:shared", "b:later"]);
  assert.equal(recentJobEvents()[0].id, "none");
});

test("the notice speaks for a failure or a long job, not for a quick lookup", () => {
  const event: JobEvent = { id: "a", kind: "ready", title: "T", target: "ai", status: "completed", at: 1 };
  assert.equal(worthANotice({ ...event }), false, "unknown time: stay quiet");
  assert.equal(worthANotice({ ...event, elapsedMs: NOTICE_AFTER_MS - 1 }), false);
  assert.equal(worthANotice({ ...event, elapsedMs: NOTICE_AFTER_MS }), true);
  assert.equal(worthANotice({ ...event, kind: "failed", elapsedMs: 1 }), true);
  assert.equal(worthANotice({ ...event, kind: "failed" }), true);
});

test("the tab's mark goes on once, comes off cleanly, and a failure outranks a ready job", () => {
  assert.equal(withJobTitle("FrenchPace", "ready"), "✓ Prêt · FrenchPace");
  assert.equal(withJobTitle(withJobTitle("FrenchPace", "ready"), "failed"), "⚠ À reprendre · FrenchPace");
  assert.equal(withoutJobTitle(withJobTitle("FrenchPace", "failed")), "FrenchPace");
  assert.equal(withoutJobTitle("FrenchPace"), "FrenchPace");
  assert.equal(strongerJobEvent(null, "ready"), "ready");
  assert.equal(strongerJobEvent("failed", "ready"), "failed");
  assert.equal(strongerJobEvent("ready", "failed"), "failed");
});
