// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  rmdir,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { POST } from "../src/app/api/scheduled-activities/audio/versions/route";
import { db } from "../src/lib/db";
import { requireExercise } from "../src/lib/schedule/read-exercise";
import { changeAIQueue } from "../src/lib/ai/request-queue";
import { appVoiceEngine } from "../src/lib/audio/app-voice-provider";
import { audioBlockKey, audioBlockStore } from "../src/lib/audio/block-store";
import { PREMIUM_VOICE } from "../src/lib/audio/config";
import { labProfiles } from "../src/lib/audio-lab";
import {
  ActivityAudioPayAgainRequired,
  activityAudioResumeState,
  deleteActivityAudio,
  listActivityAudio,
  quoteActivityAudio,
  startActivityAudio,
  waitForActivityAudioJobs,
} from "../src/lib/server/activity-audio-versions";
import { elevenTimers } from "../src/lib/server/elevenlabs-errors";
import { listeningAudioDir } from "../src/lib/server/listening-audio";
import { pcmFor } from "./helpers/audio-golden-render";
import { listeningWav } from "./helpers/audio-golden-wav";
import {
  BLOCK_COUNT,
  CREDITS_PER_BLOCK,
  fakeVoice,
  resumeChoice,
  resumeExercise,
  type FakeVoiceOptions,
} from "./helpers/audio-resume";

const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const attemptFolder = (attemptId: string) =>
  path.join(listeningAudioDir, "versions", digest(attemptId));
const versionFile = (attemptId: string, id: string) =>
  path.join(attemptFolder(attemptId), `${id}.json`);
const blocksFolder = (attemptId: string, id: string) =>
  path.join(attemptFolder(attemptId), "blocks", id);
const readVersion = async (attemptId: string, id: string) =>
  JSON.parse(await readFile(versionFile(attemptId, id), "utf8"));
const editVersion = async (
  attemptId: string,
  id: string,
  change: (version: Record<string, any>) => void,
) => {
  const version = await readVersion(attemptId, id);
  change(version);
  await writeFile(versionFile(attemptId, id), JSON.stringify(version));
};
const quiet = async () => JSON.stringify({ cues: [] });

async function quoted(options: FakeVoiceOptions = {}, exercise = resumeExercise) {
  const attemptId = `resume-${randomUUID()}`;
  const fake = fakeVoice(options);
  const quote = await quoteActivityAudio(
    attemptId,
    exercise,
    resumeChoice,
    fake.client,
    "openai",
    quiet,
  );
  assert.equal(quote.version.total, BLOCK_COUNT);
  return { attemptId, id: quote.version.id, fake };
}
async function run(
  attemptId: string,
  id: string,
  options: FakeVoiceOptions = {},
  extra: { payAgain?: boolean } = {},
) {
  const fake = fakeVoice(options);
  await startActivityAudio(attemptId, resumeExercise, id, fake.client, extra);
  await waitForActivityAudioJobs();
  return fake;
}
const finalWav = (attemptId: string, id: string) =>
  readFile(path.join(listeningAudioDir, `${digest([attemptId, id])}.wav`));

let clean: { wav: Buffer; segments: unknown; duration: number };
before(async () => {
  const { attemptId, id, fake } = await quoted();
  await startActivityAudio(attemptId, resumeExercise, id, fake.client);
  await waitForActivityAudioJobs();
  assert.deepEqual(fake.sent, [1, 2, 3, 4, 5]);
  const version = await readVersion(attemptId, id);
  clean = {
    wav: await finalWav(attemptId, id),
    segments: version.audio.segments,
    duration: version.audio.duration,
  };
});
beforeEach(() => {
  elevenTimers.sleep = async () => {};
  elevenTimers.jitter = () => 0;
});

async function assertFinishedLikeAnUninterruptedRun(attemptId: string, id: string) {
  const version = await readVersion(attemptId, id);
  assert.equal(version.status, "ready");
  assert.equal(version.completed, BLOCK_COUNT);
  assert.equal(version.error, undefined);
  assert.deepEqual(version.audio.segments, clean.segments);
  assert.equal(version.audio.duration, clean.duration);
  assert.ok(
    (await finalWav(attemptId, id)).equals(clean.wav),
    "the resumed recording must be the same bytes, the sound effect applied once",
  );
  assert.equal(existsSync(blocksFolder(attemptId, id)), false, "block files are gone");
  const left = await readdir(attemptFolder(attemptId));
  assert.deepEqual(left.filter((name) => name.includes("-receipt-")), []);
  assert.equal(left.includes("blocks"), false);
}

test("block 3 of 5 fails: the retry asks the provider only for blocks 3 to 5", async () => {
  const { attemptId, id } = await quoted();
  const first = await run(attemptId, id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  assert.deepEqual(first.sent, [1, 2, 3, 3], "refused with the link, then once without it");
  const failed = await readVersion(attemptId, id);
  assert.equal(failed.status, "failed");
  assert.equal(failed.completed, 2);
  assert.equal(failed.chargedCredits, 2 * CREDITS_PER_BLOCK);
  assert.equal(
    existsSync(path.join(blocksFolder(attemptId, id), "lock.json")),
    false,
    "a failed job lets go of its lock",
  );

  const retry = await run(attemptId, id);
  assert.deepEqual(retry.sent, [3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  assert.equal(
    (await readVersion(attemptId, id)).chargedCredits,
    5 * CREDITS_PER_BLOCK,
  );
});

test("each part is linked to the three before it, also when a recording resumes", async () => {
  const whole = await quoted();
  const all = await run(whole.attemptId, whole.id);
  const id = (n: number) => `request-${n}`;
  assert.deepEqual(all.links, [
    [],
    [id(1)],
    [id(1), id(2)],
    [id(1), id(2), id(3)],
    [id(2), id(3), id(4)],
  ]);
  const stopped = await quoted();
  await run(stopped.attemptId, stopped.id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  const resumed = await run(stopped.attemptId, stopped.id);
  assert.deepEqual(resumed.links[0], [id(1), id(2)], "saved parts keep their place");
});

test("a refused link is dropped once and the part is paid once", async () => {
  const { attemptId, id } = await quoted();
  const fake = await run(attemptId, id, {
    onBlock: (block, _attempt, linked) =>
      block === 3 && linked ? 400 : undefined,
  });
  assert.deepEqual(fake.sent, [1, 2, 3, 3, 4, 5]);
  assert.deepEqual(fake.links[3], []);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  assert.equal(
    (await readVersion(attemptId, id)).chargedCredits,
    BLOCK_COUNT * CREDITS_PER_BLOCK,
  );
});

test("after each block its sound and segments are on disk, before the next request", async () => {
  const seen: Record<number, string[]> = {};
  const { attemptId, id } = await quoted();
  await run(attemptId, id, {
    onBlock: async (block) => {
      seen[block] = (await readdir(blocksFolder(attemptId, id))).sort();
      return block === 4 ? 422 : undefined;
    },
  });
  for (const index of [0, 1, 2]) {
    assert.ok(seen[4].includes(`${index}.pcm`));
    assert.ok(seen[4].includes(`${index}.block.json`));
  }
  assert.equal(seen[2].includes("0.pcm"), true);
  assert.equal(seen[2].includes("1.pcm"), false);
  const saved = JSON.parse(
    await readFile(path.join(blocksFolder(attemptId, id), "2.block.json"), "utf8"),
  );
  assert.equal(saved.segments.length, 1);
  assert.equal(saved.segments[0].turnIndex, 0, "times stay relative to the block");
  assert.equal(saved.requestId, "request-3");
  assert.equal(saved.chargedCredits, CREDITS_PER_BLOCK);
  await deleteActivityAudio(attemptId, resumeExercise, id);
  assert.equal(existsSync(blocksFolder(attemptId, id)), false, "delete removes them too");
});

test("the paid-repeat rule: a quiet repeat only on 503, system busy and a connection that never left", async () => {
  for (const [behaviour, label] of [
    [503, "503"],
    ["refused-connection", "connection never left"],
  ] as const) {
    const { attemptId, id } = await quoted();
    const fake = await run(attemptId, id, {
      onBlock: (block, attempt) =>
        block === 3 && attempt < 3 ? behaviour : undefined,
    });
    assert.deepEqual(fake.sent, [1, 2, 3, 3, 3, 4, 5], label);
    await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  }
  for (const [behaviour, label] of [
    [500, "500"],
    [408, "408"],
    [502, "502"],
    [504, "504"],
    ["reset", "connection reset"],
  ] as const) {
    const { attemptId, id } = await quoted();
    const fake = await run(attemptId, id, {
      onBlock: (block) => (block === 3 ? behaviour : undefined),
    });
    assert.deepEqual(fake.sent, [1, 2, 3], `${label} is never repeated quietly`);
  }
});

test("a known refusal retries freely; an unconfirmed failure needs a yes before paying that block again", async () => {
  // Three 503s: the service said each time that it did not process the request.
  const busy = await quoted();
  await run(busy.attemptId, busy.id, {
    onBlock: (block) => (block === 3 ? 503 : undefined),
  });
  assert.equal(
    (await activityAudioResumeState(busy.attemptId, resumeExercise, busy.id)).payAgain,
    null,
  );
  assert.deepEqual((await run(busy.attemptId, busy.id)).sent, [3, 4, 5]);

  // A 500 may have been processed and charged.
  const unknown = await quoted();
  const first = await run(unknown.attemptId, unknown.id, {
    onBlock: (block) => (block === 3 ? 500 : undefined),
  });
  assert.deepEqual(first.sent, [1, 2, 3]);
  const failed = await readVersion(unknown.attemptId, unknown.id);
  assert.match(failed.error, /Du crédit a peut-être été utilisé/);
  assert.deepEqual(
    await activityAudioResumeState(unknown.attemptId, resumeExercise, unknown.id),
    { received: 2, payAgain: "may-be-paid", total: BLOCK_COUNT },
  );
  const refused = fakeVoice();
  await assert.rejects(
    startActivityAudio(unknown.attemptId, resumeExercise, unknown.id, refused.client),
    (error: unknown) =>
      error instanceof ActivityAudioPayAgainRequired &&
      error.reason === "may-be-paid" &&
      error.blockIndex === 2 &&
      /bloc 3/.test(error.message) &&
      !/eleven/i.test(error.message),
  );
  assert.deepEqual(refused.sent, []);
  assert.deepEqual(refused.free, [], "not even the account is read");
  assert.equal(
    (await readVersion(unknown.attemptId, unknown.id)).status,
    "failed",
    "a refused retry leaves the version as it was",
  );
  const agreed = await run(unknown.attemptId, unknown.id, {}, { payAgain: true });
  assert.deepEqual(agreed.sent, [3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(unknown.attemptId, unknown.id);
});

/**
 * What is kept and what is paid again after a crash the moment the service replied:
 * - kept: blocks 1 and 2, and the fact that block 3's request was sent.
 * - lost: block 3's reply. It never reached the disk, so it cannot be recovered.
 * - paid again: block 3, once, and only after the learner says yes. Blocks 1 and 2 never.
 */
test("a real crash after the provider replied and before the save, then a restart", async () => {
  const { attemptId, id } = await quoted();
  const sentFile = path.join(attemptFolder(attemptId), "child-sent.log");
  let errors = "";
  const exit = await new Promise<number | null>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "--import",
        "./scripts/test-bootstrap.mjs",
        "tests/helpers/audio-crash-child.ts",
        attemptId,
        id,
        sentFile,
      ],
      { env: process.env, stdio: ["ignore", "ignore", "pipe"] },
    );
    child.stderr.on("data", (chunk) => (errors += chunk));
    const limit = setTimeout(() => child.kill("SIGKILL"), 90_000);
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(limit);
      // A helper the child started can outlive it and hold this pipe, which keeps the test file alive.
      child.stderr.destroy();
      resolve(code);
    });
  });
  assert.equal(exit, 9, `the job process died where the test says. ${errors}`);
  assert.deepEqual(
    (await readFile(sentFile, "utf8")).trim().split(/\s+/),
    ["1", "2", "3"],
  );
  await unlink(sentFile);

  // The file still says running, and the lock of the dead process is still there.
  assert.equal((await readVersion(attemptId, id)).status, "running");
  assert.ok(existsSync(path.join(blocksFolder(attemptId, id), "lock.json")));
  const [row] = await listActivityAudio(attemptId, resumeExercise);
  assert.equal(row.status, "failed");
  assert.match(row.error!, /Préparation interrompue/);
  assert.match(row.error!, /Du crédit a peut-être été utilisé/);
  assert.equal(row.completed, 2);
  assert.deepEqual(
    await activityAudioResumeState(attemptId, resumeExercise, id),
    { received: 2, payAgain: "may-be-paid", total: BLOCK_COUNT },
  );

  const refused = fakeVoice();
  await assert.rejects(
    startActivityAudio(attemptId, resumeExercise, id, refused.client),
    ActivityAudioPayAgainRequired,
  );
  assert.deepEqual(refused.sent, []);

  const agreed = await run(attemptId, id, {}, { payAgain: true });
  assert.deepEqual(agreed.sent, [3, 4, 5], "blocks 1 and 2 are never sent again");
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
});

test("a crash after the reply reached the disk: nothing is paid again and its charge is counted once", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id, { onBlock: (block) => (block === 4 ? 422 : undefined) });
  // As if the process died right after saving block 3's reply: no sound, charge not yet counted.
  const folder = blocksFolder(attemptId, id);
  await unlink(path.join(folder, "2.pcm"));
  await unlink(path.join(folder, "2.block.json"));
  await writeFile(path.join(folder, "2.sending.json"), JSON.stringify(
    { key: JSON.parse(await readFile(path.join(folder, "2.paid.json"), "utf8")).key },
  ));
  const paid = JSON.parse(await readFile(path.join(folder, "2.paid.json"), "utf8"));
  await writeFile(
    path.join(folder, "2.paid.json"),
    JSON.stringify({ ...paid, counted: false }),
  );
  await editVersion(attemptId, id, (version) => {
    version.status = "running";
    version.completed = 2;
    version.chargedCredits = 2 * CREDITS_PER_BLOCK;
    version.requestIds = version.requestIds.slice(0, 2);
    delete version.error;
  });
  assert.deepEqual(
    await activityAudioResumeState(attemptId, resumeExercise, id),
    { received: 3, payAgain: null, total: BLOCK_COUNT },
  );
  const retry = await run(attemptId, id);
  assert.deepEqual(retry.sent, [4, 5], "block 3 comes from its kept reply");
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  const done = await readVersion(attemptId, id);
  assert.equal(done.chargedCredits, 5 * CREDITS_PER_BLOCK);
  assert.deepEqual(done.requestIds, [
    "request-1",
    "request-2",
    "request-3",
    "request-1",
    "request-2",
  ]);
});

test("a crash after the charge was counted and before the block was saved: it is not counted twice", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id, { onBlock: (block) => (block === 4 ? 422 : undefined) });
  // Block 3's reply and its charge are both recorded (counted: true); only its sound is missing.
  const folder = blocksFolder(attemptId, id);
  await unlink(path.join(folder, "2.pcm"));
  await unlink(path.join(folder, "2.block.json"));
  const before = await readVersion(attemptId, id);
  assert.equal(before.chargedCredits, 3 * CREDITS_PER_BLOCK);
  // The crash also lost the progress count: the screen must show what is really kept.
  await editVersion(attemptId, id, (version) => {
    version.completed = 2;
  });
  const retry = fakeVoice();
  const resumed = await startActivityAudio(attemptId, resumeExercise, id, retry.client);
  assert.equal(resumed.completed, 3, "progress starts at what is kept");
  await waitForActivityAudioJobs();
  assert.deepEqual(retry.sent, [4, 5], "block 3 comes from its kept reply");
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  const done = await readVersion(attemptId, id);
  assert.equal(done.chargedCredits, 5 * CREDITS_PER_BLOCK);
  assert.equal(done.requestIds.length, BLOCK_COUNT);
});

test("a restart with every block saved finishes without one request, free or paid", async () => {
  const { attemptId, id } = await quoted();
  // The last save failed: the final file's name is taken by a folder.
  const wav = path.join(listeningAudioDir, `${digest([attemptId, id])}.wav`);
  await mkdir(wav);
  const first = await run(attemptId, id);
  assert.deepEqual(first.sent, [1, 2, 3, 4, 5]);
  const failed = await readVersion(attemptId, id);
  assert.equal(failed.status, "failed");
  assert.equal(failed.completed, BLOCK_COUNT);
  assert.ok(
    existsSync(path.join(blocksFolder(attemptId, id), "4.pcm")),
    "until the final file is written the blocks stay",
  );
  await rmdir(wav);
  const retry = await run(attemptId, id);
  assert.deepEqual(retry.sent, []);
  assert.deepEqual(retry.free, []);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
});

test("a changed script is refused, and changed voices or settings never reuse old blocks", async () => {
  const setup = async () => {
    const job = await quoted();
    await run(job.attemptId, job.id, {
      onBlock: (block) => (block === 4 ? 422 : undefined),
    });
    return job;
  };

  const script = await setup();
  const changed = {
    ...resumeExercise,
    turns: resumeExercise.turns.map((turn) => ({ ...turn, text: `${turn.text} Fin.` })),
  };
  const refused = fakeVoice();
  await assert.rejects(
    startActivityAudio(script.attemptId, changed, script.id, refused.client),
    /Le contenu a changé/,
  );
  assert.deepEqual(refused.sent, []);

  // One saved line differs: its block alone is made again; the others still match.
  const line = await setup();
  await editVersion(line.attemptId, line.id, (version) => {
    version.inputs[1][0].text = version.inputs[1][0].text.replace(
      "attention",
      "soin",
    );
  });
  assert.deepEqual((await run(line.attemptId, line.id)).sent, [2, 4, 5]);

  const voice = await setup();
  await editVersion(voice.attemptId, voice.id, (version) => {
    version.choice.voices.lea = "otherFemaleFr";
    for (const block of version.inputs)
      for (const input of block)
        if (input.voiceId === "femaleFr") input.voiceId = "otherFemaleFr";
  });
  assert.deepEqual((await run(voice.attemptId, voice.id)).sent, [1, 2, 3, 4, 5]);

  const settings = await setup();
  const original = PREMIUM_VOICE.similarity;
  (PREMIUM_VOICE as { similarity: number }).similarity = original - 0.1;
  try {
    assert.deepEqual(
      (await run(settings.attemptId, settings.id)).sent,
      [1, 2, 3, 4, 5],
    );
  } finally {
    (PREMIUM_VOICE as { similarity: number }).similarity = original;
  }
});

test("two retries at once pay once, in one process and across two", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id, { onBlock: (block) => (block === 3 ? 422 : undefined) });
  const fake = fakeVoice();
  await Promise.all([
    startActivityAudio(attemptId, resumeExercise, id, fake.client),
    startActivityAudio(attemptId, resumeExercise, id, fake.client),
    startActivityAudio(attemptId, resumeExercise, id, fake.client),
  ]);
  await waitForActivityAudioJobs();
  assert.deepEqual(fake.sent, [3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);

  // A second app process (live pid) holds this job: the retry here joins it and pays nothing.
  const other = await quoted();
  await run(other.attemptId, other.id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  const lock = path.join(blocksFolder(other.attemptId, other.id), "lock.json");
  await writeFile(lock, JSON.stringify({ pid: process.ppid, at: Date.now() }));
  const blocked = await run(other.attemptId, other.id);
  assert.deepEqual(blocked.sent, []);
  assert.equal((await readVersion(other.attemptId, other.id)).status, "failed");
  await assert.rejects(
    deleteActivityAudio(other.attemptId, resumeExercise, other.id),
    /Attendez la fin/,
  );
  // A lock just created and not yet filled counts as held.
  await writeFile(lock, "");
  assert.deepEqual((await run(other.attemptId, other.id)).sent, []);
  // Too old to be believed, even if that pid is alive: a number reused by the system.
  await writeFile(lock, JSON.stringify({ pid: process.ppid, at: Date.now() - 3_600_000 }));
  assert.deepEqual((await run(other.attemptId, other.id)).sent, [3, 4, 5]);
  assert.equal(existsSync(lock), false);
});

test("a block paid for that fails its check: kept, never paid again without a yes", async () => {
  const { attemptId, id } = await quoted();
  const first = await run(attemptId, id, {
    onBlock: (block) => (block === 3 ? "bad-check" : undefined),
  });
  assert.deepEqual(first.sent, [1, 2, 3]);
  const failed = await readVersion(attemptId, id);
  assert.equal(failed.status, "failed");
  assert.equal(failed.chargedCredits, 3 * CREDITS_PER_BLOCK, "its charge is on record");
  assert.ok(
    existsSync(path.join(attemptFolder(attemptId), `${id}-receipt-2.json`)),
    "the paid reply is kept",
  );
  assert.deepEqual(
    await activityAudioResumeState(attemptId, resumeExercise, id),
    { received: 2, payAgain: "failed-check", total: BLOCK_COUNT },
  );
  const refused = fakeVoice();
  await assert.rejects(
    startActivityAudio(attemptId, resumeExercise, id, refused.client),
    (error: unknown) =>
      error instanceof ActivityAudioPayAgainRequired &&
      error.reason === "failed-check" &&
      /a été payé/.test(error.message),
  );
  assert.deepEqual(refused.sent, []);
  // A retry with a yes that fails again still leaves the block for another yes.
  const again = await run(attemptId, id, {
    onBlock: (block) => (block === 3 ? 500 : undefined),
  }, { payAgain: true });
  assert.deepEqual(again.sent, [3]);
  assert.equal(
    (await activityAudioResumeState(attemptId, resumeExercise, id)).payAgain,
    "failed-check",
  );

  const agreed = await run(attemptId, id, {}, { payAgain: true });
  assert.deepEqual(agreed.sent, [3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  // Block 3 really was paid for twice, and the total says so.
  assert.equal(
    (await readVersion(attemptId, id)).chargedCredits,
    6 * CREDITS_PER_BLOCK,
  );
});

test("Stop: the request in flight is kept, nothing more is sent, and retries can't overlap it", async () => {
  const { attemptId, id } = await quoted();
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  let reached = () => {};
  const inFlight = new Promise<void>((resolve) => (reached = resolve));
  const fake = fakeVoice({
    onBlock: async (block) => {
      if (block === 2) {
        reached();
        await held;
      }
    },
  });
  await startActivityAudio(attemptId, resumeExercise, id, fake.client);
  await inFlight;

  await changeAIQueue("stop");
  // A click while the stop waits for the reply joins the job instead of starting another.
  const joining = fakeVoice();
  const joined = await startActivityAudio(attemptId, resumeExercise, id, joining.client);
  assert.ok(["queued", "running"].includes(joined.status));
  await assert.rejects(
    deleteActivityAudio(attemptId, resumeExercise, id),
    /Attendez la fin/,
  );
  letGo();
  await waitForActivityAudioJobs();
  assert.deepEqual(joining.sent, []);
  assert.deepEqual(fake.sent, [1, 2], "block 3 is never sent");

  const stopped = await readVersion(attemptId, id);
  assert.equal(stopped.status, "failed");
  assert.match(stopped.error, /Arrêté à votre demande/);
  assert.equal(stopped.completed, 2, "the reply that was in flight is saved");
  assert.equal(stopped.chargedCredits, 2 * CREDITS_PER_BLOCK);
  assert.equal(
    (await activityAudioResumeState(attemptId, resumeExercise, id)).payAgain,
    null,
  );

  const retry = await run(attemptId, id);
  assert.deepEqual(retry.sent, [3, 4, 5], "an old Stop does not stop a new retry");
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
});

test("Stop reaches a job still waiting its turn: it pays nothing", async () => {
  const front = await quoted();
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  let reached = () => {};
  const inFlight = new Promise<void>((resolve) => (reached = resolve));
  const frontFake = fakeVoice({
    onBlock: async (block) => {
      if (block === 1) {
        reached();
        await held;
      }
    },
  });
  await startActivityAudio(front.attemptId, resumeExercise, front.id, frontFake.client);
  await inFlight;
  const waiting = await quoted();
  const waitingFake = fakeVoice();
  await startActivityAudio(waiting.attemptId, resumeExercise, waiting.id, waitingFake.client);
  await changeAIQueue("stop");
  letGo();
  await waitForActivityAudioJobs();
  assert.deepEqual(waitingFake.sent, []);
  assert.match((await readVersion(waiting.attemptId, waiting.id)).error, /Arrêté/);
});

test("old versions: readable as they were, and their kept replies are used instead of paying", async () => {
  // Saved by the app before this store: running, no block folder, none of its files.
  const { attemptId, id } = await quoted();
  await editVersion(attemptId, id, (version) => {
    version.status = "running";
    version.completed = 1;
    version.chargedCredits = CREDITS_PER_BLOCK;
    version.requestIds = ["old-request"];
    version.stage = "Voix premium · dialogue 2/5";
  });
  const [row] = await listActivityAudio(attemptId, resumeExercise);
  assert.equal(row.status, "failed");
  assert.equal(row.completed, 1);
  assert.equal(
    row.error,
    "Préparation interrompue. Les audios reçus sont conservés ; aucune nouvelle synthèse automatique.",
  );
  assert.equal(existsSync(blocksFolder(attemptId, id)), false, "reading writes nothing");
  assert.deepEqual(
    await activityAudioResumeState(attemptId, resumeExercise, id),
    { received: 0, payAgain: null, total: BLOCK_COUNT },
  );

  // Its one paid reply sits under the old name, with no record beside it.
  const reply = {
    audioBase64: pcmFor(resumeExercise.turns[0].text, 48000).toString("base64"),
    voiceSegments: [
      {
        voiceId: "femaleFr",
        startTimeSeconds: 0,
        endTimeSeconds: 0.8,
        characterStartIndex: 0,
        characterEndIndex: 1,
        dialogueInputIndex: 0,
      },
    ],
  };
  await writeFile(
    path.join(attemptFolder(attemptId), `${id}-receipt-0.json`),
    JSON.stringify(reply),
  );
  assert.equal(
    (await activityAudioResumeState(attemptId, resumeExercise, id)).received,
    1,
  );
  const retry = await run(attemptId, id);
  assert.deepEqual(retry.sent, [2, 3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);
  const done = await readVersion(attemptId, id);
  assert.equal(
    done.chargedCredits,
    5 * CREDITS_PER_BLOCK,
    "the old reply's charge was already counted",
  );
  assert.equal(done.requestIds[0], "old-request");
});

test("old finished versions stay as they are, and starting one sends nothing", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id);
  const before = await readFile(versionFile(attemptId, id), "utf8");
  const again = await run(attemptId, id);
  assert.deepEqual(again.sent, []);
  assert.deepEqual(again.free, []);
  assert.equal(await readFile(versionFile(attemptId, id), "utf8"), before);
});

test("a retry only needs credit for what is missing, and respects the learner's cap", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id, { onBlock: (block) => (block === 3 ? 422 : undefined) });
  const { inputs } = await readVersion(attemptId, id);
  const length = (block: { text: string }[]) =>
    block.reduce((sum, line) => sum + [...line.text].length, 0);
  const missing = inputs.slice(2).reduce(
    (sum: number, block: { text: string }[]) => sum + length(block),
    0,
  );
  const short = await run(attemptId, id, { remaining: missing - 1 });
  assert.deepEqual(short.sent, [], "one credit short of the missing blocks: nothing is sent");
  const enough = await run(attemptId, id, { remaining: missing });
  assert.deepEqual(enough.sent, [3, 4, 5]);

  const capped = await quoted();
  await run(capped.attemptId, capped.id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  await editVersion(capped.attemptId, capped.id, (version) => {
    version.chargedCredits = version.choice.maxCredits - 10;
  });
  const stopped = await run(capped.attemptId, capped.id);
  assert.deepEqual(stopped.sent, []);
  assert.match(
    (await readVersion(capped.attemptId, capped.id)).error,
    /dépasserait votre plafond/,
  );
});

test("a damaged saved block is never used: its kept reply replaces it, or else it is made again", async () => {
  const { attemptId, id } = await quoted();
  await run(attemptId, id, { onBlock: (block) => (block === 3 ? 422 : undefined) });
  const folder = blocksFolder(attemptId, id);
  const pcm = await readFile(path.join(folder, "0.pcm"));
  await writeFile(path.join(folder, "0.pcm"), pcm.subarray(0, pcm.length / 2));
  const flipped = await readFile(path.join(folder, "1.pcm"));
  flipped[100] ^= 0xff;
  await writeFile(path.join(folder, "1.pcm"), flipped);
  const repaired = await run(attemptId, id);
  assert.deepEqual(repaired.sent, [3, 4, 5]);
  await assertFinishedLikeAnUninterruptedRun(attemptId, id);

  const lost = await quoted();
  await run(lost.attemptId, lost.id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  const lostFolder = blocksFolder(lost.attemptId, lost.id);
  await writeFile(path.join(lostFolder, "0.pcm"), "");
  await unlink(path.join(attemptFolder(lost.attemptId), `${lost.id}-receipt-0.json`));
  assert.deepEqual((await run(lost.attemptId, lost.id)).sent, [1, 3, 4, 5]);
});

test("the store removes only its own files, and only when told", async () => {
  const directory = path.join(listeningAudioDir, "store-test", randomUUID());
  const store = audioBlockStore({ directory });
  const key = audioBlockKey({ any: "owner" });
  const block = {
    pcm: Buffer.from([1, 2, 3, 4]),
    duration: 1,
    segments: [{ turnIndex: 0, speakerId: "a", start: 0, end: 1 }],
  };
  await store.saveBlock(0, key, block);
  await store.saveReply(0, key, { reply: { a: 1 }, requestId: "r" });
  assert.ok((await store.block(0, key))?.pcm.equals(block.pcm));
  assert.equal(await store.block(0, audioBlockKey({ other: true })), null);
  assert.equal(await store.reply(0, audioBlockKey({ other: true })), null);
  assert.deepEqual((await store.reply(0, key))?.reply, { a: 1 });
  // A marker from other settings says nothing about this request.
  await store.beginSend(0, key);
  assert.equal(await store.mayAlreadyBePaid(0, key), true);
  assert.equal(await store.mayAlreadyBePaid(0, audioBlockKey({ other: true })), false);
  await store.endSend(0);
  await writeFile(path.join(directory, "notes.txt"), "someone else's");
  await store.clear(1);
  assert.deepEqual(await readdir(directory), ["notes.txt"]);
  await unlink(path.join(directory, "notes.txt"));
  await store.clear(1);
  assert.equal(existsSync(directory), false);
});

test("free app voices resume too, with no paid marker and no receipt", async () => {
  const calls: string[] = [];
  const realRender = appVoiceEngine.render;
  let failOn: string | null = "Bloc 3.";
  appVoiceEngine.render = (async (text: string) => {
    calls.push(text.split(".")[0]);
    if (failOn && text.startsWith(failOn)) throw new Error("Moteur indisponible.");
    return listeningWav(pcmFor(text, 24000));
  }) as unknown as typeof appVoiceEngine.render;
  const state = globalThis as unknown as {
    audioLabState: { capabilities?: unknown };
  };
  const savedCapabilities = state.audioLabState?.capabilities;
  state.audioLabState.capabilities = {
    at: Date.now() + 3_600_000,
    value: labProfiles.map((profile) => ({
      id: profile.id,
      available: true,
      reason: "Test",
    })),
  };
  try {
    const attemptId = `resume-free-${randomUUID()}`;
    const quote = await quoteActivityAudio(
      attemptId,
      resumeExercise,
      { provider: "standard", voices: {}, maxCredits: 1000 },
    );
    const id = quote.version.id;
    await startActivityAudio(attemptId, resumeExercise, id);
    await waitForActivityAudioJobs();
    assert.deepEqual(calls, ["Bloc 1", "Bloc 2", "Bloc 3"]);
    const names = await readdir(blocksFolder(attemptId, id));
    assert.equal(names.some((name) => name.endsWith(".sending.json")), false);
    assert.equal(names.some((name) => name.endsWith(".paid.json")), false);
    assert.equal(
      (await activityAudioResumeState(attemptId, resumeExercise, id)).payAgain,
      null,
    );
    calls.length = 0;
    failOn = null;
    await startActivityAudio(attemptId, resumeExercise, id);
    await waitForActivityAudioJobs();
    assert.deepEqual(calls, ["Bloc 3", "Bloc 4", "Bloc 5"]);
    assert.equal((await readVersion(attemptId, id)).status, "ready");
    assert.equal(existsSync(blocksFolder(attemptId, id)), false);
  } finally {
    appVoiceEngine.render = realRender;
    state.audioLabState.capabilities = savedCapabilities;
  }
});

test("the route pays again only on an explicit true, and tells the screen what a retry would do", async () => {
  const schedule = await db.studySchedule.create({
    data: { title: "Resume", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}" },
  });
  const attempt = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "listening", title: "Activité", minutes: 10, cefrLevel: "B1" }),
      format: "listening",
      generatedJson: JSON.stringify(resumeExercise),
      responseJson: "{}",
      feedbackJson: "",
      status: "in_progress",
      provider: "openai",
    },
  });
  const attemptId = attempt.id;
  const exercise = requireExercise(attempt);
  assert.equal(exercise.format, "listening");
  if (exercise.format !== "listening") return;
  const first = fakeVoice({ onBlock: (block) => (block === 3 ? 500 : undefined) });
  const quote = await quoteActivityAudio(attemptId, exercise, resumeChoice, first.client, "openai", quiet);
  const id = quote.version.id;
  await startActivityAudio(attemptId, exercise, id, first.client);
  await waitForActivityAudioJobs();
  assert.deepEqual(first.sent, [1, 2, 3]);

  const post = (body: Record<string, unknown>) =>
    POST(
      new Request("http://localhost/api/scheduled-activities/audio/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, id, ...body }),
      }),
    );
  const state = await post({ action: "resume-state" });
  assert.deepEqual(await state.json(), { received: 2, payAgain: "may-be-paid", total: BLOCK_COUNT });
  // The learner has confirmed the cost (8.5): what is left to test here is the yes to paying again.
  const confirmedCredits = (await readVersion(attemptId, id)).estimatedCredits;
  for (const payAgain of [undefined, false, "true", 1]) {
    const refused = await post({ action: "generate", payAgain, confirmedCredits });
    assert.equal(refused.ok, false, `payAgain ${String(payAgain)} is not a yes`);
    assert.match((await refused.json()).error, /peut-être déjà été payée/);
    assert.equal((await readVersion(attemptId, id)).status, "failed");
  }
  // With a yes it goes on to send, and this test process has no key: refused before any request.
  const agreed = await post({ action: "generate", payAgain: true, confirmedCredits });
  assert.equal(agreed.ok, true);
  await waitForActivityAudioJobs();
  const version = await readVersion(attemptId, id);
  assert.equal(version.status, "failed");
  assert.doesNotMatch(version.error, /peut-être déjà été payée/);
});
