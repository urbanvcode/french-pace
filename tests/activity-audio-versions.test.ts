// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { activityVoiceCast } from "../src/lib/activity-voice-cast";
import test from "node:test";
import assert from "node:assert/strict";
import { unlink, readdir, rmdir } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { listeningExercise } from "./fixtures/listening-activity";
import {
  activityAudioScenario,
  deleteActivityAudio,
  dialogueBlocks,
  quoteActivityAudio,
  refineActivityAudioScenario,
  validateRefinedPerformance,
  startActivityAudio,
  listActivityAudio,
  waitForActivityAudioJobs,
} from "../src/lib/server/activity-audio-versions";
import {
  listeningExerciseSchema,
  validateListeningExercise,
} from "../src/lib/schedule/listening-content";
import { listeningAudioDir } from "../src/lib/server/listening-audio";
const scenario = listeningExerciseSchema.parse(listeningExercise);
const config: {
  modelId: string;
  voices: Record<string, string>;
  stability: number;
  maxCredits: number;
} = {
  modelId: "eleven_v4",
  voices: { lea: "femaleFr", marc: "maleFr" },
  stability: 0.5,
  maxCredits: 2000,
};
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

test("large dialogues split only at turn boundaries and retain exact compiled inputs", () => {
  const inputs = Array.from({ length: 5 }, (_, i) => ({
    text: String(i).repeat(800),
    voiceId: String(i % 2),
  }));
  const blocks = dialogueBlocks(inputs);
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks.flat(), inputs);
  assert.throws(
    () => dialogueBlocks([{ text: "a".repeat(2001), voiceId: "voice" }]),
    /limite/,
  );
});
test("activity audio quotation is free, duplicate starts make one paid request, and saved versions remain selectable", async () => {
  const attemptId = "test-audio-" + randomUUID(),
    fake = fakeClient();
  const choice = {
    provider: "elevenlabs" as const,
    voices: config.voices,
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
  assert.equal(fake.paid, 0);
  assert.ok(!("scenario" in quote.version));
  assert.ok(!("inputs" in quote.version));
  assert.equal(quote.version.status, "quoted");
  const retainedPreparation = (
    await listActivityAudio(attemptId, scenario)
  ).find((v) => v.id === quote.version.id);
  assert.equal(
    retainedPreparation?.status,
    "quoted",
    "Unpaid refinement is durable before synthesis",
  );
  assert.equal(fake.paid, 0);
  await Promise.all([
    startActivityAudio(attemptId, scenario, quote.version.id, fake.client),
    startActivityAudio(attemptId, scenario, quote.version.id, fake.client),
  ]);
  await waitForActivityAudioJobs();
  const versions = await listActivityAudio(attemptId, scenario);
  const saved = versions.find((v) => v.id === quote.version.id)!;
  assert.equal(saved.status, "ready", saved.error);
  assert.equal(fake.paid, 1);
  assert.equal(saved.audio!.segments.length, scenario.turns.length);
  await startActivityAudio(attemptId, scenario, quote.version.id, fake.client);
  assert.equal(fake.paid, 1);
  const changedQuestions = {
    ...scenario,
    questions: scenario.questions.map((q) => ({
      ...q,
      question: q.question + " ?",
    })),
  };
  assert.ok(
    (await listActivityAudio(attemptId, changedQuestions)).some(
      (v) => v.id === quote.version.id,
    ),
  );
  const bad = fakeClient({ status: 429 });
  const next = await quoteActivityAudio(
    attemptId,
    scenario,
    choice,
    bad.client,
    "openai",
    async () => JSON.stringify({ cues: [] }),
  );
  await startActivityAudio(attemptId, scenario, next.version.id, bad.client);
  await waitForActivityAudioJobs();
  assert.equal(bad.paid, 1);
  assert.equal(
    (await listActivityAudio(attemptId, scenario)).find(
      (v) => v.id === quote.version.id,
    )!.status,
    "ready",
  );
  await deleteActivityAudio(attemptId, scenario, next.version.id);
  assert.ok(
    (await listActivityAudio(attemptId, scenario)).some(
      (v) => v.id === quote.version.id,
    ),
    "Deleting another take preserves the selected recording",
  );
  await deleteActivityAudio(attemptId, scenario, quote.version.id);
  assert.equal((await listActivityAudio(attemptId, scenario)).length, 0);
  const directory = path.join(
    listeningAudioDir,
    "versions",
    createHash("sha256").update(JSON.stringify(attemptId)).digest("hex"),
  );
  for (const name of await readdir(directory))
    await unlink(path.join(directory, name));
  await rmdir(directory);
});
test("activity cue validation rejects future causes and leaves text and questions unchanged", () => {
  const exercise = structuredClone(scenario);
  exercise.turns[1].audioCues = [
    {
      before: exercise.turns[1].text,
      tag: "warmly",
      reason: "Une réponse polie à la proposition précédente.",
      triggerTurn: 0,
    },
  ];
  validateListeningExercise(exercise);
  assert.equal(
    activityAudioScenario(exercise).turns[1].audioCues![0].tag,
    "warmly",
  );
  exercise.turns[1].audioCues[0].triggerTurn = 2;
  assert.throws(() => validateListeningExercise(exercise), /cause/);
});

test("refined performance requires a concrete trigger from an earlier turn", () => {
  const base = activityAudioScenario(scenario);
  const cue = {
    turn: 1,
    triggerTurn: 0,
    tag: "warmly",
    before: base.turns[1].text,
    reason: "Répond avec chaleur à la demande de la cliente.",
  };
  const refined = validateRefinedPerformance(base, { cues: [cue] });
  assert.equal(refined.turns[1].audioCues?.[0].triggerTurn, 0);
  assert.equal(refined.turns[1].text, base.turns[1].text);
  assert.throws(
    () => validateRefinedPerformance(base, { cues: [{ ...cue, turn: 0 }] }),
    /ciblé un passage/,
  );
  assert.throws(
    () =>
      validateRefinedPerformance(base, {
        cues: [{ ...cue, triggerTurn: 1 }],
      }),
    /sans cause antérieure/,
  );
});

test("one direction without a cause is left out instead of blocking the recording", async () => {
  const base = activityAudioScenario(scenario);
  const good = {
    turn: 1,
    triggerTurn: 0,
    tag: "warmly",
    before: base.turns[1].text,
    reason: "Répond avec chaleur à la demande de la cliente.",
  };
  const causeless = { ...good, triggerTurn: 1, tag: "surprised" };
  let calls = 0;
  const refine = (...replies: unknown[]) => {
    calls = 0;
    return refineActivityAudioScenario(base, "openai", async () =>
      JSON.stringify(replies[Math.min(calls++, replies.length - 1)]),
    );
  };
  const tags = (result: typeof base) =>
    result.turns.flatMap((turn) => (turn.audioCues || []).map((cue) => cue.tag));

  assert.deepEqual(tags(await refine({ cues: [good, causeless] })), ["warmly"]);
  assert.equal(calls, 2, "The AI is asked to correct itself first");
  assert.deepEqual(
    tags(await refine({ cues: [good, causeless] }, "illisible")),
    ["warmly"],
    "The first reply still serves when the second is unusable",
  );
  assert.deepEqual(
    tags(await refine({ cues: [good, { ...causeless, tag: "speaking normally" }] })),
    ["warmly", "speaking normally"],
    "A return to the ordinary voice is kept",
  );
  await assert.rejects(refine({ cues: [causeless] }), /sans cause antérieure/);
  await assert.rejects(
    refine({ cues: [good, causeless, causeless] }),
    /sans cause antérieure/,
  );
});

test("voice recommendations favor tested quality and role fit while retaining explicit choices", () => {
  const voices = [
    {
      id: "other",
      name: "Unreviewed",
      gender: "male",
      language: "fr",
      accent: "parisian",
    },
    {
      id: "jfEwztGDkpbpy89xeku6",
      name: "Steve",
      gender: "male",
      language: "fr",
      accent: "parisian",
    },
    {
      id: "Qrl71rx6Yg8RvyPYRGCQ",
      name: "Guillaume",
      gender: "male",
      language: "fr",
      accent: "standard",
    },
  ];
  assert.equal(
    activityVoiceCast(
      [
        {
          id: "teacher",
          gender: "male",
          role: "professeur qui présente une annonce",
        },
      ],
      voices,
      {},
    ).teacher,
    "Qrl71rx6Yg8RvyPYRGCQ",
  );
  assert.equal(
    activityVoiceCast(
      [{ id: "host", gender: "male", role: "réceptionniste" }],
      voices,
      {},
    ).host,
    "jfEwztGDkpbpy89xeku6",
  );
  assert.equal(
    activityVoiceCast([{ id: "host", gender: "male" }], voices, {
      host: "other",
    }).host,
    "other",
  );
});

test("scene-grounded opening cues compile alongside anchored pauses without changing dialogue", async () => {
  const { elevenDialogue } = await import("../src/lib/audio-lab-elevenlabs");
  const base = activityAudioScenario(scenario);
  const refined = validateRefinedPerformance(base, {
    cues: [
      {
        turn: 0,
        triggerTurn: -1,
        sceneReason: "Deux amis discutent calmement de leur sortie.",
        before: base.turns[0].text,
        tag: "warmly",
        reason: "Salutation entre deux amis déjà dans la scène.",
      },
      {
        turn: 1,
        triggerTurn: 0,
        before: base.turns[1].text,
        tag: "pause",
        reason: "Prendre un instant pour examiner la proposition.",
      },
    ],
  });
  const compiled = elevenDialogue(
    refined,
    {
      modelId: "eleven_v4",
      voices: config.voices,
      stability: 0.5,
      maxCredits: 2000,
    },
    20000,
  );
  assert.ok(compiled.inputs[0].text.startsWith("[warmly] "));
  assert.ok(compiled.inputs[1].text.startsWith("[pause] "));
  assert.deepEqual(
    compiled.inputs.map((i) => i.text.replace(/\[[^\]]+\] /g, "")),
    base.turns.map((t) => t.text),
  );
});

test("tags can change within a speaker turn using an earlier phrase as their cause", async () => {
  const { elevenDialogue } = await import("../src/lib/audio-lab-elevenlabs");
  const base = activityAudioScenario(scenario);
  base.turns[0].text =
    "Je vérifie. La salle est libre, nous pouvons confirmer.";
  const cues = [
    {
      turn: 0,
      triggerTurn: 0,
      triggerBefore: "Je vérifie.",
      before: "La salle",
      tag: "pause",
      reason: "Une pause après la vérification annoncée.",
    },
    {
      turn: 0,
      triggerTurn: 0,
      triggerBefore: "La salle est libre",
      before: "nous pouvons",
      tag: "reassuring",
      reason: "La disponibilité annoncée permet de rassurer.",
    },
  ];
  const refined = validateRefinedPerformance(base, { cues });
  const compiled = elevenDialogue(
    refined,
    {
      modelId: "eleven_v4",
      voices: config.voices,
      stability: 0.5,
      maxCredits: 2000,
    },
    20000,
  );
  assert.equal(
    compiled.inputs[0].text,
    "Je vérifie. [pause] La salle est libre, [reassuring] nous pouvons confirmer.",
  );
  assert.equal(refined.turns[0].text, base.turns[0].text);
  assert.throws(
    () =>
      validateRefinedPerformance(base, {
        cues: [{ ...cues[0], triggerBefore: "nous pouvons confirmer." }],
      }),
    /cause antérieure/,
  );
  assert.throws(
    () =>
      elevenDialogue(
        {
          ...base,
          turns: [
            {
              ...refined.turns[0],
              audioCues: [
                {
                  ...refined.turns[0].audioCues![0],
                  triggerBefore: "nous pouvons confirmer.",
                },
              ],
            },
          ],
        },
        {
          modelId: "eleven_v4",
          voices: config.voices,
          stability: 0.5,
          maxCredits: 2000,
        },
      ),
    /cause manquante/,
  );
});

test("activity-seeded casting varies voices while keeping explicit overrides", () => {
  const speakers = [
    { id: "host", gender: "male", role: "Un collègue serviable" },
  ];
  const voices = Array.from({ length: 6 }, (_, i) => ({
    id: `voice-${i}`,
    name: `Voix ${i}`,
    language: "fr",
    gender: "male",
    accent: "France",
  }));
  const choices = Array.from(
    { length: 20 },
    (_, i) => activityVoiceCast(speakers, voices, {}, [], `activity-${i}`).host,
  );
  assert.ok(new Set(choices).size > 2);
  assert.deepEqual(
    activityVoiceCast(speakers, voices, {}, [], "stable"),
    activityVoiceCast(speakers, voices, {}, [], "stable"),
  );
  assert.equal(
    activityVoiceCast(speakers, voices, { host: "voice-3" }, [], "another")
      .host,
    "voice-3",
  );
});
