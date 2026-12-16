// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "../src/lib/db";
import { CodexStreamError, streamCodexReply } from "../src/lib/ai/codex-stream";
import { GenerationCancelledError } from "../src/lib/generation/providers/errors";
import { runTutorTurn, tutorTurnResponse, type TutorTurnInput } from "../src/lib/server/tutor-turn";
import { listenToTurn, publishTurnPreview, type TurnPreview } from "../src/lib/server/tutor-stream";
import { streamTurnResponse } from "../src/lib/server/tutor-stream-response";
import { sendTutorTurn, type ReplyDraft } from "../src/lib/tutor/client";
import { readReply } from "../src/lib/tutor/parts";
import { TutorError } from "../src/lib/tutor/errors";
import { partialString, previewReply } from "../src/lib/tutor/stream-reader";
import { TURN_STREAM_TYPE, turnStreamDecoder, type TurnStreamEvent } from "../src/lib/tutor/stream-events";

const limits = { maxParts: 8, learnerText: "Quelle différence entre depuis et il y a ?" };
const quiz = {
  kind: "quiz",
  question: "Quel mot complète la phrase ?",
  sentence: "J'habite ici ___ deux ans.",
  options: ["depuis", "il y a", "pendant"],
  answer: 0,
  why: "Une durée qui continue.",
};
const REPLY = JSON.stringify({
  title: "Depuis et il y a",
  parts: [
    { kind: "text", text: "« Depuis » dit une durée qui \"continue\" ; « il y a » un moment passé.\nRetenez ceci." },
    { kind: "rule", title: "Le temps", lines: [{ use: "depuis + durée", sample: "« Depuis » deux ans." }] },
    quiz,
    { kind: "tip", title: "Astuce", text: "Pensez au présent après « depuis »." },
    { kind: "text", text: "Voilà, à vous !" },
  ],
  next: { steps: [{ kind: "reply", text: "Donnez-moi un exemple.", intent: "example" }], choices: [] },
});
/** The reply cut into the pieces a stream brings, some mid-escape and mid-word. */
const pieces = (text: string, size = 7) => Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, i * size + size));

/* The reader of a reply being written. */

test("every prefix of a reply previews without throwing, its text only ever grows, and a quiz is held back", () => {
  let lastWriting = "";
  let lastCount = 0;
  for (let end = 0; end <= REPLY.length; end++) {
    const preview = previewReply(REPLY.slice(0, end), limits);
    assert.ok(!preview.parts.some((part) => part.kind === "quiz"), "a quiz waits for its check");
    assert.ok(preview.parts.length >= lastCount, "a shown part never goes away");
    if (preview.parts.length > lastCount) lastWriting = "";
    if (preview.writing !== null) {
      assert.ok(preview.writing.startsWith(lastWriting.trimEnd()), `text grows at ${end}`);
      lastWriting = preview.writing;
    }
    lastCount = preview.parts.length;
  }
  const finished = previewReply(REPLY, limits);
  const full = readReply(JSON.parse(REPLY), limits).parts.filter((part) => part.kind !== "quiz");
  assert.deepEqual(finished.parts, full);
  assert.equal(finished.writing, null);
});

test("a string being written reads its escapes, and leaves a half-written one for later", () => {
  assert.equal(partialString('Il dit \\"oui\\"\\nPuis \\u00e9t'), 'Il dit "oui"\nPuis ét');
  assert.equal(partialString("coupé \\"), "coupé ");
  assert.equal(partialString("coupé \\u00"), "coupé ");
  assert.equal(partialString('fin" , "x'), "fin");
});

test("a prefix with no parts yet, or Markdown around it, previews as nothing and then as the reply", () => {
  assert.deepEqual(previewReply('{"title":"Dep', limits), { parts: [], writing: null });
  const fenced = "```json\n" + REPLY.slice(0, 90);
  assert.match(previewReply(fenced, limits).writing ?? "", /^« Depuis »/u);
});

/* Codex's app-server, played by a small script. */

const FAKE_SERVER = `
const readline = require("readline");
const plan = JSON.parse(process.env.FAKE_STREAM || "{}");
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
if (process.argv[2] === "exec") {
  let input = "";
  process.stdin.on("data", (c) => (input += c));
  process.stdin.on("end", () => {
    send({ type: "turn.started" });
    send({ type: "item.completed", item: { type: "agent_message", text: plan.execText || "exec" } });
    send({ type: "turn.completed", usage: {} });
  });
} else {
  readline.createInterface({ input: process.stdin }).on("line", async (line) => {
    const m = JSON.parse(line);
    if (m.method === "initialize") send({ id: m.id, result: {} });
    if (m.method === "thread/start") send({ id: m.id, result: { thread: { id: "t1" } } });
    if (m.method === "turn/start") {
      send({ id: m.id, result: {} });
      if (plan.refuse) return send({ method: "turn/completed", params: { turn: { status: "failed", error: { message: "usage limit" } } } });
      send({ id: 99, method: "item/commandExecution/requestApproval", params: {} });
      for (const [index, delta] of (plan.deltas || []).entries()) {
        if (plan.dieAfter === index) process.exit(3);
        send({ method: "item/agentMessage/delta", params: { delta } });
        await new Promise((r) => setTimeout(r, 2));
      }
      if (plan.hang) return setTimeout(() => {}, 60000);
      send({ method: "turn/completed", params: { turn: { status: "completed", error: null } } });
    }
    if (m.id === 99 && m.result) process.stderr.write("declined:" + m.result.decision);
  });
}
`;
let folder = "";
const savedEnv = { ...process.env };
before(() => {
  folder = mkdtempSync(path.join(tmpdir(), "frenchprep-test-stream-"));
  writeFileSync(path.join(folder, "fake-app-server.cjs"), FAKE_SERVER);
});
after(() => rmSync(folder, { recursive: true, force: true }));
beforeEach(async () => {
  process.env.CODEX_CLI_PATH = path.join(folder, "fake-app-server.cjs");
  await db.tutorNote.deleteMany();
  await db.tutorConversation.deleteMany();
});
afterEach(() => {
  for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});
const plan = (value: object) => (process.env.FAKE_STREAM = JSON.stringify(value));

test("codex: the reply arrives piece by piece and ends whole", async () => {
  plan({ deltas: pieces(REPLY, 40) });
  const seen: string[] = [];
  const text = await streamCodexReply("p", { onText: (soFar) => seen.push(soFar) });
  assert.equal(text, REPLY);
  assert.equal(seen.length, pieces(REPLY, 40).length);
  assert.ok(seen.every((soFar, index) => index === 0 || soFar.startsWith(seen[index - 1])));
});

test("codex: a server that dies mid-reply, or a refused turn, is a stream error the caller can answer", async () => {
  plan({ deltas: pieces(REPLY, 40), dieAfter: 3 });
  await assert.rejects(streamCodexReply("p", { onText: () => {} }), CodexStreamError);
  plan({ refuse: true });
  await assert.rejects(streamCodexReply("p", { onText: () => {} }), CodexStreamError);
});

test("codex: cancel stops the stream as a cancelled generation", async () => {
  plan({ deltas: ["{", '"parts"'], hang: true });
  const stop = new AbortController();
  const asked = streamCodexReply("p", {
    signal: stop.signal,
    onText: (soFar) => {
      if (soFar.includes("parts")) stop.abort();
    },
  });
  await assert.rejects(asked, GenerationCancelledError);
});

/* The turn: streamed or not, the same saved conversation. */

let counter = 0;
const turn = (over: Partial<TutorTurnInput> = {}): TutorTurnInput => ({
  provider: "codex-cli",
  version: 2,
  form: "full",
  level: "B1",
  frenchOnly: true,
  turnId: `stream-${++counter}`,
  text: limits.learnerText,
  exclude: [],
  ...over,
});
/** A model call that writes its reply as a stream does, or, with no listener, as one block. */
const streaming = (reply: string, fail?: { after: number }) =>
  async (_prompt: string, _input: TutorTurnInput, purpose?: string, limit?: AbortSignal, onText?: (soFar: string) => void) => {
    if (purpose && purpose !== "reply") return JSON.stringify({ verdict: "ok", answer: 0 });
    let soFar = "";
    for (const [index, piece] of pieces(reply).entries()) {
      if (fail && index === fail.after) throw new Error("connexion perdue en route");
      limit?.throwIfAborted();
      soFar += piece;
      onText?.(soFar);
      await new Promise((resolve) => setImmediate(resolve));
    }
    return reply;
  };
const plain = (reply: string) => async (_prompt: string, _input: TutorTurnInput, purpose?: string) =>
  purpose && purpose !== "reply" ? JSON.stringify({ verdict: "ok", answer: 0 }) : reply;
const stored = async (conversationId: string) =>
  (await db.tutorMessage.findMany({ where: { conversationId }, orderBy: { createdAt: "asc" } })).map(
    ({ role, text, partsJson, contextJson, turnId }: Record<string, unknown>) => ({ role, text, partsJson, contextJson, same: String(turnId).startsWith("stream-") }),
  );

test("a streamed turn saves exactly what the same reply saves without a stream, and its previews hold no quiz", async () => {
  const quiet = await runTutorTurn(turn(), plain(REPLY));
  const input = turn();
  const previews: (TurnPreview | null)[] = [];
  const stop = listenToTurn(input.turnId, (preview) => previews.push(preview));
  const streamed = await runTutorTurn(input, streaming(REPLY));
  stop();
  assert.ok(previews.length > 10, "the listener saw the reply being written");
  assert.ok(previews.every((preview) => !preview?.parts.some((part) => part.kind === "quiz")));
  assert.deepEqual(streamed.tutor.parts, quiet.tutor.parts);
  assert.deepEqual(streamed.tutor.next, quiet.tutor.next);
  assert.equal(streamed.title, quiet.title);
  assert.deepEqual(await stored(streamed.conversationId), await stored(quiet.conversationId));
});

test("a connection that can't stream sends no preview and answers as before", async () => {
  const input = turn();
  const previews: unknown[] = [];
  const stop = listenToTurn(input.turnId, (preview) => previews.push(preview));
  const reply = await runTutorTurn(input, plain(REPLY));
  stop();
  assert.equal(previews.length, 0);
  assert.equal(reply.replayed, false);
});

test("a failure mid-stream saves nothing and answers with the typed error", async () => {
  const input = turn();
  const previews: unknown[] = [];
  const stop = listenToTurn(input.turnId, (preview) => previews.push(preview));
  const response = await tutorTurnResponse(input, undefined, streaming(REPLY, { after: 12 }));
  stop();
  assert.ok(previews.length > 0, "some of the reply was shown");
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, "service");
  assert.equal(await db.tutorMessage.count(), 0);
});

test("cancel mid-stream stops the turn and saves nothing", async () => {
  const input = turn();
  const stop = new AbortController();
  const listening = listenToTurn(input.turnId, (preview) => {
    if ((preview?.writing ?? "").length > 20) stop.abort();
  });
  await assert.rejects(runTutorTurn(input, streaming(REPLY), stop.signal), (error: unknown) => error instanceof TutorError || error instanceof Error);
  listening();
  assert.equal(await db.tutorMessage.count(), 0);
});

/* The route's stream and the browser's reader of it. */

async function eventsOf(response: Response) {
  const decode = turnStreamDecoder();
  const reader = response.body!.getReader();
  const events: TurnStreamEvent[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    events.push(...decode(value, done));
    if (done) return events;
  }
}

test("the stream sends previews, then the plain answer's status and body as its last line", async () => {
  const body = { version: 2, tutor: { id: "m" }, conversationId: "c" };
  const request = new Request("http://x/api/tutor", {
    method: "POST",
    headers: { "content-type": "application/json", accept: TURN_STREAM_TYPE },
    body: JSON.stringify({ turnId: "route-1" }),
  });
  const response = await streamTurnResponse(request, async (replay) => {
    assert.equal(((await replay.json()) as { turnId: string }).turnId, "route-1");
    publishTurnPreview("route-1", { parts: [], writing: "Bonj" });
    await new Promise((resolve) => setTimeout(resolve, 80));
    publishTurnPreview("route-1", null);
    publishTurnPreview("route-1", { parts: [{ kind: "text", text: "Bonjour." }], writing: "Et" });
    await new Promise((resolve) => setTimeout(resolve, 80));
    return Response.json(body, { status: 200 });
  });
  assert.match(response.headers.get("content-type") ?? "", /x-ndjson/u);
  const events = await eventsOf(response);
  assert.deepEqual(events.at(-1), { type: "done", status: 200, body });
  assert.ok(events.some((event) => event.type === "preview" && event.writing === "Bonj"));
  assert.ok(events.some((event) => event.type === "preview" && event.parts?.length === 1));
});

const streamOf = (lines: object[], close = true) =>
  new Response(
    new ReadableStream({
      start(controller) {
        const text = lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
        // Cut mid-line, as the network does.
        for (const piece of pieces(text, 9)) controller.enqueue(new TextEncoder().encode(piece));
        if (close) controller.close();
      },
    }),
    { headers: { "content-type": TURN_STREAM_TYPE } },
  );
const request = { provider: "codex-cli", form: "full" as const, level: "B1", frenchOnly: true, turnId: "t", text: "x", exclude: [] };

test("the browser shows drafts as they come and takes the last line's answer, or a plain JSON one", async () => {
  const original = globalThis.fetch;
  const reply = { version: 2, tutor: { id: "m", parts: [] }, learner: {}, conversationId: "c", title: "T" };
  try {
    const drafts: ReplyDraft[] = [];
    let sentAccept = "";
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      sentAccept = new Headers(init.headers).get("accept") ?? "";
      return streamOf([
        { type: "preview", writing: "Bon", parts: [] },
        { type: "preview", writing: "Bonjour", parts: [{ kind: "text", text: "Salut." }] },
        { type: "preview", writing: "Bonjour !" },
        { type: "reset" },
        { type: "done", status: 200, body: reply },
      ]);
    }) as typeof fetch;
    const result = await sendTutorTurn(request, undefined, (draft) => drafts.push(draft));
    assert.equal(sentAccept, TURN_STREAM_TYPE);
    assert.deepEqual(result, { ok: true, reply });
    assert.deepEqual(drafts.map((draft) => draft?.writing ?? null), ["Bon", "Bonjour", "Bonjour !", null]);
    assert.equal(drafts[2]?.parts.length, 1, "cards already sent stay");

    globalThis.fetch = (async () => streamOf([{ type: "done", status: 502, body: { version: 2, error: { code: "service", message: "m", retryable: true } } }])) as typeof fetch;
    const failed = await sendTutorTurn(request, undefined, () => {});
    assert.equal(failed.ok, false);
    assert.equal(!failed.ok && failed.failure.code, "service");

    globalThis.fetch = (async () => streamOf([{ type: "preview", writing: "Bon" }])) as typeof fetch;
    const cut = await sendTutorTurn(request, undefined, () => {});
    assert.equal(!cut.ok && cut.failure.code, "service", "a stream with no last line failed");

    globalThis.fetch = (async () => Response.json(reply)) as typeof fetch;
    const none: ReplyDraft[] = [];
    assert.deepEqual(await sendTutorTurn(request, undefined, (draft) => none.push(draft)), { ok: true, reply });
    assert.equal(none.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});
