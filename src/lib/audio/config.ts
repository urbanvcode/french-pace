// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The audio settings that were spelled out across the code. Safe to import from a browser
 * component: nothing here reads a key or touches the disk.
 */

/** Every engine a learner can pick for an activity. Saved versions store these exact names. */
export const AUDIO_PROVIDER_IDS = [
  "elevenlabs",
  "local-natural",
  "local-design",
  "standard",
] as const;

/** The engines that spend credits. A test pins this against the registry's `paid` flag. */
export const PAID_AUDIO_PROVIDER_IDS = ["elevenlabs"] as const;

/** The paid voice's request settings. `similarity` is sent with every paid request. */
export const PREMIUM_VOICE = {
  modelId: "eleven_v4",
  languageCode: "fr",
  outputFormat: "pcm_24000",
  similarity: 0.8,
} as const;

/** The two stability settings on offer: natural is the default, steady is the news default. */
export const PREMIUM_STABILITY = { natural: 0.5, steady: 1 } as const;

/** Longest script, in characters, the paid voice takes per recording. */
export const PREMIUM_SCRIPT_LIMITS = { activity: 20000, news: 26000 } as const;

/** One line may not exceed `lineMax`; a block closes before passing `blockMax`. */
export const PREMIUM_BLOCK_LIMITS = { lineMax: 2000, blockMax: 1900 } as const;

/** Read-only recommendations verified in the connected voice catalogue. */
export const PREMIUM_RECOMMENDED_VOICE_IDS = [
  "ucMmKRQbfDEYyb2IIGax",
  "jfEwztGDkpbpy89xeku6",
] as const;

/**
 * What the paid voice may be asked to speak. The learner's rule: only an activity's main
 * conversation or topic, never options, expressions, single words or instructions. A request
 * with any other purpose is refused before anything is sent. `speaking-chosen-line` is the one
 * line a learner asks to hear in a speaking activity: it existed before this list and is
 * reported in private/docs/overhaul/PROGRESS.md, Chunk 8.1, for a decision. `lesson-text` is a lesson's
 * whole text, from plan chunk 8.4. Do not add a purpose here without the user's say.
 */
export const PREMIUM_PURPOSES = [
  "activity-conversation",
  "news-topic",
  "settings-trial",
  "speaking-chosen-line",
  "lesson-text",
] as const;

/**
 * Frozen. This word is part of the hash that finds a saved news signature
 * (`data/audio/news-identities/`). It names the model those recordings were made with, so it
 * must not follow PREMIUM_VOICE.modelId: changing it would lose every saved signature.
 */
export const NEWS_IDENTITY_MODEL_KEY = "eleven_v4";

/**
 * App voices. `profile` is the capability checked before use; `pool` is where voices are drawn
 * from; `labControl` is the steady take the natural voices render with.
 */
export const APP_VOICES = {
  "local-natural": {
    profile: "qwen-custom-natural",
    pool: "natural-profile",
    labControl: { steady: true, take: 0 },
  },
  "local-design": { profile: "qwen-design", pool: "voice-design" },
  standard: { profile: "edge", pool: "edge" },
} as const;

/** How app voices read a line: the speaker's character comes from the scene direction. */
export const APP_VOICE_DELIVERY = {
  pitch: 0,
  rate: 1,
  exaggeration: 0.4,
} as const;

/** The free voice a lesson gets when the learner asks for one. */
export const LESSON_APP_VOICE = "standard" as const;

/** A lesson's longest spoken line, in characters, leaving room below the paid line limit for cues. */
export const LESSON_LINE_MAX = 1500;

/** Silence after a line of an app voice when the script sets none. */
export const APP_VOICE_DEFAULT_PAUSE_MS = 260;
