// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { aiQueueStopSignal, changeAIQueue, listAIQueueJobs, withAIQueue, withWordQueueOwner } from "../src/lib/ai/request-queue";
import { POST as cancelRoute } from "../src/app/api/tutor/cancel/route";
import { POST as tutorRoute } from "../src/app/api/tutor/route";
import { jobListItems } from "../src/lib/job-list";
import { stopTutorTurn } from "../src/lib/server/tutor-cancel";
import { tutorTurnResponse } from "../src/lib/server/tutor-turn";
import {
  cancelTutorTurn,
  waitProgress,
  groupByDay,
  importLegacyHistoryOnce,
  legacyImportBatches,
  sendTutorTurn,
  type ConversationSummary,
} from "../src/lib/tutor/client";
import { LEGACY_HISTORY_KEY, LEGACY_IMPORTED_KEY } from "../src/lib/tutor/legacy-history";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(what: string, check: () => unknown | Promise<unknown>, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const realFetch = globalThis.fetch;
afterEach(async () => {
  globalThis.fetch = realFetch;
  await changeAIQueue("delete");
  await db.generationJob.deleteMany();
  await db.tutorConversation.deleteMany();
});

type Call = { url: string; body: unknown };
function fakeFetch(answer: (call: Call, index: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    return answer(call, calls.length - 1);
  }) as typeof fetch;
  return calls;
}

const request = {
  provider: "codex-cli",
  form: "full" as const,
  level: "B2",
  frenchOnly: true,
  turnId: "turn-12345678",
  text: "Bonjour",
  exclude: ["words"],
};

test("a turn is sent as version 2, with everything the contract asks for", async () => {
  const calls = fakeFetch(() => Response.json({ version: 2, conversationId: "c", title: "t", learner: {}, tutor: {} }));
  const result = await sendTutorTurn(request);
  assert.equal(result.ok, true);
  assert.equal(calls[0].url, "/api/tutor");
  assert.deepEqual(calls[0].body, { version: 2, ...request });
});

test("every failure comes back as one kind of value, whatever shape it arrived in", async () => {
  const typed = { version: 2, error: { code: "busy", message: "m", retryable: true } };
  fakeFetch(() => Response.json(typed, { status: 429 }));
  assert.deepEqual(await sendTutorTurn(request), { ok: false, failure: typed.error });
  // The job wrapper's own answer when the job list's Stop was used.
  fakeFetch(() => Response.json({ error: "Génération arrêtée." }, { status: 409 }));
  const stopped = await sendTutorTurn(request);
  assert.equal(!stopped.ok && stopped.failure.code, "stopped");
  fakeFetch(() => new Response("<html>", { status: 500 }));
  const broken = await sendTutorTurn(request);
  assert.equal(!broken.ok && broken.failure.code, "service");
  // A 200 that isn't a reply isn't a success.
  fakeFetch(() => Response.json({ answer: "ancien format" }));
  assert.equal((await sendTutorTurn(request)).ok, false);
  fakeFetch(() => {
    throw new TypeError("fetch failed");
  });
  const network = await sendTutorTurn(request);
  assert.equal(!network.ok && network.failure.code, "service");
});

test("an abort from the browser reads as stopped", async () => {
  fakeFetch(() => {
    throw Object.assign(new Error("aborted"), { name: "AbortError" });
  });
  const result = await sendTutorTurn(request);
  assert.equal(!result.ok && result.failure.code, "stopped");
});

test("cancel asks again while the job doesn't exist yet, and stops asking once it's stopped", async () => {
  const none = fakeFetch(() => Response.json({ stopped: 0 }));
  assert.equal(await cancelTutorTurn("turn-12345678", 3, 1), false);
  assert.equal(none.length, 3);
  const second = fakeFetch((_, index) => Response.json({ stopped: index === 1 ? 1 : 0 }));
  assert.equal(await cancelTutorTurn("turn-12345678", 4, 1), true);
  assert.equal(second.length, 2);
  assert.equal(second[0].url, "/api/tutor/cancel");
  assert.deepEqual(second[0].body, { turnId: "turn-12345678" });
});

const row = (updatedAt: string, id = updatedAt): ConversationSummary => ({ id, title: id, archived: false, updatedAt, messageCount: 2 });

test("history groups by date only", () => {
  const now = new Date(2026, 10, 6, 12);
  const at = (day: number, hour = 12) => new Date(2026, 10, day, hour).toISOString();
  const groups = groupByDay([row(at(6, 1)), row(at(5, 23)), row(at(1)), row(at(4)), row(new Date(2026, 9, 1).toISOString())], now);
  assert.deepEqual(groups.map((g) => [g.label, g.rows.length]), [
    ["Aujourd’hui", 1],
    ["Hier", 1],
    ["Cette semaine", 2],
    ["Plus ancien", 1],
  ]);
  assert.deepEqual(groupByDay([], now), []);
});

test("the old history is sent without its pictures, in batches a request can carry", () => {
  const big = "x".repeat(900_000);
  const sessions = [
    { id: "a", messages: [{ role: "user", text: big, image: { base64: "PICTURE", mimeType: "image/png" } }] },
    { id: "b", messages: [{ role: "user", text: big }] },
    { id: "c", messages: [{ role: "user", text: "petit" }] },
    { id: "huge", messages: [{ role: "user", text: "y".repeat(1_600_000) }] },
  ];
  const batches = legacyImportBatches(JSON.stringify(sessions));
  assert.equal(batches.length, 2);
  assert.deepEqual(batches.flat().map((s) => (s as { id: string }).id), ["a", "b", "c"]);
  for (const batch of batches) assert.ok(JSON.stringify({ sessions: batch }).length < 2_000_000);
  assert.doesNotMatch(JSON.stringify(batches[0]), /PICTURE/);
  assert.equal((batches[0][0] as { messages: { image: unknown }[] }).messages[0].image, true);
  assert.deepEqual(legacyImportBatches("not json"), []);
  assert.deepEqual(legacyImportBatches('{"a":1}'), []);
});

function fakeStorage(values: Record<string, string>) {
  return {
    values,
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => void (values[key] = value),
  };
}

test("the old history is imported once, and a failure tries again next time", async () => {
  const storage = fakeStorage({ [LEGACY_HISTORY_KEY]: JSON.stringify([{ id: "a", messages: [] }]) });
  const failing = fakeFetch(() => new Response("{}", { status: 500 }));
  assert.equal(await importLegacyHistoryOnce(storage), false);
  assert.equal(failing.length, 1);
  assert.equal(storage.values[LEGACY_IMPORTED_KEY], undefined);

  const working = fakeFetch(() => Response.json({ imported: 1 }));
  assert.equal(await importLegacyHistoryOnce(storage), true);
  assert.equal(working[0].url, "/api/tutor/conversations/import");
  assert.equal(storage.values[LEGACY_IMPORTED_KEY], "1");
  assert.ok(storage.values[LEGACY_HISTORY_KEY], "the old key is left in the browser");

  const again = fakeFetch(() => Response.json({ imported: 0 }));
  assert.equal(await importLegacyHistoryOnce(storage), false);
  assert.equal(again.length, 0);
});

test("two imports at once send it only once", async () => {
  const storage = fakeStorage({ [LEGACY_HISTORY_KEY]: JSON.stringify([{ id: "a", messages: [] }]) });
  const calls = fakeFetch(() => Response.json({ imported: 1 }));
  await Promise.all([importLegacyHistoryOnce(storage), importLegacyHistoryOnce(storage)]);
  assert.equal(calls.length, 1);
});

test("nothing to import is marked done with no request", async () => {
  const storage = fakeStorage({});
  const calls = fakeFetch(() => Response.json({}));
  await importLegacyHistoryOnce(storage);
  assert.equal(calls.length, 0);
  assert.equal(storage.values[LEGACY_IMPORTED_KEY], "1");
});

test("the progress line moves but never finishes by itself", () => {
  assert.equal(waitProgress(0), 0);
  assert.ok(waitProgress(5) > waitProgress(1));
  assert.ok(waitProgress(3600) <= 1);
  assert.ok(waitProgress(10) < 1);
});

/* Cancel through the real job wrapper, the real job list and the real database. Only the model is fake. */
let turns = 0;
const post = (turnId: string) =>
  new Request("http://127.0.0.1:3000/api/tutor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version: 2, provider: "codex-cli", form: "full", turnId, text: "Bonjour" }),
  });
function holdingRoute(call: (prompt: string) => Promise<string>) {
  return withAIQueue("Tuteur", async (request) =>
    tutorTurnResponse(await request.json(), aiQueueStopSignal(), (prompt) => call(prompt)),
  );
}
/** Waits as a real call does: until its job is stopped, so no test leaves a timer behind. */
const stopped = () =>
  new Promise<void>((resolve) => aiQueueStopSignal()?.addEventListener("abort", () => resolve()));
const tutorJob = async () => (await listAIQueueJobs()).find((job) => job.label === "Tuteur");

test("cancel stops the job, ends the model call, answers the waiting request and saves nothing", async () => {
  const turnId = `turn-cancel-${++turns}`;
  let aborted = false;
  let started = false;
  const route = holdingRoute(
    () =>
      new Promise<string>((_, reject) => {
        started = true;
        const signal = aiQueueStopSignal();
        signal?.addEventListener("abort", () => {
          aborted = true;
          reject(Object.assign(new Error("Génération arrêtée."), { name: "AbortError" }));
        });
      }),
  );
  const waiting = route(post(turnId));
  await until("the model call", () => started);
  assert.equal((await tutorJob())?.status, "processing");

  const response = await cancelRoute(
    new Request("http://x/api/tutor/cancel", { method: "POST", body: JSON.stringify({ turnId }) }),
  );
  assert.deepEqual(await response.json(), { stopped: 1 });
  assert.equal((await tutorJob())?.status, "stopped", "the job list shows it stopped");
  await until("the abort to reach the call", () => aborted);

  const answer = await waiting;
  assert.equal(answer.status, 409);
  const failure = await sendReadable(answer);
  assert.equal(failure, "stopped");
  assert.equal(await db.tutorConversation.count(), 0);
  assert.equal(await db.tutorMessage.count(), 0);
});

async function sendReadable(response: Response) {
  fakeFetch(() => response);
  const result = await sendTutorTurn(request);
  globalThis.fetch = realFetch;
  return !result.ok && result.failure.code;
}

test("a reply that arrives after the stop isn't saved", async () => {
  const turnId = `turn-late-${++turns}`;
  let started = false;
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  const route = holdingRoute(async () => {
    started = true;
    // A model call that ignores its stop.
    await released;
    return JSON.stringify({ parts: [{ kind: "text", text: "Trop tard." }] });
  });
  const waiting = route(post(turnId));
  await until("the model call", () => started);
  assert.equal(await stopTutorTurn(turnId), 1);
  assert.equal((await waiting).status, 409);
  release();
  await sleep(150);
  assert.equal(await db.tutorMessage.count(), 0, "nothing saved");
});

test("stop finds only this turn's job, and only on the tutor's route", async () => {
  const running: string[] = [];
  const route = holdingRoute(async (prompt) => {
    running.push(prompt);
    await stopped();
    return "";
  });
  const mine = `turn-mine-${++turns}`;
  const other = `turn-other-${++turns}`;
  const first = route(post(mine));
  const second = route(post(other));
  await until("both model calls", () => running.length === 2);
  assert.equal(await stopTutorTurn("turn-nobody-1"), 0);
  // An id that is only part of another turn's id finds nothing.
  assert.equal(await stopTutorTurn(mine.slice(0, -1)), 0);
  assert.equal(await stopTutorTurn(mine), 1);
  assert.equal(await stopTutorTurn(mine), 0, "already stopped");
  assert.equal((await first).status, 409);
  const jobs = await listAIQueueJobs();
  assert.deepEqual(jobs.map((job) => job.status).sort(), ["processing", "stopped"]);
  // A job on another route that happens to mention this id is left alone.
  const elsewhere = withAIQueue("Autre", async () => {
    await stopped();
    return Response.json({});
  });
  const word = `turn-word-${++turns}`;
  const third = elsewhere(
    new Request("http://127.0.0.1:3000/api/words", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "codex-cli", turnId: word }),
    }),
  );
  await until("the other job", async () => (await listAIQueueJobs()).some((job) => job.label === "Autre"));
  assert.equal(await stopTutorTurn(word), 0);
  await stopTutorTurn(other);
  assert.equal((await second).status, 409);
  await changeAIQueue("stop");
  await third;
});

test("the job bar leaves out every tutor turn, even a stale one that fails to read, and shows everyone else's", async () => {
  const bar = async () => jobListItems({ jobs: await listAIQueueJobs(), words: [], settings: { paused: false, autoClose: false } });
  const sent = (body: object) =>
    tutorRoute(
      new Request("http://127.0.0.1:3000/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: "codex-cli", ...body }),
      }),
    );
  // AI is blocked in tests, so the turn fails for real, on the real route.
  const turnId = `turn-bar-${++turns}`;
  assert.equal((await sent({ version: 2, turnId, text: "Bonjour" })).status, 502);
  const turn = await db.generationJob.findFirstOrThrow({ where: { telemetryJson: { contains: turnId } } });
  assert.equal(turn.owner, "tutor-turn");
  assert.equal(turn.status, "failed");
  assert.deepEqual(await bar(), []);

  // A tab that never reloaded still sends the old shape: refused, and out of the bar like the rest.
  assert.equal((await sent({ messages: [{ role: "user", text: "Ancien tuteur" }] })).status, 400);
  assert.deepEqual(await bar(), []);

  const other = withAIQueue("Autre travail", async () => Response.json({ ok: true }));
  await other(
    new Request("http://127.0.0.1:3000/api/words", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "codex-cli" }),
    }),
  );
  assert.ok((await bar()).some((item) => item.title === "Autre travail"));
});

test("Stop all still reaches a turn the bar doesn't show", async () => {
  const turnId = `turn-stopall-${++turns}`;
  let started = false;
  const route = holdingRoute(async () => {
    started = true;
    await stopped();
    return "";
  });
  const waiting = withWordQueueOwner("tutor-turn", () => route(post(turnId)));
  await until("the model call", () => started);
  await changeAIQueue("stop");
  assert.equal((await waiting).status, 409);
});

test("cancel with no good id is refused", async () => {
  const response = await cancelRoute(
    new Request("http://x/api/tutor/cancel", { method: "POST", body: JSON.stringify({ turnId: "x" }) }),
  );
  assert.equal(response.status, 400);
});
