// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import {
  compileGenerationRecipe,
  PartDefectError,
  readGenerationResult,
  validateRecipe,
  type DefectDraft,
  type GenerationRecipe,
  type RecipePart,
} from "../src/lib/generation/engine";
import { resolveGenerationConfig } from "../src/lib/generation/config";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { ProviderTruncatedError } from "../src/lib/generation/providers/errors";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { changeGenerationJob, enqueueGenerationJob, readTelemetry } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";

// A fake limit error slows real calls for 30 s, which must not reach the next test.
beforeEach(() => resetCallLimits());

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

type Call = CompletionRequest & { reply?: never };
/** Records every model call. The prompt names the part and any defects being repaired. */
function fakeProvider(reply: (request: CompletionRequest, calls: Call[]) => Promise<string> | string = (r) => r.prompt) {
  const calls: Call[] = [];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: false, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      calls.push(request);
      const text = await reply(request, calls);
      return {
        text,
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  return { provider, calls, prompts: () => calls.map((call) => call.prompt) };
}

/** A part whose output is the model's reply, with its prompt derived from its dependencies. */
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

function recipeOf(name: string, parts: RecipePart[], provider: GenerationProvider, extra: Partial<GenerationRecipe> = {}): GenerationRecipe {
  return {
    name,
    parts,
    provider,
    assemble: { run: async ({ outputs }) => outputs },
    ...extra,
  };
}

async function start(t: { after(fn: () => Promise<void>): void }, recipe: GenerationRecipe, deadlineMs?: number) {
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", deadlineMs });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  return { id, worker };
}

test("a recipe that could never run is rejected up front", () => {
  const provider = fakeProvider().provider;
  const bad = (parts: RecipePart[]) => () => validateRecipe(recipeOf("bad", parts, provider));
  assert.throws(bad([part("a", { needs: ["missing"] })]), /unknown part/);
  assert.throws(bad([part("a", { needs: ["b"] }), part("b", { needs: ["a"] })]), /cycle/);
  assert.throws(bad([part("a"), part("a")]), /twice/);
  assert.throws(bad([part("a~b")]), /invalid part key/);
  assert.throws(bad([part("assemble")]), /invalid part key/);
  assert.throws(bad([part("a", { split: () => [] })]), /without merge/);
});

test("parts run in dependency order, siblings in parallel, and questions get the final document", async (t) => {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => (release = resolve));
  const running = new Set<string>();
  let together = false;
  const { provider, prompts, calls } = fakeProvider(async (request) => {
    if (request.prompt.startsWith("questions") || request.prompt.startsWith("enrich")) {
      running.add(request.prompt);
      if (running.size === 2) {
        together = true;
        release();
      }
      await barrier;
    }
    return request.prompt;
  });
  const recipe = recipeOf(
    "dag",
    [
      part("plan", { stage: "plan" }),
      part("document", { needs: ["plan"] }),
      part("questions", { stage: "questions", needs: ["document"] }),
      part("enrich", { stage: "enrich", needs: ["document"] }),
      part("checks", { stage: "audit", audit: true, needs: ["questions", "enrich"], run: async () => [] }),
      part("review", { stage: "review", audit: true, needs: ["checks"], run: async () => [] }),
    ],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  assert.ok(together, "questions and enrichments were running at the same time");
  assert.deepEqual(prompts().slice(0, 2), ["plan", "document(plan)"]);
  assert.ok(prompts().includes("questions(document(plan))"));
  assert.deepEqual(calls.map((call) => call.stage).slice(0, 2), ["plan", "document"]);
  const result = await readGenerationResult(id);
  assert.deepEqual(Object.keys(result!.value as object).sort(), ["document", "enrich", "plan", "questions"]);
  assert.deepEqual(result!.defects, []);
});

test("a critical defect resends only that part, at low reasoning", async (t) => {
  const { provider, calls, prompts } = fakeProvider();
  const recipe = recipeOf(
    "repair-low",
    [
      part("good"),
      part("sibling"),
      part("bad", { check: (output) => (String(output).includes("!") ? [] : [critical("answer_leak")]) }),
    ],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  assert.deepEqual(prompts().sort(), ["bad", "bad!answer_leak", "good", "sibling"]);
  assert.equal(calls.find((call) => call.prompt === "bad!answer_leak")!.reasoning, "low");
  assert.equal(calls.find((call) => call.prompt === "bad")!.reasoning, undefined);
  assert.deepEqual((await readGenerationResult(id))!.defects, []);
});

test("a repair that still fails escalates once, and a critical defect after that never ships", async (t) => {
  const { provider, calls } = fakeProvider();
  let fixed = false;
  const recipe = recipeOf(
    "escalate",
    [part("first"), part("bad", { needs: ["first"], check: () => (fixed ? [] : [critical("missing_key")]) })],
    provider,
  );
  const { id } = await start(t, recipe);
  const failed = await settled(id, "failed");
  const bad = calls.filter((call) => call.prompt.startsWith("bad"));
  assert.deepEqual(bad.map((call) => call.reasoning), [undefined, "low", "high"]);
  assert.equal(calls.filter((call) => call.prompt === "first").length, 1);
  assert.deepEqual(readTelemetry(failed.telemetryJson).error, { code: "part_failed", message: "missing_key" });
  assert.equal(await readGenerationResult(id), null, "nothing ships");
  const saved = await rows(id);
  assert.equal(saved.assemble, undefined);
  assert.equal(saved["bad~r2"].status, "failed");
  assert.deepEqual(JSON.parse(saved["bad~r2"].defectsJson), [
    { partKey: "bad", path: "", code: "missing_key", severity: "critical", message: "missing_key" },
  ]);

  // Retry pays only for the last try; everything before it replays from its row.
  fixed = true;
  calls.length = 0;
  await changeGenerationJob("retry", id);
  await settled(id, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), ["high"]);
  assert.ok(await readGenerationResult(id));
});

test("soft defects get one repair and then ship, listed with the result", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("soft", [part("a", { check: () => [soft("weak_distractor")] })], provider);
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low"], "exactly one repair");
  const result = await readGenerationResult(id);
  assert.deepEqual(result!.defects.map((defect) => defect.code), ["weak_distractor"]);
  assert.equal((result!.value as { a: string }).a, "a!weak_distractor", "the repaired version ships");
});

test("a soft repair that makes things worse or errors is dropped, and the earlier output ships", async (t) => {
  const worse = fakeProvider();
  const first = recipeOf(
    "soft-worse",
    [part("a", { check: (output) => (String(output).includes("!") ? [critical("broken")] : [soft("weak")]) })],
    worse.provider,
  );
  const one = await start(t, first);
  await settled(one.id, "completed");
  assert.equal(((await readGenerationResult(one.id))!.value as { a: string }).a, "a");

  const erroring = fakeProvider((request) => {
    if (request.prompt.includes("!")) throw new Error("rate limited");
    return request.prompt;
  });
  const second = recipeOf("soft-error", [part("a", { check: () => [soft("weak")] })], erroring.provider);
  const two = await start(t, second);
  await settled(two.id, "completed");
  const shipped = await readGenerationResult(two.id);
  assert.equal((shipped!.value as { a: string }).a, "a");
  assert.deepEqual(shipped!.defects.map((defect) => defect.code), ["weak"]);
});

test("near the deadline a soft repair is cut short and the job still ships", async (t) => {
  let repairAborted = false;
  const { provider } = fakeProvider(async (request) => {
    if (!request.prompt.includes("!")) return request.prompt;
    request.signal!.addEventListener("abort", () => (repairAborted = true));
    await new Promise(() => {});
    return "";
  });
  const recipe = recipeOf("soft-deadline", [part("a", { check: () => [soft("weak")] })], provider, {
    deadlineReserveMs: 28_500,
  });
  const started = Date.now();
  const { id } = await start(t, recipe, 30_000); // soft repairs stop after 1.5 s
  await settled(id, "completed");
  assert.ok(repairAborted, "the hanging repair was cancelled");
  assert.ok(Date.now() - started < 15_000);
  const result = await readGenerationResult(id);
  assert.equal((result!.value as { a: string }).a, "a");
  assert.deepEqual(result!.defects.map((defect) => defect.code), ["weak"]);
});

test("a critical defect still being repaired at the deadline fails the job", async (t) => {
  const { provider } = fakeProvider(async (request) => {
    if (!request.prompt.includes("!")) return request.prompt;
    await new Promise(() => {});
    return "";
  });
  const recipe = recipeOf("critical-deadline", [part("a", { check: () => [critical("broken")] })], provider);
  const { id } = await start(t, recipe, 800);
  const failed = await settled(id, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "deadline");
  assert.equal(await readGenerationResult(id), null);
});

test("past the soft deadline, soft defects ship with no repair at all", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf("soft-late", [part("a", { check: () => [soft("weak")] })], provider);
  const { id } = await start(t, recipe, 30_000); // under the default 60 s reserve
  await settled(id, "completed");
  assert.equal(calls.length, 1);
  assert.deepEqual((await readGenerationResult(id))!.defects.map((defect) => defect.code), ["weak"]);
});

const truncated = (text: string) =>
  new ProviderTruncatedError({
    provider: "codex-cli",
    model: "fake",
    partialText: text,
    usage: null,
    timing: { totalMs: 0, attempts: 1, slow: false },
  });

const listPart = (extra: Partial<RecipePart> = {}): RecipePart => ({
  key: "items",
  input: () => [1, 2, 3, 4],
  run: async ({ input, complete }) => JSON.parse((await complete({ prompt: JSON.stringify(input) })).text),
  split: (input) => {
    const list = input as number[];
    if (list.length < 2) return [];
    const middle = Math.ceil(list.length / 2);
    return [list.slice(0, middle), list.slice(middle)];
  },
  merge: (outputs) => (outputs as number[][]).flat(),
  ...extra,
});

test("truncation splits the part, runs the slices, and merges them in order", async (t) => {
  const { provider, prompts } = fakeProvider((request) => {
    const list = JSON.parse(request.prompt) as number[];
    if (list.length > 2) throw truncated("[1,");
    return request.prompt;
  });
  const checked: unknown[] = [];
  const recipe = recipeOf(
    "split",
    [listPart({ check: (output) => (checked.push(output), []) })],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  // The slices run in parallel, so their calls can come in either order; the merge can't.
  assert.equal(prompts()[0], "[1,2,3,4]");
  assert.deepEqual(prompts().slice(1).sort(), ["[1,2]", "[3,4]"], "only the cut-off part was resent, in slices");
  assert.deepEqual(((await readGenerationResult(id))!.value as { items: number[] }).items, [1, 2, 3, 4]);
  assert.deepEqual(checked, [[1, 2, 3, 4]], "the merged whole is what gets checked");
  const saved = await rows(id);
  assert.deepEqual(Object.keys(saved).sort(), ["assemble", "items", "items/0", "items/1"]);
  assert.equal(JSON.parse(saved.items.defectsJson)[0].code, "truncated");
});

test("a slice that's cut off too splits again, and a part with no way to split fails", async (t) => {
  const deep = fakeProvider((request) => {
    if ((JSON.parse(request.prompt) as number[]).length > 1) throw truncated("");
    return request.prompt;
  });
  const one = await start(t, recipeOf("split-twice", [listPart()], deep.provider));
  await settled(one.id, "completed");
  assert.deepEqual(((await readGenerationResult(one.id))!.value as { items: number[] }).items, [1, 2, 3, 4]);

  const always = fakeProvider(() => {
    throw truncated("");
  });
  const two = await start(
    t,
    recipeOf("no-split", [listPart({ split: undefined, merge: undefined })], always.provider),
  );
  const failed = await settled(two.id, "failed");
  assert.equal(readTelemetry(failed.telemetryJson).error?.code, "part_failed");
  assert.deepEqual(always.calls.map((call) => call.reasoning), [undefined, "low", "high"], "low reasoning may leave room");
  assert.equal(await readGenerationResult(two.id), null);
});

test("an unusable reply is repaired like any other critical defect", async (t) => {
  const { provider, calls } = fakeProvider();
  const recipe = recipeOf(
    "malformed",
    [
      {
        key: "a",
        run: async ({ complete, repair }) => {
          const { text } = await complete({ prompt: "a" });
          if (!repair) throw new PartDefectError([critical("malformed_json")]);
          return text;
        },
      },
    ],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  assert.deepEqual(calls.map((call) => call.reasoning), [undefined, "low"]);
});

test("an audit's defect repairs the named part and what was built from it, not its siblings", async (t) => {
  const { provider, prompts, calls } = fakeProvider();
  const recipe = recipeOf(
    "audit",
    [
      part("plan"),
      part("document", { needs: ["plan"] }),
      part("questions", { needs: ["document"] }),
      part("glossary", { needs: ["document"] }),
      part("checks", {
        audit: true,
        needs: ["questions", "glossary"],
        run: async ({ deps }) =>
          String(deps.questions).includes("!") ? [] : [critical("ambiguous_answer", "questions")],
      }),
    ],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  const repaired = "questions(document(plan))!ambiguous_answer";
  assert.equal(prompts().filter((prompt) => prompt.startsWith("plan")).length, 1);
  assert.equal(prompts().filter((prompt) => prompt.startsWith("document")).length, 1);
  assert.equal(prompts().filter((prompt) => prompt.startsWith("glossary")).length, 1);
  assert.equal(calls.find((call) => call.prompt === repaired)!.reasoning, "low");
  assert.equal(((await readGenerationResult(id))!.value as { questions: string }).questions, repaired);
});

test("repairing a document reruns the questions on the final document", async (t) => {
  const { provider, prompts } = fakeProvider();
  const recipe = recipeOf(
    "audit-document",
    [
      part("document"),
      part("questions", { needs: ["document"] }),
      part("checks", {
        audit: true,
        needs: ["questions"],
        run: async ({ deps }) =>
          String(deps.questions).includes("!") ? [] : [critical("bad_text", "document")],
      }),
    ],
    provider,
  );
  const { id } = await start(t, recipe);
  await settled(id, "completed");
  assert.deepEqual(prompts(), ["document", "questions(document)", "document!bad_text", "questions(document!bad_text)"]);
});

test("an audit's critical defect that survives escalation never ships, and soft ones ship after one round", async (t) => {
  const stubborn = fakeProvider();
  const one = await start(
    t,
    recipeOf(
      "audit-stuck",
      [part("a"), part("checks", { audit: true, needs: ["a"], run: async () => [critical("still_wrong", "a")] })],
      stubborn.provider,
    ),
  );
  const failed = await settled(one.id, "failed");
  assert.deepEqual(stubborn.calls.map((call) => call.reasoning), [undefined, "low", "high"]);
  assert.equal(readTelemetry(failed.telemetryJson).error?.message, "still_wrong");
  assert.equal(await readGenerationResult(one.id), null);
  assert.equal((await rows(one.id))["a~a2"].status, "failed", "Retry resends the part, not just the audit");

  const softly = fakeProvider();
  const two = await start(
    t,
    recipeOf(
      "audit-soft",
      [part("a"), part("checks", { audit: true, needs: ["a"], run: async () => [soft("too_simple", "a")] })],
      softly.provider,
    ),
  );
  await settled(two.id, "completed");
  assert.deepEqual(softly.prompts(), ["a", "a!too_simple"]);
  const shipped = await readGenerationResult(two.id);
  assert.deepEqual(shipped!.defects.map((defect) => [defect.code, defect.partKey]), [["too_simple", "a"]]);
  assert.equal((shipped!.value as { a: string; checks?: unknown }).checks, undefined, "audits aren't output");
});

test("an audit's critical defect with no part to repair fails at once", async (t) => {
  const { provider, calls } = fakeProvider();
  const { id } = await start(
    t,
    recipeOf(
      "audit-orphan",
      [part("a"), part("checks", { audit: true, needs: ["a"], run: async () => [critical("nowhere", "ghost")] })],
      provider,
    ),
  );
  await settled(id, "failed");
  assert.equal(calls.length, 1);
  assert.equal(await readGenerationResult(id), null);
});

test("a critical defect in the assembled result fails the job, unrepaired", async (t) => {
  const { provider, calls } = fakeProvider();
  const { id } = await start(
    t,
    recipeOf("assemble-bad", [part("a")], provider, {
      assemble: { run: async ({ outputs }) => outputs, check: () => [critical("incoherent")] },
    }),
  );
  await settled(id, "failed");
  assert.equal(calls.length, 1);
  assert.equal(await readGenerationResult(id), null);
});

test("once a part fails no new part starts, and a provider error doesn't trigger a repair", async (t) => {
  const { provider, prompts } = fakeProvider((request) => {
    if (request.prompt === "bad") throw new Error("refused");
    return request.prompt;
  });
  const { id } = await start(
    t,
    recipeOf("stop-on-failure", [part("bad"), part("after", { needs: ["bad"] })], provider),
  );
  await settled(id, "failed");
  assert.deepEqual(prompts(), ["bad"]);
  assert.equal((await rows(id)).after, undefined);
});

test("a run interrupted mid-repair resumes without paying for finished tries", async (t) => {
  let hang = true;
  const { provider, prompts } = fakeProvider(async (request) => {
    if (hang && request.prompt.includes("!")) await new Promise(() => {});
    return request.prompt;
  });
  const recipe = recipeOf(
    "resume",
    [part("a"), part("bad", { needs: ["a"], check: (output) => (String(output).includes("!") ? [] : [critical("x")]) })],
    provider,
  );
  const first = await start(t, recipe);
  await waitFor("the repair to start", () => prompts().includes("bad(a)!x"));
  await first.worker.close();
  hang = false;
  const second = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => second.close());
  await settled(first.id, "completed");
  assert.deepEqual(prompts(), ["a", "bad(a)", "bad(a)!x", "bad(a)!x"], "only the interrupted repair ran again");
});

test("a call's reasoning beats the configured one, except where a provider has none", () => {
  const settings = { "codex-cli": { all: { reasoning: "high" as const } } };
  const env = { FRENCHPREP_CODEX_REASONING: "medium" };
  assert.equal(resolveGenerationConfig({ provider: "codex-cli", settings, env }).reasoning, "medium");
  assert.equal(resolveGenerationConfig({ provider: "codex-cli", reasoning: "low", settings, env }).reasoning, "low");
  assert.equal(resolveGenerationConfig({ provider: "anthropic", reasoning: "low", settings: {}, env: {} }).reasoning, null);
});
