// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import type { AddressInfo } from "node:net";
import { db } from "../src/lib/db";
import {
  aiQueueStopAllCount,
  aiQueueStopSignal,
  changeAIQueue,
  changeOwnerAIJobs,
  checkpointGroup,
  endedOwnedAIRequests,
  enqueueAIRequest,
  listAIQueueJobs,
  queuedGeneration,
  queueSettings,
  reportAIQueueStage,
  runAIJob,
  runAIQueue,
  setQueueAutoClose,
  setQueueConcurrency,
  withAIQueue,
  withWordQueueOwner,
} from "../src/lib/ai/request-queue";
import {
  DIRECT_RECIPE,
  INTERRUPTED_REQUEST_ERROR,
  REQUEST_PART,
  REQUEST_RECIPE,
  createRequestJob,
  failInterruptedRequestJobs,
  patchRequestJob,
  requestCheckpoints,
  requestTelemetry,
  saveRequestCheckpoint,
} from "../src/lib/ai/request-jobs";
import { AI_FEATURES } from "../src/lib/ai/features";
import { readQueueDatabase } from "../src/lib/ai/usage-report-io";
import { listWordAddJobs } from "../src/lib/server/word-add-queue";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";
import { changeGenerationJob, renewLease, sweepJobs } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { jobListItems, type JobSnapshot } from "../src/lib/job-list";
import { isolatedTestEnvironment } from "../scripts/test-environment.mjs";
import type { AIQueueJob } from "../src/lib/ai/request-queue";

/** A fault here used to leave a test waiting for good. Each now fails with its name. */
const test = (name: string, run: () => Promise<void> | void) => base(name, { timeout: 30_000 }, run);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A child process that opens the database, takes the write lock, runs `sql`, and commits when told. */
async function holdWriteLock(file: string, sql: string) {
  const script = `
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1], { timeout: 30000 });
    db.exec("BEGIN IMMEDIATE");
    db.exec(process.argv[2]);
    process.stdout.write("locked\\n");
    process.stdin.once("data", () => { db.exec("COMMIT"); db.close(); process.stdout.write("committed\\n"); process.exit(0); });`;
  const child = spawn(process.execPath, ["-e", script, file, sql], { stdio: ["pipe", "pipe", "inherit"] });
  const said = (word: string) =>
    new Promise<void>((resolve, reject) => {
      const listen = (chunk: Buffer) => {
        if (chunk.toString().includes(word)) {
          child.stdout.off("data", listen);
          resolve();
        }
      };
      child.stdout.on("data", listen);
      child.once("exit", (code) => code && reject(new Error(`lock holder exited with ${code}`)));
    });
  await said("locked");
  return {
    commit: async () => {
      const done = said("committed");
      child.stdin.write("commit\n");
      await done;
    },
    stop: () => {
      if (child.exitCode === null) child.kill();
    },
  };
}
/** Fails with what was being waited for, where a stuck promise would otherwise give no reason. */
function within<T>(what: string, work: Promise<T>, ms = 15_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Still waiting after ${ms} ms: ${what}`)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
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
let names = 0;
const post = (name = `r${++names}`, body: object = {}) =>
  new Request(`http://127.0.0.1:3000/api/test/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "test", ...body }),
  });
const job2 = async (id: string) => (await listAIQueueJobs()).find((item) => item.id === id);
const job = async (label: string) => (await listAIQueueJobs()).find((item) => item.label === label);
const statusOf = async (label: string) => (await job(label))?.status;
const row = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
const oldRows = () =>
  db.practiceSession.count({ where: { kind: { in: ["ai_request_queue", "ai_queue_checkpoint"] } } });

afterEach(async () => {
  await changeAIQueue("delete");
  await changeAIQueue("resume");
  await setQueueConcurrency(3);
  await db.generationJob.deleteMany();
  await db.practiceSession.deleteMany({ where: { kind: { in: ["ai_request_queue", "ai_queue_checkpoint"] } } });
});

// ---- Done when: new work creates no old rows -------------------------------------------

test("route work, a job with no route and a lone call all add no old queue rows", async () => {
  const before = await oldRows();
  const route = withAIQueue("Par une route", async () =>
    Response.json({ result: await queuedGeneration("test", "route", {}, async () => "routed") }),
  );
  assert.equal((await route(post())).status, 200);
  assert.equal(await runAIJob("Sans route", async () => queuedGeneration("test", "job", {}, async () => "in job")), "in job");
  assert.equal(await queuedGeneration("test", "lone", {}, async () => "alone"), "alone");
  assert.equal(await oldRows(), before, "no ai_request_queue or ai_queue_checkpoint rows");

  const jobs = await db.generationJob.findMany({ include: { parts: true }, orderBy: { createdAt: "asc" } });
  assert.equal(jobs.length, 3);
  assert.deepEqual(jobs.map((item) => item.recipe), [REQUEST_RECIPE, DIRECT_RECIPE, DIRECT_RECIPE]);
  for (const item of jobs) {
    assert.deepEqual(item.parts.map((part) => part.key), [REQUEST_PART], "one part");
    assert.equal(item.parts[0].status, "completed");
    assert.equal(item.status, "completed");
  }
  assert.equal((await listAIQueueJobs()).length, 3, "the list reads them");
});

test("the caller gets the route's own reply, also when the route refuses", async () => {
  const fine = withAIQueue("Accepté", async () => Response.json({ word: { id: "w1" } }));
  const answer = await fine(post());
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { word: { id: "w1" } });

  const refused = withAIQueue("Refusé", async () => Response.json({ error: "Texte trop long." }, { status: 422 }));
  const reply = await refused(post());
  assert.equal(reply.status, 422);
  assert.deepEqual(await reply.json(), { error: "Texte trop long." });
  const shown = (await job("Refusé"))!;
  assert.equal(shown.status, "failed");
  assert.equal(shown.error, "Texte trop long.");

  const thrown = withAIQueue("Exception", async () => {
    throw new Error("Panne interne.");
  });
  const failed = await thrown(post());
  assert.equal(failed.status, 400);
  assert.deepEqual(await failed.json(), { error: "Panne interne." });
});

test("the list never carries a request's text or its reply", async () => {
  const route = withAIQueue("Privé", async () =>
    Response.json({ result: await queuedGeneration("test", "PROMPT-SECRET", {}, async () => "REPLY-SECRET") }),
  );
  await route(post(undefined, { text: "BODY-SECRET" }));
  const seen = JSON.stringify(await listAIQueueJobs());
  assert.doesNotMatch(seen, /SECRET/u);
});

test("manual exchanges and saved reads stay immediate and make no job", async () => {
  const route = withAIQueue("Immédiat", async () => Response.json({ ok: true }));
  assert.equal((await route(post(undefined, { provider: "manual" }))).status, 200);
  assert.equal((await route(post(undefined, { action: "save" }))).status, 200);
  assert.equal(await db.generationJob.count(), 0);
});

test("a second identical request joins the one still running", async () => {
  const gate = held();
  let runs = 0;
  const route = withAIQueue("Identique", async () => {
    runs++;
    await gate.opened;
    return Response.json({ runs });
  });
  const first = route(post("same"));
  await until("the first to start", () => runs === 1);
  const second = route(post("same"));
  await sleep(100);
  gate.open();
  await Promise.all([first, second]);
  assert.equal(runs, 1);
  assert.equal(await db.generationJob.count(), 1);
});

// ---- Stop ---------------------------------------------------------------------------

test("Stop aborts the call, answers the caller, frees the slot and keeps the status", async () => {
  await setQueueConcurrency(1);
  let aborted = false;
  let began = false;
  const route = withAIQueue("Arrêtable", async () => {
    await queuedGeneration("test", "stop", {}, (signal) =>
      new Promise<string>((_, reject) => {
        began = true;
        signal!.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      }),
    );
    return Response.json({ late: true });
  });
  const pending = route(post());
  await until("the call", () => began);
  const waiting = withAIQueue("Suivant", async () => Response.json({ next: true }));
  const next = waiting(post());
  await until("the next one to wait", async () => (await statusOf("Suivant")) === "queued");
  await changeAIQueue("stop", (await job("Arrêtable"))!.id);
  assert.equal((await within("the stopped route's answer", pending)).status, 409);
  await until("the abort", () => aborted);
  assert.equal((await within("the next job, once a slot is free", next)).status, 200, "the freed slot goes to the next job at once");
  await sleep(100);
  assert.equal(await statusOf("Arrêtable"), "stopped", "a late end doesn't change it");
});

test("Stop reaches a job with no route, whose caller sees it fail", async () => {
  let began = false;
  const running = runAIJob("Sans route", () =>
    queuedGeneration("test", "x", {}, (signal) =>
      new Promise<string>((_, reject) => {
        began = true;
        signal!.addEventListener("abort", () => reject(new Error("Génération arrêtée.")));
      }),
    ),
  );
  await until("the call", () => began);
  await changeAIQueue("stop", (await job("Sans route"))!.id);
  await within("Stop to reach a job with no route", assert.rejects(running, /arrêtée/u));
  assert.equal(await statusOf("Sans route"), "stopped", "the failure doesn't overwrite Stop");
});

test("a stop that arrives through the job's lease also reaches its running code", async () => {
  let aborted = false;
  let began = false;
  const pending = withAIQueue("Arrêt moteur", async () => {
    await queuedGeneration("test", "engine stop", {}, (signal) =>
      new Promise<string>((_, reject) => {
        began = true;
        signal!.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      }),
    );
    return Response.json({});
  })(post());
  await until("the call", () => began);
  // As a deadline or a lost lease does: only the runner knows, not the queue's own Stop.
  await changeGenerationJob("stop", (await job("Arrêt moteur"))!.id);
  assert.equal((await pending).status, 409);
  await until("the abort", () => aborted, 3_000);
});

test("Stop all stops every kind of request job and counts for background loops", async () => {
  const route = withAIQueue("Route", async () => {
    await queuedGeneration("test", "a", {}, (signal) =>
      new Promise<string>((_, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    return Response.json({});
  });
  const pending = route(post());
  const direct = runAIJob("Direct", () =>
    queuedGeneration("test", "b", {}, (signal) =>
      new Promise<string>((_, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    ),
  );
  await until("both", async () => (await statusOf("Route")) === "processing" && (await statusOf("Direct")) === "processing");
  // Attached now: it rejects while the route's answer is awaited below.
  const directEnded = assert.rejects(direct);
  await changeAIQueue("stop");
  assert.equal((await within("Stop all to reach the route job", pending)).status, 409);
  await within("Stop all to reach the job with no route", directEnded);
  assert.deepEqual((await listAIQueueJobs()).map((item) => item.status), ["stopped", "stopped"]);
});

// ---- Pause and resume ---------------------------------------------------------------

test("pause lets the call under way finish, starts no other, and resume pays for neither again", async () => {
  const gate = held();
  const calls: string[] = [];
  const route = withAIQueue("En pause", async () => {
    const a = await queuedGeneration("test", "a", {}, async () => {
      calls.push("a");
      await gate.opened;
      return "A";
    });
    const b = await queuedGeneration("test", "b", {}, async () => {
      calls.push("b");
      return "B";
    });
    return Response.json({ a, b });
  });
  const pending = route(post());
  await until("the first call", () => calls.length === 1);
  const { id } = (await job("En pause"))!;
  await changeAIQueue("pause", id);
  assert.equal((await row(id)).status, "pausing");
  gate.open();
  await until("the pause to take effect", async () => (await row(id)).status === "paused");
  assert.equal((await requestCheckpoints(id)).length, 1, "the finished call is saved");
  await sleep(300);
  assert.deepEqual(calls, ["a"], "no call while paused");
  assert.ok((await row(id)).leaseToken, "the job's code is still running, so it keeps the job");

  await changeAIQueue("resume", id);
  assert.deepEqual(await (await pending).json(), { a: "A", b: "B" });
  assert.deepEqual(calls, ["a", "b"]);
  assert.equal((await row(id)).status, "completed");
});

test("a job paused with its code running keeps its lease through a renewal", async () => {
  const id = await createRequestJob({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }, "Bail", {});
  await db.generationJob.update({ where: { id }, data: { status: "paused", leaseToken: "mine", leaseUntil: new Date(Date.now() + 1000) } });
  assert.equal(await renewLease(id, "mine", 30_000), true, "else the heartbeat would end the run while it waits");
  assert.equal(await renewLease(id, "theirs", 30_000), false);
  await db.generationJob.update({ where: { id }, data: { status: "paused", leaseToken: null, leaseUntil: null } });
  assert.equal(await renewLease(id, "mine", 30_000), false, "a job that let go stays let go");
});

test("a paused queued job waits, and resume runs it", async () => {
  await changeAIQueue("pause");
  assert.equal((await queueSettings()).paused, true);
  let ran = false;
  const route = withAIQueue("En attente", async () => {
    ran = true;
    return Response.json({ ok: true });
  });
  const pending = route(post());
  await until("the job", async () => (await statusOf("En attente")) === "queued");
  await sleep(200);
  assert.equal(ran, false, "the shared pause holds it");
  await changeAIQueue("pause", (await job("En attente"))!.id);
  assert.equal(await statusOf("En attente"), "paused");
  await changeAIQueue("resume");
  await runAIQueue("http://127.0.0.1:1");
  assert.equal((await pending).status, 200);
  assert.equal(ran, true);
  assert.equal((await queueSettings()).paused, false);
});

test("pausing all holds a job's next call, and resuming all carries on", async () => {
  const gate = held();
  const calls: string[] = [];
  const route = withAIQueue("Tout", async () => {
    await queuedGeneration("test", "a", {}, async () => {
      calls.push("a");
      await gate.opened;
      return "A";
    });
    await queuedGeneration("test", "b", {}, async () => {
      calls.push("b");
      return "B";
    });
    return Response.json({});
  });
  const pending = route(post());
  await until("the call", () => calls.length === 1);
  await changeAIQueue("pause");
  gate.open();
  await until("the hold", async () => (await statusOf("Tout")) === "paused");
  await sleep(250);
  assert.deepEqual(calls, ["a"]);
  await changeAIQueue("resume");
  assert.equal((await pending).status, 200);
  assert.deepEqual(calls, ["a", "b"]);
});

test("a stage name reaches the list while a job runs", async () => {
  const gate = held();
  const route = withAIQueue("Étape", async () => {
    await reportAIQueueStage("Étape · Vérifier");
    await gate.opened;
    return Response.json({});
  });
  const pending = route(post());
  // The name stays what it was started with, and the stage is its step.
  await until("the stage", async () => (await job("Étape"))?.steps?.at(-1)?.label === "Vérifier");
  gate.open();
  await pending;
});

// ---- Retry --------------------------------------------------------------------------

test("retry keeps the paid replies, reruns the job and adds to its history", async () => {
  let runs = 0;
  let paid = 0;
  const route = withAIQueue("À relancer", async () => {
    const output = await queuedGeneration("test", "series", {}, async () => `reply ${++paid}`);
    if (!runs++) return Response.json({ error: "Pas valable." }, { status: 400 });
    return Response.json({ output });
  });
  assert.equal((await route(post("retry"))).status, 400);
  const before = (await job("À relancer"))!;
  assert.equal(before.status, "failed");
  await changeAIQueue("retry", before.id);
  const retried = (await job("À relancer"))!;
  assert.equal(retried.status, "queued");
  assert.equal(retried.error, undefined, "the old failure goes");
  assert.equal(retried.attempts?.length, 1);
  assert.equal(retried.attempts?.[0].error, "Pas valable.");
  // A browser's retry reattaches to the route.
  const again = await route(post("retry"));
  assert.deepEqual(await again.json(), { output: "reply 1" });
  assert.equal(paid, 1, "nothing is paid for twice");
  assert.equal((await job("À relancer"))!.id, before.id, "the same job");
});

test("a retry that fails differently answers with the new failure, not the old reply", async () => {
  let runs = 0;
  const route = withAIQueue("Deux échecs", async () => {
    if (!runs++) return Response.json({ error: "Première panne." }, { status: 422 });
    throw new Error("Seconde panne.");
  });
  assert.equal((await route(post("twice"))).status, 422);
  await changeAIQueue("retry", (await job("Deux échecs"))!.id);
  const again = await route(post("twice"));
  assert.equal(again.status, 400);
  assert.deepEqual(await again.json(), { error: "Seconde panne." });
});

test("retry of a rejected block keeps the accepted stage and discards the block", async () => {
  const id = await createRequestJob(
    { path: "/api/grammar-lab/studio/lessons/generate", method: "POST", body: "{}", contentType: "application/json" },
    "Studio",
    {},
  );
  for (const [slot, group] of [[0, 0], [1, 1], [2, 1]])
    await saveRequestCheckpoint(id, { id: `c${slot}`, hash: `h${slot}`, slot, output: `call ${slot}`, group });
  await db.generationJob.update({
    where: { id },
    data: { status: "failed", telemetryJson: JSON.stringify({ ...requestTelemetry(await row(id)), error: { code: "x", message: "Série invalide après 2 essais" } }) },
  });
  await changeAIQueue("retry", id);
  assert.deepEqual((await requestCheckpoints(id)).map((saved) => saved.id), ["c0"]);
});

test("retry only applies to a failed or stopped job", async () => {
  const route = withAIQueue("Terminé", async () => Response.json({}));
  await route(post());
  const { id } = (await job("Terminé"))!;
  await changeAIQueue("retry", id);
  assert.equal((await row(id)).status, "completed");
  assert.equal((await job("Terminé"))!.attempts, undefined);
});

test("retrying a lone call makes no new call without a saved reply, and finishes from one", async () => {
  const block = process.env.FRENCHPREP_BLOCK_AI;
  // The check in front of the provider is what's tested, so a stub stands in for it.
  process.env.FRENCHPREP_BLOCK_AI = "0";
  const adapter = GENERATION_PROVIDERS["codex-cli"];
  const original = adapter.complete;
  let paid = 0;
  adapter.complete = async () => {
    paid++;
    throw new Error("A retry must not reach the provider.");
  };
  try {
    const failing = (prompt: string) =>
      queuedGeneration("codex-cli", prompt, { json: true }, async () => {
        throw new Error("Le service IA a échoué.");
      });
    await assert.rejects(failing("lone"));
    const lone = (await listAIQueueJobs())[0];
    assert.equal(lone.status, "failed");
    await changeAIQueue("retry", lone.id);
    assert.equal((await row(lone.id)).recipe, REQUEST_RECIPE, "a worker has to pick it up now");
    await runAIQueue("http://127.0.0.1:1");
    const after = (await listAIQueueJobs())[0];
    assert.equal(after.status, "failed");
    assert.match(after.error!, /ne peut pas être relancée seule/u);
    assert.equal(after.attempts?.length, 1);

    await assert.rejects(failing("saved"));
    const saved = (await listAIQueueJobs())[1];
    const hash = createHash("sha256").update(JSON.stringify(["codex-cli", "saved", { json: true }])).digest("hex");
    await saveRequestCheckpoint(saved.id, { id: "saved-reply", hash, slot: 0, output: "réponse enregistrée", group: null });
    await changeAIQueue("retry", saved.id);
    await runAIQueue("http://127.0.0.1:1");
    assert.equal((await row(saved.id)).status, "completed");
    assert.equal(JSON.parse(requestTelemetry(await row(saved.id)).response!).result, "réponse enregistrée");
    assert.equal(paid, 0, "neither retry reached the provider");
  } finally {
    adapter.complete = original;
    if (block === undefined) delete process.env.FRENCHPREP_BLOCK_AI;
    else process.env.FRENCHPREP_BLOCK_AI = block;
  }
});

test("a job with no route can't be rerun by itself", async () => {
  await assert.rejects(runAIJob("Lot", async () => {
    throw new Error("Panne.");
  }));
  const { id } = (await job("Lot"))!;
  await changeAIQueue("retry", id);
  await runAIQueue("http://127.0.0.1:1");
  assert.match((await job("Lot"))!.error!, /ne peut pas être relancée seule/u);
  await changeAIQueue("retry", id);
  await runAIQueue("http://127.0.0.1:1");
  const { attempts } = (await job("Lot"))!;
  assert.equal(attempts?.length, 2, "each retry adds to the history");
  assert.equal(attempts?.[0].error, "Panne.");
});

// ---- After a restart ----------------------------------------------------------------

test("after a restart, running work fails for an explicit retry, which reaches the route and pays nothing", async () => {
  let paid = 0;
  const handler = withAIQueue("Reprise", async () =>
    Response.json({ result: await queuedGeneration("test", "saved", {}, async () => `paid ${++paid}`) }),
  );
  const id = await createRequestJob(
    { path: "/api/test/resume", method: "POST", body: JSON.stringify({ provider: "test" }), contentType: "application/json" },
    "Reprise",
    {},
  );
  // The server died with this running: a reply saved, no process behind it.
  await db.generationJob.update({ where: { id }, data: { status: "processing" } });
  await saveRequestCheckpoint(id, {
    id: "saved-1",
    hash: createHash("sha256").update(JSON.stringify(["test", "saved", {}])).digest("hex"),
    slot: 0,
    output: "the saved reply",
    group: null,
  });
  await failInterruptedRequestJobs([]);
  assert.equal((await row(id)).status, "failed");

  await changeAIQueue("retry", id);
  const server = createServer(async (incoming, outgoing) => {
    let body = "";
    for await (const chunk of incoming) body += chunk;
    const reply = await handler(
      new Request(`http://127.0.0.1${incoming.url}`, {
        method: incoming.method,
        headers: Object.fromEntries(
          Object.entries(incoming.headers).filter(([name]) => name === "content-type" || name.startsWith("x-frenchprep-")),
        ) as Record<string, string>,
        body,
      }),
    );
    outgoing.writeHead(reply.status, { "content-type": "application/json" });
    outgoing.end(await reply.text());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await runAIQueue(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
  assert.equal((await row(id)).status, "completed");
  assert.equal(paid, 0);
  assert.equal(JSON.parse(requestTelemetry(await row(id)).response!).result, "the saved reply");
});

test("the request worker leaves other workers' old jobs alone", async () => {
  const old = new Date(Date.now() - 48 * 60 * 60_000);
  const { id } = await db.generationJob.create({
    data: { id: "job-engine-old", owner: "engine", recipe: "not-registered-yet", provider: "none", deadlineAt: new Date(Date.now() + 60_000) },
  });
  await db.$executeRaw`UPDATE GenerationJob SET updatedAt = ${old.getTime()} WHERE id = ${id}`;
  await sweepJobs([REQUEST_RECIPE], { unknownRecipes: false });
  assert.equal((await row(id)).status, "queued");
  await sweepJobs([REQUEST_RECIPE]);
  assert.equal((await row(id)).status, "failed", "the sweep it turned off does this");
});

test("wake checks at once, and a job ending checks again", async () => {
  const ran: string[] = [];
  const recipes = new Map([["wake-test", async (context: { jobId: string }) => { ran.push(context.jobId); }]]);
  const worker = createGenerationWorker({ recipes, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  await worker.wake();
  const make = (id: string) =>
    db.generationJob.create({ data: { id, owner: "t", recipe: "wake-test", provider: "none", deadlineAt: new Date(Date.now() + 60_000) } });
  await make("job-wake-1");
  await worker.wake();
  await until("the job to run with no timer", () => ran.length === 1, 3_000);
  await worker.close();
});

// ---- The overall limit --------------------------------------------------------------

for (const limit of [1, 2]) {
  test(`maxConcurrent ${limit} holds route work to ${limit} at once, and the next starts when one ends`, async () => {
    await setQueueConcurrency(limit);
    let running = 0;
    let peak = 0;
    let ended = 0;
    const gates: (() => void)[] = [];
    const routes = Array.from({ length: limit + 2 }, (_, index) =>
      withAIQueue(`Limite ${index}`, async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise<void>((resolve) => gates.push(resolve));
        running--;
        ended++;
        return Response.json({});
      })(post()),
    );
    await until("the limit to fill", () => running === limit);
    await sleep(200);
    assert.equal(running, limit);
    assert.equal(peak, limit, "no more than the limit");
    // The next job starts a moment after one ends, so the count decides, not an empty list.
    await until("every job to get a slot and end", async () => {
      gates.splice(0).forEach((open) => open());
      return ended === routes.length;
    });
    await Promise.all(routes);
    assert.equal(peak, limit);
    assert.equal((await queueSettings()).maxConcurrent, limit);
  });
}

test("a worker that read the limit before it was lowered does not start more than the new limit", async () => {
  // The race of « maxConcurrent 1 holds route work to 1 »: a check was already under way, with the
  // old limit read, when the limit was lowered (a worker's check a job's end had started, in the
  // test). The check goes on to claim the waiting jobs, and used to start as many as the old limit.
  // Forced: the limit is lowered while the check waits for the database's write lock.
  await setQueueConcurrency(3);
  let running = 0;
  let peak = 0;
  const gates: (() => void)[] = [];
  const recipes = new Map([
    [
      "cap-test",
      async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise<void>((resolve) => gates.push(resolve));
        running--;
      },
    ],
  ]);
  const worker = createGenerationWorker({ recipes, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
  // A new worker checks at once. Left running, that check can claim these jobs while the limit is
  // still 3, which is allowed, and this test then read 2 running (forced in PROGRESS, U.4 trace).
  await worker.wake();
  for (const id of ["job-cap-1", "job-cap-2", "job-cap-3"])
    await db.generationJob.create({ data: { id, owner: "cap", recipe: "cap-test", provider: "none", deadlineAt: new Date(Date.now() + 60_000) } });
  // Another process holds the write lock and lowers the limit, as another of the app's clients would.
  // Its own process: a second SQLite library in this one would break Prisma's file locks on Linux
  // (POSIX locks belong to the process), which showed as « disk I/O error » there.
  const holder = await holdWriteLock(
    isolatedTestEnvironment().database,
    `UPDATE PracticeSession SET metaJson = json_set(metaJson, '$.maxConcurrent', 1) WHERE id = 'ai-queue-settings'`,
  );
  try {
    const check = worker.wake();
    // The check has read 3 and now waits for the lock; the lowered limit is committed behind it.
    await sleep(400);
    await holder.commit();
    await check;
    await sleep(200);
    assert.equal(running, 1, "one job runs under a limit of 1");
    assert.equal(peak, 1, "never more than the limit");
  } finally {
    holder.stop();
    gates.splice(0).forEach((open) => open());
    await worker.close();
  }
});

for (const change of [
  { name: "the limit comes down", apply: () => setQueueConcurrency(1), undo: () => setQueueConcurrency(3) },
  { name: "the list is paused", apply: () => changeAIQueue("pause"), undo: () => changeAIQueue("resume") },
]) {
  base(`if ${change.name} between a check's reading and its claim, the job stays queued and starts later`, { timeout: 30_000 }, async (t) => {
    // The check has read the old settings, and only the claim's own look for candidates runs after.
    await setQueueConcurrency(3);
    let running = 0;
    let peak = 0;
    const gates: (() => void)[] = [];
    const recipes = new Map([
      [
        "cap-test",
        async () => {
          running++;
          peak = Math.max(peak, running);
          await new Promise<void>((resolve) => gates.push(resolve));
          running--;
        },
      ],
    ]);
    const worker = createGenerationWorker({ recipes, pollMs: 2 ** 31 - 1, wakeWhenFree: true, sweepUnknownRecipes: false });
    t.after(async () => {
      gates.splice(0).forEach((open) => open());
      await worker.close();
    });
    await worker.wake();
    const seed = (id: string) =>
      db.generationJob.create({ data: { id, owner: "cap", recipe: "cap-test", provider: "none", deadlineAt: new Date(Date.now() + 60_000) } });
    await seed("job-cap-1");
    await worker.wake();
    await until("the first job", () => running === 1);
    await seed("job-cap-2");
    const jobs = db.generationJob as unknown as { findMany: (args: { where?: { id?: { notIn?: unknown } } }) => Promise<unknown> };
    const original = jobs.findMany;
    let lowered = false;
    jobs.findMany = async (args) => {
      if (!lowered && args?.where?.id?.notIn) {
        lowered = true;
        await change.apply();
      }
      return original.call(jobs, args);
    };
    try {
      await worker.wake();
      assert.equal(lowered, true, "the claim was reached");
      await sleep(150);
      assert.equal(peak, 1, "never one more");
      const held = await row("job-cap-2");
      assert.deepEqual([held.status, held.leaseToken, held.leaseUntil], ["queued", null, null], "the claim left nothing behind");
    } finally {
      jobs.findMany = original;
    }
    await change.undo();
    if (change.name === "the limit comes down") await setQueueConcurrency(1);
    gates.splice(0).forEach((open) => open());
    await until("the waiting job to start", () => gates.length === 1 && running === 1);
    assert.equal((await row("job-cap-2")).status, "processing");
    assert.equal(peak, 1);
  });
}

test("a pause and a new limit made together both stay", async () => {
  // Each used to read the settings row and write it back whole, so one overwrote the other and the
  // limit went back to the old one (83 of 100 tries before the change).
  let lost = 0;
  for (let attempt = 0; attempt < 40; attempt++) {
    await setQueueConcurrency(3);
    await changeAIQueue("resume");
    await Promise.all([setQueueConcurrency(1), changeAIQueue("pause"), setQueueAutoClose(true)]);
    const settings = await queueSettings();
    if (settings.maxConcurrent !== 1 || !settings.paused || !settings.autoClose) lost++;
    await setQueueAutoClose(false);
  }
  assert.equal(lost, 0, "no change was lost");
});

// ---- Clear --------------------------------------------------------------------------

test("clearing hides a job and keeps what it was for the report", async () => {
  const route = withAIQueue("À effacer", async () => Response.json({ error: "Non." }, { status: 400 }));
  await route(post());
  const { id } = (await job("À effacer"))!;
  await changeAIQueue("delete", id);
  const cleared = await row(id);
  assert.equal(cleared.status, "deleted");
  assert.equal(requestTelemetry(cleared).clearedFrom, "failed");
  assert.ok(requestTelemetry(cleared).clearedAt);
  assert.equal(await job("À effacer"), undefined);
});

test("clearing a job whose code ignores its stop still frees the slot", async () => {
  await setQueueConcurrency(1);
  let began = false;
  const stuck = withAIQueue("Bloqué", async () => {
    began = true;
    await new Promise(() => {});
    return Response.json({});
  })(post());
  await until("the job", () => began);
  const next = withAIQueue("Après", async () => Response.json({ next: true }))(post());
  await until("the next to wait", async () => (await statusOf("Après")) === "queued");
  await changeAIQueue("delete", (await job("Bloqué"))!.id);
  assert.equal((await stuck).status, 409);
  await until("the next to run", async () => (await statusOf("Après")) === "completed", 5_000);
  assert.equal((await next).status, 200);
});

test("clearing a running job stops it", async () => {
  let aborted = false;
  let began = false;
  const pending = withAIQueue("Effacé en route", async () => {
    await queuedGeneration("test", "c", {}, (signal) =>
      new Promise<string>((_, reject) => {
        began = true;
        signal!.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      }),
    );
    return Response.json({});
  })(post());
  await until("the call", () => began);
  await changeAIQueue("delete", (await job("Effacé en route"))!.id);
  assert.equal((await pending).status, 409);
  await until("the abort", () => aborted);
});

// ---- A word's requests --------------------------------------------------------------

test("a word's request carries its owner, follows the word, and shows as the word", async () => {
  const word = await db.practiceSession.create({
    data: { id: "word-add-owner", kind: "word_add_queue", status: "processing", questionsJson: JSON.stringify({ query: "maison" }) },
  });
  const gate = held();
  let began = false;
  const pending = withWordQueueOwner(word.id, () =>
    withAIQueue("Fiche", async () => {
      began = true;
      await gate.opened;
      await queuedGeneration("test", "after", {}, async () => "x");
      return Response.json({ word: { id: "w", french: "maison" } });
    })(post()),
  );
  await until("the request", () => began);
  const child = (await job("Fiche"))!;
  assert.equal(child.owner, word.id);
  await changeOwnerAIJobs(word.id, "pause");
  assert.equal((await row(child.id)).status, "pausing");
  await changeOwnerAIJobs(word.id, "resume");
  assert.equal((await row(child.id)).status, "processing");
  gate.open();
  assert.equal((await pending).status, 200);
  await db.practiceSession.delete({ where: { id: word.id } });
});

test("a word already stopped stops its new request at once", async () => {
  const word = await db.practiceSession.create({
    data: { id: "word-add-stopped", kind: "word_add_queue", status: "stopped", questionsJson: JSON.stringify({ query: "x" }) },
  });
  let ran = false;
  const reply = await withWordQueueOwner(word.id, () =>
    withAIQueue("Fiche arrêtée", async () => {
      ran = true;
      return Response.json({});
    })(post()),
  );
  assert.equal(reply.status, 409);
  assert.equal(ran, false);
  await db.practiceSession.delete({ where: { id: word.id } });
});

test("a word already paused holds its new request until it is resumed", async () => {
  const word = await db.practiceSession.create({
    data: { id: "word-add-paused", kind: "word_add_queue", status: "paused", questionsJson: JSON.stringify({ query: "x" }) },
  });
  let ran = false;
  const route = withWordQueueOwner(word.id, () =>
    withAIQueue("Fiche en pause", async () => {
      ran = true;
      return Response.json({});
    })(post()),
  );
  await until("the job", () => job("Fiche en pause"));
  await sleep(300);
  assert.equal(ran, false);
  assert.equal(await statusOf("Fiche en pause"), "paused");
  await changeAIQueue("stop", (await job("Fiche en pause"))!.id);
  await route;
  await db.practiceSession.delete({ where: { id: word.id } });
});

/** Wakes the worker the moment the job's row exists, as the bar's poll or another job ending can. */
function wakeWorkerOnCreate(origin: string) {
  const client = db as unknown as Record<string, unknown>;
  const delegate = db.generationJob;
  client.generationJob = new Proxy(delegate, {
    get(target, key, receiver) {
      if (key !== "create") return Reflect.get(target, key, receiver);
      return async (args: never) => {
        const created = await target.create(args);
        client.generationJob = delegate;
        await runAIQueue(origin);
        return created;
      };
    },
  });
  return () => void (client.generationJob = delegate);
}

test("a worker woken as a request's job appears runs its handler, and never reaches for the route over HTTP", async () => {
  let ran = false;
  const restore = wakeWorkerOnCreate("http://127.0.0.1:1");
  try {
    const reply = await within(
      "the request",
      withAIQueue("Réveil immédiat", async () => {
        ran = true;
        return Response.json({ fine: true });
      })(post()),
    );
    assert.deepEqual(await reply.json(), { fine: true });
    assert.equal(ran, true);
    assert.equal(await statusOf("Réveil immédiat"), "completed");
  } finally {
    restore();
  }
});

test("a worker woken as a paused word's job appears can't claim it: it is paused from its first moment", async () => {
  const word = await db.practiceSession.create({
    data: { id: "word-add-paused-race", kind: "word_add_queue", status: "paused", questionsJson: JSON.stringify({ query: "x" }) },
  });
  let ran = false;
  const restore = wakeWorkerOnCreate("http://127.0.0.1:1");
  try {
    const route = withWordQueueOwner(word.id, () =>
      withAIQueue("Fiche réveillée", async () => {
        ran = true;
        return Response.json({});
      })(post()),
    );
    await until("the job", () => job("Fiche réveillée"));
    await sleep(200);
    assert.equal(ran, false);
    assert.equal(await statusOf("Fiche réveillée"), "paused");
    await changeAIQueue("stop", (await job("Fiche réveillée"))!.id);
    assert.equal((await within("the stopped request's answer", route)).status, 409);
  } finally {
    restore();
    await db.practiceSession.delete({ where: { id: word.id } });
  }
});

test("a worker woken as a stopped word's job appears can't run it either", async () => {
  const word = await db.practiceSession.create({
    data: { id: "word-add-stopped-race", kind: "word_add_queue", status: "stopped", questionsJson: JSON.stringify({ query: "x" }) },
  });
  let ran = false;
  const restore = wakeWorkerOnCreate("http://127.0.0.1:1");
  try {
    const reply = await within(
      "the request",
      withWordQueueOwner(word.id, () =>
        withAIQueue("Fiche arrêtée d’emblée", async () => {
          ran = true;
          return Response.json({});
        })(post()),
      ),
    );
    assert.equal(reply.status, 409);
    assert.equal(ran, false);
    assert.equal(await statusOf("Fiche arrêtée d’emblée"), "stopped");
  } finally {
    restore();
    await db.practiceSession.delete({ where: { id: word.id } });
  }
});

test("the word queue's internal address doesn't replace where a retried job reaches its route", async () => {
  await runAIQueue("http://127.0.0.1:43210");
  await withAIQueue("Adresse interne", async () => Response.json({}))(
    new Request("http://localhost/api/vocabulary/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "test", query: "maison" }),
    }),
  );
  assert.equal((globalThis as unknown as { frenchprepAIQueue: { origin?: string } }).frenchprepAIQueue.origin, "http://127.0.0.1:43210");
});

// ---- What the way in keeps ---------------------------------------------------------------

test("Stop all is counted for background loops, and stopping one job isn't", async () => {
  const before = aiQueueStopAllCount();
  await changeAIQueue("stop", (await createRequestJob({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }, "Seul", {})));
  assert.equal(aiQueueStopAllCount(), before);
  await changeAIQueue("stop");
  assert.equal(aiQueueStopAllCount(), before + 1);
});

test("two identical requests at the same moment make one job", async () => {
  const seed = { path: "/api/x", method: "POST", body: '{"same":true}', contentType: "application/json" };
  const [first, second] = await Promise.all([enqueueAIRequest(seed, "Même"), enqueueAIRequest(seed, "Même")]);
  assert.equal(first, second);
  assert.equal(await db.generationJob.count(), 1);
});

test("a request past the size limit is refused and makes no job", async () => {
  let ran = false;
  const reply = await withAIQueue("Trop long", async () => {
    ran = true;
    return Response.json({});
  })(post(undefined, { text: "x".repeat(2_000_001) }));
  assert.equal(reply.status, 413);
  assert.equal(ran, false);
  assert.equal(await db.generationJob.count(), 0);
});

test("a route called from inside a job runs in that job, not in a new one", async () => {
  const inner = withAIQueue("Intérieur", async () => Response.json({ inner: true }));
  const outer = withAIQueue("Extérieur", async () => inner(post()));
  assert.deepEqual(await (await outer(post())).json(), { inner: true });
  assert.deepEqual((await listAIQueueJobs()).map((item) => item.label), ["Extérieur"]);
});

test("a finished context explanation opens in place, and other results keep their link", async () => {
  const help = { construction: "ajouter", role: "Verbe.", meaning: "to add", explanation: "Elle ajoute." };
  const body = JSON.stringify({ word: "ajoute", sentence: "Elle ajoute une idée." });
  const finished = async (path: string, label: string) => {
    const id = await createRequestJob({ path, method: "POST", body, contentType: "application/json" }, label, {});
    await patchRequestJob(id, { href: "/vocabulary", response: JSON.stringify({ help }) });
    await db.generationJob.update({ where: { id }, data: { status: "completed" } });
  };
  await finished("/api/vocabulary/context", "Dans cette phrase");
  await finished("/api/vocabulary/search", "Fiche");
  const context = (await job("Dans cette phrase"))!;
  assert.equal(context.href, undefined);
  assert.deepEqual(context.contextResult, { word: "ajoute", sentence: "Elle ajoute une idée.", help });
  assert.equal((await job("Fiche"))!.href, "/vocabulary");
});

test("a setting changed keeps the other settings", async () => {
  await setQueueAutoClose(true);
  await setQueueConcurrency(2);
  await changeAIQueue("pause");
  const settings = await queueSettings();
  assert.deepEqual([settings.autoClose, settings.maxConcurrent, settings.paused], [true, 2, true]);
  await setQueueAutoClose(false);
});

test("a stop reaches code that waits on something else, through the job's stop signal", async () => {
  let signal: AbortSignal | undefined;
  const pending = withAIQueue("Attente", async () => {
    signal = aiQueueStopSignal();
    await new Promise<void>((resolve) => signal!.addEventListener("abort", () => resolve(), { once: true }));
    return Response.json({});
  })(post());
  await until("the route", () => signal);
  assert.equal(signal!.aborted, false);
  await changeAIQueue("stop", (await job("Attente"))!.id);
  await pending;
  assert.equal(signal!.aborted, true);
  assert.equal(aiQueueStopSignal(), undefined, "and outside a job there is none");
});

test("a pause during a call holds the route's own code after the call", async () => {
  let open!: () => void;
  const answer = new Promise<void>((resolve) => (open = resolve));
  let began = false;
  let after = false;
  const pending = withAIQueue("Suite en pause", async () => {
    await queuedGeneration("test", "held after", {}, async () => {
      began = true;
      await answer;
      return "ok";
    });
    after = true;
    return Response.json({});
  })(post());
  await until("the call", () => began);
  const { id } = (await job("Suite en pause"))!;
  await changeAIQueue("pause", id);
  open();
  await until("the pause to settle", async () => (await statusOf("Suite en pause")) === "paused");
  await sleep(300);
  assert.equal(after, false, "the code after the call waits");
  await changeAIQueue("resume", id);
  assert.equal((await pending).status, 200);
  assert.equal(after, true);
});

test("the calls of a validated block are saved as one block, and others as none", async () => {
  const pending = withAIQueue("Blocs", async () => {
    await queuedGeneration("test", "plan", {}, async () => "plan");
    await checkpointGroup(async () => {
      await queuedGeneration("test", "draft", {}, async () => "draft");
      await checkpointGroup(() => queuedGeneration("test", "repair", {}, async () => "repair"));
    });
    await queuedGeneration("test", "after", {}, async () => "after");
    return Response.json({});
  })(post());
  assert.equal((await pending).status, 200);
  const { id } = (await db.generationJob.findFirstOrThrow({ where: { recipe: REQUEST_RECIPE } }));
  assert.deepEqual(
    (await requestCheckpoints(id)).sort((a, b) => a.slot - b.slot).map((saved) => [saved.output, saved.group]),
    [["plan", null], ["draft", 1], ["repair", 1], ["after", null]],
  );
});

// ---- Old rows -----------------------------------------------------------------------

const oldRow = (status: string, label: string, meta: object = {}, seed: object = {}) =>
  db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status,
      createdAt: new Date(Date.now() - 60_000),
      questionsJson: JSON.stringify({ path: "/api/grammar/generate", method: "POST", body: "{}", contentType: "application/json", ...seed }),
      metaJson: JSON.stringify({ label, ...meta }),
    },
  });
const stored = (id: string) => db.practiceSession.findUniqueOrThrow({ where: { id } });

test("old rows stay readable beside new jobs, in time order, and can be cleared", async () => {
  const old = await oldRow("failed", "Ancienne ligne", { error: "Panne ancienne.", attempts: [{ at: "2026-01-01", status: "failed" }] });
  await withAIQueue("Nouveau travail", async () => Response.json({}))(post());
  const list = await listAIQueueJobs();
  assert.deepEqual(list.map((item) => item.label), ["Ancienne ligne", "Nouveau travail"]);
  assert.equal(list[0].error, "Panne ancienne.");
  assert.equal(list[0].archived, true);
  assert.equal(list[1].archived, undefined, "a new job can still run");
  await changeAIQueue("delete", old.id);
  const cleared = await stored(old.id);
  assert.equal(cleared.status, "deleted");
  const meta = JSON.parse(cleared.metaJson!);
  assert.equal(meta.clearedFrom, "failed");
  assert.ok(meta.clearedAt);
  assert.equal(meta.attempts.length, 1, "clearing keeps the history");
  assert.equal(await job("Ancienne ligne"), undefined);
});

test("old rows can't be run or changed: retry, stop, pause and resume leave them as they are", async () => {
  const rows = await Promise.all([oldRow("failed", "A"), oldRow("stopped", "B"), oldRow("queued", "C"), oldRow("paused", "D")]);
  const before = await Promise.all(rows.map((item) => stored(item.id)));
  for (const action of ["retry", "stop", "pause", "resume"] as const) {
    for (const item of rows) await changeAIQueue(action, item.id);
    await changeAIQueue(action);
  }
  await changeAIQueue("resume");
  await runAIQueue("http://127.0.0.1:1");
  assert.deepEqual(await Promise.all(rows.map((item) => stored(item.id))), before);
});

test("an old row caught mid-way reads as failed, without being rewritten, and clearing all hides it", async () => {
  for (const status of ["queued", "processing", "pausing", "paused"]) await oldRow(status, `Ligne ${status}`);
  const failedAlready = await oldRow("processing", "Avec erreur", { error: "Sa propre erreur." });
  const list = await listAIQueueJobs();
  assert.equal(list.length, 5);
  for (const item of list) {
    assert.equal(item.status, "failed", item.label);
    assert.ok(item.error, item.label);
  }
  assert.equal(list.find((item) => item.id === failedAlready.id)?.error, "Sa propre erreur.");
  assert.equal((await stored(failedAlready.id)).status, "processing", "the row itself is as it was");
  await changeAIQueue("delete");
  assert.equal((await listAIQueueJobs()).length, 0);
  const meta = JSON.parse((await stored(failedAlready.id)).metaJson!);
  assert.equal(meta.clearedFrom, "processing");
});

test("old rows keep their finished reading: a saved context result, and the plain name of an unnamed row", async () => {
  const help = { construction: "ajouter", role: "Verbe.", meaning: "to add", explanation: "Elle ajoute." };
  const context = await oldRow(
    "completed",
    "Dans cette phrase",
    { href: "/vocabulary", response: JSON.stringify({ help }) },
    { path: "/api/vocabulary/context", body: JSON.stringify({ word: "ajoute", sentence: "Elle ajoute une idée." }) },
  );
  const unnamed = await oldRow("completed", "Génération IA");
  const list = await listAIQueueJobs();
  const read = list.find((item) => item.id === context.id)!;
  assert.equal(read.href, undefined);
  assert.deepEqual(read.contextResult, { word: "ajoute", sentence: "Elle ajoute une idée.", help });
  assert.equal(JSON.stringify(read).includes("response"), false, "the list has no reply text");
  assert.equal(list.find((item) => item.id === unnamed.id)?.label, AI_FEATURES["unnamed-saved-call"]);
});

test("a word still waiting on an old row ends with it, instead of waiting for good", async () => {
  const word = await db.practiceSession.create({
    data: { kind: "word_add_queue", status: "processing", questionsJson: JSON.stringify({ query: "maison" }), metaJson: "{}" },
  });
  await oldRow("queued", "Fiche", {}, { owner: word.id });
  const ended = await endedOwnedAIRequests([word.id]);
  assert.equal(ended.find((item) => item.owner === word.id)?.status, "failed");
  const words = await listWordAddJobs();
  assert.equal(words.find((item) => item.id === word.id)?.status, "failed");
  await db.practiceSession.delete({ where: { id: word.id } });
});

test("an old row's word retry starts the word and leaves the old row alone", async () => {
  const word = await db.practiceSession.create({
    data: { kind: "word_add_queue", status: "failed", questionsJson: JSON.stringify({ query: "maison" }), metaJson: "{}" },
  });
  const child = await oldRow("failed", "Fiche", {}, { owner: word.id });
  await changeOwnerAIJobs(word.id, "retry");
  assert.equal((await stored(child.id)).status, "failed");
  await db.practiceSession.delete({ where: { id: word.id } });
});

test("the list hands on that an old row can only be read", () => {
  const items = jobListItems(snapshot({ jobs: [ai({ id: "old", status: "failed", archived: true }), ai({ id: "new", status: "failed" })] }));
  assert.equal(items.find((item) => item.id === "old")?.archived, true);
  assert.equal(items.find((item) => item.id === "new")?.archived, undefined);
});

test("the usage report counts new jobs and their saved replies, with no text", async () => {
  const route = withAIQueue("Pour le rapport", async () =>
    Response.json({ result: await queuedGeneration("test", "PROMPT-SECRET", {}, async () => '{"a":"REPLY-SECRET"}') }),
  );
  await route(post());
  const file = process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", "");
  const source = readQueueDatabase(file);
  assert.equal(source.rows.length, 1);
  assert.equal(source.rows[0].outcome, "ok");
  assert.equal(source.savedReplies, 1);
  assert.equal(source.rows[0].savedCalls, 1);
  assert.doesNotMatch(JSON.stringify(source), /SECRET/u);
});

// ---- One list -----------------------------------------------------------------------

const ai = (over: Partial<AIQueueJob>): AIQueueJob => ({ id: "a", label: "L", status: "processing", createdAt: "2026-11-06T10:00:00Z", ...over });
const snapshot = (over: Partial<JobSnapshot>): JobSnapshot => ({ jobs: [], words: [], settings: { paused: false, autoClose: false }, ...over });

test("the one list has every kind of job, each with the control path it needs", () => {
  const items = jobListItems(
    snapshot({
      jobs: [ai({ id: "request", label: "Leçon", href: "/grammar" })],
      words: [{ id: "word", word: "maison", status: "queued", createdAt: "2026-11-06T09:00:00Z" }],
      staged: [{
        id: "stage",
        recipe: "r",
        title: "Activité",
        status: "processing",
        stages: [
          { key: "a", label: "Texte", status: "done" },
          { key: "b", label: "Questions", status: "running" },
        ],
        partial: {},
        result: null,
        error: null,
        updatedAt: "2026-11-06T10:01:00Z",
      }],
    }),
  );
  assert.deepEqual(items.map((item) => [item.id, item.target]), [["word", "word"], ["request", "ai"], ["stage", "generation"]]);
  assert.equal(items[2].progress, "Questions · 1 sur 2");
  assert.equal(items[1].href, "/grammar");
});

test("a word's request isn't its own row, and lends the word its state and error", () => {
  const items = jobListItems(
    snapshot({
      jobs: [
        ai({ id: "child", owner: "word", status: "paused", error: "Panne." }),
        ai({ id: "orphan", owner: "removed-word" }),
      ],
      words: [{ id: "word", word: "maison", status: "processing", createdAt: "2026-11-06T09:00:00Z" }],
    }),
  );
  assert.deepEqual(items.map((item) => item.id), ["word"]);
  assert.equal(items[0].status, "paused");
  assert.equal(items[0].error, "Panne.");
});

test("an older reply with no staged jobs still gives a list", () => {
  assert.deepEqual(jobListItems(snapshot({})), []);
});

test("a restart fails the request it killed with a reason, and lets its activity go at once (14.2c)", async () => {
  // As the real crash left them: an activity being prepared through the queue, its attempt held for
  // 15 minutes, the job "processing" with no process behind it.
  const schedule = await db.studySchedule.create({
    data: {
      title: "Crash", track: "on_demand", currentLevel: "B1", targetLevel: "B1", planMode: "pace", hoursPerDay: 1,
      startDate: "2026-11-11", endDate: "2026-11-11", active: false, profileJson: "{}", summaryJson: "{}",
    },
  });
  const requestId = `crash-${Date.now()}`;
  const attempt = await db.scheduledActivityAttempt.create({
    data: {
      requestId, scheduleId: schedule.id, activityId: "a1", activityJson: "{}", provider: "codex-cli",
      status: "generating", leaseToken: "dead-run", leaseUntil: new Date(Date.now() + 15 * 60_000),
    },
  });
  const body = JSON.stringify({ action: "generate", scheduleId: schedule.id, activityId: "a1", requestId, provider: "codex-cli" });
  const id = await createRequestJob(
    { path: "/api/scheduled-activities", method: "POST", body, contentType: "application/json" },
    "Activité de pratique",
    {},
  );
  await db.generationJob.update({ where: { id }, data: { status: "processing", leaseToken: "dead", leaseUntil: new Date(Date.now() - 1) } });
  await db.generationPart.upsert({
    where: { jobId_key: { jobId: id, key: REQUEST_PART } },
    create: { jobId: id, key: REQUEST_PART, inputHash: "h", status: "running", attempts: 1 },
    update: { status: "running" },
  });

  await failInterruptedRequestJobs([]);

  const job = await row(id);
  assert.equal(job.status, "failed");
  assert.deepEqual(requestTelemetry(job).error, INTERRUPTED_REQUEST_ERROR);
  assert.equal((await db.generationPart.findUniqueOrThrow({ where: { jobId_key: { jobId: id, key: REQUEST_PART } } })).status, "failed");
  const released = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
  // Read as abandoned now (« Réessayer »), not after the lease: nothing it saved is changed.
  assert.equal(released.leaseUntil, null);
  assert.equal(released.status, "generating");
  const { isAbandonedAttempt } = await import("../src/lib/server/scheduled-activities");
  assert.equal(isAbandonedAttempt(released), true);
  // The queue row says why.
  assert.equal((await job2(id))?.error, INTERRUPTED_REQUEST_ERROR.message);
});
