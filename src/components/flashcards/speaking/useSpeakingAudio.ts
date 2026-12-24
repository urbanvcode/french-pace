// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AVAILABLE_VOICES,
  getAudioSettings,
  playFrenchAudio,
  stopFrenchAudio,
} from "@/lib/audioSettings";
import { trackAudioElement, type TrackedAudio } from "@/lib/now-playing";
import type { ListeningAudio } from "@/lib/listening-audio";
import { refineSegments, splitSegment } from "@/lib/audio-segments";
import type { SpeakingScriptLine } from "@/lib/schedule/speaking-content";

export type Gender = "female" | "male";

const SPEAKING_SEEK_REASON =
  "Ce dialogue se joue réplique par réplique : ses propres boutons reprennent une réplique.";

/** One player for every stage: live app voices by speaker gender, or the
 * cached studio version when it holds the exact line. */
export function useSpeakingAudio({
  title,
  script,
  partnerGender,
  learnerGender,
}: {
  title: string;
  script: SpeakingScriptLine[];
  partnerGender: Gender;
  learnerGender: Gender;
}) {
  const [speed, setSpeed] = useState(1);
  const [cached, setCached] = useState<ListeningAudio | null>(null);
  const sequence = useRef(0);
  const clip = useRef<HTMLAudioElement | null>(null);
  const settle = useRef<(() => void) | null>(null);
  function stop() {
    sequence.current++;
    stopFrenchAudio();
    clip.current?.pause();
    clip.current = null;
    settle.current?.();
    settle.current = null;
  }
  // Decode the chosen version once and find the real pause between voices.
  const refined = useRef<Map<number, { start: number; end: number }> | null>(
    null,
  );
  /** The decoded version, kept to find the pauses between a long line's sentences. */
  const decoded = useRef<{ samples: Float32Array; rate: number } | null>(null);
  useEffect(() => {
    refined.current = null;
    decoded.current = null;
    if (!cached) return;
    let live = true;
    void (async () => {
      try {
        const data = await (await fetch(cached.url)).arrayBuffer();
        const context = new OfflineAudioContext(1, 1, 24000);
        const buffer = await context.decodeAudioData(data);
        if (live) decoded.current = { samples: buffer.getChannelData(0), rate: buffer.sampleRate };
        if (live)
          refined.current = refineSegments(
            buffer.getChannelData(0),
            buffer.sampleRate,
            cached.segments,
          );
      } catch {
        // Recorded boundaries remain the fallback.
      }
    })();
    return () => {
      live = false;
    };
  }, [cached]);

  /** Lines recorded on their own, decoded once each to find the pauses between their sentences. */
  const decodedExtras = useRef(new Map<string, Promise<{ samples: Float32Array; rate: number } | null>>());
  function decodeExtra(url: string) {
    let found = decodedExtras.current.get(url);
    if (!found) {
      found = (async () => {
        try {
          const data = await (await fetch(url)).arrayBuffer();
          const buffer = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(data);
          return { samples: buffer.getChannelData(0), rate: buffer.sampleRate };
        } catch {
          // Without it, the cuts fall where the text's length puts them.
          return null;
        }
      })();
      decodedExtras.current.set(url, found);
    }
    return found;
  }

  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => () => stopRef.current(), []);

  // The studio reports its selection on every render; only a different
  // version interrupts what is playing.
  const cachedUrl = useRef<string | null>(null);
  const cachedExtras = useRef(0);
  const useCached = useCallback((audio: ListeningAudio | null) => {
    const url = audio?.url ?? null;
    const extras = audio?.extras?.length ?? 0;
    if (url === cachedUrl.current) {
      // Same version with newly recorded lines: update without interrupting.
      if (audio && extras !== cachedExtras.current) {
        cachedExtras.current = extras;
        setCached(audio);
      }
      return;
    }
    cachedUrl.current = url;
    cachedExtras.current = extras;
    stopRef.current();
    setCached(audio);
  }, []);

  const source = { title, seekBlocked: SPEAKING_SEEK_REASON };
  /** A recorded line, for the popup. Its speed is this hook's, so the screen's control follows. */
  const trackLine = (audio: HTMLAudioElement) =>
    trackAudioElement(audio, (): TrackedAudio => ({
      ...source,
      setSpeed: (rate) => {
        audio.playbackRate = rate;
        setSpeed(rate);
      },
    }));

  function voiceFor(gender: Gender) {
    const settings = getAudioSettings();
    const current = AVAILABLE_VOICES.find(
      (voice) => voice.id === settings.voice,
    );
    return current?.gender === gender
      ? settings.voice
      : AVAILABLE_VOICES.find(
          (voice) => voice.engine === settings.engine && voice.gender === gender,
        )?.id;
  }

  /** A line recorded on its own (a chosen variant), played whole. */
  async function playFile(url: string, request: number) {
    const audio = new Audio(url);
    clip.current = audio;
    audio.playbackRate = speed;
    const tracked = trackLine(audio);
    let started = 0;
    let elapsed = 0;
    await new Promise<void>((resolve, reject) => {
      let done = false;
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        audio.pause();
        tracked.release();
        if (clip.current === audio) clip.current = null;
        settle.current = null;
        if (error && request === sequence.current) reject(error);
        else resolve();
      };
      settle.current = () => finish();
      audio.onplaying = () => {
        started = performance.now();
      };
      audio.onended = () => {
        elapsed = started ? performance.now() - started : 0;
        finish();
      };
      audio.onerror = () =>
        finish(new Error("Lecture de la version audio impossible."));
      void audio
        .play()
        .catch(() => finish(new Error("Lecture de la version audio impossible.")));
    });
    return elapsed;
  }

  async function playClip(index: number, request: number, piece?: number) {
    const place = script[index]?.audioIndex;
    const segment = cached?.segments.find((item) => item.turnIndex === place);
    if (!cached || !segment) return null;
    // Boundaries measured on the audio itself when available.
    const whole = refined.current?.get(segment.turnIndex) ?? {
      start: segment.start,
      end: segment.end - 0.05,
    };
    const chunks = script[index].chunks;
    const bounds =
      piece === undefined || chunks.length < 2
        ? whole
        : splitSegment(
            decoded.current?.samples ?? null,
            decoded.current?.rate ?? 24000,
            whole,
            chunks.map((text) => text.length),
          )[piece] ?? whole;
    return playRange(cached.url, bounds, request);
  }

  /** One sentence of a line recorded on its own, cut on that recording's own pauses. */
  async function playExtraPiece(
    extra: { url: string; duration: number },
    index: number,
    request: number,
    piece: number,
  ) {
    const chunks = script[index].chunks;
    const sound = await decodeExtra(extra.url);
    if (request !== sequence.current) return 0;
    const whole = { start: 0, end: sound ? sound.samples.length / sound.rate : extra.duration };
    const bounds =
      splitSegment(sound?.samples ?? null, sound?.rate ?? 24000, whole, chunks.map((text) => text.length))[piece] ??
      whole;
    return playRange(extra.url, bounds, request);
  }

  /** Plays `bounds` of one recording and resolves with how long it took to say. */
  async function playRange(url: string, bounds: { start: number; end: number }, request: number) {
    const audio = new Audio(url);
    clip.current = audio;
    // A browser resets the rate to its default at `load()`, below, so the default holds it too.
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    const tracked = trackLine(audio);
    await new Promise<void>((resolve, reject) => {
      let done = false;
      let frame = 0;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      // `timeupdate` fires only every ~250 ms, which let the next line's start
      // leak through; check every frame and stop just before the boundary.
      const stopAt = Math.max(bounds.start, bounds.end);
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        if (deadline) clearTimeout(deadline);
        audio.removeEventListener("playing", watch);
        audio.removeEventListener("ratechange", watch);
        audio.pause();
        tracked.release();
        if (clip.current === audio) clip.current = null;
        settle.current = null;
        if (error && request === sequence.current) reject(error);
        else resolve();
      };
      const tick = () => {
        if (audio.currentTime >= stopAt) finish();
        else frame = requestAnimationFrame(tick);
      };
      const watch = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(tick);
        // Background tabs throttle frames; a timer still ends the line.
        if (deadline) clearTimeout(deadline);
        deadline = setTimeout(
          () => finish(),
          ((stopAt - audio.currentTime) / audio.playbackRate) * 1000 + 30,
        );
      };
      settle.current = () => finish();
      audio.addEventListener("playing", watch);
      // A speed changed from the popup: the line's end moves with it.
      audio.addEventListener("ratechange", watch);
      audio.onended = () => finish();
      audio.onerror = () =>
        finish(new Error("Lecture de la version audio impossible."));
      audio.onloadedmetadata = () => {
        audio.currentTime = bounds.start;
        void audio
          .play()
          .catch(() =>
            finish(new Error("Lecture de la version audio impossible.")),
          );
      };
      audio.load();
    });
    return ((bounds.end - bounds.start) / audio.playbackRate) * 1000;
  }

  /**
   * Says a line, whole or one sentence of it, in the voice of the person it belongs to: the recording
   * when the chosen version holds it, else the app's own voice. Answers with the time it took.
   */
  async function say(text: string, who: SpeakingScriptLine["speakerId"], { piece, onStart }: { piece?: number; onStart?: () => void } = {}) {
    stop();
    const request = sequence.current;
    const index = script.findIndex((line) => line.speakerId === who && line.text === text);
    const line = script[index];
    const cut = piece !== undefined && line && line.chunks.length > 1;
    const extra = cached?.extras?.find((item) => item.text === text && item.speakerId === who);
    if (extra) {
      onStart?.();
      return cut ? playExtraPiece(extra, index, request, piece) : playFile(extra.url, request);
    }
    if (cached && line && line.text === line.modelText && cached.segments.some((item) => item.turnIndex === line.audioIndex)) {
      onStart?.();
      const elapsed = await playClip(index, request, cut ? piece : undefined);
      if (elapsed !== null) return elapsed;
    }
    const voice = voiceFor(who === "partner" ? partnerGender : learnerGender);
    let started = 0;
    let elapsed = 0;
    await new Promise<void>((resolve, reject) => {
      const over = () => {
        elapsed = started ? performance.now() - started : 0;
        resolve();
      };
      settle.current = over;
      playFrenchAudio(cut ? line.chunks[piece] : text, {
        source,
        onSpeedChange: setSpeed,
        customSettings: { speed, ...(voice ? { voice } : {}) },
        onStart: () => {
          started = performance.now();
          if (request === sequence.current) onStart?.();
        },
        onEnded: over,
        onStop: over,
        onError: over,
      }).then(over, reject);
    });
    if (request === sequence.current) settle.current = null;
    return elapsed;
  }

  return { speed, setSpeed, cached, useCached, say, stop };
}
