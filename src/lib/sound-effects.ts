// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

/**
 * Interface sounds (2.0.10): short ElevenLabs effects in public/audio/sfx, one per moment. On and
 * quiet by default. Each can be turned off on its own, notifications have their own level, and
 * nothing plays while other audio plays or the microphone records.
 */
export const SOUND_GROUPS = {
  answers: ["right", "wrong"],
  wins: ["activity-done", "streak", "badge", "defi", "revanche", "shield", "plan-ready"],
  alerts: ["ai-ready", "notification", "exam-minute"],
  moves: ["card-deal", "word-place", "word-save", "step", "welcome"],
} as const;
export type SoundGroup = keyof typeof SOUND_GROUPS;
export type SoundId = (typeof SOUND_GROUPS)[SoundGroup][number];
export const SOUND_IDS = Object.values(SOUND_GROUPS).flat() as SoundId[];
/** Alerts follow the notification level; the rest the main level. */
const ALERTS = new Set<SoundId>(SOUND_GROUPS.alerts);

export type SoundPrefs = {
  enabled: boolean;
  volume: number;
  notificationVolume: number;
  off: Partial<Record<SoundId, boolean>>;
};
export const SOUND_PREFS_KEY = "frenchprep:sound-effects";
export const SOUND_PREFS_EVENT = "frenchprep:sound-effects";
/** Clips recorded quieter than the rest, lifted so every sound sits at one level (the user, 17 Dec). */
const LIFT: Partial<Record<string, number>> = { wrong: 1.6, "plan-ready": 1.6, notification: 1.6, "word-place": 1.6 };

export const DEFAULT_SOUND_PREFS: SoundPrefs = { enabled: true, volume: 0.35, notificationVolume: 0.5, off: {} };

export function readSoundPrefs(): SoundPrefs {
  if (typeof window === "undefined") return DEFAULT_SOUND_PREFS;
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_PREFS_KEY) || "{}");
    return { ...DEFAULT_SOUND_PREFS, ...saved, off: { ...(saved.off || {}) } };
  } catch {
    return DEFAULT_SOUND_PREFS;
  }
}

export function saveSoundPrefs(patch: Partial<SoundPrefs>): SoundPrefs {
  const next = { ...readSoundPrefs(), ...patch };
  localStorage.setItem(SOUND_PREFS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(SOUND_PREFS_EVENT, { detail: next }));
  return next;
}

/** The microphone is recording: set by the recorder, so no sound lands in a recording. */
let recording = false;
export function setSoundRecording(on: boolean) {
  recording = on;
}

/** Any page audio or video playing (listening, voices, the film) keeps the interface quiet. */
function otherAudioPlaying(except?: HTMLAudioElement) {
  if (recording) return true;
  for (const media of Array.from(document.querySelectorAll("audio, video")) as HTMLMediaElement[])
    if (media !== except && !media.paused && !media.ended && !media.muted) return true;
  return playingSpeech();
}
function playingSpeech() {
  return typeof speechSynthesis !== "undefined" && speechSynthesis.speaking;
}

const cache = new Map<SoundId, HTMLAudioElement>();
/** Plays one interface sound, if it is on. `force` (the Réglages preview) skips the on/off checks. */
export function playSound(id: SoundId, { force = false }: { force?: boolean } = {}) {
  if (typeof window === "undefined") return;
  const prefs = readSoundPrefs();
  if (!force && (!prefs.enabled || prefs.off[id] || otherAudioPlaying())) return;
  if (navigator.webdriver) {
    // Automated tests stay quiet; they read which sounds would have played.
    const log = ((window as unknown as { __frenchpaceSounds?: string[] }).__frenchpaceSounds ??= []);
    log.push(id);
    return;
  }
  let audio = cache.get(id);
  if (!audio) {
    audio = new Audio(`/audio/sfx/${id}.mp3`);
    audio.preload = "auto";
    cache.set(id, audio);
  }
  const level = ALERTS.has(id) ? prefs.notificationVolume : prefs.volume;
  audio.volume = Math.min(1, Math.max(0, level * (LIFT[id] ?? 1)));
  audio.currentTime = 0;
  void audio.play().catch(() => {});
}
