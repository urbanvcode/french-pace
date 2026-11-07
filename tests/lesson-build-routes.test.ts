import test, { after, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as start } from "../src/app/api/lessons/start/route";
import { GET as readState, POST as command } from "../src/app/api/lessons/[id]/build/route";
import { GET as capabilities } from "../src/app/api/lessons/capabilities/route";
import { isBuilding, stopBuild, useSourceResolver, waitForLessonBuild } from "../src/lib/lesson-build";
import { useTranscribers } from "../src/lib/ingestion/transcriber";
import { closeLessonEnrichmentWorker } from "../src/lib/lesson-enrichment";
import { closeLessonQuestionsWorker } from "../src/lib/lesson-questions";
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Chunk 7.6: the routes behind the one field. Only on `v2`; on `legacy` they are not there.

const created: string[] = [];
const flag = "FRENCHPREP_ENGINE_LINK_LESSON";
beforeEach(() => {
  process.env[flag] = "v2";
});
afterEach(async () => {
  delete process.env[flag];
  delete process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS;
  // Whatever a test left running ends here, so nothing outlives it.
  for (const id of created) {
    stopBuild(id);
    await waitForLessonBuild(id);
  }
  useSourceResolver(null);
  useTranscribers(null);
});
after(async () => {
  await closeLessonEnrichmentWorker();
  await closeLessonQuestionsWorker();
  await db.lesson.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const json = (body: unknown) =>
  new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const TEXT = "Le maire a annoncé hier un bilan public de l’expérience menée dans la rue du marché. Pourtant, plusieurs commerçants craignaient de perdre leurs clients.";
const base = { level: "B1", skill: "reading", provider: "codex-cli" };
// A resolver that answers only when stopped keeps a lesson open and empty, with nothing run behind it.
const hold = () =>
  useSourceResolver(
    (_input, { signal } = {}) =>
      new Promise((_, reject) => {
        const stop = () => reject(signal?.reason ?? new Error("stopped"));
        if (signal?.aborted) stop();
        else signal?.addEventListener("abort", stop, { once: true });
      }),
  );

test("on legacy none of the new routes does anything, even to a lesson that exists", async () => {
  // A lesson that is filling in, made while the flag was on.
  hold();
  const { id } = await (await start(json({ value: "https://exemple.fr/article", ...base }))).json();
  created.push(id);
  process.env[flag] = "legacy";
  const before = await db.lesson.count();
  assert.equal((await start(json({ value: "https://www.rfi.fr/x", ...base }))).status, 404);
  assert.equal((await command(json({ action: "stop" }), ctx(id))).status, 404);
  assert.equal((await command(json({ action: "retry", provider: "codex-cli" }), ctx(id))).status, 404);
  assert.equal(isBuilding(id), true, "a stop on legacy is refused, so nothing stopped");
  assert.equal(await db.lesson.count(), before);
});

test("a retry names one part, and only that part is asked for", async () => {
  process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS = "60000";
  const lesson = await db.lesson.create({
    data: { title: "Leçon à reprendre", sourceType: "text", rawText: TEXT, parts: { create: ["source", "questions", "translations", "vocabulary", "connectors"].map((part) => ({ part, status: part === "source" ? "done" : "failed" })) } },
  });
  created.push(lesson.id);
  const answer = await (await command(json({ action: "retry", part: "translations", provider: "codex-cli" }), ctx(lesson.id))).json();
  const asked = answer.stages.filter((stage: { state: string }) => stage.state === "waiting" || stage.state === "running").map((stage: { key: string }) => stage.key);
  assert.deepEqual(asked, ["translations"], "the other failed parts are not asked for");
  assert.deepEqual(answer.stages.filter((stage: { state: string }) => stage.state === "failed").map((stage: { key: string }) => stage.key), ["questions", "vocabulary", "connectors"]);
  stopBuild(lesson.id);
  await waitForLessonBuild(lesson.id);
  const all = await (await command(json({ action: "retry", provider: "codex-cli" }), ctx(lesson.id))).json();
  assert.equal(all.stages.filter((stage: { state: string }) => stage.state !== "failed" && stage.state !== "done").length >= 4, true, "with no part named, every part that isn't done is asked for");
});

test("a link makes the lesson and answers at once, before the source is read", async () => {
  hold();
  const response = await start(json({ value: "https://www.rfi.fr/fr/france/20260101-un-titre", ...base }));
  assert.equal(response.status, 200);
  const { id } = await response.json();
  created.push(id);
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id } });
  assert.deepEqual([lesson.rawText, lesson.sourceType, lesson.sourceUrl, lesson.title], ["", "rfi", "https://www.rfi.fr/fr/france/20260101-un-titre", "rfi.fr"]);
  assert.equal(isBuilding(id), true);
  const read = async () => (await readState(new Request("http://x"), ctx(id))).json();
  // A link's source stage is « waiting » (it is queued, and says so) until the build has done its
  // own first database read, then « running » while the source is fetched. A read made right after
  // the start can come first when the database is slow, so wait for « running », which the held
  // source keeps for as long as it is held; a stage that never leaves « waiting » still fails here.
  let state = await read();
  for (const end = Date.now() + 10_000; state.stages[0].state !== "running" && Date.now() < end; state = await read()) await sleep(10);
  assert.equal(state.building, true);
  assert.equal(state.hasText, false);
  assert.equal(state.stages[0].key, "source");
  assert.equal(state.stages[0].state, "running");
});

test("a pasted text, a bad request and a manual connection each get a French answer", async () => {
  // The test hold keeps the parts from starting, so no connection is asked.
  process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS = "60000";
  const ok = await start(json({ value: TEXT, ...base }));
  assert.equal(ok.status, 200);
  const { id } = await ok.json();
  created.push(id);
  assert.equal((await db.lesson.findUniqueOrThrow({ where: { id } })).sourceType, "text");

  for (const [body, pattern] of [
    [{ value: "   ", ...base }, /Collez un lien/u],
    [{ value: "Bonjour à tous", ...base }, /trop court/u],
  ] as const) {
    const response = await start(json(body));
    // Whatever a wrong answer starts is stopped with the others when the test ends.
    const answer = await response.clone().json();
    if (answer.id) created.push(answer.id);
    assert.equal(response.status, 400);
    assert.match(answer.error, pattern);
  }
  const manual = await start(json({ value: TEXT, ...base, provider: "manual" }));
  const manualAnswer = await manual.clone().json();
  if (manualAnswer.id) created.push(manualAnswer.id);
  assert.equal(manual.status, 400, "a manual exchange can't fill a lesson by itself");
});

test("stop, retry and adding text answer with the lesson's state, and refuse what makes no sense", async () => {
  hold();
  const { id } = await (await start(json({ value: "https://exemple.fr/article", ...base }))).json();
  created.push(id);
  const stopped = await command(json({ action: "stop" }), ctx(id));
  assert.equal(stopped.status, 200);
  await waitForLessonBuild(id);
  assert.equal((await (await readState(new Request("http://x"), ctx(id))).json()).building, false);
  const text = await command(json({ action: "text", text: "trop court", provider: "codex-cli" }), ctx(id));
  assert.equal(text.status, 400);
  const invalid = await command(json({ action: "retry", part: "source", provider: "codex-cli" }), ctx(id));
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /pas valide/u);
  assert.equal((await readState(new Request("http://x"), ctx("absent"))).status, 404);
  assert.equal((await command(json({ action: "stop" }), ctx("absent"))).status, 404);
});

test("what the creator may promise about transcription comes from the connections set up now", async () => {
  useTranscribers([]);
  assert.deepEqual(await (await capabilities()).json(), { transcription: false });
  useTranscribers([{ id: "fake", available: () => true, listen: async () => ({}) as never }]);
  assert.deepEqual(await (await capabilities()).json(), { transcription: true });
});
