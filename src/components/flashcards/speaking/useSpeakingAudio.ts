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

/** Speaker name for reply options and key phrases: the learner's voice, but
 * never the generated conversation audio. */
export const practiceSpeaker = "Vous · exemple";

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
  const [active, setActive] = useState<number | null>(null);
  /** The piece of a long line being said or waited for; null for the whole line. */
  const [chunk, setChunk] = useState<number | null>(null);
  const [waiting, setWaiting] = useState<{ line: number; ms: number } | null>(
    null,
  );
  const sequence = useRef(0);
  const clip = useRef<HTMLAudioElement | null>(null);
  const settle = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function stop() {
    sequence.current++;
    stopFrenchAudio();
    clip.current?.pause();
    clip.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    settle.current?.();
    settle.current = null;
    setActive(null);
    setChunk(null);
    setWaiting(null);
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

  /** Plays one line, or one piece of a long line, and resolves with how long it took to say. */
  async function speak(index: number, request = sequence.current, piece?: number) {
    const line = script[index];
    if (!line) return 0;
    setActive(index);
    setChunk(piece ?? null);
    const words = piece === undefined ? line.text : (line.chunks[piece] ?? line.text);
    try {
      const extra = cached?.extras?.find(
        (item) => item.text === line.text && item.speakerId === line.speakerId,
      );
      // A line recorded on its own plays whole, or a sentence at a time cut from that recording.
      if (extra && piece === undefined) {
        const elapsed = await playFile(extra.url, request);
        if (elapsed !== null) return elapsed;
      } else if (extra && piece !== undefined && line.chunks.length > 1) {
        return await playExtraPiece(extra, index, request, piece);
      } else if (!extra && line.text === line.modelText) {
        const elapsed = await playClip(index, request, piece);
        if (elapsed !== null) return elapsed;
      }
      const voice = voiceFor(
        line.speakerId === "partner" ? partnerGender : learnerGender,
      );
      let started = 0;
      let elapsed = 0;
      await new Promise<void>((resolve, reject) => {
        settle.current = resolve;
        playFrenchAudio(words, {
          source,
          onSpeedChange: setSpeed,
          customSettings: { speed, ...(voice ? { voice } : {}) },
          onStart: () => {
            started = performance.now();
          },
          onEnded: () => {
            elapsed = started ? performance.now() - started : 0;
            resolve();
          },
          onStop: () => resolve(),
          onError: () => resolve(),
        }).then(() => resolve(), reject);
      });
      settle.current = null;
      return elapsed;
    } finally {
      if (request === sequence.current) setActive(null);
    }
  }

  /** The learner's turn on a long line: each piece heard and repeated, then the whole line. */
  async function runPieces(
    index: number,
    request: number,
    options: { gap: number; muteMine?: boolean },
  ) {
    const chunks = script[index].chunks;
    const wordsIn = (text: string) => text.split(/\s+/u).filter(Boolean).length;
    for (let piece = 0; piece <= chunks.length; piece++) {
      if (request !== sequence.current) return;
      const at = piece < chunks.length ? piece : undefined;
      if (options.muteMine) {
        setChunk(at ?? null);
        await pause(index, Math.max(2500, wordsIn(at === undefined ? script[index].text : chunks[at]) * 450 * options.gap), request);
        continue;
      }
      const elapsed = await speak(index, request, at);
      if (request !== sequence.current) return;
      setChunk(at ?? null);
      await pause(index, Math.max(1200, elapsed * options.gap), request);
    }
  }

  /** A silent turn for the learner, sized to the line they just heard. */
  function pause(line: number, ms: number, request: number) {
    if (request !== sequence.current) return Promise.resolve();
    setWaiting({ line, ms });
    return new Promise<void>((resolve) => {
      settle.current = resolve;
      timer.current = setTimeout(resolve, ms);
    }).finally(() => {
      settle.current = null;
      if (request === sequence.current) setWaiting(null);
    });
  }

  /** A line outside the script (a follow-up question) in a speaker's voice. */
  async function sayFree(text: string, who: "partner" | "you") {
    stop();
    const request = sequence.current;
    const voice = voiceFor(who === "partner" ? partnerGender : learnerGender);
    await new Promise<void>((resolve, reject) => {
      settle.current = resolve;
      playFrenchAudio(text, {
        source,
        onSpeedChange: setSpeed,
        customSettings: { speed, ...(voice ? { voice } : {}) },
        onEnded: () => resolve(),
        onStop: () => resolve(),
        onError: () => resolve(),
      }).then(() => resolve(), reject);
    });
    if (request === sequence.current) settle.current = null;
  }

  async function playOne(index: number) {
    stop();
    return speak(index, sequence.current);
  }

  async function playExtra(url: string) {
    stop();
    return playFile(url, sequence.current);
  }

  /** Runs lines in order; after each of the learner's lines, leaves a
   * repetition pause. Resolves true when it reached the end. */
  async function run(
    from: number,
    to: number,
    options: {
      gap: number;
      onLine?: (index: number) => void;
      /** Only the partner speaks; the learner says their own lines unprompted. */
      muteMine?: boolean;
      /** The side the learner plays: « you » as written, « partner » when roles are swapped.
       * The voices stay as recorded; only the pauses and muting follow the learner. */
      learnerSide?: SpeakingScriptLine["speakerId"];
      /** A long line of the learner's is taken a sentence at a time, then whole. */
      byPiece?: boolean;
      /** Just listening: every line whole, one after the other, with no pause to repeat. */
      straight?: boolean;
    },
  ) {
    stop();
    const request = sequence.current;
    for (let index = from; index <= to; index++) {
      if (request !== sequence.current) return false;
      options.onLine?.(index);
      const mine = !options.straight && script[index].speakerId === (options.learnerSide ?? "you");
      if (mine && options.byPiece && script[index].chunks.length > 1) {
        await runPieces(index, request, options);
        if (request !== sequence.current) return false;
        setChunk(null);
        continue;
      }
      if (mine && options.muteMine) {
        // No model to measure: time it from the length of the line.
        const words = script[index].text.split(/\s+/u).filter(Boolean).length;
        await pause(index, Math.max(2500, words * 450 * options.gap), request);
        continue;
      }
      const elapsed = await speak(index, request);
      if (request !== sequence.current) return false;
      if (mine)
        await pause(index, Math.max(1200, elapsed * options.gap), request);
    }
    return request === sequence.current;
  }

  return {
    speed,
    setSpeed,
    cached,
    useCached,
    active,
    chunk,
    waiting,
    playOne,
    playExtra,
    sayFree,
    run,
    stop,
    playing: active !== null || waiting !== null,
  };
}
