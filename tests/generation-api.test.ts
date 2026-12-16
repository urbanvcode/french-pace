// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { handleAction, handleGet, handleList, handleStart } from "../src/lib/generation/api/http";
import { describeJob, publicError, type JobView } from "../src/lib/generation/api/jobs";
import { apiRecipes, ensureWorkers, testRecipesEnabled } from "../src/lib/generation/api/recipes";
import { TEST_RECIPE, TEST_RECIPE_FAIL_ONCE, resetTestRecipeFailures } from "../src/lib/generation/api/test-recipe";
import { followGenerationJob } from "../src/lib/generation/api/client";

process.env.FRENCHPREP_GENERATION_TEST_RECIPES = "1";

const post = (body: unknown, raw?: string) =>
  handleStart(new Request("http://x/api/generation/jobs", { method: "POST", body: raw ?? JSON.stringify(body) }));
const get = async (id: string) => (await handleGet(id)).json() as Promise<JobView>;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(label: string, check: (job: JobView) => boolean, id: string, ms = 15_000) {
  const end = Date.now() + ms;
  let job = await get(id);
  while (!check(job)) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(job)}`);
    await sleep(40);
    job = await get(id);
  }
  return job;
}
const start = async (recipe: string, input?: unknown) => {
  const response = await post({ recipe, input });
  assert.equal(response.status, 201);
  return (await response.json()) as JobView;
};

after(async () => {
  const state = (globalThis as { frenchprepTestRecipeWorker?: { worker: { close(): Promise<void> } | null } }).frenchprepTestRecipeWorker;
  await state?.worker?.close();
});

test("the fake recipes exist only when the test setup asks for them", () => {
  assert.equal(testRecipesEnabled({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" }), true);
  assert.equal(testRecipesEnabled({ FRENCHPREP_TEST_MODE: "1" }), false);
  assert.equal(testRecipesEnabled({ FRENCHPREP_GENERATION_TEST_RECIPES: "1" }), false);
  assert.equal(testRecipesEnabled({}), false);
  assert.deepEqual(apiRecipes({}), {});
  assert.deepEqual(
    Object.keys(apiRecipes({ FRENCHPREP_TEST_MODE: "1", FRENCHPREP_GENERATION_TEST_RECIPES: "1" })).sort(),
    [TEST_RECIPE, TEST_RECIPE_FAIL_ONCE].sort(),
  );
});

test("start rejects unknown recipes, bad input and bad bodies with fixed sentences", async () => {
  const bad: [unknown, string?][] = [
    [{ recipe: "nope" }],
    [{ recipe: "constructor" }],
    [{ recipe: "__proto__" }],
    [{ recipe: TEST_RECIPE, input: { unexpected: true } }],
    [{ recipe: TEST_RECIPE, input: { label: "" } }],
    [{ recipe: TEST_RECIPE, input: { label: "x".repeat(61) } }],
    [{ recipe: TEST_RECIPE, input: "text" }],
    [{ recipe: TEST_RECIPE, owner: "someone" }],
    [{}],
    [null, "{not json"],
    [null, "x".repeat(30_000)],
  ];
  for (const [body, raw] of bad) {
    const response = await post(body, raw);
    assert.equal(response.status, 400, JSON.stringify(body));
    const { error } = (await response.json()) as { error: string };
    assert.ok(/^[A-ZÉ]/u.test(error) && error.length < 80, error);
  }
  assert.equal(await db.generationJob.count(), 0, "a rejected request must not enqueue anything");
});

test("content appears before the job finishes, then the result arrives", async () => {
  const started = await start(TEST_RECIPE, { label: "Mon test" });
  assert.equal(started.title, "Mon test");
  assert.deepEqual(started.stages.map((stage) => stage.key), ["outline", "draft", "closing", "assemble"]);
  const early = await until("outline", (job) => "outline" in job.partial, started.id);
  assert.notEqual(early.status, "completed");
  assert.equal(early.result, null);
  assert.deepEqual(early.partial.outline, { title: "Brouillon de test", sections: ["Début", "Suite"] });
  assert.equal(early.stages.find((stage) => stage.key === "outline")!.status, "done");
  assert.ok(!("draft" in early.partial));
  const mid = await until("draft", (job) => "draft" in job.partial, started.id);
  assert.notEqual(mid.status, "completed");
  const end = await until("completed", (job) => job.status === "completed", started.id);
  assert.deepEqual(end.partial, {});
  assert.ok(end.stages.every((stage) => stage.status === "done"));
  assert.deepEqual(end.result, {
    title: "Brouillon de test",
    sections: ["Début", "Suite"],
    body: "Premier paragraphe du texte de test.",
    closing: "Conclusion du texte de test.",
  });
});

test("a failure shows a fixed sentence, then Retry keeps finished stages and completes", async () => {
  resetTestRecipeFailures();
  const started = await start(TEST_RECIPE_FAIL_ONCE);
  const failed = await until("failed", (job) => job.status === "failed", started.id);
  assert.equal(failed.error?.code, "failed");
  assert.match(failed.error!.message, /Réessayez/u);
  assert.equal(failed.stages.find((stage) => stage.key === "outline")!.status, "done");
  assert.equal(failed.stages.find((stage) => stage.key === "draft")!.status, "failed");
  assert.deepEqual(Object.keys(failed.partial), ["outline"]);
  const text = JSON.stringify(failed) + JSON.stringify(await (await handleList()).json());
  for (const leak of ["secret", "gpt-x", "provider", "model", "Error", "stack"]) assert.ok(!text.includes(leak), leak);

  const retried = await handleAction(started.id, "retry");
  assert.equal(retried.status, 200);
  const end = await until("completed", (job) => job.status === "completed", started.id);
  assert.equal(end.error, null);
  const outline = await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: started.id, key: "outline" } } });
  assert.equal(outline.attempts, 1, "Retry must not run a finished stage again");
});

test("actions: unknown id, unknown action and wrong state", async () => {
  assert.equal((await handleGet("job-missing")).status, 404);
  assert.equal((await handleAction("job-missing", "retry")).status, 404);
  const started = await start(TEST_RECIPE);
  assert.equal((await handleAction(started.id, "explode")).status, 404);
  assert.equal((await handleAction(started.id, "retry")).status, 409);
  assert.equal((await handleAction(started.id, "stop")).status, 200);
  assert.equal((await get(started.id)).status, "stopped");
  assert.equal((await handleAction(started.id, "retry")).status, 200);
  await until("completed", (job) => job.status === "completed", started.id);
});

test("jobs of other owners are invisible", async () => {
  await db.generationJob.create({
    data: { id: "job-foreign", owner: "someone", recipe: TEST_RECIPE, provider: "x", deadlineAt: new Date(Date.now() + 1e6), telemetryJson: "{}" },
  });
  assert.equal((await handleGet("job-foreign")).status, 404);
  const listed = ((await (await handleList()).json()) as { jobs: JobView[] }).jobs;
  assert.ok(!listed.some((job) => job.id === "job-foreign"));
});

test("one worker serves the fake recipes however often the API starts it", async () => {
  await ensureWorkers();
  const state = (globalThis as { frenchprepTestRecipeWorker?: { worker: unknown } }).frenchprepTestRecipeWorker;
  const first = state?.worker;
  assert.ok(first);
  await ensureWorkers();
  assert.equal(state?.worker, first);
});

test("a finished try with a critical defect is a failed stage, never partial output", () => {
  const recipe = apiRecipes()[TEST_RECIPE];
  const row = { id: "j", recipe: TEST_RECIPE, status: "processing", telemetryJson: "{}", updatedAt: new Date() };
  const saved = (value: unknown, severity: string) => JSON.stringify({ ok: true, value, defects: [{ severity }] });
  const view = describeJob(
    row,
    [
      { key: "outline", status: "completed", outputJson: saved("a", "soft"), defectsJson: "[]" },
      { key: "draft", status: "completed", outputJson: saved("b", "critical"), defectsJson: "[]" },
      { key: "draft~r1", status: "running", outputJson: null, defectsJson: "[]" },
    ],
    recipe,
    null,
  );
  assert.equal(view.stages[0].status, "done");
  assert.deepEqual(view.partial, { outline: "a" });
  assert.equal(view.stages[1].status, "running");
  const failed = describeJob(row, [{ key: "draft", status: "completed", outputJson: saved("b", "critical"), defectsJson: "[]" }], recipe, null);
  assert.equal(failed.stages[1].status, "failed");
  assert.deepEqual(failed.partial, {});
});

test("raw error codes and messages never reach the client", () => {
  assert.equal(publicError({}), null);
  for (const code of ["part_failed", "recipe_failed", "weird", "deadline", "too_many_restarts", "unknown_recipe"]) {
    const shown = publicError({ error: { code, message: "boom /etc/passwd codex gpt-x" } as never })!;
    assert.ok(!shown.message.includes("boom") && !/gpt|codex|passwd/iu.test(shown.message));
  }
});

test("followGenerationJob polls until the end, survives a failed poll and stops on abort", async () => {
  const views = [{ status: "processing" }, "boom", { status: "processing" }, { status: "completed" }];
  let calls = 0;
  const fetcher = (async () => {
    const next = views[calls++];
    return typeof next === "string"
      ? new Response(JSON.stringify({ error: "Une phrase." }), { status: 500 })
      : new Response(JSON.stringify({ id: "j", stages: [], ...next }));
  }) as typeof fetch;
  const seen: string[] = [];
  const errors: string[] = [];
  await followGenerationJob({
    id: "j",
    signal: new AbortController().signal,
    fetcher,
    wait: async () => {},
    onUpdate: (job) => seen.push(job.status),
    onError: (message) => errors.push(message),
  });
  assert.deepEqual(seen, ["processing", "processing", "completed"]);
  assert.deepEqual(errors, ["Une phrase."]);
  const controller = new AbortController();
  let polls = 0;
  await followGenerationJob({
    id: "j",
    signal: controller.signal,
    fetcher: (async () => (polls++, new Response(JSON.stringify({ status: "processing", stages: [] })))) as typeof fetch,
    wait: async () => controller.abort(),
    onUpdate: () => {},
  });
  assert.equal(polls, 1);
});
