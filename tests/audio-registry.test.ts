// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { activityAudioExercise } from "../src/lib/activity-audio-exercise";
import { appVoiceEngine } from "../src/lib/audio/app-voice-provider";
import {
  APP_VOICES,
  AUDIO_PROVIDER_IDS,
  NEWS_IDENTITY_MODEL_KEY,
  PREMIUM_PURPOSES,
  PREMIUM_VOICE,
} from "../src/lib/audio/config";
import { elevenLabsProvider } from "../src/lib/audio/elevenlabs-provider";
import { audioProvider } from "../src/lib/audio/registry";
import { blocksCredits } from "../src/lib/audio/blocks";
import {
  createLabRun,
  readLabRun,
  waitForLabRuns,
} from "../src/lib/server/audio-lab";
import type { AudioQuoteRequest, PremiumPurpose } from "../src/lib/audio/types";
import { labProfiles, type LabScenario } from "../src/lib/audio-lab";
import {
  activityAudioScenario,
  deleteActivityAudio,
  listActivityAudio,
  quoteActivityAudio,
  recordActivityAudioLines,
} from "../src/lib/server/activity-audio-versions";
import {
  ElevenAudioError,
  elevenTimers,
} from "../src/lib/server/elevenlabs-errors";
import { listeningAudioDir } from "../src/lib/server/listening-audio";
import { prepareSessionListeningAudio } from "../src/lib/server/listening-session-audio";
import { listeningExerciseSchema } from "../src/lib/schedule/listening-content";
import { listeningExercise } from "./fixtures/listening-activity";
import { fakeRender, pcmFor } from "./helpers/audio-golden-render";
import { listeningWav } from "./helpers/audio-golden-wav";

const sha = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const digest = (value: unknown) => sha(JSON.stringify(value));

const waits: number[] = [];
beforeEach(() => {
  waits.length = 0;
  elevenTimers.sleep = async (ms) => {
    waits.push(ms);
  };
  elevenTimers.jitter = () => 0;
});

const exercise = listeningExerciseSchema.parse(listeningExercise);
const scenario = activityAudioScenario(exercise);
const voices = { lea: "femaleFr", marc: "maleFr" };
const quoteRequest: AudioQuoteRequest = {
  castSeed: "registry-test",
  speakers: exercise.speakers,
  scenario,
  voices,
  maxCredits: 20000,
};

/** The real SDK client over a replaced `fetch`: nothing can leave this machine. */
function fakeEleven(options: { statuses?: number[]; badTiming?: boolean } = {}) {
  const paid: Record<string, any>[] = [];
  const free: string[] = [];
  const client = new ElevenLabsClient({
    apiKey: "sk_fake_registry",
    maxRetries: 0,
    fetch: async (input, init) => {
      const url = String(input);
      if (url.includes("/text-to-dialogue")) {
        const body = JSON.parse(String(init?.body));
        paid.push(body);
        const status =
          options.statuses?.[
            Math.min(paid.length - 1, options.statuses.length - 1)
          ];
        if (status && status !== 200)
          return new Response(
            JSON.stringify({ detail: { message: "private" } }),
            { status, headers: { "Content-Type": "application/json" } },
          );
        const rows = body.inputs as { voice_id: string; text: string }[];
        return Response.json(
          {
            audio_base64: pcmFor(rows[0].text, 48000 * rows.length).toString(
              "base64",
            ),
            voice_segments: rows.map((row, index) => ({
              voice_id: row.voice_id,
              start_time_seconds: index,
              end_time_seconds: index + 0.8,
              character_start_index: 0,
              character_end_index: 1,
              dialogue_input_index: options.badTiming ? 99 : index,
            })),
          },
          { headers: { "request-id": "req-1", "character-cost": "77" } },
        );
      }
      free.push(url);
      if (url.includes("/subscription"))
        return Response.json({
          character_limit: 500000,
          character_count: 0,
          tier: "starter",
          max_credit_limit_extension: 0,
          can_extend_character_limit: false,
          allowed_to_extend_character_limit: false,
          voice_slots_used: 2,
          professional_voice_slots_used: 0,
          professional_voice_slots_used_in_workspace: 0,
          voice_limit: 10,
          voice_add_edit_counter: 0,
          professional_voice_limit: 0,
          can_extend_voice_limit: false,
          can_use_instant_voice_cloning: false,
          can_use_professional_voice_cloning: false,
          current_overage: { amount: "0", currency: "usd" },
          status: "active",
          open_invoices: [],
          has_open_invoices: false,
        });
      if (url.includes("/models"))
        return Response.json([
          {
            model_id: PREMIUM_VOICE.modelId,
            name: "Eleven v4",
            can_do_text_to_speech: true,
            languages: [{ language_id: "fr", name: "French" }],
            model_rates: {
              character_cost_multiplier: 1,
              cost_discount_multiplier: 1,
            },
          },
        ]);
      if (url.includes("/v2/voices"))
        return Response.json({
          voices: [
            {
              voice_id: "femaleFr",
              name: "Française",
              labels: { gender: "female", language: "fr" },
            },
            {
              voice_id: "maleFr",
              name: "Français",
              labels: { gender: "male", language: "fr" },
            },
          ],
          has_more: false,
          total_count: 2,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return { client, paid, free };
}

const line = (text: string) => ({ text, voiceId: "femaleFr" });
const oneLine: LabScenario = { ...scenario, turns: scenario.turns.slice(0, 1) };

test("the registry names every engine a version can store, and refuses anything else", () => {
  assert.deepEqual(
    [...AUDIO_PROVIDER_IDS],
    ["elevenlabs", "local-natural", "local-design", "standard"],
  );
  for (const id of AUDIO_PROVIDER_IDS) assert.equal(audioProvider(id).id, id);
  assert.equal(audioProvider("elevenlabs").paid, true);
  for (const id of ["local-natural", "local-design", "standard"])
    assert.equal(audioProvider(id).paid, false, id);
  for (const id of ["legacy", "toString", "", "constructor"])
    assert.throws(() => audioProvider(id), /Moteur audio inconnu/, id);
});

test("each app voice reads the same capability and voice pool as before", () => {
  assert.equal(APP_VOICES["local-natural"].profile, "qwen-custom-natural");
  assert.equal(APP_VOICES["local-design"].profile, "qwen-design");
  assert.equal(APP_VOICES.standard.profile, "edge");
  for (const { profile } of Object.values(APP_VOICES))
    assert.ok(labProfiles.some((item) => item.id === profile), profile);
});

test("choosing a provider opens nothing: no key is read and no request is sent", async () => {
  // No key exists in the isolated test folder, so opening the paid client would throw.
  const provider = audioProvider("elevenlabs");
  assert.equal(provider.paid, true);
  await assert.rejects(provider.quote(quoteRequest), { name: "ElevenAudioError" });
});

test("quote, listVoices and currentCost never spend", async () => {
  const fake = fakeEleven();
  const provider = elevenLabsProvider(fake.client);
  const quote = await provider.quote(quoteRequest);
  assert.ok(quote.blocks.length > 0);
  assert.ok(quote.estimatedCredits > 0);
  assert.equal((await provider.listVoices()).length, 2);
  const cost = await provider.currentCost(quote.blocks);
  assert.equal(cost.credits, quote.estimatedCredits);
  assert.equal(fake.paid.length, 0);
  assert.ok(fake.free.length > 0);
  assert.ok(fake.free.every((url) => !url.includes("/text-to-")));
});

test("an activity's quote sends no paid request, for any engine, and an app voice opens no account", async () => {
  const fake = fakeEleven();
  await quoteActivityAudio(
    `registry-quote-${randomUUID()}`,
    exercise,
    { provider: "elevenlabs", voices, maxCredits: 20000 },
    fake.client,
    "openai",
    async () => JSON.stringify({ cues: [] }),
  );
  assert.equal(fake.paid.length, 0);
  // An app voice costs nothing and asks for no client: a call to `fetch` would throw here.
  const app = audioProvider("standard");
  assert.deepEqual(await app.currentCost([[line("Bonjour")]]), { credits: 0 });
  assert.equal(app.planBlocks({
    saved: [],
    turns: [{ speakerId: "lea", text: "Bonjour" }, { speakerId: "marc", text: "Salut" }],
    voices: { lea: "a", marc: "b" },
  }).length, 2);
  const list = await app.listVoices();
  assert.ok(list.length > 0);
  assert.ok(list.every((voice) => (voice as { engine?: string }).engine === "edge"));
});

test("one block sends the settings from config, through the real client", async () => {
  const fake = fakeEleven();
  const made = await elevenLabsProvider(fake.client).synthesizeBlock({
    purpose: "activity-conversation",
    inputs: [line(oneLine.turns[0].text)],
    scenario: oneLine,
    voices,
  });
  assert.equal(fake.paid.length, 1);
  const body = fake.paid[0];
  assert.equal(body.model_id, "eleven_v4");
  assert.equal(body.language_code, "fr");
  assert.deepEqual(body.settings, { stability: 0.5, similarity: 0.8 });
  assert.equal(made.requestId, "req-1");
  assert.equal(made.chargedCredits, 77);
  assert.equal(made.segments.length, 1);
  assert.equal(made.duration, made.pcm.length / 48000);
});

test("the paid voice's permitted uses are exactly these, and it refuses any other before sending", async () => {
  assert.deepEqual(
    [...PREMIUM_PURPOSES],
    [
      "activity-conversation",
      "news-topic",
      "settings-trial",
      "speaking-chosen-line",
      "lesson-text",
    ],
  );
  const fake = fakeEleven();
  const provider = elevenLabsProvider(fake.client);
  for (const purpose of [
    "options",
    "answer-option",
    "expression",
    "single-word",
    "instructions",
    "word-card",
    "",
  ])
    await assert.rejects(
      provider.synthesizeBlock({
        purpose: purpose as PremiumPurpose,
        inputs: [line("Bonjour")],
      }),
      /réservée à la conversation ou au sujet principal/,
      purpose,
    );
  assert.equal(fake.paid.length, 0);
});

test("a paid reply reaches the caller before it is checked, so a bad one is kept, not paid for again", async () => {
  const fake = fakeEleven({ badTiming: true });
  const order: string[] = [];
  let charged: number | undefined;
  await assert.rejects(
    elevenLabsProvider(fake.client).synthesizeBlock({
      purpose: "activity-conversation",
      inputs: [line(oneLine.turns[0].text)],
      scenario: oneLine,
      voices,
      onPaidReply: async (paid) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        charged = paid.chargedCredits;
        order.push(paid.reply.audioBase64 ? "kept" : "empty");
      },
    }),
    /repères de dialogue reçus de la voix premium/,
  );
  assert.deepEqual(order, ["kept"]);
  assert.equal(charged, 77);
  assert.equal(fake.paid.length, 1);
});

test("the repeat rule stays: only a 503 repeats a paid block, and at most twice", async () => {
  const send = (statuses: number[]) => {
    const fake = fakeEleven({ statuses });
    return {
      fake,
      run: elevenLabsProvider(fake.client).synthesizeBlock({
        purpose: "activity-conversation",
        inputs: [line("Bonjour à tous.")],
      }),
    };
  };
  const busy = send([503, 503, 200]);
  await busy.run;
  assert.equal(busy.fake.paid.length, 3);
  assert.deepEqual(waits, [1500, 4000]);

  const kept = send([503]);
  await assert.rejects(kept.run, (error: ElevenAudioError) => {
    assert.equal(error.kind, "transient");
    return true;
  });
  assert.equal(kept.fake.paid.length, 3);

  for (const [status, kind, unknown] of [
    [500, "transient", true],
    [408, "transient", true],
    [429, "rate-limit", false],
    [401, "auth", false],
    [402, "no-credits", false],
    [422, "rejected", false],
  ] as const) {
    const once = send([status]);
    await assert.rejects(once.run, (error: ElevenAudioError) => {
      assert.ok(error instanceof ElevenAudioError, String(status));
      assert.equal(error.kind, kind, String(status));
      assert.equal(error.outcomeUnknown, unknown, String(status));
      return true;
    });
    assert.equal(once.fake.paid.length, 1, String(status));
  }
});

test("settings wording goes with the settings surface; learners never see the name", async () => {
  const say = async (surface?: "settings") => {
    const fake = fakeEleven({ statuses: [429] });
    return elevenLabsProvider(fake.client)
      .synthesizeBlock({
        purpose: "settings-trial",
        inputs: [line("Bonjour")],
        surface,
      })
      .catch((error: Error) => error.message);
  };
  assert.match(String(await say("settings")), /ElevenLabs/);
  assert.doesNotMatch(String(await say()), /ElevenLabs/);
});

test("a block can be sent alone, so a later wrapper retries from the first missing one", async () => {
  // The shape 8.2 needs: five blocks, the third fails, retrying sends only three to five.
  const fake = fakeEleven({ statuses: [200, 200, 422, 200] });
  const provider = elevenLabsProvider(fake.client);
  const blocks = ["un", "deux", "trois", "quatre", "cinq"].map((word) => [
    line(`Bloc ${word}.`),
  ]);
  const send = (from: number) =>
    (async () => {
      for (const block of blocks.slice(from))
        await provider.synthesizeBlock({
          purpose: "activity-conversation",
          inputs: block,
        });
    })();
  await assert.rejects(send(0));
  assert.equal(fake.paid.length, 3);
  await send(2);
  assert.deepEqual(
    fake.paid.map((body) => body.inputs[0].text),
    [
      "Bloc un.",
      "Bloc deux.",
      "Bloc trois.",
      "Bloc trois.",
      "Bloc quatre.",
      "Bloc cinq.",
    ],
  );
});

test("an app voice renders one line and returns its timing, with the steady take only where it was", async () => {
  const calls: { options: Record<string, unknown>; delivery: Record<string, unknown> }[] = [];
  appVoiceEngine.render = fakeRender(calls) as typeof appVoiceEngine.render;
  const made = await audioProvider("local-natural").synthesizeBlock({
    purpose: "activity-conversation",
    inputs: [{ text: scenario.turns[1].text, voiceId: "qwen-natural-vivian" }],
    scenario,
    firstTurn: 1,
    workingDirectory: "elsewhere",
  });
  assert.equal(made.segments[0].speakerId, scenario.turns[1].speakerId);
  assert.equal(made.segments[0].turnIndex, 0);
  assert.equal(made.segments[0].end, made.duration);
  assert.equal(made.chargedCredits, undefined);
  assert.deepEqual(calls[0].options, {
    directory: "elsewhere",
    scope: "lab",
    labControl: { steady: true, take: 0 },
  });
  assert.equal(calls[0].delivery.exaggeration, 0.4);
  await audioProvider("standard").synthesizeBlock({
    purpose: "activity-conversation",
    inputs: [{ text: scenario.turns[0].text, voiceId: "fr-FR-DeniseNeural" }],
    scenario,
    workingDirectory: "elsewhere",
  });
  assert.deepEqual(calls[1].options, { directory: "elsewhere" });
});

test("credits are rounded up on each request, as the price is charged", () => {
  // 3 and 3 characters at half a credit: 2 + 2. Rounding only the sum would say 3.
  assert.equal(blocksCredits([[line("abc")], [line("abc")]], 0.5), 4);
  assert.equal(blocksCredits([[line("abc")], [line("abcd")]], 0.5), 4);
  // A character is counted as a person reads it, not as computer code units.
  assert.equal(blocksCredits([[line("é😀")]], 1), 2);
});

test("a failed trial on the settings page names the service; the saved run says what to do", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-registry-lab-"));
  const fake = fakeEleven({ statuses: [429] });
  const run = await createLabRun(
    {
      profileId: "elevenlabs-v4",
      scenarioId: "forgotten-bag",
      order: "dialogue",
      elevenlabs: {
        modelId: PREMIUM_VOICE.modelId,
        voices,
        stability: 0.5,
        maxCredits: 2000,
      },
    },
    {
      directory,
      elevenClient: async () => fake.client,
      availability: labProfiles.map((profile) => ({
        id: profile.id,
        available: true,
        reason: "Test",
      })),
    },
  );
  await waitForLabRuns();
  const saved = await readLabRun(run.id, directory);
  assert.equal(saved.status, "failed");
  assert.match(saved.error || "", /ElevenLabs reçoit trop de demandes/);
  assert.equal(fake.paid.length, 1);
});

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
const relative = (file: string) => file.split(path.sep).join("/");

test("one file can spend: the paid request exists nowhere but the provider", () => {
  const paidCalls = sourceFiles("src").filter((file) =>
    /textToDialogue|textToSpeech|convertWithTimestamps|speechToSpeech/.test(
      readFileSync(file, "utf8"),
    ),
  );
  assert.deepEqual(paidCalls.map(relative), [
    "src/lib/audio/elevenlabs-provider.ts",
  ]);
});

test("the model name and voice settings live in config, not in the code that uses them", () => {
  const literals = sourceFiles("src").filter((file) =>
    /eleven_v\d|similarity:\s*0\.|stability:\s*(0\.5|1)\b/.test(
      readFileSync(file, "utf8"),
    ),
  );
  assert.deepEqual(literals.map(relative), ["src/lib/audio/config.ts"]);
  // Frozen apart from the setting: it is part of the hash finding saved signatures.
  assert.equal(NEWS_IDENTITY_MODEL_KEY, "eleven_v4");
  const news = readFileSync("src/lib/server/news-audio.ts", "utf8");
  assert.match(news, /NEWS_IDENTITY_VERSION\}:\$\{NEWS_IDENTITY_MODEL_KEY\}:/);
});

test("the activity code holds no branch on one provider, except the chosen-line check", () => {
  const source = readFileSync("src/lib/server/activity-audio-versions.ts", "utf8");
  const branches = source
    .split(/\r?\n/)
    .filter((text) => /\.provider\s*(===|!==)|"(local-natural|local-design|standard)"/.test(text));
  assert.deepEqual(
    branches.map((text) => text.trim()),
    [
      'if (version.status !== "ready" || version.provider !== "elevenlabs" || !version.audio)',
    ],
  );
});

// tests/fixtures/audio-real-keys.json: real attempt and version ids with the file names that exist
// for them, read from a backup copy of french-prep-competences on 6 Nov 2026 (names only).
const real = JSON.parse(
  readFileSync("tests/fixtures/audio-real-keys.json", "utf8"),
) as {
  recordings: {
    attemptId: string;
    folder: string;
    versionId: string;
    audioId: string;
  }[];
  chosenLines: {
    attemptId: string;
    versionId: string;
    audioId: string;
    text: string;
    file: string;
  }[];
};

const stored = (
  attemptId: string,
  versionId: string,
  audioId: string,
  extra: Record<string, unknown> = {},
) => ({
  id: versionId,
  attemptId,
  provider: "elevenlabs",
  status: "ready",
  createdAt: "2026-10-01T10:00:00.000Z",
  stage: "Prêt",
  completed: 1,
  total: 1,
  estimatedCredits: 1,
  voiceNames: {},
  cues: [],
  // The field as saved today: the code must still accept this exact shape.
  exerciseHash: digest({
    speakers: activityAudioExercise(exercise).speakers,
    turns: activityAudioExercise(exercise).turns,
    dialoguePlan: activityAudioExercise(exercise).dialoguePlan,
    scene: activityAudioExercise(exercise).scene,
  }),
  choice: { provider: "elevenlabs", voices: { you: "voiceYou" }, maxCredits: 100 },
  scenario,
  inputs: [],
  audio: {
    id: audioId,
    url: `/api/scheduled-activities/audio/${audioId}`,
    duration: 1,
    segments: [],
    voices: {},
    voiceNames: {},
  },
  ...extra,
});

test("real saved recordings are still found under their real file names", async () => {
  assert.ok(real.recordings.length >= 18);
  for (const { attemptId, folder, versionId, audioId } of real.recordings) {
    const home = path.join(listeningAudioDir, "versions", folder);
    await mkdir(home, { recursive: true });
    await writeFile(
      path.join(home, `${versionId}.json`),
      JSON.stringify(stored(attemptId, versionId, audioId)),
    );
    await writeFile(path.join(listeningAudioDir, `${audioId}.json`), "{}");
    await writeFile(path.join(listeningAudioDir, `${audioId}.wav`), "x");
    const found = await listActivityAudio(attemptId, exercise);
    assert.ok(
      found.some((version) => version.id === versionId && version.audio?.id === audioId),
      `${attemptId}/${versionId} not found in its real folder`,
    );
    // Removing a version finds the recording by its real name, so the name is what the code computes.
    await deleteActivityAudio(attemptId, exercise, versionId);
    assert.equal(existsSync(path.join(listeningAudioDir, `${audioId}.wav`)), false);
    assert.equal(existsSync(path.join(listeningAudioDir, `${audioId}.json`)), false);
  }
});

test("a real chosen line is saved under the file name it really has", async () => {
  assert.ok(real.chosenLines.length >= 2);
  for (const item of real.chosenLines) {
    const home = path.join(listeningAudioDir, "versions", digest(item.attemptId));
    await mkdir(home, { recursive: true });
    await writeFile(
      path.join(home, `${item.versionId}.json`),
      JSON.stringify(stored(item.attemptId, item.versionId, item.audioId)),
    );
    const fake = fakeEleven();
    const view = await recordActivityAudioLines(
      item.attemptId,
      item.audioId,
      [{ speakerId: "you", text: item.text }],
      fake.client,
    );
    assert.equal(fake.paid.length, 1);
    assert.equal(view.chargedCredits, 77);
    assert.ok(existsSync(path.join(listeningAudioDir, `${item.file}.wav`)), item.file);
    assert.equal(view.audio?.extras?.[0].url.split("/").pop(), item.file);
  }
});

test("content-hash audio keeps its id and its session file", async () => {
  // Pinned on the code before Chunk 8.1. These two hashes find a listening recording from its
  // words and voices; if either moves, every saved one is orphaned.
  const directory = await mkdtemp(path.join(tmpdir(), "fp-content-hash-"));
  const audio = await prepareSessionListeningAudio(
    "registry-content-hash",
    exercise,
    {},
    {
      directory,
      renderTurn: (async (text: string) =>
        listeningWav(pcmFor(text, 24000))) as never,
    },
  );
  assert.equal(audio.id, CONTENT_ID);
  assert.deepEqual(readdirSync(path.join(directory, "sessions")), [
    `${SESSION_ID}.json`,
  ]);
  assert.ok(existsSync(path.join(directory, `${audio.id}.wav`)));
  const manifest = JSON.parse(
    await readFile(path.join(directory, `${audio.id}.json`), "utf8"),
  );
  assert.equal(manifest.id, CONTENT_ID);
});
const CONTENT_ID = "4ee82e1d73613aacf6e923b7a2f0687051d6a6017e5079f2b1257f3c35d1d37d";
const SESSION_ID = "a1ac1a0b085c41cbc89bf34f45e40628b0bf95f149bfab0a38c7e2560c08193b";
