import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { tmpdir } from "node:os";

test("universal queue persists, pauses cooperatively, reuses checkpoints and stops individual or all operations", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-ai-queue-"));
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
  // Reproduce a hot reload retaining the queue object from before maps were added.
  const { AsyncLocalStorage } = await import("node:async_hooks");
  Object.assign(globalThis, {
    frenchprepAIQueue: {
      token: "old-runtime",
      scopes: new AsyncLocalStorage(),
      owners: new AsyncLocalStorage(),
      running: new Map(),
      controllers: new Map(),
      transport: false,
      initialized: false,
    },
  });
  const q = await import("../src/lib/ai/request-queue");
  const wait = (ms = 30) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));
  async function until(check: () => Promise<boolean>) {
    for (let i = 0; i < 200; i++) {
      if (await check()) return;
      await wait();
    }
    throw new Error("Queue condition timed out");
  }
  const request = (name: string) =>
    new Request(`http://127.0.0.1:3000/api/test/${name}`, {
      method: "POST",
      body: JSON.stringify({ provider: "test" }),
      headers: { "content-type": "application/json" },
    });
  try {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let began = false;
    let calls = 0;
    const handler = q.withAIQueue("Leçon", async () => {
      const result = await q.queuedGeneration(
        "test",
        "lesson",
        {},
        async () => {
          calls++;
          began = true;
          await gate;
          return "saved lesson";
        },
      );
      return Response.json({ result });
    });
    const first = handler(request("lesson"));
    await until(async () => began);
    const id = (await q.listAIQueueJobs())[0].id;
    await q.changeAIQueue("pause", id);
    release();
    await until(
      async () =>
        (await q.listAIQueueJobs()).find((j) => j.id === id)?.status ===
        "paused",
    );
    let secondRan = false;
    const other = q.withAIQueue("Quiz", async () =>
      Response.json({
        result: await q.queuedGeneration("test", "quiz", {}, async () => {
          secondRan = true;
          return "quiz";
        }),
      }),
    );
    const second = other(request("quiz"));
    await until(async () => secondRan);
    assert.equal((await second).status, 200);
    assert.equal(
      (await q.listAIQueueJobs()).find((j) => j.id === id)?.status,
      "paused",
    );
    await q.changeAIQueue("resume", id);
    assert.equal((await first).status, 200);
    assert.equal(calls, 1, "resume must not regenerate the provider response");
    await q.setQueueAutoClose(true);
    await db.$disconnect();
    assert.equal((await q.queueSettings()).autoClose, true);
    assert.ok(
      (await q.listAIQueueJobs()).some(
        (j) => j.id === id && j.status === "completed",
      ),
    );

    let attempts = 0;
    let providerCalls = 0;
    const repair = q.withAIQueue("Série", async () => {
      const output = await q.queuedGeneration(
        "test",
        "series",
        {},
        async () => {
          providerCalls++;
          return "words";
        },
      );
      if (!attempts++)
        return Response.json({ error: "validation" }, { status: 400 });
      return Response.json({ result: output });
    });
    assert.equal((await repair(request("series"))).status, 400);
    const failed = (await q.listAIQueueJobs()).find(
      (j) => j.label === "Série",
    )!;
    await q.changeAIQueue("retry", failed.id);
    // Reattach the route, as a browser retry does; the persisted checkpoints survive connection loss.
    assert.equal((await repair(request("series"))).status, 200);
    assert.equal(providerCalls, 1);

    const recoveredRoute = q.withAIQueue("Reprise", async () =>
      Response.json({
        result: await q.queuedGeneration(
          "test",
          "persisted",
          {},
          async () => "recovered",
        ),
      }),
    );
    const recoveredId = await q.enqueueAIRequest(
      {
        path: "/api/test/recovered",
        method: "POST",
        body: JSON.stringify({ provider: "test" }),
        contentType: "application/json",
      },
      "Reprise",
    );
    await db.$disconnect();
    // A real server, because the queue calls its own routes over HTTP, not `fetch`.
    const routeServer = createServer(async (incoming, outgoing) => {
      let body = "";
      for await (const chunk of incoming) body += chunk;
      const reply = await recoveredRoute(
        new Request(`http://127.0.0.1${incoming.url}`, {
          method: incoming.method,
          headers: Object.fromEntries(
            Object.entries(incoming.headers).filter(
              ([name]) => name === "content-type" || name.startsWith("x-frenchprep-"),
            ),
          ) as Record<string, string>,
          body,
        }),
      );
      outgoing.writeHead(reply.status, { "content-type": "application/json" });
      outgoing.end(await reply.text());
    });
    await new Promise<void>((resolve) => routeServer.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = routeServer.address() as AddressInfo;
      await q.runAIQueue(`http://127.0.0.1:${port}`);
    } finally {
      routeServer.closeAllConnections();
      routeServer.close();
    }
    assert.equal(
      (await q.listAIQueueJobs()).find((job) => job.id === recoveredId)?.status,
      "completed",
      "persisted requests must run without their original browser connection",
    );

    let aborted = false;
    let stopBegan = false;
    const stoppable = q.withAIQueue("Tuteur", async () => {
      await q.queuedGeneration(
        "test",
        "stop",
        {},
        (signal) =>
          new Promise<string>((resolve, reject) => {
            stopBegan = true;
            signal!.addEventListener(
              "abort",
              () => {
                aborted = true;
                reject(q.abortError());
              },
              { once: true },
            );
          }),
      );
      throw new Error("Must not continue after stop");
    });
    const stopped = stoppable(request("stop"));
    await until(async () => stopBegan);
    const stopping = (await q.listAIQueueJobs()).find(
      (j) => j.label === "Tuteur",
    )!;
    await q.changeAIQueue("stop", stopping.id);
    assert.equal((await stopped).status, 409);
    await until(async () => aborted);
    await q.changeAIQueue("pause");
    const queued = other(request("paused-quiz"));
    await until(async () =>
      (await q.listAIQueueJobs()).some((j) => j.status === "queued"),
    );
    await q.changeAIQueue("stop");
    assert.equal((await queued).status, 409);
    await q.changeAIQueue("delete");
    assert.equal((await q.listAIQueueJobs()).length, 0);
    await q.changeAIQueue("resume");

    const words = await import("../src/lib/server/word-add-queue");
    const firstWord = await words.enqueueWordAdd({
      query: "premier",
      contextSentence: "Le premier mot.",
      provider: "test",
    });
    const secondWord = await words.enqueueWordAdd({
      query: "second",
      contextSentence: "Le second mot.",
      provider: "test",
    });
    let releaseWord!: () => void;
    const wordGate = new Promise<void>((resolve) => {
      releaseWord = resolve;
    });
    let wordStarted = false;
    const wordCalls: string[] = [];
    const prepareWord = q.withAIQueue("Fiche", async (request) => {
      const { query } = await request.json();
      await q.queuedGeneration("test", query, {}, async () => {
        wordCalls.push(query);
        if (query === "premier") {
          wordStarted = true;
          await wordGate;
        }
        return query;
      });
      return Response.json({ word: { id: `saved-${query}`, french: query } });
    });
    const wordWorker = words.runWordAddQueue((input) =>
      prepareWord(
        new Request(`http://127.0.0.1:3000/api/test/word/${input.query}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        }),
      ),
    );
    await until(async () => wordStarted);
    await words.changeWordAddJob(firstWord.id, "pause");
    releaseWord();
    await until(
      async () =>
        (await words.listWordAddJobs()).find((job) => job.id === secondWord.id)
          ?.status === "completed",
    );
    assert.equal(
      (await words.listWordAddJobs()).find((job) => job.id === firstWord.id)
        ?.status,
      "paused",
      "pausing one card must let the next card continue",
    );
    await words.changeWordAddJob(firstWord.id, "resume");
    await until(
      async () =>
        (await words.listWordAddJobs()).find((job) => job.id === firstWord.id)
          ?.status === "completed",
    );
    await wordWorker;
    assert.deepEqual(wordCalls.sort(), ["premier", "second"]);
    const help = {
      construction: "ajouter une idée",
      role: "Verbe au présent.",
      meaning: "to add an idea",
      explanation: "Elle apporte une idée supplémentaire.",
    };
    const contextJob = await db.practiceSession.create({
      data: {
        kind: "ai_request_queue",
        status: "completed",
        questionsJson: JSON.stringify({
          path: "/api/vocabulary/context",
          body: JSON.stringify({
            word: "ajoute",
            sentence: "Elle ajoute une idée.",
          }),
        }),
        metaJson: JSON.stringify({
          label: "Dans cette phrase",
          href: "/vocabulary",
          response: JSON.stringify({ help, cached: true }),
        }),
      },
    });
    const savedContext = (await q.listAIQueueJobs()).find(
      (job) => job.id === contextJob.id,
    )!;
    assert.equal(
      savedContext.href,
      undefined,
      "legacy sentence results must not navigate to vocabulary",
    );
    assert.deepEqual(savedContext.contextResult, {
      word: "ajoute",
      sentence: "Elle ajoute une idée.",
      help,
    });
    const rejected = await db.practiceSession.create({data:{kind:"ai_request_queue",status:"failed",questionsJson:JSON.stringify({path:"/api/scheduled-activities",body:JSON.stringify({action:"generate"})}),metaJson:JSON.stringify({label:"Rejected activity",error:"Série invalide après trois essais",response:"old failure",responseStatus:400})}});
    await db.practiceSession.create({data:{kind:"ai_queue_checkpoint",reference:rejected.id,questionsJson:"{}",metaJson:JSON.stringify({output:"invalid draft"})}});
    await q.changeAIQueue("retry",rejected.id);
    assert.equal(await db.practiceSession.count({where:{kind:"ai_queue_checkpoint",reference:rejected.id}}),0,"Explicit retry must not replay rejected activity drafts");
    const retried=(await q.listAIQueueJobs()).find(job=>job.id===rejected.id)!;
    assert.equal(retried.status,"queued");
    assert.equal(retried.error,undefined,"The previous failure must disappear while retrying");
    // A rejected Studio lesson resumes after its accepted plan: only the
    // failed authoring block (slots from its group start) is discarded.
    const lesson = await db.practiceSession.create({data:{kind:"ai_request_queue",status:"failed",questionsJson:JSON.stringify({path:"/api/grammar-lab/studio/lessons/generate",body:"{}"}),metaJson:JSON.stringify({label:"Studio",error:"Série invalide après 2 essais"})}});
    for (const [slot, group] of [[0, 0], [1, 1], [2, 1]])
      await db.practiceSession.create({data:{id:`${lesson.id}-call-${slot}-h${slot}`,kind:"ai_queue_checkpoint",reference:lesson.id,questionsJson:"{}",metaJson:JSON.stringify({output:`call ${slot}`,group})}});
    await q.changeAIQueue("retry",lesson.id);
    assert.deepEqual(
      (await db.practiceSession.findMany({where:{kind:"ai_queue_checkpoint",reference:lesson.id}})).map(row=>row.id),
      [`${lesson.id}-call-0-h0`],
      "Retry keeps the accepted plan and discards the rejected block",
    );
    // Failures saved with the old activity wording still get a fresh draft.
    const oldWording = await db.practiceSession.create({data:{kind:"ai_request_queue",status:"failed",questionsJson:JSON.stringify({path:"/api/scheduled-activities",body:JSON.stringify({action:"generate"})}),metaJson:JSON.stringify({label:"Old activity",error:"L’activité n’a pas pu être validée après 6 tentatives de rédaction et de correction."})}});
    await db.practiceSession.create({data:{kind:"ai_queue_checkpoint",reference:oldWording.id,questionsJson:"{}",metaJson:JSON.stringify({output:"invalid draft"})}});
    await q.changeAIQueue("retry",oldWording.id);
    assert.equal(await db.practiceSession.count({where:{kind:"ai_queue_checkpoint",reference:oldWording.id}}),0,"Old wording must also discard the rejected draft");
    await q.changeAIQueue("delete",oldWording.id);
    // A replay that reaches parallel calls in another order pays for none of them.
    const replay = await db.practiceSession.create({data:{kind:"ai_request_queue",status:"processing",questionsJson:JSON.stringify({path:"",method:"DIRECT",body:"{}",contentType:"application/json"}),metaJson:"{}"}});
    const { scopes } = (globalThis as unknown as { frenchprepAIQueue: { scopes: { run: <T>(scope: unknown, run: () => T) => T } } }).frenchprepAIQueue;
    let paid = 0;
    const replayRun = (prompts: string[]) =>
      scopes.run({ id: replay.id, cursor: 0, controller: new AbortController() }, () =>
        Promise.all(prompts.map((prompt) =>
          q.queuedGeneration("gemini", prompt, {}, async () => `${prompt}:${++paid}`),
        )),
      );
    const firstRun = await replayRun(["a", "b", "b"]);
    assert.equal(paid, 3);
    const secondRun = await replayRun(["b", "a", "b"]);
    assert.equal(paid, 3, "A replay must reuse every saved call");
    assert.deepEqual(secondRun, [firstRun[1], firstRun[0], firstRun[2]]);
    await q.changeAIQueue("delete", replay.id);
    assert.equal((await q.queueSettings()).maxConcurrent, 3);
    for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      await assert.rejects(() => q.setQueueConcurrency(invalid));
    for (const limit of [1, 3, 9]) {
      await q.setQueueConcurrency(limit);
      let running = 0;
      let peak = 0;
      let started = 0;
      const releases: (() => void)[] = [];
      const calls = Array.from({ length: 9 }, (_, index) =>
        q.queuedGeneration("test", `parallel-${limit}-${index}`, {}, async () => {
          running++;
          started++;
          peak = Math.max(peak, running);
          await new Promise<void>((resolve) => releases.push(resolve));
          running--;
          return "ok";
        }),
      );
      await until(async () => started === limit);
      await wait(200);
      assert.equal(started, limit, "excess requests must remain queued");
      if (limit === 3) {
        await q.setQueueConcurrency(1);
        releases.shift()!();
        await wait(250);
        assert.equal(started, 3, "lowering the limit must wait for active calls");
        await q.setQueueConcurrency(3);
      }
      while (started < 9 || running > 0) {
        releases.splice(0).forEach((release) => release());
        await wait(120);
      }
      await Promise.all(calls);
      assert.equal(peak, limit);
    }
    {
      // Job and call limits are separate: 9 are allowed overall, Codex runs 2,
      // and a mocked limit error brings it to 1 until calls succeed again.
      const { callLimit, resetCallLimits } = await import(
        "../src/lib/generation/providers/call-limits"
      );
      process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS = "100";
      // This test is about a provider limit below the overall one; Codex's default is now 6.
      process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS = "2";
      resetCallLimits();
      await q.setQueueConcurrency(9);
      let running = 0;
      let started = 0;
      const gates: { pass: () => void; fail: (error: Error) => void }[] = [];
      const calls = Array.from({ length: 4 }, (_, index) =>
        q
          .queuedGeneration("codex-cli", `limited-${index}`, {}, async () => {
            running++;
            started++;
            try {
              await new Promise<void>((pass, fail) => gates.push({ pass, fail }));
            } finally {
              running--;
            }
            return "ok";
          })
          .catch((error: Error) => error.message),
      );
      await until(async () => started === 2);
      await wait(250);
      assert.equal(started, 2, "Codex must stay at 2 calls with 9 allowed overall");
      // Another provider isn't held up by Codex being full.
      assert.equal(
        await q.queuedGeneration("test", "not-held-up", {}, async () => "ok"),
        "ok",
      );
      gates.shift()!.fail(new Error("You've hit your usage limit"));
      await until(async () => callLimit("codex-cli") === 1);
      await wait(250);
      // The cooldown is over and only 1 call runs, so the old limit of 2 would start another.
      assert.equal(running, 1);
      assert.equal(started, 2, "at the reduced limit, the other call still fills it");
      // That success restores 2, so both remaining calls start.
      gates.shift()!.pass();
      await until(async () => started === 4);
      gates.splice(0).forEach((gate) => gate.pass());
      const results = await Promise.all(calls);
      assert.deepEqual(results.filter((result) => result === "ok").length, 3);
      assert.equal(callLimit("codex-cli"), 2, "successes restore the limit");
      delete process.env.FRENCHPREP_CODEX_LIMIT_COOLDOWN_MS;
      delete process.env.FRENCHPREP_CODEX_MAX_PARALLEL_CALLS;
      resetCallLimits();
    }
    await q.setQueueConcurrency(3);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
