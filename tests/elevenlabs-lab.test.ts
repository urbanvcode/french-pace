// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import {
  elevenDialogue,
  type ElevenLabConfig,
} from "../src/lib/audio-lab-elevenlabs";
import { labProfiles, labScenarios } from "../src/lib/audio-lab";
import {
  decodeElevenAudio,
  elevenAccount,
  elevenError,
  quoteEleven,
} from "../src/lib/server/elevenlabs-lab";
import {
  editLocalEnvironment,
  environmentValue,
} from "../src/lib/server/local-api-keys";
import {
  createLabRun,
  readLabRun,
  waitForLabRuns,
  deleteLabRun,
} from "../src/lib/server/audio-lab";
import { assertLocalSettingsOrigin } from "../src/lib/server/local-request-origin";

const scenario = labScenarios.find((item) => item.id === "forgotten-bag")!;
const config: ElevenLabConfig = {
  modelId: "eleven_v4",
  voices: { lea: "femaleFr", marc: "maleFr" },
  stability: 0.5,
  maxCredits: 2000,
};
test("local key saving accepts Next's loopback host aliases but rejects foreign origins and ports", () => {
  const request = (origin: string, host = "127.0.0.1:3000") =>
    new Request("http://localhost:3000/api/settings/keys", {
      headers: { origin, host },
    });
  assert.doesNotThrow(() =>
    assertLocalSettingsOrigin(request("http://127.0.0.1:3000")),
  );
  assert.doesNotThrow(() =>
    assertLocalSettingsOrigin(
      request("http://127.0.0.1:3000", "localhost:3000"),
    ),
  );
  assert.throws(
    () => assertLocalSettingsOrigin(request("https://evil.example")),
    /Origine/,
  );
  assert.throws(
    () => assertLocalSettingsOrigin(request("http://127.0.0.1:9999")),
    /Origine/,
  );
  assert.throws(() => assertLocalSettingsOrigin(request("null")), /Origine/);
});
function fakeClient(
  options: {
    rate?: number;
    noRate?: boolean;
    remaining?: number;
    status?: number;
    badTiming?: boolean;
  } = {},
) {
  const requests: { url: string; body?: Record<string, unknown> }[] = [];
  let paid = 0;
  const client = new ElevenLabsClient({
    apiKey: "sk_test_not_a_real_key",
    maxRetries: 0,
    fetch: async (input, init) => {
      const url = String(input);
      requests.push({
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (url.includes("/text-to-dialogue")) {
        paid++;
        if (options.status)
          return new Response(
            JSON.stringify({
              detail: {
                message: "secret provider error sk_test_not_a_real_key",
              },
            }),
            {
              status: options.status,
              headers: { "Content-Type": "application/json" },
            },
          );
        return Response.json(
          {
            audio_base64: Buffer.alloc(48000 * scenario.turns.length).toString(
              "base64",
            ),
            voice_segments: scenario.turns.map((turn, index) => ({
              voice_id: config.voices[turn.speakerId],
              start_time_seconds: index,
              end_time_seconds: index + 0.8,
              character_start_index: 0,
              character_end_index: 1,
              dialogue_input_index: options.badTiming ? 0 : index,
            })),
          },
          {
            headers: { "request-id": "test-request", "character-cost": "900" },
          },
        );
      }
      if (url.includes("/subscription"))
        return Response.json({
          character_limit: options.remaining ?? 12800,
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
                    character_cost_multiplier: options.rate ?? 1,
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
              voice_id: "english",
              name: "English",
              labels: { gender: "female", language: "en" },
            },
          ],
          has_more: false,
          total_count: 3,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return {
    client,
    requests,
    get paid() {
      return paid;
    },
  };
}

test("private key edits preserve other configuration, serialize writes and treat dollar signs literally", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-key-")),
    file = path.join(directory, ".env.local");
  await writeFile(
    file,
    "# preserve comment\nGEMINI_API_KEY=existing\nELEVENLABS_API_KEY=old\n",
  );
  await Promise.all([
    editLocalEnvironment({ ELEVENLABS_API_KEY: "literal$&value" }, file),
    editLocalEnvironment({ OTHER_MODEL: "model" }, file),
  ]);
  const text = await readFile(file, "utf8");
  assert.equal(environmentValue(text, "ELEVENLABS_API_KEY"), "literal$&value");
  assert.equal(environmentValue(text, "GEMINI_API_KEY"), "existing");
  assert.equal(environmentValue(text, "OTHER_MODEL"), "model");
  assert.match(text, /# preserve comment/);
  await editLocalEnvironment({ ELEVENLABS_API_KEY: null }, file);
  assert.equal(
    environmentValue(await readFile(file, "utf8"), "ELEVENLABS_API_KEY"),
    "",
  );
});
test("scene cues are sparse and justified, with explicit normal-volume reset and no random café emotions", () => {
  const cafe = elevenDialogue(scenario, config);
  assert.equal(cafe.cues.length, 0);
  assert.deepEqual(
    cafe.inputs.map((input) => input.text),
    scenario.turns.map((turn) => turn.text),
  );
  const library = elevenDialogue(
    labScenarios.find((item) => item.id === "library-cinema")!,
    config,
  );
  assert.match(library.inputs[0].text, /^\[softly\]/);
  assert.match(library.inputs[2].text, /^\[speaking normally\]/);
  assert.match(library.inputs[7].text, /^\[chuckles\] \[speaking normally\]/);
  assert.doesNotMatch(library.inputs[9].text, /chuckles|softly|slowly/);
  assert.throws(
    () =>
      elevenDialogue(scenario, {
        ...config,
        voices: { lea: "same", marc: "same" },
      }),
    /distincte/,
  );
});
test("catalogue and quote make only free calls and expose no API key", async () => {
  const fake = fakeClient();
  await fake.client.user.subscription.get();
  await fake.client.models.list();
  await fake.client.voices.search({ pageSize: 100 });
  const account = await elevenAccount(fake.client);
  assert.equal(account.remaining, 12800);
  assert.doesNotMatch(JSON.stringify(account), /sk_test/);
  const quoted = await quoteEleven(scenario, config, fake.client);
  assert.equal(quoted.quote.estimatedCredits, quoted.quote.characters);
  assert.equal(quoted.cast.lea.id, "femaleFr");
  assert.equal(fake.paid, 0);
  await assert.rejects(
    quoteEleven(
      scenario,
      { ...config, voices: { ...config.voices, lea: "english" } },
      fake.client,
    ),
    /française/,
  );
});
test("unknown rates, insufficient balance and the estimate ceiling block paid generation", async () => {
  await assert.rejects(
    quoteEleven(scenario, config, fakeClient({ noRate: true }).client),
    /tarif/,
  );
  await assert.rejects(
    quoteEleven(scenario, config, fakeClient({ remaining: 1 }).client),
    /insuffisants/,
  );
  await assert.rejects(
    quoteEleven(scenario, { ...config, maxCredits: 1 }, fakeClient().client),
    /plafond/,
  );
  assert.doesNotMatch(
    elevenError({ statusCode: 401, message: "sk_test" }).message,
    /sk_test/,
  );
});
test("paid dialogue uses fixed French voices, caches concurrent requests and keeps real turn timestamps", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-eleven-")),
    fake = fakeClient();
  const input = {
    profileId: "elevenlabs-v4",
    scenarioId: scenario.id,
    order: "dialogue" as const,
    elevenlabs: config,
  };
  const options = {
    directory,
    elevenClient: async () => fake.client,
    availability: labProfiles.map((profile) => ({
      id: profile.id,
      available: true,
      reason: "Test",
    })),
  };
  const [one, two] = await Promise.all([
    createLabRun(input, options),
    createLabRun(input, options),
  ]);
  assert.equal(one.id, two.id);
  await waitForLabRuns();
  const saved = await readLabRun(one.id, directory);
  assert.equal(saved.status, "ready", saved.error);
  assert.equal(saved.audio?.segments[1].start, 1);
  assert.equal(saved.audio?.segments[1].end, 1.8);
  assert.equal(saved.elevenlabs?.chargedCredits, 900);
  assert.equal(fake.paid, 1);
  const paid = fake.requests.find((request) =>
    request.url.includes("/text-to-dialogue"),
  )!;
  assert.equal(paid.body?.model_id, "eleven_v4");
  assert.equal(paid.body?.language_code, "fr");
  assert.deepEqual(paid.body?.settings, { stability: 0.5, similarity: 0.8 });
  assert.equal((await createLabRun(input, options)).id, one.id);
  assert.equal(fake.paid, 1);
  assert.deepEqual(await readdir(path.join(directory, "receipts")), []);
  const replacement = await createLabRun(
    { ...input, replacesId: one.id },
    options,
  );
  await waitForLabRuns();
  assert.equal((await readLabRun(one.id, directory)).status, "ready");
  assert.equal((await readLabRun(replacement.id, directory)).status, "ready");
  assert.equal(fake.paid, 2);
  await deleteLabRun(replacement.id, directory);
  await deleteLabRun(one.id, directory);
  assert.deepEqual(await readdir(path.join(directory, "audio")), []);
});
test("a provider error makes one paid attempt, preserves the original and never leaks provider diagnostics", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-eleven-fail-")),
    good = fakeClient();
  const input = {
    profileId: "elevenlabs-v4",
    scenarioId: scenario.id,
    order: "dialogue" as const,
    elevenlabs: config,
  };
  const options = {
    directory,
    elevenClient: async () => good.client,
    availability: [{ id: "elevenlabs-v4", available: true, reason: "Test" }],
  };
  const original = await createLabRun(input, options);
  await waitForLabRuns();
  const bad = fakeClient({ status: 429 });
  const replacement = await createLabRun(
    { ...input, replacesId: original.id },
    { ...options, elevenClient: async () => bad.client },
  );
  await waitForLabRuns();
  const failed = await readLabRun(replacement.id, directory);
  assert.equal(failed.status, "failed");
  assert.doesNotMatch(failed.error!, /sk_test/);
  // The settings page may name the provider; a rate limit says wait and is not repeated.
  assert.match(failed.error!, /^ElevenLabs reçoit trop de demandes.*Patientez/);
  assert.equal(bad.paid, 1);
  assert.equal((await readLabRun(original.id, directory)).status, "ready");
});
test("a paid response with missing turn markers is saved for diagnosis without calling the provider again", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-eleven-markers-")),
    fake = fakeClient({ badTiming: true });
  const run = await createLabRun(
    {
      profileId: "elevenlabs-v4",
      scenarioId: scenario.id,
      order: "dialogue",
      elevenlabs: config,
    },
    {
      directory,
      elevenClient: async () => fake.client,
      availability: [{ id: "elevenlabs-v4", available: true, reason: "Test" }],
    },
  );
  await waitForLabRuns();
  assert.equal(fake.paid, 1);
  assert.equal((await readLabRun(run.id, directory)).status, "failed");
  assert.ok(
    (await readFile(path.join(directory, "receipts", `${run.id}.json`))).length,
  );
});
test("real provider timing validation rejects other voices instead of estimating timestamps", () => {
  assert.throws(
    () =>
      decodeElevenAudio(scenario, config, {
        audioBase64: Buffer.alloc(48000).toString("base64"),
        voiceSegments: [],
      }),
    /repères de dialogue/,
  );
});

test("three-person hotel test keeps clean words and uses only three motivated delivery cues", () => {
  const scene = labScenarios.find(
    (item) => item.id === "hotel-early-departure",
  )!;
  const result = elevenDialogue(scene, {
    ...config,
    voices: { camille: "femaleFr", hugo: "maleFr", paul: "thirdFr" },
  });
  assert.equal(new Set(result.inputs.map((input) => input.voiceId)).size, 3);
  assert.equal(result.cues.length, 3);
  result.inputs.forEach((input, index) =>
    assert.equal(
      input.text.replace(/\[[^\]]+\] /g, ""),
      scene.turns[index].text,
    ),
  );
  assert.ok(result.characters < 1000);
  const broken = structuredClone(scene);
  broken.turns[3].audioCues![0].triggerTurn = 4;
  assert.throws(
    () =>
      elevenDialogue(broken, {
        ...config,
        voices: { camille: "femaleFr", hugo: "maleFr", paul: "thirdFr" },
      }),
    /cause/,
  );
});

test("provider tail rounding is clamped to actual audio duration within 120 milliseconds", () => {
  const short = {
    ...scenario,
    turns: [scenario.turns[0]],
    speakers: [scenario.speakers[0]],
  };
  const data = {
    audioBase64: Buffer.alloc(48000).toString("base64"),
    voiceSegments: [
      {
        voiceId: config.voices.lea,
        startTimeSeconds: 0,
        endTimeSeconds: 1.08,
        characterStartIndex: 0,
        characterEndIndex: 5,
        dialogueInputIndex: 0,
      },
    ],
  };
  assert.equal(decodeElevenAudio(short, config, data).segments[0].end, 1);
  data.voiceSegments[0].endTimeSeconds = 1.5;
  assert.throws(() => decodeElevenAudio(short, config, data), /repères de dialogue/);
});

test("a paid trial from a screen starts only with the amount its estimate gave (8.5)", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "fp-eleven-confirm-"));
  const fake = fakeClient();
  const input = {
    profileId: "elevenlabs-v4",
    scenarioId: scenario.id,
    order: "dialogue" as const,
    elevenlabs: config,
  };
  const options = {
    directory,
    elevenClient: async () => fake.client,
    availability: [{ id: "elevenlabs-v4", available: true, reason: "Test" }],
  };
  const estimate = (await quoteEleven(scenario, config, fake.client)).quote.estimatedCredits;
  assert.ok(estimate > 0);
  for (const credits of [undefined, 0, estimate - 1, estimate + 1, String(estimate)])
    await assert.rejects(
      createLabRun(input, { ...options, confirmation: { credits } }),
      /Confirmez le coût de la voix premium/,
      `${String(credits)} is not the estimate`,
    );
  await waitForLabRuns();
  assert.equal(fake.paid, 0, "refused: nothing was sent");
  assert.deepEqual(await readdir(directory).then((names) => names.filter((n) => n.endsWith(".json"))), []);
  const run = await createLabRun(input, { ...options, confirmation: { credits: estimate } });
  await waitForLabRuns();
  assert.equal((await readLabRun(run.id, directory)).status, "ready");
  assert.equal(fake.paid, 1);
});
