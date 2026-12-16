// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { listeningExercise } from "./fixtures/listening-activity";
import { listeningExerciseSchema } from "../src/lib/schedule/listening-content";
import {
  ELEVEN_BACKOFF_MS,
  callEleven,
  elevenMessage,
  elevenTimers,
  toElevenAudioError,
  type ElevenAudioError,
  type ElevenErrorKind,
} from "../src/lib/server/elevenlabs-errors";
import { serviceError } from "../src/lib/service-error";
import { elevenAccount, elevenError } from "../src/lib/server/elevenlabs-lab";
import {
  deleteActivityAudio,
  listActivityAudio,
  quoteActivityAudio,
  startActivityAudio,
  waitForActivityAudioJobs,
} from "../src/lib/server/activity-audio-versions";

/**
 * Fake responses only: no network, no real key, no paid audio. Every response goes through the
 * real SDK client (`fetch` is replaced), so the error objects have the SDK's real shapes. The
 * bodies copy the one this repository already tests with (`{ detail: { message } }`); the
 * `detail.status` names and the Retry-After header are NOT confirmed against the live service.
 */
const scenario = listeningExerciseSchema.parse(listeningExercise);
const voices = { lea: "femaleFr", marc: "maleFr" };

type Step =
  | { status: number; body?: unknown; headers?: Record<string, string> }
  | { throws: Error }
  | "ok";

function okAudio() {
  return Response.json(
    {
      audio_base64: Buffer.alloc(48000 * scenario.turns.length).toString(
        "base64",
      ),
      voice_segments: scenario.turns.map((turn, index) => ({
        voice_id: voices[turn.speakerId as keyof typeof voices],
        start_time_seconds: index,
        end_time_seconds: index + 0.8,
        character_start_index: 0,
        character_end_index: 1,
        dialogue_input_index: index,
      })),
    },
    { headers: { "request-id": "test-request", "character-cost": "900" } },
  );
}

/** `script` answers the paid endpoint in order; the last step repeats. */
function scripted(script: Step[], free: Step[] = []) {
  let paid = 0;
  let freeCalls = 0;
  const reply = (step: Step) => {
    if (step === "ok") return okAudio();
    if ("throws" in step) throw step.throws;
    return new Response(
      JSON.stringify(
        step.body ?? { detail: { message: "secret sk_test_not_a_real_key" } },
      ),
      {
        status: step.status,
        headers: { "Content-Type": "application/json", ...step.headers },
      },
    );
  };
  const client = new ElevenLabsClient({
    apiKey: "sk_test_not_a_real_key",
    maxRetries: 0,
    // The SDK leaves its request timer running when fetch throws; a short one lets the run end.
    timeoutInSeconds: 1,
    fetch: async (input) => {
      const url = String(input);
      if (url.includes("/text-to-dialogue"))
        return reply(script[Math.min(paid++, script.length - 1)]);
      if (url.includes("/subscription")) {
        const step = free[Math.min(freeCalls++, free.length - 1)];
        if (step && step !== "ok") return reply(step);
        return Response.json({
          character_limit: 12800,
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
          can_use_instant_voice_creation: false,
          can_use_instant_voice_cloning: false,
          can_use_professional_voice_cloning: false,
          current_overage: { amount: "0", currency: "usd" },
          status: "active",
          open_invoices: [],
          has_open_invoices: false,
        });
      }
      if (url.includes("/models"))
        return Response.json([
          {
            model_id: "eleven_v4",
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
              labels: { gender: "female", language: "fr", accent: "parisian" },
            },
            {
              voice_id: "maleFr",
              name: "Français",
              labels: { gender: "male", language: "fr", accent: "parisian" },
            },
          ],
          has_more: false,
          total_count: 2,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return {
    client,
    get paid() {
      return paid;
    },
    get freeCalls() {
      return freeCalls;
    },
  };
}

const paidRequest = (client: ElevenLabsClient) => () =>
  client.textToDialogue
    .convertWithTimestamps({
      modelId: "eleven_v4",
      languageCode: "fr",
      outputFormat: "pcm_24000",
      inputs: [{ text: "Bonjour", voiceId: "femaleFr" }],
      settings: { stability: 0.5, similarity: 0.8 },
    })
    .withRawResponse();

const delays: number[] = [];
const realTimers = { ...elevenTimers };
elevenTimers.sleep = async (ms) => {
  delays.push(ms);
};
elevenTimers.jitter = () => 0;
afterEach(() => {
  delays.length = 0;
});
test.after(() => Object.assign(elevenTimers, realTimers));

/** Runs one paid request through the backoff and returns what the learner would get. */
async function attempt(script: Step[]) {
  delays.length = 0;
  const fake = scripted(script);
  const error = await callEleven(paidRequest(fake.client)).then(
    () => null,
    (cause: ElevenAudioError) => cause,
  );
  return { fake, error, delays: [...delays] };
}

const EVERYTHING_BUT_MESSAGE =
  /ElevenLabs|eleven|\b[45]\d\d\b|status|sk_test|secret|HTTP|API/i;

test("rate limit: says wait, keeps the wait the service asked for, never retries", async () => {
  const {
    fake,
    error,
    delays: waited,
  } = await attempt([{ status: 429, headers: { "Retry-After": "30" } }]);
  assert.equal(error?.kind, "rate-limit");
  assert.equal(fake.paid, 1);
  assert.deepEqual(waited, []);
  assert.match(error!.message, /Patientez environ 30 secondes/);
  assert.doesNotMatch(error!.message, EVERYTHING_BUT_MESSAGE);
});

test("rate limit without a wait time says one minute, and a long wait is shown in minutes", async () => {
  const plain = await attempt([{ status: 429 }]);
  assert.match(plain.error!.message, /Patientez une minute/);
  const long = await attempt([
    { status: 429, headers: { "Retry-After": "300" } },
  ]);
  assert.match(long.error!.message, /environ 5 minutes/);
});

test("no credits: says retrying will not help, never retries, with the quota status on 401 or 429 or a 402", async () => {
  for (const status of [401, 429, 402]) {
    const {
      fake,
      error,
      delays: waited,
    } = await attempt([
      {
        status,
        body: { detail: { status: "quota_exceeded", message: "secret" } },
      },
    ]);
    assert.equal(error?.kind, "no-credits", `status ${status}`);
    assert.equal(fake.paid, 1);
    assert.deepEqual(waited, []);
    assert.match(error!.message, /ne changera rien/);
    assert.doesNotMatch(error!.message, EVERYTHING_BUT_MESSAGE);
  }
});

test("auth: points to the settings, never retries", async () => {
  for (const status of [401, 403]) {
    const { fake, error, delays: waited } = await attempt([{ status }]);
    assert.equal(error?.kind, "auth", `status ${status}`);
    assert.equal(fake.paid, 1);
    assert.deepEqual(waited, []);
    assert.match(error!.message, /Réglages › Audio et voix/);
    assert.doesNotMatch(error!.message, EVERYTHING_BUT_MESSAGE);
  }
});

test("rejected: says the same request fails again, never retries", async () => {
  for (const status of [400, 404, 413, 422]) {
    const { fake, error, delays: waited } = await attempt([{ status }]);
    assert.equal(error?.kind, "rejected", `status ${status}`);
    assert.equal(fake.paid, 1);
    assert.deepEqual(waited, []);
    assert.match(error!.message, /même résultat/);
    assert.doesNotMatch(error!.message, EVERYTHING_BUT_MESSAGE);
  }
});

test("transient: a service failure is retried quietly twice with growing waits, then reported", async () => {
  for (const status of [503]) {
    const { fake, error, delays: waited } = await attempt([{ status }]);
    assert.equal(error?.kind, "transient", `status ${status}`);
    assert.equal(fake.paid, 3, "one try and two repeats");
    assert.deepEqual(waited, [...ELEVEN_BACKOFF_MS]);
    assert.deepEqual(waited, [1500, 4000]);
    assert.equal(error!.outcomeUnknown, false);
    assert.match(error!.message, /Plusieurs essais ont échoué/);
    assert.doesNotMatch(error!.message, EVERYTHING_BUT_MESSAGE);
  }
});

test("transient: a service that is only busy for a moment succeeds on the repeat and is asked for nothing more", async () => {
  const fake = scripted([{ status: 503 }, "ok", { status: 500 }]);
  const response = await callEleven(paidRequest(fake.client));
  assert.equal(response.rawResponse.headers.get("character-cost"), "900");
  assert.equal(fake.paid, 2, "stops at the first success");
  assert.deepEqual(delays, [1500]);
});

test("transient: the service's own 'system busy' on a 429 is retried, a plain 429 is not", async () => {
  const busy = await attempt([
    { status: 429, body: { detail: { status: "system_busy" } } },
  ]);
  assert.equal(busy.error?.kind, "transient");
  assert.equal(busy.fake.paid, 3);
  const plain = await attempt([
    {
      status: 429,
      body: { detail: { status: "too_many_concurrent_requests" } },
    },
  ]);
  assert.equal(plain.error?.kind, "rate-limit");
  assert.equal(plain.fake.paid, 1);
});

test("transient: a request that never left the machine is retried; one that may have been processed is not", async () => {
  const refused = new TypeError("fetch failed", {
    cause: Object.assign(new Error("x"), { code: "ECONNREFUSED" }),
  });
  const never = await attempt([{ throws: refused }]);
  assert.equal(never.error?.kind, "transient");
  assert.equal(never.fake.paid, 3);
  assert.equal(never.error!.outcomeUnknown, false);

  const reset = new TypeError("fetch failed", {
    cause: Object.assign(new Error("x"), { code: "ECONNRESET" }),
  });
  for (const step of [
    { throws: reset },
    { throws: Object.assign(new Error("aborted"), { name: "AbortError" }) },
    { status: 504 },
    { status: 502 },
    { status: 500 },
    { status: 408 },
  ] as Step[]) {
    const unsure = await attempt([step]);
    assert.equal(unsure.error?.kind, "transient");
    assert.equal(
      unsure.fake.paid,
      1,
      "credits may already be spent: no automatic repeat",
    );
    assert.deepEqual(unsure.delays, []);
    assert.equal(unsure.error!.outcomeUnknown, true);
    assert.match(unsure.error!.message, /Du crédit a peut-être été utilisé/);
    assert.doesNotMatch(unsure.error!.message, EVERYTHING_BUT_MESSAGE);
  }
});

test("a block that already succeeded is never requested again when a later block fails", async () => {
  const fake = scripted(["ok", { status: 503 }, { status: 503 }, "ok"]);
  const saved: string[] = [];
  for (const block of ["un", "deux"]) {
    const response = await callEleven(paidRequest(fake.client));
    saved.push(
      block + ":" + response.rawResponse.headers.get("character-cost"),
    );
  }
  assert.deepEqual(saved, ["un:900", "deux:900"]);
  assert.equal(
    fake.paid,
    4,
    "block 1 once, block 2 failed twice then succeeded",
  );
  assert.deepEqual(delays, [1500, 4000]);
});

test("settings wording may name the provider, learner wording never does", () => {
  const kinds: ElevenErrorKind[] = [
    "rate-limit",
    "no-credits",
    "auth",
    "transient",
    "rejected",
  ];
  for (const kind of kinds) {
    for (const outcomeUnknown of [false, true]) {
      assert.doesNotMatch(
        elevenMessage(kind, "learner", {
          outcomeUnknown,
          retryAfterSeconds: 12,
        }),
        EVERYTHING_BUT_MESSAGE,
        `learner ${kind}`,
      );
    }
    assert.match(
      elevenMessage(kind, "settings"),
      /ElevenLabs/,
      `settings ${kind}`,
    );
  }
  const fromError = elevenError(
    { statusCode: 401, body: { detail: { status: "quota_exceeded" } } },
    "settings",
  );
  assert.equal(fromError.kind, "no-credits");
  assert.match(fromError.message, /ElevenLabs/);
});

test("an unrecognised failure never leaks its text and is treated as unconfirmed", () => {
  const error = toElevenAudioError(new Error("secret sk_test_not_a_real_key"));
  assert.equal(error.kind, "transient");
  assert.equal(error.outcomeUnknown, true);
  assert.doesNotMatch(error.message, /sk_test|secret/);
});

test("free reads repeat after any transient failure, and a spent budget says nothing about credits", async () => {
  const flaky = scripted([], [{ status: 502 }, { status: 504 }, "ok"]);
  const account = await elevenAccount(flaky.client);
  assert.equal(account.configured, true);
  assert.equal(flaky.freeCalls, 3);
  assert.deepEqual(delays, [1500, 4000]);

  delays.length = 0;
  const down = scripted([], [{ status: 504 }]);
  const error = await elevenAccount(down.client).then(
    () => null,
    (cause: ElevenAudioError) => cause,
  );
  assert.equal(error?.kind, "transient");
  assert.equal(down.freeCalls, 3);
  assert.equal(error!.outcomeUnknown, false);
  assert.doesNotMatch(error!.message, /crédit/);

  const denied = scripted([], [{ status: 401 }]);
  const refused = await elevenAccount(denied.client, "settings").then(
    () => null,
    (cause: ElevenAudioError) => cause,
  );
  assert.equal(refused?.kind, "auth");
  assert.equal(denied.freeCalls, 1);
});

test("an activity recording keeps the learner wording and the single paid request for each kind", async () => {
  const cases: [Step[], ErrorKind, number, number[]][] = [
    [
      [{ status: 401, body: { detail: { status: "quota_exceeded" } } }],
      "no-credits",
      1,
      [],
    ],
    [[{ status: 401 }], "auth", 1, []],
    [[{ status: 429, headers: { "Retry-After": "20" } }], "rate-limit", 1, []],
    [[{ status: 422 }], "rejected", 1, []],
    [[{ status: 503 }], "transient", 3, [1500, 4000]],
    [[{ status: 500 }], "transient", 1, []],
  ];
  type ErrorKind = ElevenErrorKind;
  for (const [script, kind, requests, waited] of cases) {
    delays.length = 0;
    const attemptId = "test-errors-" + randomUUID();
    const fake = scripted(script);
    const choice = {
      provider: "elevenlabs" as const,
      voices,
      maxCredits: 2000,
    };
    const quote = await quoteActivityAudio(
      attemptId,
      scenario,
      choice,
      fake.client,
      "openai",
      async () => JSON.stringify({ cues: [] }),
    );
    await startActivityAudio(
      attemptId,
      scenario,
      quote.version.id,
      fake.client,
    );
    await waitForActivityAudioJobs();
    const saved = (await listActivityAudio(attemptId, scenario)).find(
      (v) => v.id === quote.version.id,
    )!;
    assert.equal(saved.status, "failed");
    assert.equal(
      saved.error,
      elevenMessage(
        kind,
        "learner",
        kind === "rate-limit"
          ? { retryAfterSeconds: 20 }
          : { outcomeUnknown: kind === "transient" && requests === 1 },
      ),
      kind,
    );
    // The row label must stay true whatever happened (it once said "aucune relance automatique").
    assert.equal(saved.stage, "Audio non terminé");
    assert.doesNotMatch(saved.error!, EVERYTHING_BUT_MESSAGE);
    assert.equal(fake.paid, requests, kind);
    assert.deepEqual(delays, waited, kind);
    await deleteActivityAudio(attemptId, scenario, quote.version.id);
  }
});

test("an activity recording that succeeds on the repeat is ready and was requested twice, not more", async () => {
  const attemptId = "test-errors-ok-" + randomUUID();
  const fake = scripted([{ status: 503 }, "ok"]);
  const choice = { provider: "elevenlabs" as const, voices, maxCredits: 2000 };
  const quote = await quoteActivityAudio(
    attemptId,
    scenario,
    choice,
    fake.client,
    "openai",
    async () => JSON.stringify({ cues: [] }),
  );
  await startActivityAudio(attemptId, scenario, quote.version.id, fake.client);
  await waitForActivityAudioJobs();
  const saved = (await listActivityAudio(attemptId, scenario)).find(
    (v) => v.id === quote.version.id,
  )!;
  assert.equal(saved.status, "ready", saved.error);
  assert.equal(fake.paid, 2);
  assert.deepEqual(delays, [1500]);
  await deleteActivityAudio(attemptId, scenario, quote.version.id);
});

test("learner wording passes the shared French error map unchanged, so post() does not replace it", () => {
  const kinds: ElevenErrorKind[] = [
    "rate-limit",
    "no-credits",
    "auth",
    "transient",
    "rejected",
  ];
  for (const kind of kinds)
    for (const outcomeUnknown of [false, true]) {
      const text = elevenMessage(kind, "learner", {
        outcomeUnknown,
        retryAfterSeconds: 45,
      });
      assert.equal(serviceError(text), text, `${kind} ${outcomeUnknown}`);
    }
});

test("no learner message in the news and activity audio code names the provider", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of [
    "src/lib/server/news-audio.ts",
    "src/lib/server/activity-audio-versions.ts",
    "src/lib/audio/elevenlabs-provider.ts",
    "src/lib/audio/app-voice-provider.ts",
  ]) {
    const lines = (await readFile(file, "utf8")).split(String.fromCharCode(10));
    // Imports, types and the SDK client name are code; any other line with the name is a sentence.
    const sentences = lines.filter(
      (line) =>
        /ElevenLabs/.test(line) && !/ElevenLabsClient|elevenlabs-js/.test(line),
    );
    assert.deepEqual(sentences, [], file);
  }
});
