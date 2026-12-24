// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { GET, POST } from "../src/app/api/lessons/[id]/audio/route";
import { GET as AUDIO } from "../src/app/api/scheduled-activities/audio/[id]/route";
import { db } from "../src/lib/db";
import { appVoiceEngine } from "../src/lib/audio/app-voice-provider";
import { LESSON_LINE_MAX } from "../src/lib/audio/config";
import {
  lessonAudioExercise,
  lessonSpokenLines,
  sentencesTimedToVoice,
} from "../src/lib/audio/lesson-script";
import { labProfiles } from "../src/lib/audio-lab";
import {
  ActivityAudioPayAgainRequired,
  listActivityAudio,
  listAudioVersions,
  quoteActivityAudio,
  quoteAudioVersion,
  startActivityAudio,
  startAudioVersion,
  waitForActivityAudioJobs,
  type AudioVersionSource,
} from "../src/lib/server/activity-audio-versions";
import { elevenTimers } from "../src/lib/server/elevenlabs-errors";
import {
  deleteLessonAudio,
  lessonAudioBlocker,
  lessonAudioResumeState,
  lessonSource,
  listLessonAudio,
  quoteLessonAudio,
  startLessonAudio,
  type LessonForAudio,
} from "../src/lib/server/lesson-audio-versions";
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
const lessonFolder = (lessonId: string) =>
  path.join(listeningAudioDir, "versions", digest(["lesson", lessonId]));
const blocksFolder = (lessonId: string, id: string) =>
  path.join(lessonFolder(lessonId), "blocks", id);
const versionFile = (lessonId: string, id: string) =>
  path.join(lessonFolder(lessonId), `${id}.json`);
const readVersion = async (lessonId: string, id: string) =>
  JSON.parse(await readFile(versionFile(lessonId, id), "utf8"));
const quiet = async () => JSON.stringify({ cues: [] });
const narrate = (block: number) =>
  `Bloc ${block}. ${"Nous reprenons ce passage avec attention pour bien comprendre le projet. ".repeat(20)}`.trim();
const lessonRow = (overrides: Partial<LessonForAudio> = {}): LessonForAudio => ({
  id: `lesson-${randomUUID()}`,
  title: "Une leçon",
  sourceType: "text",
  analysisStatus: "ready",
  sentences: Array.from({ length: BLOCK_COUNT }, (_, index) => ({
    frenchText: narrate(index + 1),
  })),
  ...overrides,
});
const premium = { ...resumeChoice, voices: { narrator: "femaleFr" } };

async function premiumVersion(options: FakeVoiceOptions = {}, lesson = lessonRow()) {
  const fake = fakeVoice(options);
  const { version } = await quoteLessonAudio(lesson, premium, {
    client: fake.client,
    generator: quiet,
  });
  assert.equal(version.total, BLOCK_COUNT);
  return { lesson, id: version.id, fake };
}
async function run(
  lesson: LessonForAudio,
  id: string,
  options: FakeVoiceOptions = {},
  extra: { payAgain?: boolean } = {},
) {
  const fake = fakeVoice(options);
  await startLessonAudio(lesson, id, fake.client, extra);
  await waitForActivityAudioJobs();
  return fake;
}

const state = globalThis as unknown as {
  audioLabState: { capabilities?: unknown };
};
const realRender = appVoiceEngine.render;
let rendered: string[] = [];
let failRenderOn: string | null = null;
before(() => {
  state.audioLabState ??= {};
  state.audioLabState.capabilities = {
    at: Date.now() + 3_600_000,
    value: labProfiles.map((profile) => ({
      id: profile.id,
      available: true,
      reason: "Test",
    })),
  };
  appVoiceEngine.render = (async (text: string) => {
    rendered.push(text);
    if (failRenderOn && text.startsWith(failRenderOn))
      throw new Error("Moteur indisponible.");
    return listeningWav(pcmFor(text, 24000));
  }) as unknown as typeof appVoiceEngine.render;
});
after(() => {
  appVoiceEngine.render = realRender;
});
beforeEach(() => {
  rendered = [];
  failRenderOn = null;
  elevenTimers.sleep = async () => {};
  elevenTimers.jitter = () => 0;
});

// ---------- The script ----------

test("spoken lines keep every sentence's words in order and leave out bracketed notes", () => {
  const lines = lessonSpokenLines([
    { frenchText: "[Musique] Bonjour à tous." },
    { frenchText: "[Applaudissements]" },
    { frenchText: "   " },
    { frenchText: "Une  phrase [rires] qui   continue." },
  ]);
  assert.deepEqual(lines, [
    { sentenceIndex: 0, text: "Bonjour à tous." },
    { sentenceIndex: 3, text: "Une phrase qui continue." },
  ]);
});

test("a stray bracket is dropped too, since the paid voice refuses any bracket", () => {
  assert.deepEqual(lessonSpokenLines([{ frenchText: "Un [crochet seul." }]), [
    { sentenceIndex: 0, text: "Un crochet seul." },
  ]);
  assert.deepEqual(lessonSpokenLines([{ frenchText: "Un crochet] seul." }]), [
    { sentenceIndex: 0, text: "Un crochet seul." },
  ]);
});

test("a very long sentence becomes several lines under the limit, without losing or cutting a word", () => {
  const words = Array.from({ length: 900 }, (_, index) => `mot${index}`);
  const text = words.join(" ");
  const lines = lessonSpokenLines([{ frenchText: text }]);
  assert.ok(lines.length > 1);
  for (const line of lines) {
    assert.ok([...line.text].length <= LESSON_LINE_MAX);
    assert.equal(line.sentenceIndex, 0);
  }
  assert.equal(lines.map((line) => line.text).join(" "), text);
});

test("a long sentence is cut after a sentence end when it has one, and a word with no space still fits", () => {
  const first = `${"Une phrase qui avance doucement. ".repeat(30).trim()}`;
  const lines = lessonSpokenLines([
    { frenchText: `${first} ${"suite ".repeat(200).trim()}` },
  ]);
  assert.ok(lines[0].text.endsWith("."), "the first part ends on a sentence end");
  const block = "x".repeat(LESSON_LINE_MAX + 10);
  const cut = lessonSpokenLines([{ frenchText: block }]);
  assert.equal(cut.map((line) => line.text).join(""), block);
  assert.ok(cut.every((line) => [...line.text].length <= LESSON_LINE_MAX));
});

test("the script is one narrator, and the narrator's gender is the only difference between its two forms", () => {
  const sentences = [{ frenchText: "Bonjour." }];
  const female = lessonAudioExercise({ title: "T", sentences });
  const male = lessonAudioExercise({ title: "T", sentences }, "male");
  assert.equal(female.speakers.length, 1);
  assert.equal(female.speakers[0].gender, "female");
  assert.equal(male.speakers[0].gender, "male");
  assert.deepEqual(female.turns, male.turns);
  assert.deepEqual(female.turns.map((turn) => turn.text), ["Bonjour."]);
});

test("a voice's times reach the right sentence, across skipped sentences and split lines", () => {
  const long = Array.from({ length: 700 }, (_, index) => `mot${index}`).join(" ");
  const sentences = [
    { frenchText: "Première.", startTimeMs: 90000, endTimeMs: 91000 },
    { frenchText: "[Musique]", startTimeMs: 91000, endTimeMs: 92000 },
    { frenchText: long, startTimeMs: 92000, endTimeMs: 93000 },
    { frenchText: "Dernière.", startTimeMs: 93000, endTimeMs: 94000 },
  ];
  const parts = lessonSpokenLines(sentences).filter(
    (line) => line.sentenceIndex === 2,
  ).length;
  assert.ok(parts > 1);
  const segments = Array.from({ length: parts + 2 }, (_, turnIndex) => ({
    turnIndex,
    start: turnIndex,
    end: turnIndex + 0.5,
  }));
  const timed = sentencesTimedToVoice(sentences, segments);
  assert.deepEqual(
    timed.map((sentence) => [sentence.startTimeMs, sentence.endTimeMs]),
    [
      [0, 500],
      [null, null],
      [1000, parts * 1000 + 500],
      [(parts + 1) * 1000, (parts + 1) * 1000 + 500],
    ],
  );
  assert.equal(sentences[0].startTimeMs, 90000, "the lesson's own timings are left alone");
});

// ---------- What can and can't get a voice ----------

test("only a lesson whose text is settled and readable can get a voice", async () => {
  assert.equal(lessonAudioBlocker(lessonRow()), null);
  assert.equal(lessonAudioBlocker(lessonRow({ analysisStatus: "partial" })), null);
  for (const row of [
    lessonRow({ analysisStatus: "pending" }),
    lessonRow({ analysisStatus: "failed" }),
    lessonRow({ sentences: [] }),
    lessonRow({ sentences: [{ frenchText: "[Musique]" }] }),
    lessonRow({ sourceType: "generated-reading-exam" }),
  ]) {
    assert.ok(lessonAudioBlocker(row), JSON.stringify(row.analysisStatus));
    const fake = fakeVoice();
    await assert.rejects(
      quoteLessonAudio(row, premium, { client: fake.client, generator: quiet }),
      new RegExp(lessonAudioBlocker(row)!.slice(0, 12)),
    );
    assert.equal(fake.free.length, 0, "nothing is asked of the account");
    assert.equal(existsSync(lessonFolder(row.id)), false, "nothing is saved");
  }
});

test("a lesson too long for the paid voice is refused in plain words, before anything is read or sent", async () => {
  const lesson = lessonRow({
    sentences: Array.from({ length: 15 }, (_, index) => ({
      frenchText: narrate(index + 1),
    })),
  });
  const fake = fakeVoice();
  await assert.rejects(
    quoteLessonAudio(lesson, premium, { client: fake.client, generator: quiet }),
    /trop longue/,
  );
  assert.deepEqual(fake.sent, []);
  assert.deepEqual(fake.free, []);
  // The free voice has no such limit.
  const { version } = await quoteLessonAudio(lesson, {
    provider: "standard",
    voices: {},
    maxCredits: 1000,
  });
  assert.equal(version.total, 15);
});

// ---------- The free voice from start to finish ----------

test("a lesson with no media gets a free voice, timed by sentence, played from the audio route", async () => {
  const lesson = lessonRow({
    sentences: [
      { frenchText: "Première phrase." },
      { frenchText: "[Musique]" },
      { frenchText: "Deuxième phrase." },
    ],
  });
  const { version } = await quoteLessonAudio(lesson, {
    provider: "standard",
    voices: {},
    maxCredits: 1000,
  });
  assert.equal(version.lessonId, lesson.id);
  assert.equal("attemptId" in version, false);
  assert.equal(version.estimatedCredits, 0);
  await startLessonAudio(lesson, version.id);
  await waitForActivityAudioJobs();
  assert.deepEqual(rendered, ["Première phrase.", "Deuxième phrase."]);
  const [ready] = await listLessonAudio(lesson);
  assert.equal(ready.status, "ready");
  assert.equal(ready.lessonId, lesson.id);
  assert.equal(ready.voiceNames.narrator.length > 0, true);
  assert.equal(
    ready.audio!.id,
    digest(["lesson", lesson.id, version.id]),
  );
  const timed = sentencesTimedToVoice(lesson.sentences, ready.audio!.segments);
  assert.equal(timed[1].startTimeMs, null);
  assert.ok(timed[2].startTimeMs! > timed[0].endTimeMs!, "a pause is left between lines");
  const played = await AUDIO(new Request(`http://localhost${ready.audio!.url}`), {
    params: Promise.resolve({ id: ready.audio!.id }),
  });
  assert.equal(played.status, 200);
  assert.equal(played.headers.get("Content-Type"), "audio/wav");
  assert.ok((await played.arrayBuffer()).byteLength > 44);
  assert.equal(
    existsSync(path.join(lessonFolder(lesson.id), "blocks")),
    false,
    "block files are gone",
  );
  assert.ok(
    !JSON.stringify(ready).includes("exerciseHash"),
    "the screen gets the view, not the saved inputs",
  );
});

test("a free voice that stops resumes at the missing line", async () => {
  const lesson = lessonRow();
  const { version } = await quoteLessonAudio(lesson, {
    provider: "standard",
    voices: {},
    maxCredits: 1000,
  });
  failRenderOn = "Bloc 3.";
  await startLessonAudio(lesson, version.id);
  await waitForActivityAudioJobs();
  assert.equal(rendered.length, 3);
  assert.equal((await lessonAudioResumeState(lesson, version.id)).received, 2);
  rendered = [];
  failRenderOn = null;
  await startLessonAudio(lesson, version.id);
  await waitForActivityAudioJobs();
  assert.deepEqual(
    rendered.map((text) => text.split(".")[0]),
    ["Bloc 3", "Bloc 4", "Bloc 5"],
  );
  assert.equal((await readVersion(lesson.id, version.id)).status, "ready");
});

// ---------- The paid voice: 8.2's promises hold for lessons ----------

test("paid: block 3 of 5 fails and the retry asks only for blocks 3 to 5, under the lesson's own purpose", async () => {
  const { lesson, id, fake } = await premiumVersion();
  assert.deepEqual(fake.sent, [], "a quote spends nothing");
  const first = await run(lesson, id, {
    onBlock: (block) => (block === 3 ? 422 : undefined),
  });
  assert.deepEqual(first.sent, [1, 2, 3, 3], "refused with the link, then once without it");
  const failed = await readVersion(lesson.id, id);
  assert.equal(failed.status, "failed");
  assert.equal(failed.completed, 2);
  assert.equal(failed.chargedCredits, 2 * CREDITS_PER_BLOCK);
  assert.ok(existsSync(path.join(blocksFolder(lesson.id, id), "0.reply.json")));
  const retry = await run(lesson, id);
  assert.deepEqual(retry.sent, [3, 4, 5]);
  const ready = await readVersion(lesson.id, id);
  assert.equal(ready.status, "ready");
  assert.equal(ready.chargedCredits, 5 * CREDITS_PER_BLOCK);
  assert.equal(ready.audio.segments.length, BLOCK_COUNT);
  assert.equal(existsSync(blocksFolder(lesson.id, id)), false);
});

test("paid: a lesson asks under its own purpose, and that purpose is what the paid voice checks", async () => {
  assert.equal(lessonSource(lessonRow()).purpose, "lesson-text");
  const { lesson, id } = await premiumVersion();
  const unlisted = {
    ...lessonSource(lesson),
    purpose: "single-word",
  } as unknown as AudioVersionSource;
  const fake = fakeVoice();
  await startAudioVersion(unlisted, id, fake.client);
  await waitForActivityAudioJobs();
  assert.deepEqual(fake.sent, [], "refused before anything is sent");
  assert.match((await readVersion(lesson.id, id)).error, /réservée/);
});

test("paid: an unknown outcome needs an explicit yes before that block is paid again", async () => {
  const { lesson, id } = await premiumVersion();
  await run(lesson, id, { onBlock: (block) => (block === 3 ? "reset" : undefined) });
  assert.deepEqual(await lessonAudioResumeState(lesson, id), {
    received: 2,
    payAgain: "may-be-paid",
    total: BLOCK_COUNT,
  });
  const fake = fakeVoice();
  await assert.rejects(
    startLessonAudio(lesson, id, fake.client),
    (error: unknown) =>
      error instanceof ActivityAudioPayAgainRequired && error.blockIndex === 2,
  );
  assert.deepEqual(fake.sent, []);
  const yes = await run(lesson, id, {}, { payAgain: true });
  assert.deepEqual(yes.sent, [3, 4, 5]);
  assert.equal((await readVersion(lesson.id, id)).status, "ready");
});

test("paid: a reply kept before its check is never paid twice, and a changed lesson is refused", async () => {
  const { lesson, id } = await premiumVersion();
  await run(lesson, id, { onBlock: (block) => (block === 2 ? 422 : undefined) });
  const changed = {
    ...lesson,
    sentences: [{ frenchText: "Un autre texte." }, ...lesson.sentences.slice(1)],
  };
  const fake = fakeVoice();
  await assert.rejects(
    startLessonAudio(changed, id, fake.client),
    /Le contenu a changé/,
  );
  assert.deepEqual(fake.sent, []);
  assert.deepEqual(await listLessonAudio(changed), [], "not offered for another text");
  assert.equal((await listLessonAudio(lesson)).length, 1, "and still there for its own");
});

test("paid: a job the app lost shows as interrupted, with the credit warning, and needs no action to stay readable", async () => {
  const { lesson, id } = await premiumVersion();
  const version = await readVersion(lesson.id, id);
  await writeFile(
    versionFile(lesson.id, id),
    JSON.stringify({ ...version, status: "running" }),
  );
  await mkdir(blocksFolder(lesson.id, id), { recursive: true });
  await writeFile(
    path.join(blocksFolder(lesson.id, id), "0.sending.json"),
    JSON.stringify({ key: "unknown", at: Date.now() }),
  );
  const [listed] = await listLessonAudio(lesson);
  assert.equal(listed.status, "failed");
  assert.match(listed.error!, /Préparation interrompue/);
  assert.match(listed.error!, /Du crédit a peut-être été utilisé/);
  await unlink(path.join(blocksFolder(lesson.id, id), "0.sending.json"));
});

test("a male narrator's recording stays readable and resumable like any other", async () => {
  const lesson = lessonRow({ sentences: [{ frenchText: narrate(1) }] });
  const fake = fakeVoice();
  await assert.rejects(
    quoteLessonAudio(lesson, premium, {
      narrator: "male",
      client: fake.client,
      generator: quiet,
    }),
    /Choisissez une voix française/,
    "a voice must match the narrator",
  );
  const { version } = await quoteLessonAudio(
    lesson,
    { ...premium, voices: { narrator: "maleFr" } },
    { narrator: "male", client: fake.client, generator: quiet },
  );
  assert.equal((await listLessonAudio(lesson))[0].id, version.id);
  await run(lesson, version.id);
  assert.equal((await readVersion(lesson.id, version.id)).status, "ready");
});

// ---------- Ownership ----------

test("a lesson and an attempt with the same id never see each other's recordings", async () => {
  const shared = `shared-${randomUUID()}`;
  const lesson = lessonRow({ id: shared });
  const fake = fakeVoice();
  const forLesson = await quoteLessonAudio(lesson, premium, {
    client: fake.client,
    generator: quiet,
  });
  const forAttempt = await quoteActivityAudio(
    shared,
    resumeExercise,
    resumeChoice,
    fake.client,
    "openai",
    quiet,
  );
  assert.deepEqual(
    (await listLessonAudio(lesson)).map((version) => version.id),
    [forLesson.version.id],
  );
  assert.deepEqual(
    (await listActivityAudio(shared, resumeExercise)).map((version) => version.id),
    [forAttempt.version.id],
  );
  await assert.rejects(startLessonAudio(lesson, forAttempt.version.id, fake.client));
  await assert.rejects(
    startActivityAudio(shared, resumeExercise, forLesson.version.id, fake.client),
  );
});

test("an activity's recording is still saved under its old names with its old fields", async () => {
  const attemptId = `old-names-${randomUUID()}`;
  const fake = fakeVoice();
  const { version } = await quoteActivityAudio(
    attemptId,
    resumeExercise,
    resumeChoice,
    fake.client,
    "openai",
    quiet,
  );
  const folder = path.join(listeningAudioDir, "versions", digest(attemptId));
  const saved = JSON.parse(readFileSync(path.join(folder, `${version.id}.json`), "utf8"));
  assert.equal(saved.attemptId, attemptId);
  assert.equal("lessonId" in saved, false);
  assert.deepEqual(Object.keys(saved).slice(0, 3), ["id", "attemptId", "provider"]);
  await startActivityAudio(attemptId, resumeExercise, version.id, fake.client);
  await waitForActivityAudioJobs();
  const ready = JSON.parse(readFileSync(path.join(folder, `${version.id}.json`), "utf8"));
  assert.equal(ready.status, "ready");
  assert.equal(ready.audio.id, digest([attemptId, version.id]));
  assert.ok(existsSync(path.join(listeningAudioDir, `${ready.audio.id}.wav`)));
});

test("option clips are cut only from the script that has them, not from an older one without", async () => {
  const option = { speakerId: "narrator", text: "Une façon de le dire." };
  const plain = lessonAudioExercise({
    title: "T",
    sentences: [{ frenchText: "Une phrase." }, { frenchText: "Une autre." }],
  });
  const withOption = {
    ...plain,
    turns: [...plain.turns, { ...plain.turns[0], text: option.text }],
  };
  const source: AudioVersionSource = {
    owner: { kind: "attempt", id: `options-${randomUUID()}` },
    scripts: [withOption, plain],
    options: [option],
    purpose: "activity-conversation",
  };
  const made = async (script: typeof plain) => {
    const { version } = await quoteAudioVersion(source, script, {
      provider: "standard",
      voices: {},
      maxCredits: 1000,
    });
    await startAudioVersion(source, version.id);
    await waitForActivityAudioJobs();
    return (await listAudioVersions(source)).find((item) => item.id === version.id)!;
  };
  assert.deepEqual(
    (await made(withOption)).audio!.extras?.map((extra) => extra.text),
    [option.text],
  );
  assert.equal((await made(plain)).audio!.extras, undefined);
});

test("a version saved by the earlier app, with no lesson field, is read as the attempt's", async () => {
  const attemptId = `earlier-${randomUUID()}`;
  const fake = fakeVoice();
  const { version } = await quoteActivityAudio(
    attemptId,
    resumeExercise,
    resumeChoice,
    fake.client,
    "openai",
    quiet,
  );
  const [listed] = await listActivityAudio(attemptId, resumeExercise);
  assert.equal(listed.id, version.id);
  assert.equal(listed.attemptId, attemptId);
});

test("deleting a lesson's recording removes its own files and nothing else", async () => {
  const lesson = lessonRow({ sentences: [{ frenchText: "Une phrase." }] });
  const made = [];
  for (let index = 0; index < 2; index++) {
    const { version } = await quoteLessonAudio(lesson, {
      provider: "standard",
      voices: {},
      maxCredits: 1000,
    });
    await startLessonAudio(lesson, version.id);
    await waitForActivityAudioJobs();
    made.push(version.id);
  }
  const [first, second] = made;
  const firstWav = path.join(listeningAudioDir, `${digest(["lesson", lesson.id, first])}.wav`);
  const secondWav = path.join(listeningAudioDir, `${digest(["lesson", lesson.id, second])}.wav`);
  assert.ok(existsSync(firstWav));
  const note = path.join(lessonFolder(lesson.id), "notes.txt");
  writeFileSync(note, "keep me");
  await deleteLessonAudio(lesson, first);
  assert.equal(existsSync(firstWav), false);
  assert.equal(existsSync(versionFile(lesson.id, first)), false);
  assert.ok(existsSync(secondWav));
  assert.deepEqual(
    (await listLessonAudio(lesson)).map((version) => version.id),
    [second],
  );
  assert.ok((await readdir(lessonFolder(lesson.id))).includes("notes.txt"));
  await unlink(note);
});

// ---------- The route ----------

async function dbLesson(data: { audioUrl?: string; analysisStatus?: string } = {}) {
  const row = await db.lesson.create({
    data: {
      title: "Leçon pour la voix",
      sourceType: "text",
      rawText: "Première phrase.\n\nDeuxième phrase.",
      analysisStatus: "ready",
      ...data,
      sentences: {
        create: [
          { orderIndex: 1, frenchText: "Deuxième phrase.", englishText: "" },
          { orderIndex: 0, frenchText: "Première phrase.", englishText: "" },
        ],
      },
    },
  });
  return row.id;
}
const url = (id: string) => `http://localhost/api/lessons/${id}/audio`;
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (id: string, body: object, headers: Record<string, string> = {}) =>
  POST(
    new Request(url(id), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
    params(id),
  );
const freeChoice = { provider: "standard", voices: {} };

test("route: a real lesson goes from no voice to a ready one, reads its sentences in order, and keeps its real audio", async () => {
  const audioUrl = "/uploads/audio/real.mp3";
  const id = await dbLesson({ audioUrl });
  try {
    const empty = await (await GET(new Request(url(id)), params(id))).json();
    assert.deepEqual(empty, { versions: [], blocker: null });
    const quote = await post(id, {
      action: "quote",
      aiProvider: "openai",
      choice: freeChoice,
    });
    assert.equal(quote.status, 200);
    const { version } = await quote.json();
    const started = await post(id, { action: "generate", id: version.id });
    assert.equal(started.status, 200);
    assert.equal((await started.json()).version.choice, undefined);
    await waitForActivityAudioJobs();
    assert.deepEqual(rendered, ["Première phrase.", "Deuxième phrase."]);
    const listed = await (await GET(new Request(url(id)), params(id))).json();
    assert.equal(listed.versions[0].status, "ready");
    const row = await db.lesson.findUniqueOrThrow({ where: { id } });
    assert.equal(row.audioUrl, audioUrl, "the real audio stays the lesson's");
    const state = await post(id, { action: "resume-state", id: version.id });
    assert.equal((await state.json()).total, 2);
    const removed = await post(id, { action: "delete", id: version.id });
    assert.equal(removed.status, 200);
    const again = await (await GET(new Request(url(id)), params(id))).json();
    assert.deepEqual(again.versions, []);
    assert.equal(
      (await db.lesson.findUniqueOrThrow({ where: { id } })).audioUrl,
      audioUrl,
    );
  } finally {
    await db.lesson.delete({ where: { id } });
  }
});

test("route: says why a lesson can't have a voice yet, and refuses another origin, a bad id and an unknown action", async () => {
  const id = await dbLesson({ analysisStatus: "pending" });
  try {
    const listed = await (await GET(new Request(url(id)), params(id))).json();
    assert.match(listed.blocker, /Attendez/);
    const quote = await post(id, {
      action: "quote",
      aiProvider: "openai",
      choice: freeChoice,
    });
    assert.ok(quote.status >= 400);
    assert.match((await quote.json()).error, /Attendez/);
    const foreign = await post(
      id,
      { action: "quote", aiProvider: "openai", choice: freeChoice },
      { Origin: "https://evil.example", Host: "localhost" },
    );
    assert.ok(foreign.status >= 400);
    assert.match((await foreign.json()).error, /Origine/);
    assert.ok((await post(id, { action: "generate", id: "../../etc" })).status >= 400);
    assert.ok((await post(id, { action: "nope", id: randomUUID() })).status >= 400);
    assert.equal(existsSync(lessonFolder(id)), false, "nothing was saved");
  } finally {
    await db.lesson.delete({ where: { id } });
  }
  const missing = await GET(new Request(url("missing")), params("missing"));
  assert.ok(missing.status >= 400);
});

test("route: agreeing to pay again is only ever an explicit true", async () => {
  const row = await db.lesson.create({
    data: {
      title: "Leçon payante",
      sourceType: "text",
      rawText: "Texte.",
      analysisStatus: "ready",
      sentences: {
        create: Array.from({ length: BLOCK_COUNT }, (_, orderIndex) => ({
          orderIndex,
          frenchText: narrate(orderIndex + 1),
          englishText: "",
        })),
      },
    },
    include: { sentences: { orderBy: { orderIndex: "asc" } } },
  });
  const { id: lessonId } = row;
  try {
    const { id } = await premiumVersion({}, row);
    await run(row, id, { onBlock: (block) => (block === 3 ? "reset" : undefined) });
    const state = await post(lessonId, { action: "resume-state", id });
    assert.deepEqual(await state.json(), {
      received: 2,
      payAgain: "may-be-paid",
      total: BLOCK_COUNT,
    });
    // The learner has confirmed the cost (8.5): what is left to test here is the yes to paying again.
    const confirmedCredits = (await readVersion(lessonId, id)).estimatedCredits;
    for (const payAgain of [undefined, false, "true", 1]) {
      const refused = await post(lessonId, { action: "generate", id, payAgain, confirmedCredits });
      assert.equal(refused.ok, false, `payAgain ${String(payAgain)} is not a yes`);
      assert.match((await refused.json()).error, /peut-être déjà été payée/);
      assert.equal((await readVersion(lessonId, id)).status, "failed");
    }
    // With a yes it goes on to send, and this test process has no key: refused before any request.
    const agreed = await post(lessonId, { action: "generate", id, payAgain: true, confirmedCredits });
    assert.equal(agreed.ok, true);
    await waitForActivityAudioJobs();
    const version = await readVersion(lessonId, id);
    assert.equal(version.status, "failed");
    assert.doesNotMatch(version.error, /peut-être déjà été payée/);
  } finally {
    await db.lesson.delete({ where: { id: lessonId } });
  }
});

// ---------- The audio file ----------

test("the audio route serves the part asked for, so a player can jump to any sentence", async () => {
  const id = digest(`range-${randomUUID()}`);
  const bytes = Buffer.from(Array.from({ length: 100 }, (_, index) => index));
  const file = path.join(listeningAudioDir, `${id}.wav`);
  await mkdir(listeningAudioDir, { recursive: true });
  await writeFile(file, bytes);
  const get = (range?: string) =>
    AUDIO(
      new Request("http://localhost/x", range ? { headers: { range } } : undefined),
      { params: Promise.resolve({ id }) },
    );
  try {
    const whole = await get();
    assert.equal(whole.status, 200);
    assert.equal(whole.headers.get("Accept-Ranges"), "bytes");
    assert.equal(whole.headers.get("Content-Length"), "100");
    assert.equal(whole.headers.get("Content-Type"), "audio/wav");
    assert.match(whole.headers.get("Cache-Control")!, /immutable/);
    assert.ok(Buffer.from(await whole.arrayBuffer()).equals(bytes));

    const middle = await get("bytes=10-19");
    assert.equal(middle.status, 206);
    assert.equal(middle.headers.get("Content-Range"), "bytes 10-19/100");
    assert.equal(middle.headers.get("Content-Length"), "10");
    assert.ok(Buffer.from(await middle.arrayBuffer()).equals(bytes.subarray(10, 20)));

    const open = await get("bytes=95-");
    assert.equal(open.headers.get("Content-Range"), "bytes 95-99/100");
    const tail = await get("bytes=-5");
    assert.equal(tail.headers.get("Content-Range"), "bytes 95-99/100");
    const past = await get("bytes=90-500");
    assert.equal(past.headers.get("Content-Range"), "bytes 90-99/100");

    for (const bad of ["bytes=100-", "bytes=abc", "bytes=-", "bytes=20-10"]) {
      const refused = await get(bad);
      assert.equal(refused.status, 416, bad);
      assert.equal(refused.headers.get("Content-Range"), "bytes */100");
    }
  } finally {
    await unlink(file);
  }
  assert.equal((await get()).status, 404, "a missing file is still a 404");
  const badId = await AUDIO(new Request("http://localhost/x"), {
    params: Promise.resolve({ id: "../../secret" }),
  });
  assert.equal(badId.status, 404);
});
