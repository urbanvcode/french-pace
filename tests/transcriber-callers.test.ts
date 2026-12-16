// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { POST } from "../src/app/api/transcript/route";
import { audioDir } from "../src/lib/ingestion/audio-uploader";
import { TRANSCRIPTION_NOTES } from "../src/lib/ingestion/transcriber";
import { resolveSource } from "../src/lib/ingestion/sources";
import { useYtDlpRunner, type YtDlpRunner } from "../src/lib/ingestion/youtube";
import { AUTOMATIC_PROVIDERS } from "../src/lib/ai/automatic-providers";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";
import { serviceError } from "../src/lib/service-error";

// Chunk 7.5, the part a learner reads: what the transcript route and the YouTube fallback say
// when audio can't be turned into text. Every model call lands in a fake provider.

const FILE = "transcriber-callers-7-5.mp3";
const savedBlock = process.env.FRENCHPREP_BLOCK_AI;
const original = {
  status: GENERATION_PROVIDERS.gemini.status,
  capabilities: GENERATION_PROVIDERS.gemini.capabilities,
  complete: GENERATION_PROVIDERS.gemini.complete,
};
const others = AUTOMATIC_PROVIDERS.filter((id) => id !== "gemini").map((id) => [id, GENERATION_PROVIDERS[id].status] as const);
const lessonIds: string[] = [];

/** Gemini set up (or not), with a reply. Every other connection is not set up. */
function gemini(options: { configured: boolean; reply?: string }) {
  const provider = GENERATION_PROVIDERS.gemini;
  provider.status = () => ({ id: "gemini", configured: options.configured, model: "fake-model" });
  provider.capabilities = () => ({ ...original.capabilities(), audio: true });
  provider.complete = async () => ({
    text: options.reply ?? "{}",
    finish: "stop",
    model: "fake-model",
    usage: null,
    timing: { totalMs: 1, attempts: 1, slow: false },
  });
  for (const [id] of others) GENERATION_PROVIDERS[id].status = () => ({ id, configured: false, model: "" });
}

beforeEach(async () => {
  process.env.FRENCHPREP_BLOCK_AI = "0";
  resetCallLimits();
  await mkdir(audioDir, { recursive: true });
  await writeFile(path.join(audioDir, FILE), Buffer.from("ID3 pretend audio bytes"));
});
afterEach(async () => {
  Object.assign(GENERATION_PROVIDERS.gemini, original);
  for (const [id, status] of others) GENERATION_PROVIDERS[id].status = status;
  useYtDlpRunner(null);
  resetCallLimits();
  if (savedBlock === undefined) delete process.env.FRENCHPREP_BLOCK_AI;
  else process.env.FRENCHPREP_BLOCK_AI = savedBlock;
  await rm(path.join(audioDir, FILE), { force: true });
  await db.lesson.deleteMany({ where: { id: { in: lessonIds.splice(0) } } });
});

async function lesson(rawText: string) {
  const row = await db.lesson.create({
    data: { title: "Audio 7.5", sourceType: "upload", primarySkill: "listening", audioUrl: `/api/audio/${FILE}`, rawText },
  });
  lessonIds.push(row.id);
  return row;
}
const post = (lessonId: string) =>
  POST(
    new Request("http://localhost/api/transcript", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId, transcribe: true }),
    }),
  );
const reload = (id: string) => db.lesson.findUniqueOrThrow({ where: { id }, include: { sentences: true } });

const GOOD = JSON.stringify({
  segments: [
    { text: "Bonjour à tous.", startTimeMs: 0, endTimeMs: 1800 },
    { text: "Il fait beau.", startTimeMs: 1800, endTimeMs: 3000 },
  ],
});

test("Gemini set up: an upload with no text is transcribed and saved with its timing, as before", async () => {
  gemini({ configured: true, reply: GOOD });
  const row = await lesson("");
  const response = await post(row.id);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  const saved = await reload(row.id);
  assert.equal(saved.rawText, "Bonjour à tous. Il fait beau.");
  assert.equal(saved.timingSource, "ai-estimated");
  assert.deepEqual(saved.sentences.sort((a, b) => a.orderIndex - b.orderIndex).map((s) => [s.frenchText, s.startTimeMs, s.endTimeMs]), [
    ["Bonjour à tous.", 0, 1800],
    ["Il fait beau.", 1800, 3000],
  ]);
});

test("nothing can hear and the lesson has no text: the learner gets the French note and nothing is saved", async () => {
  gemini({ configured: false });
  const row = await lesson("");
  const response = await post(row.id);
  assert.equal(response.status, 400);
  const { error } = (await response.json()) as { error: string };
  assert.equal(error, TRANSCRIPTION_NOTES.unavailable);
  assert.equal(serviceError(error, 400), error, "the screen shows it as written");
  const saved = await reload(row.id);
  assert.equal(saved.rawText, "");
  assert.equal(saved.sentences.length, 0);
  assert.equal(saved.timingSource, "none");
});

test("nothing can hear and the lesson already has its text: it completes, untimed, with a note", async () => {
  gemini({ configured: false });
  const row = await lesson("Bonjour à tous. Il fait beau.");
  const response = await post(row.id);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, timed: false, note: TRANSCRIPTION_NOTES.timingUnavailable });
  const saved = await reload(row.id);
  assert.equal(saved.rawText, "Bonjour à tous. Il fait beau.");
  assert.equal(saved.timingSource, "none");
});

test("a transcription that fails part way leaves no text behind", async () => {
  gemini({ configured: true, reply: '{"segments":[{"text":"Bonjour à tous.","startTimeMs":0,"endTimeMs":1800},{"text":"Il fa' });
  const row = await lesson("");
  const response = await post(row.id);
  assert.equal(response.status, 400);
  assert.equal(((await response.json()) as { error: string }).error, TRANSCRIPTION_NOTES.failed);
  const saved = await reload(row.id);
  assert.equal(saved.rawText, "");
  assert.equal(saved.sentences.length, 0);
});

test("timing that fails or changes the words keeps the lesson's text exactly and says so", async () => {
  gemini({ configured: true, reply: GOOD });
  const row = await lesson("Bonjour à toutes. Il fait beau.");
  const response = await post(row.id);
  assert.deepEqual(await response.json(), { ok: true, timed: false, note: TRANSCRIPTION_NOTES.timingFailed });
  const saved = await reload(row.id);
  assert.equal(saved.rawText, "Bonjour à toutes. Il fait beau.");
  assert.equal(saved.sentences.length, 0);
});

test("YouTube with audio but no captions and nothing that can hear: the French note, and no audio file stays behind", async () => {
  gemini({ configured: false });
  // The audio folder is shared with other test files running at the same time, so this checks the
  // file the download wrote, not the folder's count.
  const downloaded: string[] = [];
  const runner: YtDlpRunner = async (args) => {
    const out = args[args.indexOf("-o") + 1];
    if (args.includes("--dump-single-json")) return { stdout: JSON.stringify({ title: "Vidéo", duration: 90 }) };
    if (args.includes("--write-subs")) return { stdout: "" };
    const saved = out.replace("%(ext)s", "mp3");
    await writeFile(saved, Buffer.from("ID3audio"));
    downloaded.push(saved);
    return { stdout: "" };
  };
  useYtDlpRunner(runner);
  await assert.rejects(
    resolveSource({ kind: "youtube", url: "https://www.youtube.com/watch?v=abcdefghijk" }),
    (error: Error) => error.message === `Cette vidéo n’a pas de sous-titres français. ${TRANSCRIPTION_NOTES.unavailable}`,
  );
  assert.equal(downloaded.length, 1, "the audio was downloaded before nothing could hear it");
  assert.ok(!existsSync(downloaded[0]), "and it was removed");
});
