// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import {
  buildAudioUrl,
  getAudioSettings,
  AUDIO_STATE_EVENT,
} from "@/lib/audioSettings";
import type { NewsAudioVersion } from "@/lib/news-audio";
import { newsEstimatedWords, type NewsTimedWord } from "@/lib/news-broadcast";
import { NewsSoundMixer, newsAudioBuffer } from "@/lib/news-sound";
import {
  NEWS_WELCOME,
  NEWS_SIGNOFF,
  newsMusicLevel,
  type NewsSoundStyle,
  type NewsProgrammePhase,
} from "@/lib/news-programme";

type Clip = {
  buffer: AudioBuffer;
  start: number;
  duration: number;
  text: string;
  words: NewsTimedWord[];
};
type Identity = { welcome: Clip; signoff: Clip };
export function useNewsProgramme(options: {
  engine: "app" | "elevenlabs";
  voiceId?: string;
  fresh: boolean;
  active: boolean;
  ended: boolean;
  closing: boolean;
  report: number;
  time: number;
  allowedTexts: string[];
  onStart: (skipOpening: boolean) => void;
  onToggle: () => void;
  onStop: () => void;
  onRestart: () => void;
}) {
  const callbacks = useRef(options);
  callbacks.current = options;
  const [phase, setPhase] = useState<NewsProgrammePhase>(
    options.fresh ? "opening" : "bulletin",
  );
  const phaseRef = useRef(phase);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [style, setStyle] = useState<NewsSoundStyle>("journal");
  const [volume, setVolume] = useState(0.45);
  const [identityText, setIdentityText] = useState<{
    text: string;
    words: NewsTimedWord[];
  } | null>(null);
  const [identityReady, setIdentityReady] = useState(false);
  const mixer = useRef<NewsSoundMixer | null>(null),
    identity = useRef<Identity | null>(null),
    identityUsed = useRef(false);
  const cancelCue = useRef<(() => void) | null>(null),
    anchor = useRef(0),
    stopped = useRef(false),
    suppressTransition = useRef(false);
  const previous = useRef({ report: -1, time: options.time });
  const sequence = useRef(0),
    restartPending = useRef(false);
  const setStage = (next: NewsProgrammePhase) => {
    phaseRef.current = next;
    setPhase(next);
    setElapsed(0);
    anchor.current = mixer.current?.now || 0;
  };
  const main = () => {
    if (stopped.current) return;
    setStage("bulletin");
    setPlaying(true);
    mixer.current?.resume();
    if (restartPending.current && !identityUsed.current)
      callbacks.current.onRestart();
    else callbacks.current.onStart(identityUsed.current);
    restartPending.current = false;
  };
  const runVoice = (kind: "welcome" | "signoff", next: () => void) => {
    const clip = identity.current?.[kind];
    if (!clip) {
      next();
      return;
    }
    setStage(kind);
    setPlaying(true);
    setIdentityText({ text: clip.text, words: clip.words });
    cancelCue.current =
      mixer.current?.play(clip.buffer, true, clip.start, clip.duration, () => {
        setIdentityText(null);
        next();
      }) || null;
  };
  const ending = () => {
    const token = ++sequence.current;
    setStage("ending");
    setPlaying(true);
    mixer.current?.resume();
    const finish = () => {
      if (!stopped.current && sequence.current === token) {
        setStage("complete");
        setPlaying(false);
        mixer.current?.levels(0, 0);
      }
    };
    void mixer.current
      ?.cue("ending", finish, () => sequence.current === token)
      .then((cancel) => {
        if (sequence.current === token) cancelCue.current = cancel;
        else cancel();
      })
      .catch(finish);
  };
  const opening = () => {
    const token = ++sequence.current;
    cancelCue.current?.();
    identityUsed.current = false;
    setIdentityText(null);
    setStage("opening");
    setPlaying(true);
    mixer.current?.resume();
    const finish = () => {
      if (stopped.current || sequence.current !== token) return;
      identityUsed.current = !!identity.current;
      identityUsed.current ? runVoice("welcome", main) : main();
    };
    void mixer.current
      ?.cue("opening", finish, () => sequence.current === token)
      .then((cancel) => {
        if (sequence.current === token) cancelCue.current = cancel;
        else cancel();
      })
      .catch(finish);
  };
  useEffect(() => {
    let savedStyle: NewsSoundStyle = "journal";
    try {
      const saved = JSON.parse(
        localStorage.getItem("frenchprep_news_programme") || "null",
      );
      if (["voice", "journal", "immersive"].includes(saved?.style)) {
        savedStyle = saved.style;
        setStyle(saved.style);
      }
      if (typeof saved?.volume === "number")
        setVolume(Math.max(0, Math.min(1, saved.volume)));
    } catch {}
    const sound = new NewsSoundMixer();
    mixer.current = sound;
    stopped.current = false;
    void sound.bed();
    if (options.fresh) {
      if (sound.context && savedStyle !== "voice") opening();
      else main();
    } else {
      setStage("bulletin");
      if (!options.active) callbacks.current.onStart(false);
    }
    let frame = 0;
    const tick = () => {
      if (phaseRef.current !== "bulletin")
        setElapsed(Math.max(0, sound.now - anchor.current));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      stopped.current = true;
      sequence.current++;
      cancelAnimationFrame(frame);
      cancelCue.current?.();
      sound.dispose();
      mixer.current = null;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let clips: Identity;
      if (options.engine === "elevenlabs") {
        if (!options.voiceId) return;
        const response = await fetch(
          `/api/easy-news/identity?voiceId=${encodeURIComponent(options.voiceId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const { pack } = (await response.json()) as {
          pack: NewsAudioVersion | null;
        };
        if (
          pack?.status !== "ready" ||
          !pack.audio ||
          pack.audio.segments.length !== 2
        )
          return;
        const audio = pack.audio,
          buffer = await newsAudioBuffer(audio.url);
        const make = (index: number, text: string): Clip => {
          const segment = audio.segments[index];
          const words =
            audio.words
              ?.filter(
                (word) =>
                  word.start >= segment.start && word.start < segment.end,
              )
              .map((word) => ({
                ...word,
                start: word.start - segment.start,
                end: word.end - segment.start,
              })) || newsEstimatedWords(text, 0, segment.end - segment.start);
          return {
            buffer,
            start: segment.start,
            duration: segment.end - segment.start,
            text,
            words,
          };
        };
        clips = {
          welcome: make(0, NEWS_WELCOME),
          signoff: make(1, NEWS_SIGNOFF),
        };
      } else {
        const settings = getAudioSettings();
        const [welcome, signoff] = await Promise.all(
          [NEWS_WELCOME, NEWS_SIGNOFF].map(async (text) => {
            const buffer = await newsAudioBuffer(
              buildAudioUrl(text, { ...settings, language: "fr" }),
            );
            return {
              buffer,
              start: 0,
              duration: buffer.duration,
              text,
              words: newsEstimatedWords(text, 0, buffer.duration),
            };
          }),
        );
        clips = { welcome, signoff };
      }
      if (!cancelled) {
        identity.current = clips;
        setIdentityReady(true);
      }
    };
    void load().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [options.engine, options.voiceId]);
  useEffect(() => {
    try {
      localStorage.setItem(
        "frenchprep_news_programme",
        JSON.stringify({ style, volume }),
      );
    } catch {}
    const level = newsMusicLevel(
      style,
      phase,
      options.active || phase === "welcome" || phase === "signoff",
      options.report >= 0,
      volume,
    );
    mixer.current?.levels(
      phase === "bulletin"
        ? level
        : phase === "welcome" || phase === "signoff"
          ? level
          : 0,
      phase === "opening" || phase === "ending" ? level : volume * 0.2,
    );
    if (style === "voice") mixer.current?.levels(0, 0);
  }, [style, volume, phase, options.active, options.report]);
  useEffect(() => {
    if (phase !== "bulletin") return;
    if (options.ended) {
      ending();
      return;
    }
    if (identityUsed.current && options.closing) {
      callbacks.current.onStop();
      runVoice("signoff", ending);
      return;
    }
    options.active ? mixer.current?.resume() : mixer.current?.pause();
  }, [phase, options.active, options.ended, options.closing]);
  useEffect(() => {
    const old = previous.current;
    previous.current = { report: options.report, time: options.time };
    if (
      phase !== "bulletin" ||
      style === "voice" ||
      !options.active ||
      suppressTransition.current ||
      Math.abs(options.time - old.time) > 1.5
    )
      return;
    if (options.report >= 0 && options.report !== old.report) {
      const token = sequence.current;
      void mixer.current
        ?.cue(
          "transition",
          undefined,
          () => token === sequence.current && phaseRef.current === "bulletin",
        )
        .catch(() => undefined);
    }
  }, [options.report, options.time, options.active, phase, style]);
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{ playing?: boolean; text?: string }>
      ).detail;
      if (
        detail?.playing &&
        detail.text &&
        !callbacks.current.allowedTexts.includes(detail.text)
      ) {
        mixer.current?.pause();
        if (phaseRef.current === "bulletin") callbacks.current.onStop();
        else setPlaying(false);
      }
    };
    window.addEventListener(AUDIO_STATE_EVENT, handler);
    return () => window.removeEventListener(AUDIO_STATE_EVENT, handler);
  }, []);
  function interrupt() {
    sequence.current++;
    suppressTransition.current = true;
    setTimeout(() => {
      suppressTransition.current = false;
    }, 500);
    cancelCue.current?.();
    setIdentityText(null);
    identityUsed.current = false;
    setStage("bulletin");
    mixer.current?.resume();
  }
  function toggle() {
    if (phaseRef.current === "bulletin") {
      mixer.current?.resume();
      callbacks.current.onToggle();
    } else {
      setPlaying((old) => {
        old ? mixer.current?.pause() : mixer.current?.resume();
        return !old;
      });
    }
  }
  function restart() {
    callbacks.current.onStop();
    restartPending.current = true;
    if (style === "voice") {
      interrupt();
      restartPending.current = false;
      callbacks.current.onRestart();
    } else opening();
  }
  return {
    phase,
    style,
    setStyle,
    volume,
    setVolume,
    identityReady,
    identityText,
    elapsed,
    playing: phase === "bulletin" ? options.active : playing,
    complete: ["signoff", "ending", "complete"].includes(phase),
    toggle,
    restart,
    interrupt,
  };
}
