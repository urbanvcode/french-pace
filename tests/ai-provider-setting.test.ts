// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { GET, POST } from "../src/app/api/settings/ai-provider/route";
import { POST as testConnection } from "../src/app/api/settings/ai-provider/test/route";
import {
  savedAIProvider,
  saveAIProvider,
} from "../src/lib/server/ai-provider-setting";
import { withAIQueue, listAIQueueJobs } from "../src/lib/ai/request-queue";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";

function request(body: object, origin = "http://localhost:3001") {
  return new Request("http://localhost:3001/api/settings/ai-provider", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

test("the server imports once, shares changes and pins queued jobs to their creation connection", async () => {
  assert.deepEqual(await (await GET()).json(), { provider: null });
  assert.deepEqual(
    await (
      await POST(request({ action: "initialize", legacyProvider: "codex-cli" }))
    ).json(),
    { provider: "codex-cli" },
  );
  await POST(request({ action: "initialize", legacyProvider: "gemini-cli" }));
  assert.equal(
    await savedAIProvider(),
    "codex-cli",
    "another browser cannot reimport over the saved choice",
  );
  await POST(request({ action: "change", provider: "gemini-cli" }));
  assert.deepEqual(await (await GET()).json(), { provider: "gemini-cli" });
  for (const provider of ["manual", "unknown"]) {
    assert.equal(
      (await POST(request({ action: "change", provider }))).status,
      400,
    );
  }
  assert.equal(
    (
      await POST(
        request(
          { action: "change", provider: "openai" },
          "https://other.example",
        ),
      )
    ).status,
    400,
  );
  assert.equal(await savedAIProvider(), "gemini-cli");

  let begin!: () => void;
  const started = new Promise<void>((resolve) => {
    begin = resolve;
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const handler = withAIQueue("Connection snapshot", async (req) => {
    const input = await req.json();
    begin();
    await gate;
    return Response.json({ provider: input.provider });
  });
  const pending = handler(
    new Request("http://localhost:3001/api/test/connection", {
      method: "POST",
      body: JSON.stringify({ provider: "codex-cli" }),
      headers: { "content-type": "application/json" },
    }),
  );
  await started;
  const job = (await listAIQueueJobs()).find(
    (job) => job.label === "Connection snapshot",
  )!;
  assert.equal(
    job.provider,
    "gemini-cli",
    "a stale browser uses the server's current choice",
  );
  const row = await db.generationJob.findUniqueOrThrow({
    where: { id: job.id },
  });
  assert.equal(
    JSON.parse(JSON.parse(row.telemetryJson).input.body).provider,
    "gemini-cli",
  );
  await saveAIProvider("codex-cli");
  release();
  assert.deepEqual(await (await pending).json(), { provider: "gemini-cli" });
  assert.equal(
    (await listAIQueueJobs()).find((item) => item.id === job.id)?.provider,
    "gemini-cli",
  );
});

test("connection test uses the saved adapter, returns the actual model and timing, and surfaces failures", async () => {
  await saveAIProvider("codex-cli");
  const adapter = GENERATION_PROVIDERS["codex-cli"];
  const original = adapter.complete;
  const block = process.env.FRENCHPREP_BLOCK_AI;
  let calls = 0;
  adapter.complete = async (input) => {
    calls++;
    assert.equal(input.responseFormat?.type, "text");
    return {
      text: "OK",
      model: "actual-fallback-model",
      finish: "stop",
      usage: null,
      timing: { totalMs: 1234, attempts: 1, slow: false },
    };
  };
  try {
    assert.equal(
      (await testConnection(request({}))).status,
      400,
      "isolated runs block live generation",
    );
    assert.equal(calls, 0);
    // Only the installed stub may run; no network or CLI is reached.
    process.env.FRENCHPREP_BLOCK_AI = "0";
    const response = await testConnection(request({}));
    assert.deepEqual(await response.json(), {
      provider: "codex-cli",
      ok: true,
      model: "actual-fallback-model",
      timingMs: 1234,
    });
    assert.equal(calls, 1);
    const job = (await listAIQueueJobs()).find(
      (item) => item.label === "Test de connexion IA",
    )!;
    assert.equal(job.provider, "codex-cli");
    adapter.complete = async () => {
      throw new Error("Reconnectez votre compte.");
    };
    const failed = await testConnection(request({}));
    assert.equal(failed.status, 400);
    assert.deepEqual(await failed.json(), {
      error: "Reconnectez votre compte.",
    });
  } finally {
    adapter.complete = original;
    if (block === undefined) delete process.env.FRENCHPREP_BLOCK_AI;
    else process.env.FRENCHPREP_BLOCK_AI = block;
  }
});

test("corrupt provider metadata returns null and does not block queued requests", async () => {
  await saveAIProvider("codex-cli");
  try {
    for (const metaJson of ['{"provider":', "null", '{"provider":"manual"}']) {
      await db.practiceSession.update({
        where: { id: "ai-provider-setting" },
        data: { metaJson },
      });
      assert.equal(await savedAIProvider(), null);
      const handler = withAIQueue("Corrupt connection setting", async (req) =>
        Response.json({ provider: (await req.json()).provider }),
      );
      const response = await handler(request({ provider: "gemini-cli" }));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { provider: "gemini-cli" });
    }
  } finally {
    await db.practiceSession.delete({ where: { id: "ai-provider-setting" } });
  }
});
