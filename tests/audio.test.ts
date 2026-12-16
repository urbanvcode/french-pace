// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  AVAILABLE_VOICES,
  DEFAULT_AUDIO_SETTINGS,
  SPEED_OPTIONS,
  buildAudioUrl,
  resolveLanguageVoice,
  splitTextForTts,
} from "../src/lib/audioSettings";
import {
  determineCacheTier,
  generateCacheHash,
  getCacheStats,
} from "../src/lib/audioCacheManager";

test("Audio settings has valid default configuration", () => {
  assert.equal(DEFAULT_AUDIO_SETTINGS.engine, "edge");
  assert.equal(DEFAULT_AUDIO_SETTINGS.voice, "fr-FR-RemyMultilingualNeural");
  assert.equal(DEFAULT_AUDIO_SETTINGS.speed, 1.0);
  assert.ok(DEFAULT_AUDIO_SETTINGS.voice.length > 0);
});

test("Voice registry contains Chatterbox, Kokoro, Piper, Edge, Qwen, and Google options", () => {
  const chatterboxVoices = AVAILABLE_VOICES.filter(
    (v) => v.engine === "chatterbox",
  );
  assert.ok(chatterboxVoices.some((v) => v.id === "chatterbox-fr-celine"));
  assert.ok(chatterboxVoices.some((v) => v.id === "chatterbox-fr-antoine"));
  assert.ok(chatterboxVoices.some((v) => v.id === "chatterbox-turbo-en"));

  const kokoroVoices = AVAILABLE_VOICES.filter((v) => v.engine === "kokoro");
  assert.ok(kokoroVoices.some((v) => v.id === "ff_siwis"));

  const piperVoices = AVAILABLE_VOICES.filter((v) => v.engine === "piper");
  assert.ok(piperVoices.some((v) => v.gender === "female"));
  assert.ok(piperVoices.some((v) => v.gender === "male"));

  const edgeVoices = AVAILABLE_VOICES.filter((v) => v.engine === "edge");
  assert.ok(edgeVoices.some((v) => v.id.includes("Vivienne")));
  assert.ok(edgeVoices.some((v) => v.id.includes("Remy")));

  const googleVoices = AVAILABLE_VOICES.filter((v) => v.engine === "google");
  assert.ok(googleVoices.some((v) => v.id === "google-fr"));
});

test("French playback replaces an English voice with a French voice", () => {
  assert.deepEqual(
    resolveLanguageVoice("chatterbox", "chatterbox-turbo-en", "fr"),
    { engine: "chatterbox", voice: "chatterbox-fr-celine" },
  );
  assert.deepEqual(resolveLanguageVoice("piper", "fr_FR-siwis-medium", "fr"), {
    engine: "piper",
    voice: "fr_FR-siwis-medium",
  });
});

test("long French articles split into TTS-safe chunks without losing words", () => {
  const source =
    "Une première phrase assez longue pour former un passage.\n\nUne deuxième phrase suit avec plusieurs mots encore ici.";
  const chunks = splitTextForTts(source, 32);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 32));
  assert.equal(
    chunks.join(" ").replace(/\s+/g, " "),
    source.replace(/\s+/g, " "),
  );
});

test("Speed options range from beginner to advanced exam speeds", () => {
  assert.ok(SPEED_OPTIONS.length >= 4);
  const values = SPEED_OPTIONS.map((o) => o.value);
  assert.ok(values.includes(0.75));
  assert.ok(values.includes(1.0));
  assert.ok(values.includes(1.25));
});

test("buildAudioUrl constructs properly encoded query parameters including Chatterbox options", () => {
  const url = buildAudioUrl("Bonjour le monde", {
    engine: "chatterbox",
    voice: "chatterbox-fr-celine",
    speed: 0.85,
    device: "gpu",
    exaggeration: 0.7,
    cfgWeight: 0.35,
    isVocab: true,
    language: "fr",
  });

  assert.ok(url.startsWith("/api/vocabulary/audio?"));
  const query = new URLSearchParams(url.replace("/api/vocabulary/audio?", ""));
  assert.equal(query.get("text"), "Bonjour le monde");
  assert.equal(query.get("engine"), "chatterbox");
  assert.equal(query.get("voice"), "chatterbox-fr-celine");
  assert.equal(query.get("speed"), "0.85");
  assert.equal(query.get("device"), "gpu");
  assert.equal(query.get("exaggeration"), "0.7");
  assert.equal(query.get("cfgWeight"), "0.35");
  assert.equal(query.get("vocab"), "true");
  assert.equal(query.get("lang"), "fr");
});

test("AudioCacheManager correctly determines tier for vocabulary vs dynamic sentences", () => {
  // Explicit flag
  assert.equal(determineCacheTier("Un texte quelconque", true), "vocab");
  assert.equal(determineCacheTier("Un texte quelconque", "true"), "vocab");

  // Short dictionary entry <= 80 chars
  assert.equal(determineCacheTier("bonjour"), "vocab");
  assert.equal(determineCacheTier("faire la grasse matinée"), "vocab");

  // Long sentences / tutor chat > 80 chars or multi-sentence paragraphs
  const longSentence =
    "Dans cette épreuve du TEF Canada, vous devez poser une dizaine de questions précises pour obtenir des informations sur cette annonce immobilière.";
  assert.equal(determineCacheTier(longSentence), "dynamic");

  const multiSentence =
    "Bonjour ! Comment allez-vous ? Je suis prêt pour le cours.";
  assert.equal(determineCacheTier(multiSentence), "dynamic");
});

test("AudioCacheManager generates deterministic cache hashes", () => {
  const hash1 = generateCacheHash({
    engine: "chatterbox",
    voice: "chatterbox-fr-celine",
    speed: 1.0,
    device: "gpu",
    language: "fr",
    exaggeration: 0.5,
    cfgWeight: 0.5,
    text: "Bonjour !",
  });

  const hash2 = generateCacheHash({
    engine: "chatterbox",
    voice: "chatterbox-fr-celine",
    speed: 1.0,
    device: "gpu",
    language: "fr",
    exaggeration: 0.5,
    cfgWeight: 0.5,
    text: "Bonjour !",
  });

  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 32);

  // Different text should yield different hash
  const hash3 = generateCacheHash({
    engine: "chatterbox",
    voice: "chatterbox-fr-celine",
    speed: 1.0,
    device: "gpu",
    language: "fr",
    exaggeration: 0.5,
    cfgWeight: 0.5,
    text: "Au revoir !",
  });
  assert.notEqual(hash1, hash3);
});

test("AudioCacheManager returns valid storage metrics", () => {
  const stats = getCacheStats();
  assert.ok(typeof stats.totalBytes === "number");
  assert.ok(typeof stats.totalFiles === "number");
  assert.ok(typeof stats.vocabBytes === "number");
  assert.ok(typeof stats.dynamicBytes === "number");
  assert.ok(typeof stats.quotaPercent === "number");
  assert.ok(typeof stats.byEngine === "object");
});

test("Audio settings enables karaoke sync by default", () => {
  assert.equal(DEFAULT_AUDIO_SETTINGS.karaokeEnabled, true);
});

test("computeWordIndexAtTime accurately maps playback progress to word tokens with speech calibration", async () => {
  const { computeWordIndexAtTime } = await import("../src/lib/audioSettings");
  const sentence = "Bonjour, comment allez-vous aujourd'hui ?";

  // At the start (0s of 4s), should be first word (index 0)
  assert.equal(computeWordIndexAtTime(sentence, 0, 4.0), 0);

  // During leading onset padding (e.g. 0.02s of 4s), stays cleanly at index 0
  assert.equal(computeWordIndexAtTime(sentence, 0.02, 4.0), 0);

  // Near the middle (~2s of 4s), should advance to middle words (index 1 or 2)
  const midIndex = computeWordIndexAtTime(sentence, 2.0, 4.0);
  assert.ok(midIndex >= 1 && midIndex <= 2);

  // Tail-calibrated end timing: at 3.6s of 4.0s (when voice finishes and trailing silence starts),
  // it should already hit the final word (index 3: aujourd'hui), eliminating lagging behind!
  assert.equal(computeWordIndexAtTime(sentence, 3.6, 4.0), 3);
  assert.equal(computeWordIndexAtTime(sentence, 3.8, 4.0), 3);
  assert.equal(computeWordIndexAtTime(sentence, 4.0, 4.0), 3);

  // Edge cases: empty text or negative playback time
  assert.equal(computeWordIndexAtTime("", 1.0, 4.0), 0);
  assert.equal(computeWordIndexAtTime("SingleWord", 0.5, 1.0), 0);
  assert.equal(computeWordIndexAtTime(sentence, -1.0, 4.0), 0);
  assert.equal(computeWordIndexAtTime(sentence, 0, 0), 0);

  // Unresolved / streaming duration fallback: when duration is Infinity or 0,
  // it gracefully falls back to estimated duration so karaoke starts immediately and NEVER freezes at 0
  const uncalibratedMidIndex = computeWordIndexAtTime(sentence, 1.2, Infinity);
  assert.ok(
    uncalibratedMidIndex >= 1,
    "Should advance past word 0 even when duration is Infinity",
  );
});

test("estimateFrenchSpeechDuration calculates realistic spoken duration for French sentences", async () => {
  const { estimateFrenchSpeechDuration } =
    await import("../src/lib/audioSettings");
  const shortText = "Bonjour !";
  const mediumText = "Bonjour, comment allez-vous aujourd'hui ?";
  const longText =
    "Dans cette épreuve du TEF Canada, vous devez poser une dizaine de questions pour obtenir des informations.";

  const shortDur = estimateFrenchSpeechDuration(shortText, 1.0);
  const medDur = estimateFrenchSpeechDuration(mediumText, 1.0);
  const longDur = estimateFrenchSpeechDuration(longText, 1.0);

  assert.ok(shortDur >= 0.6 && shortDur <= 2.0);
  assert.ok(medDur > shortDur);
  assert.ok(longDur > medDur);

  // Speed scaling works as expected
  const fastDur = estimateFrenchSpeechDuration(mediumText, 1.5);
  const slowDur = estimateFrenchSpeechDuration(mediumText, 0.75);
  assert.ok(fastDur < medDur);
  assert.ok(slowDur > medDur);
});
