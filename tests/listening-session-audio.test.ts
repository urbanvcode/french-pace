// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { listeningExercise } from "./fixtures/listening-activity";
import {
  listeningWav,
  prepareListeningAudio,
} from "../src/lib/server/listening-audio";
import {
  prepareSessionListeningAudio,
  retainSessionListeningAudio,
  savedSessionListeningAudio,
} from "../src/lib/server/listening-session-audio";
import { listeningAudioStream } from "../src/lib/server/listening-audio-stream";

const wav = () => Promise.resolve(listeningWav(Buffer.alloc(4800)));

test("a session reopens its retained recording even when automatic voice defaults differ", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-session-"));
  const voices = { lea: "qwen-custom-vivian", marc: "qwen-custom-ryan" };
  const original = await prepareListeningAudio(listeningExercise, voices, {
    directory,
    renderTurn: wav,
  });
  // Bind a previously generated expressive recording to this session's automatic
  // choice. The test renderer otherwise resolves automatic voices to Edge.
  await retainSessionListeningAudio(
    "session-a",
    listeningExercise,
    original,
    {},
    { directory },
  );
  let calls = 0;
  const reopened = await prepareSessionListeningAudio(
    "session-a",
    listeningExercise,
    {},
    {
      directory,
      renderTurn: async () => {
        calls++;
        throw Error("Must not regenerate a retained session");
      },
    },
  );
  assert.equal(reopened.id, original.id);
  assert.deepEqual(reopened.voices, voices);
  assert.equal(calls, 0);
  assert.equal(
    (
      await savedSessionListeningAudio(
        "session-a",
        listeningExercise,
        {},
        { directory },
      )
    )?.id,
    original.id,
  );
});

test("changing voice settings retains both recordings and returns to the previous version without synthesis", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-versions-"));
  let renders = 0;
  const options = {
    directory,
    renderTurn: async () => {
      renders++;
      return wav();
    },
  };
  const first = await prepareSessionListeningAudio(
    "session-b",
    listeningExercise,
    {},
    options,
  );
  const other = await prepareSessionListeningAudio(
    "session-b",
    listeningExercise,
    { lea: "qwen-custom-vivian" },
    options,
  );
  assert.notEqual(first.id, other.id);
  const count = renders;
  const returned = await prepareSessionListeningAudio(
    "session-b",
    listeningExercise,
    {},
    options,
  );
  assert.equal(returned.id, first.id);
  assert.equal(renders, count);
  const files = await readdir(directory);
  for (const id of [first.id, other.id]) {
    assert.ok(files.includes(`${id}.wav`));
    assert.ok(files.includes(`${id}.json`));
    assert.ok((await readFile(path.join(directory, `${id}.wav`))).length > 44);
  }
  const changed = {
    ...listeningExercise,
    turns: listeningExercise.turns.map((turn, i) =>
      i === 0 ? { ...turn, text: "Un autre document sonore." } : turn,
    ),
  };
  assert.equal(
    await savedSessionListeningAudio("session-b", changed, {}, { directory }),
    null,
  );
});

test("leaving during synthesis only detaches the viewer; returning joins the render and retains the complete recording", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-detach-"));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const options = {
    directory,
    renderTurn: async () => {
      calls++;
      if (calls === 1) await gate;
      return wav();
    },
  };
  const response = listeningAudioStream((onProgress) =>
    prepareSessionListeningAudio(
      "session-c",
      listeningExercise,
      {},
      { ...options, onProgress },
    ),
  );
  const reader = response.body!.getReader();
  await reader.read();
  await reader.cancel();
  const resumed = prepareSessionListeningAudio(
    "session-c",
    listeningExercise,
    {},
    options,
  );
  release();
  const audio = await resumed;
  assert.equal(calls, listeningExercise.turns.length);
  assert.equal(
    (
      await savedSessionListeningAudio(
        "session-c",
        listeningExercise,
        {},
        { directory },
      )
    )?.id,
    audio.id,
  );
});
