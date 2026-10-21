"use client";

import { frenchPronunciationVoice, normalizeSpeechText, speechInputText } from "./speech-text";

export type AudioEngine =
  | "chatterbox"
  | "kokoro"
  | "piper"
  | "edge"
  | "google"
  | "qwen-0.6b"
  | "qwen-1.7b";

export interface VoiceOption {
  id: string;
  name: string;
  gender: "female" | "male";
  accent: string;
  description: string;
  engine: AudioEngine;
  recommended?: boolean;
}

export interface AudioSettings {
  engine: AudioEngine;
  voice: string;
  speed: number; // 0.75, 0.85, 1.0, 1.15, 1.25
  device: "auto" | "gpu" | "cpu";
  exaggeration?: number; // 0.0 - 1.0 (default 0.5)
  cfgWeight?: number; // 0.0 - 1.0 (default 0.5)
  showFloatingStatus?: boolean; // default true
  showModelBadge?: boolean; // default true
  karaokeEnabled?: boolean; // default true (word highlight spotlight as TTS speaks)
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  // Chatterbox SOTA Neural
  {
    id: "chatterbox-fr-celine",
    name: "Chatterbox Céline",
    gender: "female",
    accent: "France (Studio)",
    description:
      "Modèle 500M SOTA Neural • Prosodie vivante, clonage zéro-shot (RTX 5090)",
    engine: "chatterbox",
    recommended: true,
  },
  {
    id: "chatterbox-fr-antoine",
    name: "Chatterbox Antoine",
    gender: "male",
    accent: "France (Parisien)",
    description:
      "Modèle 500M SOTA Neural • Voix masculine expressive et dynamique",
    engine: "chatterbox",
  },
  {
    id: "chatterbox-turbo-en",
    name: "Chatterbox Turbo (EN)",
    gender: "female",
    accent: "International (Anglais)",
    description:
      "Modèle 350M 1-step ultra-rapide • Balises d'émotion [laugh], [cough]",
    engine: "chatterbox",
  },
  // Kokoro SOTA
  {
    id: "ff_siwis",
    name: "Kokoro Siwis",
    gender: "female",
    accent: "France (Natif)",
    description: "Modèle 82M SOTA • Prosodie humaine vivante et naturelle",
    engine: "kokoro",
    recommended: true,
  },
  // Piper Local Neural
  {
    id: "fr_FR-siwis-medium",
    name: "Piper Siwis",
    gender: "female",
    accent: "France (Natif)",
    description: "100% Hors-ligne • Articulation claire et précise",
    engine: "piper",
    recommended: true,
  },
  {
    id: "fr_FR-upmc-medium",
    name: "Piper UPMC",
    gender: "male",
    accent: "France (Parisien)",
    description: "100% Hors-ligne • Voix masculine naturelle",
    engine: "piper",
  },
  // Edge Neural Studio
  {
    id: "fr-FR-VivienneMultilingualNeural",
    name: "Vivienne Studio",
    gender: "female",
    accent: "France (Studio)",
    description: "Expressive pour les textes • Mots courts lus en français par Denise",
    engine: "edge",
  },
  {
    id: "fr-FR-RemyMultilingualNeural",
    name: "Rémy Studio",
    gender: "male",
    accent: "France (Studio)",
    description: "Voix masculine pour les textes • Mots courts lus en français par Henri",
    engine: "edge",
    recommended: true,
  },
  {
    id: "fr-FR-DeniseNeural",
    name: "Denise",
    gender: "female",
    accent: "France (Classique)",
    description: "Ton journalistique et formel, idéal pour B2/C1",
    engine: "edge",
  },
  {
    id: "fr-FR-HenriNeural",
    name: "Henri",
    gender: "male",
    accent: "France (Classique)",
    description: "Ton calme et posé, parfait pour la compréhension orale",
    engine: "edge",
  },
  // Qwen3-TTS local French voice cloning (model weights download on first use)
  {
    id: "qwen-0.6b-celine",
    name: "Qwen3-TTS 0.6B · Céline",
    gender: "female",
    accent: "France (référence locale)",
    description:
      "Modèle léger local · Voix française de référence · GPU NVIDIA",
    engine: "qwen-0.6b",
    recommended: true,
  },
  {
    id: "qwen-1.7b-celine",
    name: "Qwen3-TTS 1.7B · Céline",
    gender: "female",
    accent: "France (référence locale)",
    description:
      "Modèle haute qualité local · Voix française de référence · GPU NVIDIA",
    engine: "qwen-1.7b",
    recommended: true,
  },
  // Google Fallback
  {
    id: "google-fr",
    name: "Google Web TTS",
    gender: "female",
    accent: "France",
    description: "Synthèse web standard légère",
    engine: "google",
  },
];

export const SPEED_OPTIONS = [
  { value: 0.75, label: "0.75x", description: "Lent (Débutant)" },
  { value: 0.85, label: "0.85x", description: "Modéré (Compréhension)" },
  { value: 1.0, label: "1.0x", description: "Normal (Natif)" },
  { value: 1.15, label: "1.15x", description: "Rapide (Fluide)" },
  { value: 1.25, label: "1.25x", description: "Avancé (TCF / DALF)" },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  engine: "edge",
  voice: "fr-FR-RemyMultilingualNeural",
  speed: 1.0,
  device: "auto",
  exaggeration: 0.5,
  cfgWeight: 0.5,
  showFloatingStatus: true,
  showModelBadge: true,
  karaokeEnabled: true,
};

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
    const metadata = `${item.id} ${item.name} ${item.accent} ${item.description}`;
    if (languageCode === "fr")
      return !/(english|anglais|\ben\b)/i.test(metadata);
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

export function stopFrenchAudio() {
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
  if (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    window.speechSynthesis.speaking &&
    !window.speechSynthesis.paused
  ) {
    window.speechSynthesis.pause();
  }
}

/** Resume the active shared audio from its paused playback position. */
export function resumeFrenchAudio() {
  if (currentActiveAudio?.paused) {
    void currentActiveAudio.play().catch(() => {});
    return;
  }
  if (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    window.speechSynthesis.paused
  ) {
    window.speechSynthesis.resume();
  }
}

export interface PlayAudioOptions {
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
let queuedExamPronunciation: { text: string; options?: PlayAudioOptions; resolve: (audio: HTMLAudioElement) => void; reject: (reason: Error) => void } | null = null;
export function holdWordAudio(owner: string) {
  examAudioLocks.add(owner);
  return () => {
    examAudioLocks.delete(owner);
    if (!examAudioLocks.size && queuedExamPronunciation) {
      const queued = queuedExamPronunciation;
      queuedExamPronunciation = null;
      void playFrenchAudio(queued.text, queued.options).then(queued.resolve, queued.reject);
    }
  };
}
export async function playFrenchAudio(
  text: string,
  options?: PlayAudioOptions,
): Promise<HTMLAudioElement> {
  const clean = normalizeSpeechText(text);
  if (!clean) throw new Error("Empty text provided to playFrenchAudio");
  if (examAudioLocks.size) {
    return new Promise<HTMLAudioElement>((resolve, reject) => {
      queuedExamPronunciation?.reject(new Error("Une autre prononciation a été demandée pendant l'audio de l'examen."));
      queuedExamPronunciation = { text, options, resolve, reject };
    });
  }

  stopFrenchAudio();
  const thisSessionId = currentAudioSessionId;

  const settings = getAudioSettings();
  const requestedEngine = options?.customSettings?.engine || settings.engine;
  const isKaraokeAllowed = settings.karaokeEnabled ?? true;
  const requestedVoice = options?.customSettings?.voice || settings.voice;
  const requestedLanguage = options?.customSettings?.language || "fr";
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

  const activeSpeed =
    options?.speed || options?.customSettings?.speed || settings.speed || 1.0;
  const estDur = estimateFrenchSpeechDuration(clean, activeSpeed);

  if (isKaraokeAllowed) {
    currentKaraokeProgress = {
      playing: true,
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

  const url = buildAudioUrl(clean, {
    ...options?.customSettings,
    engine: activeEngine,
    voice: activeVoice,
    speed: activeSpeed,
  });
  const audio = new Audio();
  audio.preload = "none";
  audio.playbackRate = activeSpeed;
  currentActiveAudio = audio;
  currentStopCallback = options?.onStop || options?.onEnded || null;

  return new Promise((resolve, reject) => {
    let lastDispatchedWordIndex = -1;
    let lastDispatchedTime = 0;
    let objectUrl: string | null = null;

    const cleanupObjectUrl = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        if (currentActiveObjectUrl === objectUrl) currentActiveObjectUrl = null;
        objectUrl = null;
      }
    };

    currentStopCallback = () => {
      cleanupObjectUrl();
      (options?.onStop || options?.onEnded)?.();
      resolve(audio);
    };

    const syncKaraokeStep = () => {
      if (thisSessionId !== currentAudioSessionId) return;
      let dur = audio.duration;
      if (!Number.isFinite(dur) || dur <= 0) {
        dur = estDur;
      }
      const curTime = audio.currentTime || 0;

      if (isKaraokeAllowed) {
        const wIdx = computeWordIndexAtTime(clean, curTime, dur, activeSpeed);
        if (wIdx !== lastDispatchedWordIndex) {
          lastDispatchedWordIndex = wIdx;
          lastDispatchedTime = curTime;
          currentKaraokeProgress = {
            playing: true,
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
      options?.onTimeUpdate?.(curTime, dur);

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

    audio.addEventListener("timeupdate", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      syncKaraokeStep();
    });

    audio.addEventListener("play", () => {
      if (thisSessionId !== currentAudioSessionId) return;
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, {
          detail: {
            playing: true,
            paused: false,
            text: clean,
            engine: activeEngine,
            modelName,
            fallbackMessage,
          },
        }),
      );
      if (currentKaraokeProgress?.text === clean) {
        currentKaraokeProgress = { ...currentKaraokeProgress, playing: true };
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, {
            detail: currentKaraokeProgress,
          }),
        );
      }
      options?.onStart?.();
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
      stopRafLoop();
      window.dispatchEvent(
        new CustomEvent(AUDIO_STATE_EVENT, {
          detail: {
            playing: false,
            paused: true,
            text: clean,
            engine: activeEngine,
            modelName,
            fallbackMessage,
          },
        }),
      );
      options?.onPause?.();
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
      if (currentActiveAudio === audio) {
        currentActiveAudio = null;
        currentStopCallback = null;
      }
      currentKaraokeProgress = null;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
        );
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
        );
      }
      options?.onEnded?.();
      cleanupObjectUrl();
      resolve(audio);
    });

    audio.addEventListener("error", (e) => {
      if (thisSessionId !== currentAudioSessionId) return;
      stopRafLoop();
      if (currentActiveAudio === audio) {
        currentActiveAudio = null;
        currentStopCallback = null;
      }
      currentKaraokeProgress = null;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
        );
      }
      options?.onError?.(e);

      // Do not silently replace a failed local Qwen model with the browser's unrelated voice.
      if (
        !activeEngine.startsWith("qwen-") &&
        typeof window !== "undefined" &&
        "speechSynthesis" in window
      ) {
        const u = new SpeechSynthesisUtterance(speechInputText(clean, requestedLanguage));
        u.lang = requestedLanguage.toLowerCase().startsWith("fr")
          ? "fr-FR"
          : requestedLanguage;
        u.rate = options?.customSettings?.speed ?? getAudioSettings().speed;
        const voices = window.speechSynthesis.getVoices();
        const languageCode = requestedLanguage.toLowerCase().split(/[-_]/)[0];
        const frVoice =
          voices.find(
            (v) =>
              v.lang.toLowerCase() ===
              `${languageCode}-${languageCode === "fr" ? "fr" : languageCode}`,
          ) ||
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(`${languageCode}-`),
          );
        if (frVoice) {
          u.voice = frVoice;
          u.onend = () => options?.onEnded?.();
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        }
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
        const audioBlob = await response.blob();
        if (thisSessionId !== currentAudioSessionId) return;
        objectUrl = URL.createObjectURL(audioBlob);
        currentActiveObjectUrl = objectUrl;
        audio.src = objectUrl;
        if (thisSessionId !== currentAudioSessionId) return;
        await audio.play();
      } catch (err) {
        if (thisSessionId !== currentAudioSessionId) return;
        if (currentActiveAudio === audio) {
          currentActiveAudio = null;
          currentStopCallback = null;
        }
        currentKaraokeProgress = null;
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent(AUDIO_STATE_EVENT, { detail: { playing: false } }),
          );
          window.dispatchEvent(
            new CustomEvent(KARAOKE_STATE_EVENT, { detail: null }),
          );
        }
        options?.onError?.(err);
        cleanupObjectUrl();
        reject(err);
      }
    };

    void startPlayback();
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
