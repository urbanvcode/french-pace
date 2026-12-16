// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  prepareListeningAudio,
  listeningWav,
  readListeningPcm,
} from "../src/lib/server/listening-audio";
import type {
  ListeningAudioProgress,
  ListeningWorkerProgress,
} from "../src/lib/listening-audio";
import {
  defaultListeningVoices,
  listeningVoices,
  recommendedListeningSpeed,
} from "../src/lib/listening-audio";
import { listeningExercise } from "./fixtures/listening-activity";
import {
  sceneLabels,
  conversationPause,
  turnDelivery,
  turnEmotion,
} from "../src/lib/listening-scene";
import { availableListeningAmbience } from "../src/lib/server/listening-ambience";
import { applyListeningEffect } from "../src/lib/server/listening-effects";
import {
  createSceneAmbience,
  ambienceRecordingGain,
} from "../src/lib/scene-ambience";

test("communication effects colour only the selected speaker, preserve timing and reuse clean voice caches", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-effects-"));
  const pcm = Buffer.alloc(48000);
  for (let i = 0; i < 24000; i++)
    pcm.writeInt16LE(
      Math.round(
        8000 * Math.sin((2 * Math.PI * 160 * i) / 24000) +
          3000 * Math.sin((2 * Math.PI * 6000 * i) / 24000),
      ),
      i * 2,
    );
  let calls = 0;
  const renderTurn = async () => {
    calls++;
    return listeningWav(pcm);
  };
  const clean = await prepareListeningAudio(
    listeningExercise,
    {},
    { directory, renderTurn },
  );
  const effected = await prepareListeningAudio(
    listeningExercise,
    {},
    { directory, renderTurn, channels: { marc: "phone" } },
  );
  assert.equal(
    calls,
    4,
    "Effects reuse synthesis rather than regenerating voices",
  );
  assert.notEqual(clean.id, effected.id);
  assert.deepEqual(clean.segments, effected.segments);
  const a = readListeningPcm(
    await readFile(path.join(directory, `${clean.id}.wav`)),
  );
  const b = readListeningPcm(
    await readFile(path.join(directory, `${effected.id}.wav`)),
  );
  for (const segment of clean.segments) {
    const start = Math.round(segment.start * 24000) * 2,
      end = Math.round(segment.end * 24000) * 2;
    if (segment.speakerId === "marc")
      assert.notDeepEqual(a.subarray(start, end), b.subarray(start, end));
    else assert.deepEqual(a.subarray(start, end), b.subarray(start, end));
  }
  assert.equal(applyListeningEffect(pcm, "direct"), pcm);
  for (const channel of ["phone", "voicemail", "loudspeaker"] as const) {
    const result = applyListeningEffect(pcm, channel);
    assert.equal(result.length, pcm.length);
    assert.notDeepEqual(result, pcm);
  }
});

test("only supplied scene recordings are discovered, preferring WAV and ignoring unrelated files", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "ambience-"));
  assert.deepEqual(await availableListeningAmbience(directory), {});
  for (const name of [
    "cafe.mp3",
    "cafe.wav",
    "rain.ogg",
    "unrelated.wav",
    "README.md",
  ])
    await writeFile(path.join(directory, name), "fixture");
  assert.deepEqual(await availableListeningAmbience(directory), {
    cafe: "/audio/ambience/cafe.wav",
    rain: "/audio/ambience/rain.ogg",
  });
  assert.equal(createSceneAmbience(), null);
});

test("routine agreement and punctuation do not invent excitement; character context reaches speech directions", () => {
  assert.equal(
    turnEmotion({ text: "Parfait. On garde ce budget." }),
    "neutral",
  );
  assert.equal(turnEmotion({ text: "Attention !" }), "concerned");
  const direction = turnDelivery(
    {
      text: "Je suis soulagé.",
      emotion: "relieved",
      emotionReason: "Le budget a été confirmé.",
    },
    {
      personality: "Calm and practical",
      baselineEmotion: "calm",
      previousEmotion: "concerned",
      situation: "Planning a trip",
    },
  );
  assert.match(direction.instruction, /Calm and practical/);
  assert.match(direction.instruction, /concerned/);
  assert.match(direction.instruction, /budget a été confirmé/);
  assert.match(direction.instruction, /never theatrical mood swings/);
});

test("telephone processing has audible band limitation while maintaining useful speech energy", () => {
  const pcm = Buffer.alloc(48000);
  for (let i = 0; i < 24000; i++)
    pcm.writeInt16LE(
      Math.round(
        [140, 1000, 7500].reduce(
          (sum, f) => sum + Math.sin((2 * Math.PI * f * i) / 24000) * 3000,
          0,
        ),
      ),
      i * 2,
    );
  const result = applyListeningEffect(pcm, "phone");
  const amplitude = (frequency: number) => {
    let re = 0,
      im = 0;
    for (let i = 1000; i < 24000; i++) {
      const value = result.readInt16LE(i * 2);
      re += value * Math.cos((2 * Math.PI * frequency * i) / 24000);
      im += value * Math.sin((2 * Math.PI * frequency * i) / 24000);
    }
    return Math.hypot(re, im);
  };
  assert.ok(amplitude(140) / amplitude(1000) < 0.15);
  assert.ok(amplitude(7500) / amplitude(1000) < 0.15);
  assert.ok(result.some((value) => value !== 0));
});

test("explicit reference cloning offers distinct gender-matched voices", () => {
  const voices = defaultListeningVoices(
    [
      { id: "a", name: "A", gender: "female" },
      { id: "b", name: "B", gender: "female" },
      { id: "c", name: "C", gender: "male" },
    ],
    true,
  );
  assert.equal(voices.a, "qwen-fr-denise");
  assert.equal(voices.b, "qwen-fr-charline");
  assert.equal(voices.c, "qwen-fr-henri");
  assert.match(
    turnDelivery({ text: "Quelle bonne nouvelle !", emotion: "enthusiastic" })
      .instruction,
    /happy and enthusiastic/,
  );
  assert.match(
    turnDelivery({ text: "Je ne suis pas sûr.", emotion: "concerned" })
      .instruction,
    /worried/,
  );
});

test("automatic listening uses the standard French female and male Edge voices", () => {
  const speakers = [
    { id: "lea", name: "Léa", gender: "female" as const },
    { id: "marc", name: "Marc", gender: "male" as const },
    { id: "nora", name: "Nora", gender: "female" as const },
  ];
  const voices = defaultListeningVoices(speakers);
  assert.equal(voices.lea, "fr-FR-DeniseNeural");
  assert.equal(voices.marc, "fr-FR-HenriNeural");
  assert.notEqual(voices.nora, voices.lea);
  for (const speaker of speakers) {
    const voice = listeningVoices.find(
      (item) => item.id === voices[speaker.id],
    )!;
    assert.equal(voice.engine, "edge");
    assert.equal(voice.gender, speaker.gender);
  }
});

test("Qwen profiles remain available only when explicitly selected", () => {
  for (const gender of ["female", "male"] as const) {
    const speakers = Array.from({ length: 4 }, (_, i) => ({
      id: `p${i}`,
      name: `Person ${i}`,
      gender,
    }));
    const voices = Object.values(defaultListeningVoices(speakers, "designed"));
    assert.equal(new Set(voices).size, 4);
    for (const id of voices) {
      const voice = listeningVoices.find((voice) => voice.id === id)!;
      assert.ok(id.startsWith("qwen-design-"));
      assert.equal(voice.gender, gender);
      assert.match(voice.description, /émotions dirigées/);
    }
    assert.equal(
      new Set(
        Object.values(
          defaultListeningVoices(speakers.slice(0, 3), "expressive"),
        ),
      ).size,
      3,
    );
  }
});

test("listening renders a continuous recording once, with timestamped turns and persistent cache reuse", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-audio-"));
  let renders = 0;
  const renderTurn = async () => {
    renders++;
    return listeningWav(Buffer.alloc(48000));
  };
  const [first, same] = await Promise.all([
    prepareListeningAudio(listeningExercise, {}, { directory, renderTurn }),
    prepareListeningAudio(listeningExercise, {}, { directory, renderTurn }),
  ]);
  assert.equal(renders, 4);
  assert.deepEqual(first, same);
  assert.equal(first.segments.length, 4);
  assert.ok(first.segments[1].start >= 1.25);
  assert.ok(first.duration > 4.8 && first.duration < 6);
  assert.equal(
    readListeningPcm(await readFile(path.join(directory, `${first.id}.wav`)))
      .length,
    Math.round(first.duration * 48000),
  );
  const cached = await prepareListeningAudio(
    listeningExercise,
    {},
    {
      directory,
      renderTurn: async () => {
        throw new Error("Must use cache");
      },
    },
  );
  assert.equal(cached.id, first.id);
  const different = await prepareListeningAudio(
    listeningExercise,
    { lea: "fr_FR-siwis-medium" },
    { directory, renderTurn },
  );
  assert.notEqual(different.id, first.id);
  assert.equal(
    renders,
    6,
    "Changing one voice must reuse the other speaker's cached lines",
  );
});

test("dialogue pacing follows questions, reflection and topic changes without multilingual language switching", async () => {
  const a = { speakerId: "a", text: "Tu viens ?" },
    b = { speakerId: "b", text: "Oui, bien sûr." };
  assert.equal(conversationPause(a, b), 0.46);
  assert.ok(
    conversationPause(
      { ...a, text: "Nous avons le temps." },
      { ...b, text: "Ensuite, nous réservons." },
    ) > 0.5,
  );
  assert.equal(conversationPause({ ...a, pauseAfterMs: 900 }, b), 0.9);
  assert.equal(turnEmotion({ text: "Parfait !" }), "neutral");
  assert.ok(
    turnDelivery({ text: "Je ne sais pas.", emotion: "hesitant" }).rate < 1,
  );
  const directory = await mkdtemp(path.join(tmpdir(), "listening-french-"));
  const requested: string[] = [];
  await prepareListeningAudio(
    listeningExercise,
    { marc: "fr-FR-RemyMultilingualNeural" },
    {
      directory,
      renderTurn: async (_text, voice) => {
        requested.push(voice.id);
        return listeningWav(Buffer.alloc(4800));
      },
    },
  );
  assert.ok(requested.every((voice) => !voice.includes("Multilingual")));
  assert.ok(requested.includes("fr-FR-HenriNeural"));
});

test("failed preparation never publishes a partial recording and can retry without regenerating completed lines", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-retry-"));
  let calls = 0;
  const renderTurn = async () => {
    if (++calls === 2) throw new Error("Unavailable voice");
    return listeningWav(Buffer.alloc(4800));
  };
  await assert.rejects(
    prepareListeningAudio(listeningExercise, {}, { directory, renderTurn }),
    /Unavailable voice/,
  );
  assert.equal(
    (await readdir(directory)).filter((file) => file.endsWith(".json")).length,
    0,
  );
  assert.equal(
    (await readdir(directory)).filter((file) => file.endsWith(".wav")).length,
    0,
  );
  const ready = await prepareListeningAudio(
    listeningExercise,
    {},
    { directory, renderTurn },
  );
  assert.equal(ready.segments.length, 4);
  assert.equal(calls, 5);
  await assert.rejects(
    prepareListeningAudio(
      listeningExercise,
      { lea: "unknown" },
      { directory, renderTurn },
    ),
    /inconnue/,
  );
  await assert.rejects(
    prepareListeningAudio(
      listeningExercise,
      { unknown: "fr-FR-DeniseNeural" },
      { directory, renderTurn },
    ),
    /Interlocuteur inconnu/,
  );
});

test("level defaults and distinct same-gender voices are stable, and malformed PCM is rejected", () => {
  assert.equal(recommendedListeningSpeed("A1"), 0.85);
  assert.equal(recommendedListeningSpeed("B1"), 0.95);
  assert.equal(recommendedListeningSpeed("B2"), 1);
  const defaults = defaultListeningVoices([
    { id: "a", name: "A", gender: "female" },
    { id: "b", name: "B", gender: "female" },
  ]);
  assert.notEqual(defaults.a, defaults.b);
  assert.throws(() => readListeningPcm(Buffer.from("broken")), /invalide/);
  assert.throws(
    () => readListeningPcm(listeningWav(Buffer.alloc(100)).subarray(0, 50)),
    /incomplet/,
  );
});

test("cached speech includes character context and changes only when its delivery changes", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-character-"));
  const directions: string[] = [];
  const renderTurn = async (
    _text: string,
    _voice: unknown,
    delivery: ReturnType<typeof turnDelivery>,
  ) => {
    directions.push(delivery.instruction);
    return listeningWav(Buffer.alloc(4800));
  };
  const input = {
    ...listeningExercise,
    dialoguePlan: {
      situation: "Two friends calmly compare plans.",
      speakerGoals: listeningExercise.speakers.map((speaker) => ({
        speakerId: speaker.id,
        personality: "Practical and patient",
        intention: "Agree on a plan",
        baselineEmotion: "calm" as const,
      })),
      beats: [{ purpose: "Compare plans", turnIndexes: [0, 1, 2, 3] }],
    },
  };
  const first = await prepareListeningAudio(
    input,
    {},
    { directory, renderTurn },
  );
  const cached = await prepareListeningAudio(
    input,
    {},
    { directory, renderTurn },
  );
  assert.equal(first.id, cached.id);
  assert.equal(directions.length, input.turns.length);
  assert.ok(
    directions.every((direction) =>
      direction.includes("Practical and patient"),
    ),
  );
  const changed = await prepareListeningAudio(
    {
      ...input,
      dialoguePlan: {
        ...input.dialoguePlan,
        situation: "Two colleagues address an urgent booking problem.",
      },
    },
    {},
    { directory, renderTurn },
  );
  assert.notEqual(first.id, changed.id);
  assert.equal(directions.length, input.turns.length * 2);
});

test("all supplied ambience filenames including aliases and busy versions resolve to their own scenes", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "ambience-catalog-"));
  const supplied = [
    "airport",
    "beach",
    "busycafe",
    "busyrestaurant",
    "busystation",
    "busystreet",
    "cafe",
    "cinemahall",
    "heavyrain",
    "home",
    "insidebus",
    "insidecar",
    "insidetrain",
    "museum",
    "office",
    "outdoormarket",
    "park",
    "rain",
    "reception_waitingroom",
    "restaurant",
    "school",
    "seaside",
    "shop",
    "station",
    "street",
    "studio",
    "supermarket",
  ];
  for (const name of supplied)
    await writeFile(path.join(directory, `${name}.wav`), "fixture");
  const recordings = await availableListeningAmbience(directory);
  assert.equal(Object.keys(recordings).length, 27);
  assert.deepEqual(
    Object.keys(recordings).sort(),
    Object.keys(sceneLabels).sort(),
  );
  assert.equal(new Set(Object.values(recordings)).size, 27);
  assert.equal(recordings.nature, "/audio/ambience/park.wav");
  assert.equal(recordings.train, "/audio/ambience/insidetrain.wav");
  assert.equal(
    recordings.reception,
    "/audio/ambience/reception_waitingroom.wav",
  );
  assert.notEqual(recordings.busycafe, recordings.cafe);
});

test("four-person groups get stable distinct voices, including three speakers of the same gender", () => {
  const speakers = [
    { id: "a", name: "A", gender: "female" as const },
    { id: "b", name: "B", gender: "female" as const },
    { id: "c", name: "C", gender: "female" as const },
    { id: "d", name: "D", gender: "male" as const },
  ];
  const voices = defaultListeningVoices(speakers, true);
  assert.equal(new Set(Object.values(voices)).size, 4);
  assert.deepEqual(defaultListeningVoices(speakers, true), voices);
  assert.equal(voices.a, "qwen-fr-denise");
  assert.equal(voices.b, "qwen-fr-charline");
  assert.equal(voices.c, "qwen-fr-ariane");
  assert.equal(voices.d, "qwen-fr-henri");
});

test("four same-gender participants remain local with separate francophone identities", () => {
  for (const gender of ["female", "male"] as const) {
    const speakers = Array.from({ length: 4 }, (_, i) => ({
      id: `s${i}`,
      name: `Person ${i}`,
      gender,
    }));
    const defaults = Object.values(defaultListeningVoices(speakers, true));
    assert.equal(new Set(defaults).size, 4);
    for (const id of defaults) {
      const voice = listeningVoices.find((voice) => voice.id === id)!;
      assert.ok(id.startsWith("qwen-fr-"));
      assert.equal(voice.engine, "qwen-1.7b");
      assert.equal(voice.gender, gender);
      assert.match(voice.description, /sans contrôle émotionnel direct/);
    }
  }
  for (const voice of listeningVoices.filter((voice) =>
    voice.id.startsWith("qwen-custom-"),
  )) {
    assert.match(voice.description, /accent non natif possible/);
    assert.ok(!voice.recommended);
  }
});

test("four-person mixed conversation filters only remote and recorded turns while keeping local voices clean", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-group-"));
  const speakers = [
    {
      id: "lea",
      name: "Léa",
      gender: "female" as const,
      channel: "direct" as const,
    },
    {
      id: "marc",
      name: "Marc",
      gender: "male" as const,
      channel: "phone" as const,
    },
    {
      id: "nora",
      name: "Nora",
      gender: "female" as const,
      channel: "direct" as const,
    },
    {
      id: "hugo",
      name: "Hugo",
      gender: "male" as const,
      channel: "voicemail" as const,
    },
  ];
  const pcm = Buffer.alloc(4800);
  for (let i = 0; i < pcm.length / 2; i++)
    pcm.writeInt16LE(Math.round(6000 * Math.sin(i * 0.3)), i * 2);
  const input = {
    speakers,
    turns: speakers.map((speaker, index) => ({
      speakerId: speaker.id,
      text: `Réplique française numéro ${index}.`,
      emotion: "calm" as const,
    })),
  };
  const recording = await prepareListeningAudio(
    input,
    {},
    { directory, renderTurn: async () => listeningWav(pcm) },
  );
  const output = readListeningPcm(
    await readFile(path.join(directory, `${recording.id}.wav`)),
  );
  assert.equal(new Set(Object.values(recording.voices!)).size, 4);
  for (const segment of recording.segments) {
    const samples = output.subarray(
      Math.round(segment.start * 24000) * 2,
      Math.round(segment.end * 24000) * 2,
    );
    if (["lea", "nora"].includes(segment.speakerId))
      assert.deepEqual(samples, pcm);
    else assert.notDeepEqual(samples, pcm);
  }
});

test("audio progress reports actual completed passages and device, and late viewers share the same render", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "listening-progress-"));
  const firstEvents: ListeningAudioProgress[] = [],
    secondEvents: ListeningAudioProgress[] = [];
  let calls = 0;
  let release!: () => void, reachedSecond!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const second = new Promise<void>((resolve) => {
    reachedSecond = resolve;
  });
  const renderTurn = async (
    _text: string,
    _voice: unknown,
    _delivery: unknown,
    progress?: (event: ListeningWorkerProgress) => void,
  ) => {
    calls++;
    progress?.({
      stage: "loading_model",
      device: "gpu",
      deviceName: "Test GPU",
    });
    progress?.({
      stage: "synthesizing",
      device: "gpu",
      deviceName: "Test GPU",
    });
    if (calls === 2) {
      reachedSecond();
      await gate;
    }
    return listeningWav(Buffer.alloc(4800));
  };
  const voices = { lea: "qwen-custom-vivian", marc: "qwen-custom-ryan" };
  const first = prepareListeningAudio(listeningExercise, voices, {
    directory,
    renderTurn,
    onProgress: (progress) => firstEvents.push(progress),
  });
  await second;
  const joined = prepareListeningAudio(listeningExercise, voices, {
    directory,
    renderTurn,
    onProgress: (progress) => secondEvents.push(progress),
  });
  // Wait for the independent cache lookup to join the in-flight render.
  for (
    let i = 0;
    i < 100 && !secondEvents.some((event) => event.completed === 1);
    i++
  )
    await new Promise((resolve) => setTimeout(resolve, 2));
  assert.ok(
    secondEvents.some(
      (event) => event.completed === 1 && event.deviceName === "Test GPU",
    ),
  );
  release();
  const [a, b] = await Promise.all([first, joined]);
  assert.equal(a.id, b.id);
  assert.equal(calls, listeningExercise.turns.length);
  assert.ok(firstEvents.some((event) => event.stage === "loading_model"));
  assert.ok(firstEvents.some((event) => event.stage === "assembling"));
  assert.equal(firstEvents.at(-1)?.completed, listeningExercise.turns.length);
  assert.equal(firstEvents.at(-1)?.stage, "ready");
  for (let i = 1; i < firstEvents.length; i++)
    assert.ok(firstEvents[i].completed >= firstEvents[i - 1].completed);
  const cachedEvents: ListeningAudioProgress[] = [];
  await prepareListeningAudio(listeningExercise, voices, {
    directory,
    renderTurn,
    onProgress: (event) => cachedEvents.push(event),
  });
  assert.equal(calls, listeningExercise.turns.length);
  assert.equal(
    cachedEvents.at(-1)?.cachedTurns,
    listeningExercise.turns.length,
  );
});

test("supplied ambience receives steady calibrated gain and unknown recordings stay unchanged", () => {
  assert.equal(ambienceRecordingGain("/audio/ambience/home.wav"), 21.329);
  assert.equal(ambienceRecordingGain("/audio/ambience/office.wav?v=1"), 29.757);
  assert.equal(ambienceRecordingGain("/audio/ambience/busycafe.wav"), 4.559);
  assert.equal(ambienceRecordingGain("/audio/ambience/rain.wav"), 8.209);
  assert.equal(ambienceRecordingGain("/audio/ambience/home.mp3?v=1"), 21.329);
  assert.equal(ambienceRecordingGain("/audio/ambience/unknown.mp3"), 1);
});
