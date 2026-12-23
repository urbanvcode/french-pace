// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { frenchPronunciationVoice, normalizeSpeechText, speechInputText } from "./speech-text";

import { AVAILABLE_VOICES, DEFAULT_AUDIO_SETTINGS, type AudioEngine, type AudioSettings, type VoiceOption } from "./audio-options";
import {
  BROWSER_VOICE_NAME,
  BROWSER_VOICE_REASON,
  PLAYER_SPEEDS,
  clampSeek,
  clearNowPlaying,
  currentPlace,
  locateInTimeline,
  publishNowPlaying,
  timelineDurations,
  timelinePosition,
  timelineTotal,
  type AudioSource,
  type NowPlayingStatus,
} from "./now-playing";
export { AVAILABLE_VOICES, SPEED_OPTIONS, DEFAULT_AUDIO_SETTINGS } from "./audio-options";
export type { AudioEngine, AudioSettings, VoiceOption } from "./audio-options";
export type { AudioSource } from "./now-playing";

const STORAGE_KEY = "frenchprep_audio_settings";
const SETTINGS_EVENT = "frenchprep_audio_settings_changed";
export const AUDIO_STATE_EVENT = "frenchprep_audio_state_changed";
export const KARAOKE_STATE_EVENT = "frenchprep_karaoke_state_changed";
export const RECORDING_STATE_EVENT = "frenchprep_recording_state_changed";
export const STOP_RECORDING_COMMAND_EVENT = "frenchprep_stop_recording_command";
export const CANCEL_ANALYSIS_COMMAND_EVENT =
  "frenchprep_cancel_analysis_command";

export interface KaraokeProgress {
  playing: boolean;
  text: string;
  wordIndex: number;
  currentTime: number;
  duration: number;
}

let currentKaraokeProgress: KaraokeProgress | null = null;

export function getKaraokeProgress(): KaraokeProgress | null {
  return currentKaraokeProgress;
}

export function subscribeKaraokeState(
  callback: (progress: KaraokeProgress | null) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<KaraokeProgress | null>).detail;
    callback(detail ?? null);
  };
  window.addEventListener(KARAOKE_STATE_EVENT, handler);
  return () => window.removeEventListener(KARAOKE_STATE_EVENT, handler);
}

/**
 * Estimates natural French speech duration based on syllable/word length and punctuation cadence.
 * Used as immediate fallback so karaoke starts instantly with audio even before media duration headers resolve.
 */
export function estimateFrenchSpeechDuration(
  text: string,
  speed = 1.0,
): number {
  if (!text) return 1.0;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = Math.max(1, words.length);
  // Average speaking rate in French: ~2.7 words/second
  // Commas add ~0.25s pause, sentence terminators (.!?) add ~0.45s pause
  const commaCount = (text.match(/[,;:]/g) || []).length;
  const periodCount = (text.match(/[.!?]/g) || []).length;

  const baseSeconds = wordCount / 2.7 + commaCount * 0.25 + periodCount * 0.45;
  const safeSpeed = typeof speed === "number" && speed > 0 ? speed : 1.0;
  return Math.max(0.6, baseSeconds / safeSpeed);
}

export function splitTextForTts(text: string, maxLength = 2500): string[] {
  const limit = Math.max(1, Math.floor(maxLength));
  const sentences = text.match(/[^.!?;\n]+[.!?;]+|[^.!?;\n]+/g) || [];
  const units: string[] = [];

  for (const sentence of sentences) {
    const words = sentence.trim().split(/\s+/).filter(Boolean);
    let part = "";
    for (const word of words) {
      if (word.length > limit) {
        if (part) (units.push(part), (part = ""));
        for (let offset = 0; offset < word.length; offset += limit)
          units.push(word.slice(offset, offset + limit));
        continue;
      }
      const next = part ? `${part} ${word}` : word;
      if (next.length > limit) {
        units.push(part);
        part = word;
      } else {
        part = next;
      }
    }
    if (part) units.push(part);
  }

  const chunks: string[] = [];
  let current = "";
  for (const unit of units) {
    const next = current ? `${current} ${unit}` : unit;
    if (next.length > limit) {
      if (current) chunks.push(current);
      current = unit;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Accurately maps current audio playback time and total duration to tokenized French word indices.
 * Weights words by length and punctuation pauses to match natural speech rhythm.
 */
export function computeWordIndexAtTime(
  text: string,
  currentTime: number,
  duration: number,
  speed = 1.0,
): number {
  if (!text || currentTime <= 0) return 0;

  // Fallback to estimated speech duration if browser audio.duration is not yet finite/positive
  let effectiveTotalDuration = duration;
  if (!Number.isFinite(effectiveTotalDuration) || effectiveTotalDuration <= 0) {
    effectiveTotalDuration = estimateFrenchSpeechDuration(text, speed);
  }

  const regex =
    /([a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*|[^a-zA-ZÀ-ÿ0-9'’-]+)/g;
  const tokens = text.match(regex) || [];

  interface WordEntry {
    word: string;
    weight: number;
  }

  const wordEntries: WordEntry[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const isWord = /^[a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*$/.test(tok);
    if (!isWord) continue;

    let w = Math.max(2, tok.length);
    const nextTok = tokens[i + 1] || "";
    if (/[.,!?;:»«]/.test(nextTok)) {
      if (/[.!?]/.test(nextTok)) {
        w += 4; // Sentence cadence pause
      } else {
        w += 2; // Comma or clause pause
      }
    }
    wordEntries.push({ word: tok, weight: w });
  }

  if (wordEntries.length === 0) return 0;
  if (wordEntries.length === 1) return 0;

  // Speech timing calibration:
  // - Lead padding (~40-60ms) accounts for initial vocal onset
  // - Tail padding (~350-450ms) accounts for trailing silence / reverb in TTS audio
  // This prevents word highlighting from lagging behind the spoken voice at the end of sentences
  const leadPadding = Math.min(0.06, effectiveTotalDuration * 0.02);
  const tailPadding = Math.min(
    0.45,
    Math.max(0.15, effectiveTotalDuration * 0.1),
  );
  const effectiveDuration = Math.max(
    0.1,
    effectiveTotalDuration - leadPadding - tailPadding,
  );
  const effectiveCurrentTime = Math.max(0, currentTime - leadPadding);
  const progressRatio = Math.min(1.0, effectiveCurrentTime / effectiveDuration);

  const totalWeight = wordEntries.reduce((sum, item) => sum + item.weight, 0);
  const targetWeight = progressRatio * totalWeight;

  let accumulated = 0;
  for (let idx = 0; idx < wordEntries.length; idx++) {
    accumulated += wordEntries[idx].weight;
    if (accumulated >= targetWeight) {
      return idx;
    }
  }

  return wordEntries.length - 1;
}

const WORD_IN_TEXT = /[a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*/g;

/** The sentence holding a word, counted as `computeWordIndexAtTime` counts, so it follows the karaoke. */
export function sentenceAtWord(text: string, wordIndex: number): string | null {
  const sentences = text.match(/[^.!?…\n]+[.!?…]*[»”"')]*/g) || [];
  let seen = 0;
  let last: string | null = null;
  for (const raw of sentences) {
    const sentence = raw.trim();
    const words = sentence.match(WORD_IN_TEXT)?.length ?? 0;
    if (!words) continue;
    seen += words;
    last = sentence;
    if (wordIndex < seen) return sentence;
  }
  return last;
}

export function getAudioSettings(): AudioSettings {
  if (typeof window === "undefined") {
    return DEFAULT_AUDIO_SETTINGS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_SETTINGS;
    const parsed = JSON.parse(raw);
    const engine = parsed.engine || DEFAULT_AUDIO_SETTINGS.engine;
    let voice = parsed.voice || DEFAULT_AUDIO_SETTINGS.voice;

    // Ensure selected voice belongs to the active engine
    const matchingVoices = AVAILABLE_VOICES.filter((v) => v.engine === engine);
    if (
      !matchingVoices.some((v) => v.id === voice) &&
      matchingVoices.length > 0
    ) {
      const rec =
        matchingVoices.find((v) => v.recommended) || matchingVoices[0];
      voice = rec.id;
    }

    return {
      engine,
      voice,
      speed:
        typeof parsed.speed === "number"
          ? parsed.speed
          : DEFAULT_AUDIO_SETTINGS.speed,
      device: parsed.device || DEFAULT_AUDIO_SETTINGS.device,
      exaggeration:
        typeof parsed.exaggeration === "number" ? parsed.exaggeration : 0.5,
      cfgWeight: typeof parsed.cfgWeight === "number" ? parsed.cfgWeight : 0.5,
      showFloatingStatus: parsed.showFloatingStatus ?? true,
      showModelBadge: parsed.showModelBadge ?? true,
      karaokeEnabled: parsed.karaokeEnabled ?? true,
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export function resolveLanguageVoice(
  engine: AudioEngine,
  voiceId: string,
  language = "fr",
  text = "",
): { engine: AudioEngine; voice: string } {
  const voice = AVAILABLE_VOICES.find((item) => item.id === voiceId);
  const languageCode = language.toLowerCase().split(/[-_]/)[0];
  const isVoiceForLanguage = (item: VoiceOption) => {
    // « en » as a language code only stands in an id: in a description it is the French word, and
    // « lus en français » used to put Rémy Studio and Vivienne Studio aside for Denise.
    if (languageCode === "fr")
      return !/(english|anglais)/i.test(`${item.name} ${item.accent} ${item.description}`) && !/(^|-)en(-|$)/i.test(item.id);
    return true;
  };

  if (voice && voice.engine === engine && isVoiceForLanguage(voice))
    return { engine, voice: engine === "edge" ? frenchPronunciationVoice(voice.id, text, language) : voice.id };

  const sameEngineVoice = AVAILABLE_VOICES.filter(
    (item) => item.engine === engine && isVoiceForLanguage(item),
  ).sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended))[0];
  if (sameEngineVoice) return { engine, voice: sameEngineVoice.id };

  const defaultFrenchVoice = AVAILABLE_VOICES.find(
    (item) => item.id === DEFAULT_AUDIO_SETTINGS.voice,
  );
  return defaultFrenchVoice
    ? { engine: defaultFrenchVoice.engine, voice: defaultFrenchVoice.id }
    : { engine: "google", voice: "google-fr" };
}

export function saveAudioSettings(
  settings: Partial<AudioSettings>,
): AudioSettings {
  const current = getAudioSettings();
  const updated: AudioSettings = {
    ...current,
    ...settings,
  };

  // Ensure selected voice matches the engine
  const matchingVoices = AVAILABLE_VOICES.filter(
    (v) => v.engine === updated.engine,
  );
  if (
    !matchingVoices.some((v) => v.id === updated.voice) &&
    matchingVoices.length > 0
  ) {
    const rec = matchingVoices.find((v) => v.recommended) || matchingVoices[0];
    updated.voice = rec.id;
  }

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(
        new CustomEvent(SETTINGS_EVENT, { detail: updated }),
      );
    } catch {
      // ignore
    }
    // What's playing follows Réglages, unless the screen chose this sound's speed itself.
    if (typeof settings.speed === "number" && currentSession && !currentSession.speedForced)
      setFrenchAudioSpeed(settings.speed);
  }
  return updated;
}

export function subscribeAudioSettings(
  callback: (settings: AudioSettings) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (e: Event) => {
    const custom = e as CustomEvent<AudioSettings>;
    callback(custom.detail || getAudioSettings());
  };

  window.addEventListener(SETTINGS_EVENT, handler);
  return () => window.removeEventListener(SETTINGS_EVENT, handler);
}

export function getPersonaFromVoice(voiceId?: string): {
  name: string;
  gender: "female" | "male";
  modelName: string;
} {
  const current = getAudioSettings();
  const targetId = voiceId || current.voice;
  const voice =
    AVAILABLE_VOICES.find((v) => v.id === targetId) ||
    AVAILABLE_VOICES.find((v) => v.engine === current.engine) ||
    AVAILABLE_VOICES[0];
  const cleanName = voice.name
    .replace(
      /^(Chatterbox|Kokoro|Piper|Edge|Qwen3-TTS\s+\d+(?:\.\d+)?B\s*·)\s*/i,
      "",
    )
    .trim();
  const firstName = cleanName.split(/\s+/)[0] || "Céline";
  return {
    name: firstName,
    gender: voice.gender,
    modelName: voice.name,
  };
}

/**
 * Builds the URL to stream or fetch French audio from the backend
 */
export function buildAudioUrl(
  text: string,
  custom?: Partial<AudioSettings> & { isVocab?: boolean; language?: string },
): string {
  const current = getAudioSettings();
  const engine = custom?.engine || current.engine;
  const voice = custom?.voice || current.voice;
  const speed = custom?.speed ?? current.speed;
  const device = custom?.device || current.device;
  const exaggeration = custom?.exaggeration ?? current.exaggeration ?? 0.5;
  const cfgWeight = custom?.cfgWeight ?? current.cfgWeight ?? 0.5;

  const params = new URLSearchParams({
    text: speechInputText(text, custom?.language || "fr"),
    engine,
    voice,
    speed: String(speed),
    device,
    exaggeration: String(exaggeration),
    cfgWeight: String(cfgWeight),
  });

  if (custom?.isVocab) {
    params.set("vocab", "true");
  }
  if (custom?.language) {
    params.set("lang", custom.language);
  }

  return `/api/vocabulary/audio?${params.toString()}`;
}

// Global player tracker to avoid overlapping audio
let currentActiveAudio: HTMLAudioElement | null = null;
let currentActiveObjectUrl: string | null = null;
let currentStopCallback: (() => void) | null = null;
let currentActiveRaf: number | null = null;
let currentAudioSessionId = 0;

type ClipOutcome = "ended" | "jumped" | "stopped";

/**
 * One thing being read aloud, from start to end, however many clips it takes. Long text can't
 * be one request, so progress, seek and speed all work on this rather than on a clip.
 */
interface PlaybackSession {
  clips: string[];
  estimates: number[];
  actual: (number | null)[];
  index: number;
  /** Where to start in the next clip to load, in seconds of that clip. */
  startOffset: number;
  startPaused: boolean;
  status: NowPlayingStatus;
  speed: number;
  /** The caller chose this speed for this sound, so changing it isn't the learner's new default. */
  speedForced: boolean;
  href: string;
  source: AudioSource;
  options: PlaySequenceOptions;
  stopped: boolean;
  /** Ends the clip in hand: at a seek to another clip, or at a stop. */
  settleClip: ((outcome: ClipOutcome) => void) | null;
  /** The clip's place, while the browser's voice reads it. */
  speech: { position: number; total: number; sentence: string | null } | null;
  modelName: string | null;
  fallbackMessage: string | null;
  wordIndex: number;
  clipTime: number;
  lastPublish: string;
}

let currentSession: PlaybackSession | null = null;
/** Bumped to ignore a browser voice's late events after it's been stopped. */
let currentSpeechRun = 0;

function publishSession(session: PlaybackSession, force = false) {
  if (session !== currentSession) return;
  const durations = timelineDurations(session.estimates, session.actual);
  const speech = session.speech;
  const position = speech
    ? speech.position
    : timelinePosition(durations, session.index, session.clipTime);
  const clip = session.clips[session.index] ?? "";
  const sentence = session.source.hideText
    ? null
    : speech
      ? speech.sentence
      : sentenceAtWord(clip, session.wordIndex);
  // A few times a second is plenty for a bar and a clock.
  const stamp = `${session.status}|${Math.round(position * 5)}|${sentence}|${session.speed}|${session.modelName}|${session.fallbackMessage}`;
  if (!force && stamp === session.lastPublish) return;
  session.lastPublish = stamp;
  publishNowPlaying(session, {
    status: session.status,
    title: session.source.title,
    href: session.href,
    sentence,
    position,
    duration: speech ? speech.total : timelineTotal(durations),
    estimated: !!speech || session.actual.some((value) => value === null),
    speed: session.speed,
    speeds: PLAYER_SPEEDS,
    seekBlocked: speech ? BROWSER_VOICE_REASON : (session.source.seekBlocked ?? null),
    speedBlocked: speech ? BROWSER_VOICE_REASON : (session.source.speedBlocked ?? null),
    modelName: session.modelName,
    fallbackMessage: session.fallbackMessage,
    play: resumeFrenchAudio,
    pause: pauseFrenchAudio,
    stop: stopFrenchAudio,
    seek: (seconds) => seekFrenchAudio(seconds),
    setSpeed: (rate) => setFrenchAudioSpeed(rate),
  });
}

/** Lets go of the clip in hand with nothing said to the screen, as the same sound goes on. */
function dropCurrentClip() {
  currentAudioSessionId++;
  if (currentActiveRaf) {
    cancelAnimationFrame(currentActiveRaf);
    currentActiveRaf = null;
  }
  if (currentActiveAudio) {
    try {
      currentActiveAudio.pause();
      currentActiveAudio.removeAttribute("src");
      currentActiveAudio.load();
    } catch {}
    currentActiveAudio = null;
  }
  if (currentActiveObjectUrl) {
    URL.revokeObjectURL(currentActiveObjectUrl);
    currentActiveObjectUrl = null;
  }
}

export function stopFrenchAudio() {
  dropCurrentClip();
  currentSpeechRun++;
  const session = currentSession;
  currentSession = null;
  if (session) {
    session.stopped = true;
    clearNowPlaying(session);
    session.settleClip?.("stopped");
  }
  currentKaraokeProgress = null;
  currentStopCallback?.();
  currentStopCallback = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window)
    window.speechSynthesis.cancel();
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
    );
    window.dispatchEvent(
      new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
    );
  }
}

/** Pause the active shared audio without resetting its playback position. */
export function pauseFrenchAudio() {
  if (currentActiveAudio && !currentActiveAudio.paused) {
    currentActiveAudio.pause();
    return;
  }
  // Between two clips, or still loading one: it starts paused.
  if (currentSession && !currentSession.speech && currentActiveAudio?.paused) {
    currentSession.startPaused = true;
    currentSession.status = "paused";
    publishSession(currentSession, true);
    return;
  }
  if (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    window.speechSynthesis.speaking &&
    !window.speechSynthesis.paused
  ) {
    window.speechSynthesis.pause();
    if (currentSession?.speech) {
      currentSession.status = "paused";
      publishSession(currentSession, true);
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, {
          detail: { playing: false, paused: true, text: currentSession.clips[currentSession.index] },
        }),
      );
    }
  }
}

/** Resume the active shared audio from its paused playback position. */
export function resumeFrenchAudio() {
  if (currentSession?.startPaused) currentSession.startPaused = false;
  if (currentActiveAudio?.paused) {
    if (currentActiveAudio.src) void currentActiveAudio.play().catch(() => {});
    else if (currentSession) {
      // Still loading: it starts playing when it's ready.
      currentSession.status = "loading";
      publishSession(currentSession, true);
    }
    return;
  }
  if (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    window.speechSynthesis.paused
  ) {
    window.speechSynthesis.resume();
    if (currentSession?.speech) {
      currentSession.status = "playing";
      publishSession(currentSession, true);
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, {
          detail: { playing: true, paused: false, text: currentSession.clips[currentSession.index] },
        }),
      );
    }
  }
}

/** Moves to a place in the whole sound, across clips if it has to. */
export function seekFrenchAudio(seconds: number) {
  const session = currentSession;
  if (!session || session.speech || session.source.seekBlocked) return;
  const durations = timelineDurations(session.estimates, session.actual);
  const target = clampSeek(seconds, timelineTotal(durations));
  const { index, offset } = locateInTimeline(durations, target);
  const audio = currentActiveAudio;
  if (index === session.index) {
    if (audio && audio.readyState >= 1) {
      audio.currentTime = offset;
      session.clipTime = offset;
      session.wordIndex = computeWordIndexAtTime(
        session.clips[index],
        offset,
        durations[index],
      );
    } else {
      session.startOffset = offset;
      session.clipTime = offset;
    }
    publishSession(session, true);
    return;
  }
  session.startPaused = session.status === "paused";
  session.index = index;
  session.startOffset = offset;
  session.clipTime = offset;
  session.wordIndex = 0;
  session.status = session.startPaused ? "paused" : "loading";
  publishSession(session, true);
  dropCurrentClip();
  session.settleClip?.("jumped");
}

/** Changes the speed of what's playing, straight away. Clips are rendered at 1×, so none is re-made. */
export function setFrenchAudioSpeed(rate: number) {
  const session = currentSession;
  if (!session || session.speech || session.source.speedBlocked || session.speed === rate) return;
  session.speed = rate;
  if (currentActiveAudio) {
    currentActiveAudio.defaultPlaybackRate = rate;
    currentActiveAudio.playbackRate = rate;
  }
  session.options.onSpeedChange?.(rate);
  publishSession(session, true);
  if (!session.speedForced && getAudioSettings().speed !== rate)
    saveAudioSettings({ speed: rate });
}

export interface PlayAudioOptions {
  /** What's playing and the way back to it, for the sound popup. Every caller says. */
  source: AudioSource;
  speed?: number;
  customSettings?: Partial<AudioSettings> & {
    isVocab?: boolean;
    language?: string;
  };
  onStart?: () => void;
  onPause?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onStop?: () => void;
  onError?: (err: unknown) => void;
  /** The learner changed the speed from the popup: the screen's own control follows. */
  onSpeedChange?: (rate: number) => void;
}

export interface PlaySequenceOptions extends PlayAudioOptions {
  /** The clip to start from. */
  startAt?: number;
  /** A clip is about to be heard, including after a seek to it. */
  onClip?: (index: number, text: string) => void;
}

export function stopVoiceRecording() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(STOP_RECORDING_COMMAND_EVENT));
  }
}

export function cancelVoiceAnalysis() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CANCEL_ANALYSIS_COMMAND_EVENT));
  }
}

/**
 * Global helper to play authentic French audio anywhere in the app with 1 call!
 */
const examAudioLocks = new Set<string>();
let queuedExamPronunciation: {
  clips: string[];
  options: PlaySequenceOptions;
  resolve: (audio: HTMLAudioElement) => void;
  reject: (reason: Error) => void;
} | null = null;
export function holdWordAudio(owner: string) {
  examAudioLocks.add(owner);
  return () => {
    examAudioLocks.delete(owner);
    if (!examAudioLocks.size && queuedExamPronunciation) {
      const queued = queuedExamPronunciation;
      queuedExamPronunciation = null;
      void playFrenchSequence(queued.clips, queued.options).then(queued.resolve, queued.reject);
    }
  };
}

/** Text longer than one request plays as several clips, as one sound. */
const LONGEST_CLIP = 2500;

export async function playFrenchAudio(
  text: string,
  options: PlayAudioOptions,
): Promise<HTMLAudioElement> {
  const clean = normalizeSpeechText(text);
  if (!clean) throw new Error("Empty text provided to playFrenchAudio");
  return playFrenchSequence(
    clean.length > LONGEST_CLIP ? splitTextForTts(clean, LONGEST_CLIP) : [clean],
    options,
  );
}

/** Plays several clips as one sound: one bar, one clock, one speed. */
export async function playFrenchSequence(
  clips: string[],
  options: PlaySequenceOptions,
): Promise<HTMLAudioElement> {
  const clean = clips.map((clip) => normalizeSpeechText(clip)).filter(Boolean);
  if (!clean.length) throw new Error("Empty text provided to playFrenchAudio");
  if (examAudioLocks.size) {
    return new Promise<HTMLAudioElement>((resolve, reject) => {
      queuedExamPronunciation?.reject(new Error("Une autre prononciation a été demandée pendant l'audio de l'examen."));
      queuedExamPronunciation = { clips: clean, options, resolve, reject };
    });
  }

  stopFrenchAudio();
  const settings = getAudioSettings();
  const forced = options.speed || options.customSettings?.speed;
  const session: PlaybackSession = {
    clips: clean,
    estimates: clean.map((clip) => estimateFrenchSpeechDuration(clip)),
    actual: clean.map(() => null),
    index: Math.max(0, Math.min(options.startAt ?? 0, clean.length - 1)),
    startOffset: 0,
    startPaused: false,
    status: "loading",
    speed: forced || settings.speed || 1.0,
    speedForced: !!forced,
    href: options.source?.href ?? currentPlace(),
    source: options.source ?? { title: "Lecture à voix haute" },
    options,
    stopped: false,
    settleClip: null,
    speech: null,
    modelName: null,
    fallbackMessage: null,
    wordIndex: 0,
    clipTime: 0,
    lastPublish: "",
  };
  currentSession = session;
  publishSession(session, true);
  currentStopCallback = () => (options.onStop || options.onEnded)?.();

  let audio = new Audio();
  while (!session.stopped) {
    audio = new Audio();
    options.onClip?.(session.index, clean[session.index]);
    const outcome = await playClip(session, audio);
    if (outcome === "stopped") break;
    if (outcome === "jumped") continue;
    if (session.index >= clean.length - 1) break;
    session.index += 1;
    session.startOffset = 0;
    session.clipTime = 0;
    session.wordIndex = 0;
    session.status = session.startPaused ? "paused" : "loading";
  }
  return audio;
}

/** Plays the session's current clip until it ends, the session moves on, or it stops. */
function playClip(
  session: PlaybackSession,
  audio: HTMLAudioElement,
): Promise<ClipOutcome> {
  const clean = session.clips[session.index];
  const clipIndex = session.index;
  const options = session.options;
  const isLastClip = () => clipIndex >= session.clips.length - 1;
  const thisSessionId = ++currentAudioSessionId;

  const settings = getAudioSettings();
  const requestedEngine = options.customSettings?.engine || settings.engine;
  const isKaraokeAllowed = options.customSettings?.karaokeEnabled ?? settings.karaokeEnabled ?? true;
  const requestedVoice = options.customSettings?.voice || settings.voice;
  const requestedLanguage = options.customSettings?.language || "fr";
  const resolvedVoice = resolveLanguageVoice(
    requestedEngine,
    requestedVoice,
    requestedLanguage,
    clean,
  );
  let activeEngine = resolvedVoice.engine;
  const activeVoice = resolvedVoice.voice;
  const voiceObj =
    AVAILABLE_VOICES.find((v) => v.id === activeVoice) ||
    AVAILABLE_VOICES.find((v) => v.engine === activeEngine);
  let modelName = voiceObj ? voiceObj.name : activeEngine.toUpperCase();
  let fallbackMessage: string | undefined;

  const estDur = session.estimates[clipIndex];

  if (isKaraokeAllowed) {
    currentKaraokeProgress = {
      playing: !session.startPaused,
      text: clean,
      wordIndex: 0,
      currentTime: 0,
      duration: estDur,
    };
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(KARAOKE_STATE_EVENT, {
          detail: currentKaraokeProgress,
        }),
      );
    }
  }

  // Rendered at 1× and sped up here, so a speed changed while playing needs no new clip, and
  // voices that ignore a requested speed still follow it.
  const url = buildAudioUrl(clean, {
    ...options.customSettings,
    engine: activeEngine,
    voice: activeVoice,
    speed: 1,
  });
  audio.preload = "none";
  // A browser resets the rate to its default whenever a source loads, so the default holds it too.
  audio.defaultPlaybackRate = session.speed;
  audio.playbackRate = session.speed;
  currentActiveAudio = audio;

  return new Promise<ClipOutcome>((resolve, reject) => {
    let lastDispatchedWordIndex = -1;
    let objectUrl: string | null = null;

    const cleanupObjectUrl = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        if (currentActiveObjectUrl === objectUrl) currentActiveObjectUrl = null;
        objectUrl = null;
      }
    };

    session.settleClip = (outcome) => {
      session.settleClip = null;
      cleanupObjectUrl();
      resolve(outcome);
    };

    const noteDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0)
        session.actual[clipIndex] = audio.duration;
    };

    const syncKaraokeStep = () => {
      if (thisSessionId !== currentAudioSessionId) return;
      let dur = audio.duration;
      if (!Number.isFinite(dur) || dur <= 0) {
        dur = estDur;
      }
      const curTime = audio.currentTime || 0;
      const wIdx = computeWordIndexAtTime(clean, curTime, dur);
      session.clipTime = curTime;
      session.wordIndex = wIdx;

      if (isKaraokeAllowed) {
        if (wIdx !== lastDispatchedWordIndex) {
          lastDispatchedWordIndex = wIdx;
          currentKaraokeProgress = {
            playing: !audio.paused,
            text: clean,
            wordIndex: wIdx,
            currentTime: curTime,
            duration: dur,
          };
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent(KARAOKE_STATE_EVENT, {
                detail: currentKaraokeProgress,
              }),
            );
          }
        }
      }
      options.onTimeUpdate?.(curTime, dur);
      publishSession(session);

      if (!audio.paused && !audio.ended && typeof window !== "undefined") {
        if (isKaraokeAllowed) {
          currentActiveRaf = requestAnimationFrame(syncKaraokeStep);
        }
      }
    };

    const startRafLoop = () => {
      if (thisSessionId !== currentAudioSessionId) return;
      if (!isKaraokeAllowed) return;
      if (currentActiveRaf) cancelAnimationFrame(currentActiveRaf);
      if (typeof window !== "undefined") {
        currentActiveRaf = requestAnimationFrame(syncKaraokeStep);
      }
    };

    const stopRafLoop = () => {
      if (currentActiveRaf) {
        cancelAnimationFrame(currentActiveRaf);
        currentActiveRaf = null;
      }
    };

    const stateDetail = (playing: boolean, paused: boolean) => ({
      playing,
      paused,
      text: clean,
      engine: activeEngine,
      modelName,
      fallbackMessage,
    });

    audio.addEventListener("timeupdate", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      syncKaraokeStep();
    });

    audio.addEventListener("durationchange", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      noteDuration();
      publishSession(session, true);
    });

    audio.addEventListener("play", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      session.status = "playing";
      session.startPaused = false;
      noteDuration();
      publishSession(session, true);
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, { detail: stateDetail(true, false) }),
      );
      if (currentKaraokeProgress?.text === clean) {
        currentKaraokeProgress = { ...currentKaraokeProgress, playing: true };
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, {
            detail: currentKaraokeProgress,
          }),
        );
      }
      options.onStart?.();
      if (isKaraokeAllowed) {
        syncKaraokeStep();
        startRafLoop();
      }
    });

    audio.addEventListener("playing", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      if (isKaraokeAllowed) {
        syncKaraokeStep();
        startRafLoop();
      }
    });

    audio.addEventListener("pause", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      // The end of a clip pauses it too, just before it ends: not the learner's pause.
      if (audio.ended) return;
      stopRafLoop();
      session.status = "paused";
      publishSession(session, true);
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, { detail: stateDetail(false, true) }),
      );
      options.onPause?.();
      if (currentKaraokeProgress?.text === clean) {
        currentKaraokeProgress = { ...currentKaraokeProgress, playing: false };
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, {
            detail: currentKaraokeProgress,
          }),
        );
      }
    });

    audio.addEventListener("ended", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      stopRafLoop();
      noteDuration();
      session.settleClip = null;
      if (currentActiveAudio === audio) {
        currentActiveAudio = null;
      }
      if (!isLastClip()) {
        // More of the same sound follows: nothing has stopped, so nothing says so.
        cleanupObjectUrl();
        resolve("ended");
        return;
      }
      currentStopCallback = null;
      currentSession = null;
      session.stopped = true;
      clearNowPlaying(session);
      currentKaraokeProgress = null;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
        );
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
        );
      }
      options.onEnded?.();
      cleanupObjectUrl();
      resolve("ended");
    });

    const giveUp = () => {
      session.settleClip = null;
      session.stopped = true;
      if (currentActiveAudio === audio) {
        currentActiveAudio = null;
        currentStopCallback = null;
      }
      if (currentSession === session) currentSession = null;
      clearNowPlaying(session);
      currentKaraokeProgress = null;
    };

    audio.addEventListener("error", (e) => {
      if (thisSessionId !== currentAudioSessionId) return;
      stopRafLoop();
      giveUp();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
        );
      }
      options.onError?.(e);

      // Do not silently replace a failed local Qwen model with the browser's unrelated voice.
      if (
        !activeEngine.startsWith("qwen-") &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window
      ) {
        speakWithBrowserVoice(session, requestedLanguage, clipIndex);
      }
      cleanupObjectUrl();
      reject(e);
    });

    const startPlayback = async () => {
      try {
        // Recheck the requested engine after a repair; old browser entries may
        // contain fallback audio. Successful audio is still cached on disk.
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
          let detail = `${activeEngine.toUpperCase()} speech service failed (${response.status}).`;
          try {
            const body = (await response.json()) as { error?: string };
            if (body.error) detail = body.error;
          } catch {}
          throw new Error(detail);
        }
        const servedEngine = response.headers.get("X-TTS-Engine") || activeEngine;
        if (servedEngine === "google-fallback") {
          const requestedVoiceName = voiceObj?.name || activeEngine.toUpperCase();
          let isEnglishUi =
            typeof navigator !== "undefined" &&
            navigator.language.toLowerCase().startsWith("en");
          try {
            if (typeof window !== "undefined") {
              isEnglishUi =
                window.localStorage.getItem("frenchprep:settings-language") === "en";
            }
          } catch {}
          activeEngine = "google";
          modelName = "Google TTS · secours / fallback";
          fallbackMessage = isEnglishUi
            ? `${requestedVoiceName} was unavailable; Google TTS took over.`
            : `${requestedVoiceName} est indisponible : Google TTS a pris le relais.`;
        } else if (servedEngine === "google") {
          activeEngine = "google";
          modelName = "Google Web TTS";
        }
        session.modelName = modelName;
        session.fallbackMessage = fallbackMessage ?? null;
        const audioBlob = await response.blob();
        if (thisSessionId !== currentAudioSessionId) return;
        objectUrl = URL.createObjectURL(audioBlob);
        currentActiveObjectUrl = objectUrl;
        audio.src = objectUrl;
        if (thisSessionId !== currentAudioSessionId) return;
        if (session.startOffset > 0 || session.startPaused) {
          // A place to start from, or staying paused after a seek: it needs the file's length first.
          audio.preload = "auto";
          await new Promise<void>((ready, failed) => {
            audio.addEventListener("loadedmetadata", () => ready(), { once: true });
            audio.addEventListener("error", () => failed(audio.error), { once: true });
            audio.load();
          });
          if (thisSessionId !== currentAudioSessionId) return;
          noteDuration();
          const longest = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 0.05) : session.startOffset;
          audio.currentTime = Math.min(session.startOffset, longest);
          session.clipTime = audio.currentTime;
          session.startOffset = 0;
          syncKaraokeStep();
        }
        if (session.startPaused) {
          session.status = "paused";
          publishSession(session, true);
          window.dispatchEvent(
            new CustomEvent(AUDIO_STATE_EVENT, { detail: stateDetail(false, true) }),
          );
          return;
        }
        await audio.play();
      } catch (err) {
        if (thisSessionId !== currentAudioSessionId) return;
        // A file that won't load has its own handler above, which may hand over to the browser's voice.
        if (audio.error) return;
        giveUp();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
          );
          window.dispatchEvent(
            new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
          );
        }
        options.onError?.(err);
        cleanupObjectUrl();
        reject(err);
      }
    };

    void startPlayback();
  });
}

/**
 * The browser's own voice, when a clip's file can't be played. It reads what's left. It can pause,
 * but it can't seek or change speed once started, so the popup says so and offers neither.
 */
function speakWithBrowserVoice(
  failed: PlaybackSession,
  language: string,
  fromClip: number,
) {
  const languageCode = language.toLowerCase().split(/[-_]/)[0];
  const voices = window.speechSynthesis.getVoices();
  const voice =
    voices.find(
      (v) =>
        v.lang.toLowerCase() ===
        `${languageCode}-${languageCode === "fr" ? "fr" : languageCode}`,
    ) || voices.find((v) => v.lang.toLowerCase().startsWith(`${languageCode}-`));
  if (!voice) return;

  const rest = failed.clips.slice(fromClip);
  const total = rest.reduce((sum, clip) => sum + estimateFrenchSpeechDuration(clip), 0);
  const session: PlaybackSession = {
    ...failed,
    clips: rest,
    estimates: rest.map((clip) => estimateFrenchSpeechDuration(clip)),
    actual: rest.map(() => null),
    index: 0,
    status: "playing",
    stopped: false,
    settleClip: null,
    speech: { position: 0, total, sentence: sentenceAtWord(rest[0], 0) },
    // It's this voice that's speaking now, not the one that was asked for.
    modelName: BROWSER_VOICE_NAME,
    lastPublish: "",
  };
  const run = ++currentSpeechRun;
  currentSession = session;
  currentStopCallback = () => (failed.options.onStop || failed.options.onEnded)?.();
  publishSession(session, true);
  window.dispatchEvent(
    new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: true, paused: false, text: rest[0] } }),
  );

  window.speechSynthesis.cancel();
  let spoken = 0;
  rest.forEach((clip, index) => {
    const say = speechInputText(clip, language);
    const length = estimateFrenchSpeechDuration(clip);
    const utterance = new SpeechSynthesisUtterance(say);
    utterance.lang = language.toLowerCase().startsWith("fr") ? "fr-FR" : language;
    utterance.rate = failed.speed;
    utterance.voice = voice;
    const startsAt = spoken;
    spoken += length;
    utterance.onboundary = (event) => {
      if (run !== currentSpeechRun || !session.speech) return;
      session.index = index;
      session.speech.position = startsAt + (event.charIndex / Math.max(1, say.length)) * length;
      session.speech.sentence = sentenceAtWord(
        clip,
        clip.slice(0, event.charIndex).trim().split(/\s+/).filter(Boolean).length,
      );
      publishSession(session);
    };
    utterance.onend = () => {
      if (run !== currentSpeechRun || index < rest.length - 1) return;
      currentSession = null;
      currentStopCallback = null;
      clearNowPlaying(session);
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
      );
      failed.options.onEnded?.();
    };
    window.speechSynthesis.speak(utterance);
  });
}

// ==========================================
// 🎙️ RECONNAISSANCE VOCALE (ASR / STT - SPEAKING)
// ==========================================

export type AsrEngine = "nemotron" | "whisper" | "browser";

export interface AsrModelOption {
  id: string;
  name: string;
  engine: AsrEngine;
  description: string;
  vramMB: number;
  latencyDesc: string;
  recommended?: boolean;
}

export interface AsrSettings {
  engine: AsrEngine;
  model: string;
  locale: "fr-FR" | "fr-CA" | "auto";
  latencyMode: "realtime" | "balanced" | "accurate";
  punctuation: boolean;
  device: "auto" | "gpu" | "cpu";
}

export const AVAILABLE_ASR_MODELS: AsrModelOption[] = [
  {
    id: "nvidia/nemotron-3.5-asr-streaming-0.6b",
    name: "NVIDIA Nemotron 3.5 ASR (0.6B)",
    engine: "nemotron",
    description:
      "FastConformer streaming SOTA • Ponctuation & apostrophes françaises natives (RTX 5090)",
    vramMB: 1200,
    latencyDesc: "~80 ms (Ultra-faible)",
    recommended: true,
  },
  {
    id: "openai/whisper-large-v3-turbo",
    name: "OpenAI Whisper Large v3 Turbo",
    engine: "whisper",
    description:
      "Architecture Encoder-Decoder SOTA • Grande robustesse aux accents et bruits",
    vramMB: 1600,
    latencyDesc: "~200 ms (Rapide)",
  },
  {
    id: "openai/whisper-large-v3",
    name: "OpenAI Whisper Large v3",
    engine: "whisper",
    description:
      "Modèle complet haute précision • Recommandé pour les accents marqués et les enregistrements difficiles",
    vramMB: 3100,
    latencyDesc: "Plus lent (précision maximale)",
  },
  {
    id: "openai/whisper-base",
    name: "Whisper Base (74M)",
    engine: "whisper",
    description: "Modèle compact ultra-léger • Consommation GPU minimale",
    vramMB: 300,
    latencyDesc: "~50 ms (Instantané)",
  },
  {
    id: "browser-native",
    name: "Reconnaissance Web Native (Navigateur)",
    engine: "browser",
    description:
      "Moteur vocal natif du navigateur (Chrome / Edge) • 0 Mo VRAM requis",
    vramMB: 0,
    latencyDesc: "Temps réel",
  },
];

export const DEFAULT_ASR_SETTINGS: AsrSettings = {
  engine: "nemotron",
  model: "nvidia/nemotron-3.5-asr-streaming-0.6b",
  locale: "fr-FR",
  latencyMode: "realtime",
  punctuation: true,
  device: "gpu",
};

const ASR_STORAGE_KEY = "frenchprep_asr_settings";
const ASR_SETTINGS_EVENT = "frenchprep_asr_settings_changed";

export function getAsrSettings(): AsrSettings {
  if (typeof window === "undefined") return DEFAULT_ASR_SETTINGS;
  try {
    const raw = localStorage.getItem(ASR_STORAGE_KEY);
    if (!raw) return DEFAULT_ASR_SETTINGS;
    const parsed = JSON.parse(raw);
    const engine = parsed.engine || DEFAULT_ASR_SETTINGS.engine;
    let model = parsed.model || DEFAULT_ASR_SETTINGS.model;

    // Ensure selected model belongs to the active engine
    const matchingModels = AVAILABLE_ASR_MODELS.filter(
      (m) => m.engine === engine,
    );
    if (
      !matchingModels.some((m) => m.id === model) &&
      matchingModels.length > 0
    ) {
      const rec =
        matchingModels.find((m) => m.recommended) || matchingModels[0];
      model = rec.id;
    }

    return {
      engine,
      model,
      locale: parsed.locale || DEFAULT_ASR_SETTINGS.locale,
      latencyMode: parsed.latencyMode || DEFAULT_ASR_SETTINGS.latencyMode,
      punctuation: parsed.punctuation ?? DEFAULT_ASR_SETTINGS.punctuation,
      device: parsed.device || DEFAULT_ASR_SETTINGS.device,
    };
  } catch {
    return DEFAULT_ASR_SETTINGS;
  }
}

export function saveAsrSettings(settings: Partial<AsrSettings>): AsrSettings {
  const current = getAsrSettings();
  const updated: AsrSettings = { ...current, ...settings };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(ASR_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(
        new CustomEvent(ASR_SETTINGS_EVENT, { detail: updated }),
      );
    } catch {}
  }
  return updated;
}

export function subscribeAsrSettings(
  callback: (settings: AsrSettings) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<AsrSettings>;
    callback(custom.detail || getAsrSettings());
  };
  window.addEventListener(ASR_SETTINGS_EVENT, handler);
  return () => window.removeEventListener(ASR_SETTINGS_EVENT, handler);
}
