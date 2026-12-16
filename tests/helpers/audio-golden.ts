// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Drives every saved-audio path with fake responses and returns what each one sent and saved.
 * tests/fixtures/audio-registry-golden.json was captured with this file on the code as it was
 * before Chunk 8.1 (commit 49918d5f), so comparing against it proves the provider registry changed
 * nothing: not one request body, saved field, file name or audio byte. No real call is possible:
 * every paid and free request goes through the real SDK client with a replaced `fetch`.
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { db } from "../../src/lib/db";
import { dataPath } from "../../src/lib/runtime-paths";
import { labProfiles, labScenarios } from "../../src/lib/audio-lab";
import { pcmFor } from "./audio-golden-render";
import { listeningAudioDir } from "../../src/lib/server/listening-audio";
import {
  listActivityAudio,
  quoteActivityAudio,
  recordActivityAudioLines,
  startActivityAudio,
  waitForActivityAudioJobs,
} from "../../src/lib/server/activity-audio-versions";
import {
  getNewsIdentity,
  newsAudioBytes,
  quoteNewsAudio,
  quoteNewsIdentity,
  startNewsAudio,
  waitForNewsAudioJobs,
} from "../../src/lib/server/news-audio";
import {
  createLabRun,
  readLabRun,
  waitForLabRuns,
} from "../../src/lib/server/audio-lab";
import { elevenTimers } from "../../src/lib/server/elevenlabs-errors";
import { easyNewsDailyDigestSpeechText } from "../../src/lib/easy-news-digest";
import { NEWS_IDENTITY_VERSION } from "../../src/lib/news-programme";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { listeningExercise } from "../fixtures/listening-activity";
import { tcfSpeakingExercise } from "../fixtures/speaking-activity";

const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
const digest = (value: unknown) => sha(JSON.stringify(value));

type FakeOptions = {
  rate?: number;
  remaining?: number;
  noRate?: boolean;
  /** Status of each paid request in turn; the last one repeats. */
  statuses?: readonly number[];
  badTiming?: boolean;
  aligned?: boolean;
  extraVoices?: Record<string, unknown>[];
};
function fakeEleven(options: FakeOptions = {}) {
  const paid: unknown[] = [];
  const free: string[] = [];
  const state = { rate: options.rate ?? 1 };
  const client = new ElevenLabsClient({
    apiKey: "sk_fake_golden",
    maxRetries: 0,
    fetch: async (input, init) => {
      const url = String(input);
      const address = url.replace(/^https?:\/\/[^/]+/, "");
      if (url.includes("/text-to-dialogue")) {
        const body = JSON.parse(String(init?.body));
        paid.push({ address, body });
        const status = options.statuses?.[
          Math.min(paid.length - 1, options.statuses.length - 1)
        ];
        if (status && status !== 200)
          return new Response(
            JSON.stringify({ detail: { message: "private sk_fake_golden" } }),
            { status, headers: { "Content-Type": "application/json" } },
          );
        const rows = body.inputs as { voice_id: string; text: string }[];
        const spoken = rows.map((row) => row.text).join(" ");
        return Response.json(
          {
            audio_base64: pcmFor(spoken, 48000 * rows.length).toString("base64"),
            ...(options.aligned
              ? {
                  normalized_alignment: {
                    characters: spoken.split(""),
                    character_start_times_seconds: spoken
                      .split("")
                      .map((_, i) => (i * rows.length) / spoken.length),
                    character_end_times_seconds: spoken
                      .split("")
                      .map((_, i) => ((i + 1) * rows.length) / spoken.length),
                  },
                }
              : {}),
            voice_segments: rows.map((row, index) => ({
              voice_id: row.voice_id,
              start_time_seconds: index,
              end_time_seconds: index + 0.8,
              character_start_index: 0,
              character_end_index: 1,
              dialogue_input_index: options.badTiming ? 99 : index,
            })),
          },
          {
            headers: {
              "request-id": `request-${paid.length}`,
              "character-cost": String(100 + paid.length),
            },
          },
        );
      }
      free.push(address);
      if (url.includes("/subscription"))
        return Response.json({
          character_limit: options.remaining ?? 500000,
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
            model_id: "eleven_v4",
            name: "Eleven v4",
            can_do_text_to_speech: true,
            languages: [{ language_id: "fr", name: "French" }],
            ...(options.noRate
              ? {}
              : {
                  model_rates: {
                    character_cost_multiplier: state.rate,
                    cost_discount_multiplier: 1,
                  },
                }),
          },
        ]);
      if (url.includes("/v2/voices"))
        return Response.json({
          voices: [
            {
              voice_id: "femaleFr",
              name: "Française",
              labels: { gender: "female", language: "fr", accent: "parisian" },
            },
            {
              voice_id: "maleFr",
              name: "Français",
              labels: { gender: "male", language: "fr", accent: "parisian" },
            },
            {
              voice_id: "englishVoice",
              name: "English",
              labels: { gender: "female", language: "en" },
            },
            ...(options.extraVoices || []),
          ],
          has_more: false,
          total_count: 3,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return { client, paid, free, state };
}

/** Random ids and times become fixed tokens; derived hashes are recomputed, so a change of formula shows. */
class Tokens {
  private map = new Map<string, string>();
  add(value: string, token: string) {
    if (!this.map.has(value)) this.map.set(value, token);
  }
  clean(text: string) {
    let out = text;
    for (const [value, token] of this.map) out = out.split(value).join(token);
    return out
      .replace(
        /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/g,
        "<uuid>",
      )
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, "<time>");
  }
  json(value: unknown) {
    return JSON.parse(this.clean(JSON.stringify(value ?? null)));
  }
}

async function folderFiles(
  folder: string,
  tokens: Tokens,
  skip: Set<string>,
  shared = skip.size > 0,
) {
  const out: Record<string, string> = {};
  for (const name of (await readdir(folder).catch(() => [] as string[])).sort()) {
    if (skip.has(name) || !/\.\w+$/.test(name)) continue;
    // Other test files write to this folder at the same time: keep what this case can name.
    if (shared && !tokens.clean(name).startsWith("<")) continue;
    const bytes = await readFile(path.join(folder, name));
    // A kept paid reply holds a whole recording: its hash is enough.
    out[tokens.clean(name)] =
      name.endsWith(".json") && !name.includes("-receipt-")
        ? tokens.clean(bytes.toString("utf8"))
        : `sha256:${sha(bytes)}`;
  }
  return Object.fromEntries(
    Object.entries(out).sort(([a], [b]) => a.localeCompare(b)),
  );
}

const refine = (cues: unknown[]) => async () => JSON.stringify({ cues });

const longTurn = (seed: string) =>
  `${seed} ${"Nous reprenons ce passage avec attention pour bien comprendre le projet. ".repeat(14)}`.trim();

function listeningFixture() {
  const base = listeningExerciseSchema.parse(listeningExercise);
  return {
    ...base,
    // A phone speaker, so the app's sound effect is part of the audio bytes.
    speakers: base.speakers.map((speaker) =>
      speaker.id === "marc"
        ? { ...speaker, channel: "phone" as const }
        : speaker,
    ),
    turns: [
      ...base.turns,
      // Long enough to split into a second paid block.
      { speakerId: "lea", text: longTurn("Premier passage.") },
      { speakerId: "marc", text: longTurn("Second passage.") },
      { speakerId: "lea", text: longTurn("Dernier passage.") },
    ],
  };
}

/** Each option clip's file name is recomputed from its formula: a changed formula leaves a raw hash. */
function addOptionTokens(
  tokens: Tokens,
  audioId: string,
  listing: { audio?: { extras?: { text: string }[] } }[],
) {
  for (const version of listing)
    for (const extra of version.audio?.extras || [])
      for (let turn = 0; turn < 200; turn++)
        tokens.add(
          digest([audioId, "learn-option", turn, extra.text]),
          `<option-${turn}>`,
        );
}

async function capture<T>(run: () => Promise<T>) {
  try {
    return { ok: await run() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export async function runAudioGolden(renderCalls: unknown[]) {
  const out: Record<string, unknown> = {};
  elevenTimers.sleep = async () => {};
  elevenTimers.jitter = () => 0;
  // Every app voice reads as installed: the real check needs Python and model folders.
  (
    globalThis as unknown as {
      audioLabState: { capabilities?: unknown };
    }
  ).audioLabState.capabilities = {
    at: Date.now() + 3600_000,
    value: labProfiles.map((profile) => ({
      id: profile.id,
      available: true,
      reason: "Test",
    })),
  };
  const exercise = listeningFixture();
  const voices = { lea: "femaleFr", marc: "maleFr" };
  const premium = {
    provider: "elevenlabs" as const,
    voices,
    maxCredits: 20000,
  };
  const cue = {
    turn: 1,
    triggerTurn: 0,
    tag: "warmly",
    before: exercise.turns[1].text,
    reason: "Répond avec chaleur à la demande de la cliente.",
  };

  const versionsDir = (attemptId: string) =>
    path.join(listeningAudioDir, "versions", digest(attemptId));
  const shared = async () =>
    new Set(await readdir(listeningAudioDir).catch(() => [] as string[]));

  async function premiumActivity(
    name: string,
    attemptId: string,
    input: typeof exercise | typeof tcfSpeakingExercise,
    choice: Parameters<typeof quoteActivityAudio>[2],
    fake: ReturnType<typeof fakeEleven>,
    cues: unknown[] = [],
  ) {
    const before = await shared();
    const tokens = new Tokens();
    tokens.add(digest(attemptId), "<attempt-folder>");
    const quote = await quoteActivityAudio(
      attemptId,
      input,
      choice,
      fake.client,
      "openai",
      refine(cues),
    );
    const id = quote.version.id;
    const audioId = digest([attemptId, id]);
    tokens.add(audioId, "<audio-id>");
    tokens.add(id, "<version-id>");
    const paidAfterQuote = fake.paid.length;
    const freeAfterQuote = [...fake.free];
    const quotedFile = tokens.clean(
      await readFile(path.join(versionsDir(attemptId), `${id}.json`), "utf8"),
    );
    await startActivityAudio(attemptId, input, id, fake.client);
    await waitForActivityAudioJobs();
    const listing = await listActivityAudio(attemptId, input);
    addOptionTokens(tokens, audioId, listing);
    out[name] = {
      paidAfterQuote,
      freeAfterQuote,
      quote: tokens.json(quote),
      quotedFile,
      paid: fake.paid,
      free: fake.free.slice(freeAfterQuote.length),
      listing: tokens.json(listing),
      versionFiles: await folderFiles(versionsDir(attemptId), tokens, new Set()),
      sharedFiles: await folderFiles(listeningAudioDir, tokens, before),
    };
    return { id, audioId, tokens, before };
  }

  // Two blocks, a sound effect, a director's cue, saved request ids and charges.
  await premiumActivity(
    "activity-premium",
    "golden-activity",
    exercise,
    premium,
    fakeEleven(),
    [cue],
  );

  // A speaking activity: its answer options are part of the paid script today.
  const speaking = fakeEleven();
  const speakingChoice = {
    provider: "elevenlabs" as const,
    voices: {},
    maxCredits: 20000,
  };
  const spoken = await premiumActivity(
    "speaking-premium",
    "golden-speaking",
    tcfSpeakingExercise,
    speakingChoice,
    speaking,
  );
  // One line a learner chose, recorded on request with the voices of that version.
  const paidBefore = speaking.paid.length;
  const line = {
    speakerId: "you",
    text: "Une autre façon de répondre, choisie par la personne.",
  };
  const beforeLine = await shared();
  const recorded = await recordActivityAudioLines(
    "golden-speaking",
    spoken.audioId,
    [line, line],
    speaking.client,
  );
  spoken.tokens.add(
    sha(`${spoken.id}:${line.speakerId}:${line.text}`),
    "<chosen-line>",
  );
  out["speaking-chosen-line"] = {
    paid: speaking.paid.slice(paidBefore),
    view: spoken.tokens.json(recorded),
    sharedFiles: await folderFiles(listeningAudioDir, spoken.tokens, beforeLine),
    again: spoken.tokens.json(
      await recordActivityAudioLines(
        "golden-speaking",
        spoken.audioId,
        [line],
        speaking.client,
      ),
    ),
    paidAfterSecondAsk: speaking.paid.length,
  };

  // Refusals before any spending, in their exact words.
  const refusals: Record<string, unknown> = {};
  for (const [name, attemptId, choice, fake] of [
    ["no-rate", "golden-r1", premium, fakeEleven({ noRate: true })],
    ["over-cap", "golden-r2", { ...premium, maxCredits: 5 }, fakeEleven()],
    ["no-balance", "golden-r3", premium, fakeEleven({ remaining: 5 })],
    [
      "english-voice",
      "golden-r4",
      { ...premium, voices: { ...voices, lea: "englishVoice" } },
      fakeEleven(),
    ],
    [
      "wrong-gender",
      "golden-r5",
      { ...premium, voices: { lea: "maleFr", marc: "maleFr" } },
      fakeEleven(),
    ],
    [
      "excluded-voice",
      "golden-r6",
      { ...premium, voices: { ...voices, lea: "gaelle" } },
      fakeEleven({
        extraVoices: [
          {
            voice_id: "gaelle",
            name: "Gaëlle",
            labels: { gender: "female", language: "fr" },
          },
        ],
      }),
    ],
    [
      "same-voice-twice",
      "golden-r7",
      {
        ...premium,
        voices: { lea: "femaleFr", marc: "femaleFr" },
      },
      fakeEleven(),
    ],
  ] as const) {
    const result = await capture(() =>
      quoteActivityAudio(
        attemptId,
        exercise,
        choice,
        fake.client,
        "openai",
        refine([]),
      ),
    );
    refusals[name] = {
      error: "error" in result ? result.error : "no error",
      paid: fake.paid.length,
      free: fake.free,
    };
  }
  refusals["no-key"] = await capture(() =>
    quoteActivityAudio(
      "golden-r8",
      exercise,
      premium,
      undefined,
      "openai",
      refine([]),
    ),
  );
  out["activity-refusals"] = refusals;

  // The reply did not check out: the paid reply, charge and request id stay on disk.
  await premiumActivity(
    "activity-bad-timing",
    "golden-bad-timing",
    exercise,
    premium,
    fakeEleven({ badTiming: true }),
  );
  // The service refuses: one attempt, the saved error says why, nothing repeated.
  await premiumActivity(
    "activity-rate-limit",
    "golden-rate-limit",
    exercise,
    premium,
    fakeEleven({ statuses: [429] }),
  );
  // 503 twice, then fine: the single request is repeated, a finished block is not.
  await premiumActivity(
    "activity-busy-then-fine",
    "golden-busy",
    exercise,
    premium,
    fakeEleven({ statuses: [200, 503, 503, 200] }),
  );
  // 500 on the second block: outcome unknown, so never repeated.
  await premiumActivity(
    "activity-500",
    "golden-500",
    exercise,
    premium,
    fakeEleven({ statuses: [200, 500] }),
  );

  // The price rose between the estimate and the start: nothing is paid.
  {
    const fake = fakeEleven();
    const attemptId = "golden-price";
    const quote = await quoteActivityAudio(
      attemptId,
      exercise,
      premium,
      fake.client,
      "openai",
      refine([]),
    );
    fake.state.rate = 2;
    await startActivityAudio(attemptId, exercise, quote.version.id, fake.client);
    await waitForActivityAudioJobs();
    const tokens = new Tokens();
    tokens.add(quote.version.id, "<version-id>");
    out["activity-price-rose"] = {
      paid: fake.paid,
      listing: tokens.json(await listActivityAudio(attemptId, exercise)),
    };
  }

  // The three app voices: no account, no client, one block per line.
  for (const provider of ["standard", "local-natural", "local-design"] as const)
    for (const [suffix, input, chosen] of [
      ["", exercise, {}],
      [
        "-speaking",
        tcfSpeakingExercise,
        {},
      ],
    ] as const) {
      const attemptId = `golden-${provider}${suffix}`;
      const name = `app-${provider}${suffix}`;
      const before = await shared();
      const tokens = new Tokens();
      tokens.add(digest(attemptId), "<attempt-folder>");
      const started = renderCalls.length;
      const quote = await capture(() =>
        quoteActivityAudio(
          attemptId,
          input,
          { provider, voices: chosen, maxCredits: 1000 },
          undefined,
          "openai",
          async () => {
            throw new Error("An app voice must not call the voice director.");
          },
        ),
      );
      if ("error" in quote) {
        out[name] = { quoteError: quote.error };
        continue;
      }
      const id = quote.ok.version.id;
      tokens.add(digest([attemptId, id]), "<audio-id>");
      tokens.add(id, "<version-id>");
      tokens.add(listeningAudioDir, "<listening>");
      tokens.add(listeningAudioDir.replaceAll("\\", "\\\\"), "<listening>");
      const quotedFile = tokens.clean(
        await readFile(path.join(versionsDir(attemptId), `${id}.json`), "utf8"),
      );
      await startActivityAudio(attemptId, input, id);
      await waitForActivityAudioJobs();
      addOptionTokens(
        tokens,
        digest([attemptId, id]),
        await listActivityAudio(attemptId, input),
      );
      out[name] = {
        quote: tokens.json(quote.ok),
        quotedFile,
        calls: tokens.json(renderCalls.slice(started)),
        listing: tokens.json(await listActivityAudio(attemptId, input)),
        versionFiles: await folderFiles(versionsDir(attemptId), tokens, new Set()),
        sharedFiles: await folderFiles(listeningAudioDir, tokens, before),
      };
    }
  // An app voice refuses a same-gender pair it cannot cast, and an unavailable engine.
  out["app-wrong-voice"] = await capture(() =>
    quoteActivityAudio(
      "golden-app-refuse",
      exercise,
      { provider: "standard", voices: { lea: "nope" }, maxCredits: 1000 },
      undefined,
      "openai",
    ),
  );

  // News: one voice, its own settings, and its own wording.
  const dateKey = "2997-11-02";
  const newsDigest = {
    headline: "Les projets de la ville",
    subtitle: "Un journal en français facile.",
    introduction: "La ville prépare de nouveaux espaces pour les habitants.",
    sections: [
      {
        sourceIndex: 1,
        summary:
          "Les équipes travaillent ensemble pour améliorer les déplacements du quotidien.",
      },
    ],
    closing: "À demain pour une nouvelle édition.",
  };
  await db.newsDailyDigest.deleteMany({ where: { dateKey } });
  await db.newsDailyDigest.create({
    data: {
      dateKey,
      sourceHash: "golden-news",
      contentText: JSON.stringify(newsDigest),
    },
  });
  const sourceScript = easyNewsDailyDigestSpeechText(newsDigest);
  for (const [name, stability, fakeOptions] of [
    ["news-steady", 1, { aligned: true }],
    ["news-natural", 0.5, {}],
    ["news-bad-timing", 1, { badTiming: true }],
    ["news-low-balance", 1, { remaining: 3 }],
    ["news-rate-limit", 1, { statuses: [429] }],
  ] as const) {
    const fake = fakeEleven(fakeOptions);
    const quote = await quoteNewsAudio(
      {
        dateKey,
        sourceScript,
        script: sourceScript,
        settings: {
          voiceId: "femaleFr",
          stability,
          delivery: "measured",
          maxCredits: 5000,
        },
      },
      fake.client,
    );
    const tokens = new Tokens();
    tokens.add(quote.id, "<version-id>");
    const paidAfterQuote = fake.paid.length;
    const started = await capture(() =>
      startNewsAudio(dateKey, quote.id, fake.client),
    );
    await waitForNewsAudioJobs();
    const saved = await readFile(
      dataPath("audio", "news", dateKey, `${quote.id}.json`),
      "utf8",
    );
    const bytes = await capture(() => newsAudioBytes(dateKey, quote.id));
    out[name] = {
      paidAfterQuote,
      quote: tokens.json(quote),
      started: tokens.json(started),
      paid: fake.paid,
      saved: tokens.clean(saved),
      wav: "ok" in bytes ? `sha256:${sha(bytes.ok!)}` : bytes.error,
    };
  }
  // The news signature: found by a hash of its voice, whatever the model setting says today.
  {
    const fake = fakeEleven();
    const quote = await quoteNewsIdentity(
      {
        dateKey,
        sourceScript,
        voiceId: "femaleFr",
      },
      fake.client,
    );
    const tokens = new Tokens();
    tokens.add(quote.id, "<version-id>");
    const identityFolder = dataPath("audio", "news-identities");
    out["news-identity"] = {
      paid: fake.paid.length,
      quote: tokens.json(quote),
      // Recomputed with the word the saved signatures were hashed with.
      files: (await readdir(identityFolder)).filter(
        (name) =>
          name === `${sha(`${NEWS_IDENTITY_VERSION}:eleven_v4:femaleFr`)}.json`,
      ),
      found: tokens.json(await getNewsIdentity("femaleFr")),
    };
  }

  // The settings page's trial run.
  {
    const directory = await mkdtemp(path.join(tmpdir(), "fp-golden-lab-"));
    const fake = fakeEleven();
    const scenario = labScenarios.find((item) => item.id === "forgotten-bag")!;
    const run = await createLabRun(
      {
        profileId: "elevenlabs-v4",
        scenarioId: scenario.id,
        order: "dialogue",
        elevenlabs: {
          modelId: "eleven_v4",
          voices: { lea: "femaleFr", marc: "maleFr" },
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
    const tokens = new Tokens();
    tokens.add(run.id, "<run-id>");
    tokens.add(directory, "<lab>");
    const saved = await readLabRun(run.id, directory);
    out["lab-run"] = {
      paid: fake.paid,
      free: fake.free,
      // How long this machine took is the one saved field that differs between runs.
      saved: tokens.json({ ...saved, generationSeconds: "<seconds>" }),
      wav: `sha256:${sha(await readFile(path.join(directory, "audio", `${run.id}.wav`)))}`,
    };
  }
  await db.newsDailyDigest.deleteMany({ where: { dateKey } });
  return JSON.parse(JSON.stringify(out));
}
