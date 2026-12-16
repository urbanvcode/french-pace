// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { listeningAudioStream } from "../src/lib/server/listening-audio-stream";
import { readListeningAudioResponse, listeningPreparationPercent } from "../src/lib/listening-audio-progress";
import type { ListeningAudioProgress } from "../src/lib/listening-audio";

const initial: ListeningAudioProgress = { stage: "checking", completed: 0, total: 4, cachedTurns: 0, startedAt: Date.now() };
const audio = { id: "test", url: "/test.wav", duration: 4, segments: [] };

test("stream delivers live progress before completion and handles split UTF-8 lines", async () => {
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const received: ListeningAudioProgress[] = [];
  const response = listeningAudioStream(async onProgress => {
    onProgress({ ...initial, stage: "synthesizing", completed: 1, speakerName: "Léa", device: "gpu" });
    await gate;
    return audio;
  });
  const result = readListeningAudioResponse(response, progress => received.push(progress));
  for (let i = 0; i < 100 && !received.length; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(received[0]?.completed, 1);
  finish();
  assert.deepEqual(await result, audio);

  const bytes = new TextEncoder().encode(`${JSON.stringify({ type: "progress", progress: { ...initial, speakerName: "Léa" } })}\n${JSON.stringify({ type: "ready", audio })}\n`);
  const split = new Response(new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
    controller.close();
  } }), { headers: { "Content-Type": "application/x-ndjson" } });
  const updates: ListeningAudioProgress[] = [];
  assert.deepEqual(await readListeningAudioResponse(split, progress => updates.push(progress)), audio);
  assert.equal(updates[0]?.speakerName, "Léa");
});

test("stream reports render failures and unfinished connections, with legacy JSON support", async () => {
  await assert.rejects(() => readListeningAudioResponse(listeningAudioStream(async () => { throw new Error("GPU indisponible"); }), () => {}), /GPU indisponible/);
  await assert.rejects(() => readListeningAudioResponse(new Response("", { headers: { "Content-Type": "application/x-ndjson" } }), () => {}), /interrompue/);
  assert.deepEqual(await readListeningAudioResponse(Response.json(audio), () => {}), audio);
  await assert.rejects(() => readListeningAudioResponse(Response.json({ error: "Voix indisponible" }, { status: 503 }), () => {}), /Voix indisponible/);
});

test("progress reserves real assembly and playback-loading steps rather than reaching 100 early", () => {
  assert.equal(listeningPreparationPercent(initial), 0);
  assert.equal(listeningPreparationPercent({ ...initial, completed: 2, stage: "synthesizing" }), 33);
  assert.equal(listeningPreparationPercent({ ...initial, completed: 4, stage: "assembling" }), 66);
  assert.equal(listeningPreparationPercent({ ...initial, completed: 4, stage: "downloading" }), 83);
});

test("leaving a progress stream does not cancel or crash the shared background render", async () => {
  let finish!: () => void, complete = false;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const response = listeningAudioStream(async onProgress => {
    onProgress(initial);
    await gate;
    onProgress({ ...initial, completed: 4, stage: "ready" });
    complete = true;
    return audio;
  });
  const reader = response.body!.getReader();
  await reader.read();
  await reader.cancel();
  finish();
  for (let i = 0; i < 100 && !complete; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(complete, true);
});
