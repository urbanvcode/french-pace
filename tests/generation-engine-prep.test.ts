// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import {
  compileGenerationRecipe,
  readGenerationResult,
  type DefectDraft,
  type GenerationRecipe,
  type RecipePart,
} from "../src/lib/generation/engine";
import { ProviderIncompleteError, ProviderTruncatedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";

// Chunk 5.2b: engine prep fixes (F-A to F-D from the 4.3 review, and the job input).

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const job = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
const settled = async (id: string, status: string) => {
  await waitFor(`job ${status}`, async () => {
    const row = await job(id);
    if (["failed", "completed"].includes(row.status) && row.status !== status)
      throw new Error(`Job ended ${row.status}: ${row.telemetryJson}`);
    return row.status === status;
  });
  return job(id);
};
const rows = async (jobId: string) =>
  Object.fromEntries((await db.generationPart.findMany({ where: { jobId } })).map((row) => [row.key, row]));
const critical = (code: string, partKey?: string): DefectDraft => ({ code, severity: "critical", message: code, partKey });
const soft = (code: string, partKey?: string): DefectDraft => ({ code, severity: "soft", message: code, partKey });

const context = { provider: "codex-cli" as const, model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
const truncated = () => new ProviderTruncatedError({ ...context, partialText: "[1," });
const incomplete = () => new ProviderIncompleteError({ ...context, partialText: "[1," });

function fakeProvider(reply: (request: CompletionRequest) => Promise<string> | string = (r) => r.prompt) {
  const calls: CompletionRequest[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      calls.push(request);
      const text = await reply(request);
      return { text, finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  return { provider, calls, prompts: () => calls.map((call) => call.prompt) };
}

const part = (key: string, extra: Partial<RecipePart> = {}): RecipePart => ({
  key,
  stage: "document",
  run: async ({ complete, deps, repair }) => {
    const seen = Object.values(deps).join("+");
    const prompt = `${key}${seen ? `(${seen})` : ""}${repair ? `!${repair.defects.map((d) => d.code).join(",")}` : ""}`;
    return (await complete({ prompt })).text;
  },
  ...extra,
});

const recipeOf = (name: string, parts: RecipePart[], provider: GenerationProvider, extra: Partial<GenerationRecipe> = {}): GenerationRecipe => ({
  name,
  parts,
  provider,
  assemble: { run: async ({ outputs }) => outputs },
  ...extra,
});

async function start(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, options: { deadlineMs?: number; input?: unknown } = {}) {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", ...options });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  return { id, worker };
}

const listPart = (extra: Partial<RecipePart> = {}): RecipePart => ({
  key: "items",
  input: () => [1, 2, 3, 4],
  run: async ({ input, complete }) => JSON.parse((await complete({ prompt: JSON.stringify(input) })).text),
  split: (input) => {
    const list = input as number[];
    const middle = Math.ceil(list.length / 2);
    return [list.slice(0, middle), list.slice(middle)];
  },
  merge: (outputs) => (outputs as number[][]).flat(),
  ...extra,
});

test("F-D: an incomplete reply is repaired, not split; only a real cut-off splits", async (t) => {
  let first = true;
  const flaky = fakeProvider((request) => {
    if (first) {
      first = false;
      throw incomplete();
    }
    return request.prompt;
  });
  const one = await start(t, recipeOf("incomplete", [listPart()], flaky.provider));
  await settled(one.id, "completed");
  assert.deepEqual(flaky.prompts(), ["[1,2,3,4]", "[1,2,3,4]"], "the whole part was sent again, no slices");
  assert.deepEqual(flaky.calls.map((call) => call.reasoning), [undefined, "low"]);
  const saved = await rows(one.id);
  assert.deepEqual(Object.keys(saved).sort(), ["assemble", "items", "items~r1"]);
  assert.equal(JSON.parse(saved.items.defectsJson)[0].code, "incomplete");
  assert.deepEqual(((await readGenerationResult(one.id))!.value as { items: number[] }).items, [1, 2, 3, 4]);

  let cut = true;
  const long = fakeProvider((request) => {
    if (cut && (JSON.parse(request.prompt) as number[]).length > 2) throw truncated();
    return request.prompt;
  });
  const two = await start(t, recipeOf("cut-off", [listPart()], long.provider));
  await settled(two.id, "completed");
  assert.deepEqual(Object.keys(await rows(two.id)).sort(), ["assemble", "items", "items/0", "items/1"], "a cut-off still splits");
  cut = false;
});

test("F-A: escalation happens once per part, across audit rounds", async (t) => {
  const run = async (name: string, passes: (output: string) => boolean) => {
    const { provider, calls } = fakeProvider((request) => `${request.prompt}@${request.reasoning ?? "none"}`);
    const recipe = recipeOf(
      name,
      [
        part("a", { check: (output) => (passes(String(output)) ? [] : [critical("bad")]) }),
        part("checks", { audit: true, needs: ["a"], run: async () => [critical("audit_bad", "a")] }),
      ],
      provider,
    );
    const { id } = await start(t, recipe);
    await settled(id, "failed");
    return calls.map((call) => call.reasoning);
  };
  // Round 1's low rerun passes its own check, the audit still complains, round 2 (high) fails its check.
  assert.deepEqual(await run("escalate-round-2", (output) => !output.includes("@high")), [undefined, "low", "high"]);
  // Round 1's rerun fails its own check at every level: one high escalation, not another low and high.
  assert.deepEqual(await run("escalate-round-1", (output) => !output.includes("!")), [undefined, "low", "high"]);
});

/** Fails the job once at assemble so a Retry can follow, with the upstream row changed in between. */
function retryRecipe(extra: { down: RecipePart; allow: { value: boolean } }, provider: GenerationProvider) {
  return recipeOf("retry", [part("up"), extra.down], provider, {
    assemble: { run: async ({ outputs }) => outputs, check: () => (extra.allow.value ? [] : [critical("not_yet")]) },
  });
}

test("F-B: a Retry after an upstream part changed reruns a part whose input ignores deps, slices included", async (t) => {
  const { provider, prompts } = fakeProvider((request) => {
    if (!request.prompt.startsWith("{")) return request.prompt;
    const { list } = JSON.parse(request.prompt) as { list: number[] };
    if (list.length > 2) throw truncated();
    return JSON.stringify(list);
  });
  const allow = { value: false };
  const down = listPart({
    key: "down",
    needs: ["up"],
    run: async ({ input, deps, complete }) =>
      JSON.parse((await complete({ prompt: JSON.stringify({ list: input, up: deps.up }) })).text),
  });
  const { id } = await start(t, retryRecipe({ down, allow }, provider));
  await settled(id, "failed");
  const downCalls = () => prompts().filter((prompt) => prompt.startsWith("{"));
  assert.equal(downCalls().length, 3, "parent try, then two slices");

  // The upstream part was remade: same row, new output.
  const up = (await rows(id)).up;
  await db.generationPart.update({
    where: { id: up.id },
    data: { outputJson: JSON.stringify({ ok: true, value: "up2", defects: [] }) },
  });
  allow.value = true;
  await changeGenerationJob("retry", id);
  await settled(id, "completed");
  const again = downCalls().slice(3).map((prompt) => (JSON.parse(prompt) as { up: string }).up);
  assert.equal(again.length, 3, "the part and both slices ran again");
  assert.deepEqual([...new Set(again)], ["up2"]);
});

test("job input: parts can read it, and a changed input reruns them on Retry", async (t) => {
  const seen: unknown[] = [];
  const { provider } = fakeProvider();
  const allow = { value: false };
  const down = part("down", {
    input: () => "same",
    run: async ({ jobInput, complete }) => {
      seen.push(jobInput);
      return (await complete({ prompt: `down:${JSON.stringify(jobInput)}` })).text;
    },
  });
  const { id } = await start(t, retryRecipe({ down, allow }, provider), { input: { level: 1 } });
  await settled(id, "failed");
  assert.deepEqual(seen, [{ level: 1 }]);

  await db.generationJob.update({
    where: { id },
    data: { telemetryJson: JSON.stringify({ ...readTelemetry((await job(id)).telemetryJson), input: { level: 2 } }) },
  });
  allow.value = true;
  await changeGenerationJob("retry", id);
  await settled(id, "completed");
  assert.deepEqual(seen, [{ level: 1 }, { level: 2 }], "the stale result wasn't replayed");
  assert.equal(((await readGenerationResult(id))!.value as { down: string }).down, 'down:{"level":2}');
});

test("F-C: a soft repair skipped only for the time reserve isn't saved as finished", async (t) => {
  let repairAborted = false;
  const { provider } = fakeProvider(async (request) => {
    if (!request.prompt.includes("!")) return request.prompt;
    request.signal!.addEventListener("abort", () => (repairAborted = true));
    await new Promise(() => {});
    return "";
  });
  const recipe = recipeOf("soft-unsaved", [part("a", { check: () => [soft("weak")] })], provider, {
    deadlineReserveMs: 28_500,
  });
  const { id } = await start(t, recipe, { deadlineMs: 30_000 });
  await settled(id, "completed");
  assert.ok(repairAborted);
  const saved = await rows(id);
  assert.equal(saved["a~r1"].status, "failed", "a Retry with a fresh budget can still make the repair");
  assert.equal(saved.a.status, "completed");
});
