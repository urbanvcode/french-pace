// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef } from "react";

/**
 * What the sound popup shows and controls. Every player reports here: the shared voice
 * (`playFrenchAudio`, `playFrenchSequence`) and screens with an audio element of their own
 * (`trackAudioElement`). One thing plays at a time, so the latest to start owns the record.
 */
export type NowPlayingStatus = "loading" | "playing" | "paused";

export interface NowPlaying {
  status: NowPlayingStatus;
  title: string;
  /** Where the sound was started, for the way back. */
  href: string;
  /** Null when the text is what's being tested, or isn't known. */
  sentence: string | null;
  position: number;
  duration: number;
  /** The duration is worked out from the text, as not every clip has loaded yet. */
  estimated: boolean;
  speed: number;
  speeds: readonly number[];
  /** Why seeking or the speed can't be used here, in the learner's words. Null when they can. */
  seekBlocked: string | null;
  speedBlocked: string | null;
  modelName?: string | null;
  fallbackMessage?: string | null;
  play: () => void;
  pause: () => void;
  stop: () => void;
  seek: (seconds: number) => void;
  setSpeed: (rate: number) => void;
}

export const PLAYER_SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export const SEEK_STEP_SECONDS = 10;

/** Who says a sound is on: every caller, by name, so the popup can say what's playing. */
export interface AudioSource {
  title: string;
  /** The way back. By default, the page the sound was started on. */
  href?: string;
  /** The text is what's being tested, so the popup mustn't show it. */
  hideText?: boolean;
  /** Seeking isn't allowed or doesn't make sense here. Says why. */
  seekBlocked?: string;
  /** The same for the speed. */
  speedBlocked?: string;
}

/** One reason for both, as both have one cause: the popup then says it once. */
export const BROWSER_VOICE_REASON =
  "Une fois lancée, la voix du navigateur ne peut ni se déplacer dans la lecture ni changer de vitesse.";
export const BROWSER_VOICE_NAME = "Voix du navigateur";

let current: { owner: object; state: NowPlaying } | null = null;
const listeners = new Set<() => void>();

export function getNowPlaying(): NowPlaying | null {
  return current?.state ?? null;
}

export function subscribeNowPlaying(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishNowPlaying(owner: object, state: NowPlaying) {
  current = { owner, state };
  listeners.forEach((listener) => listener());
}

/** Only the owner can clear: a stopped voice mustn't blank a screen's player that took over. */
export function clearNowPlaying(owner: object) {
  if (current?.owner !== owner) return;
  current = null;
  listeners.forEach((listener) => listener());
}

export function ownsNowPlaying(owner: object) {
  return current?.owner === owner;
}

export function currentPlace(): string {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
}

/** Only inside the app, and not back to the page already open. */
export function wayBackFrom(href: string, pathname: string): string | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  return href.split(/[?#]/)[0] === pathname ? null : href;
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function formatSpeed(rate: number): string {
  return `${String(rate).replace(".", ",")}×`;
}

/** The speeds to offer, with the one in use even when it isn't a usual one. */
export function speedChoices(speeds: readonly number[], speed: number): number[] {
  return [...new Set([...speeds, speed])].sort((a, b) => a - b);
}

/**
 * The length of each clip of a long text: what the audio says once a clip has loaded. Until then
 * the estimate from its text, scaled by how far off the estimates were for the clips already heard.
 */
export function timelineDurations(
  estimates: readonly number[],
  actual: readonly (number | null)[],
): number[] {
  let estimatedKnown = 0;
  let actualKnown = 0;
  estimates.forEach((estimate, index) => {
    const known = actual[index];
    if (known !== null && known !== undefined) {
      estimatedKnown += estimate;
      actualKnown += known;
    }
  });
  const scale = estimatedKnown > 0 ? actualKnown / estimatedKnown : 1;
  return estimates.map((estimate, index) => actual[index] ?? estimate * scale);
}

export function timelineTotal(durations: readonly number[]): number {
  return durations.reduce((sum, duration) => sum + duration, 0);
}

/** A place in one clip as a place in the whole text. */
export function timelinePosition(
  durations: readonly number[],
  index: number,
  offset: number,
): number {
  return timelineTotal(durations.slice(0, index)) + Math.max(0, offset);
}

/** Just short of the end, so a seek to the end still ends the sound by playing it out. */
export function clampSeek(seconds: number, total: number): number {
  const target = Number.isFinite(seconds) ? seconds : 0;
  return Math.max(0, Math.min(target, Math.max(0, total - 0.05)));
}

/** The clip and the place in it for a place in the whole text. */
export function locateInTimeline(
  durations: readonly number[],
  seconds: number,
): { index: number; offset: number } {
  let start = 0;
  for (let index = 0; index < durations.length; index++) {
    const end = start + durations[index];
    if (seconds < end) return { index, offset: Math.max(0, seconds - start) };
    start = end;
  }
  const last = Math.max(0, durations.length - 1);
  return { index: last, offset: durations[last] ?? 0 };
}

/** What a screen with its own audio element tells the popup. It may change as the screen does. */
export interface TrackedAudio extends AudioSource {
  /** Its own idea of the length, when the manifest knows better than the element. */
  duration?: () => number;
  sentence?: (position: number) => string | null;
  speeds?: readonly number[];
  /** The screen's own controls, so what it shows stays in step. By default, the element itself. */
  play?: () => void;
  pause?: () => void;
  stop?: () => void;
  seek?: (seconds: number) => void;
  setSpeed?: (rate: number) => void;
}

function sameForPopup(a: NowPlaying | null, b: NowPlaying) {
  return (
    !!a &&
    a.status === b.status &&
    a.title === b.title &&
    a.href === b.href &&
    a.sentence === b.sentence &&
    a.speed === b.speed &&
    a.duration === b.duration &&
    a.seekBlocked === b.seekBlocked &&
    a.speedBlocked === b.speedBlocked &&
    Math.abs(a.position - b.position) < 0.2
  );
}

/**
 * Reports a screen's own audio element to the popup. It reports once the element plays, and a
 * paused element keeps the popup only if it already had it: a screen waiting to be played, or
 * paused because another sound started, doesn't take the popup.
 */
export function trackAudioElement(audio: HTMLAudioElement, read: () => TrackedAudio) {
  const owner = {};
  let last: NowPlaying | null = null;
  let href: string | null = null;

  const build = (status: NowPlayingStatus): NowPlaying => {
    const meta = read();
    const own = audio.duration;
    const duration = meta.duration?.() || (Number.isFinite(own) ? own : 0);
    href ??= meta.href ?? currentPlace();
    return {
      status,
      title: meta.title,
      href: meta.href ?? href,
      sentence: meta.hideText ? null : (meta.sentence?.(audio.currentTime) ?? null),
      position: audio.currentTime || 0,
      duration,
      estimated: false,
      speed: audio.playbackRate,
      speeds: meta.speeds ?? PLAYER_SPEEDS,
      seekBlocked: meta.seekBlocked ?? null,
      speedBlocked: meta.speedBlocked ?? null,
      play: () => (read().play ? read().play!() : void audio.play().catch(() => {})),
      pause: () => (read().pause ? read().pause!() : audio.pause()),
      stop: () => {
        const stop = read().stop ?? read().pause;
        if (stop) stop();
        else audio.pause();
        last = null;
        clearNowPlaying(owner);
      },
      seek: (seconds) => {
        const target = clampSeek(seconds, read().duration?.() || audio.duration || 0);
        const seek = read().seek;
        if (seek) seek(target);
        else audio.currentTime = target;
        report(audio.paused ? "paused" : "playing", true);
      },
      setSpeed: (rate) => {
        const setSpeed = read().setSpeed;
        if (setSpeed) setSpeed(rate);
        else audio.playbackRate = rate;
      },
    };
  };
  function report(status: NowPlayingStatus, force = false) {
    const state = build(status);
    if (!force && ownsNowPlaying(owner) && sameForPopup(last, state)) return;
    last = state;
    publishNowPlaying(owner, state);
  }
  const whileOwned = () => {
    if (ownsNowPlaying(owner)) report(audio.paused ? "paused" : "playing");
  };
  const onPlay = () => report("playing", true);
  const onEnded = () => {
    last = null;
    clearNowPlaying(owner);
  };
  const events: [string, () => void][] = [
    ["play", onPlay],
    ["pause", whileOwned],
    ["timeupdate", whileOwned],
    ["ratechange", whileOwned],
    ["durationchange", whileOwned],
    ["ended", onEnded],
  ];
  for (const [name, handler] of events) audio.addEventListener(name, handler);
  if (!audio.paused) report("playing", true);
  return {
    /** The screen changed something the element can't tell us, such as showing its transcript. */
    refresh: whileOwned,
    release: () => {
      for (const [name, handler] of events) audio.removeEventListener(name, handler);
      clearNowPlaying(owner);
    },
  };
}

/** The same for a screen, following the element it names. `key` changes when the element does. */
export function useTrackedAudio(
  element: { current: HTMLAudioElement | null },
  key: unknown,
  meta: TrackedAudio,
) {
  const latest = useRef(meta);
  latest.current = meta;
  const tracked = useRef<ReturnType<typeof trackAudioElement> | null>(null);
  useEffect(() => {
    const audio = element.current;
    if (!audio) return;
    const handle = trackAudioElement(audio, () => latest.current);
    tracked.current = handle;
    return () => {
      handle.release();
      if (tracked.current === handle) tracked.current = null;
    };
  }, [element, key]);
  useEffect(() => {
    tracked.current?.refresh();
  });
}
