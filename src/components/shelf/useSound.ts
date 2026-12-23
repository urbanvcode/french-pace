// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AUDIO_STATE_EVENT,
  RECORDING_STATE_EVENT,
  cancelVoiceAnalysis,
  getAudioSettings,
  pauseFrenchAudio,
  resumeFrenchAudio,
  saveAudioSettings,
  stopFrenchAudio,
  stopVoiceRecording,
  subscribeAudioSettings,
  type AudioSettings,
} from "@/lib/audioSettings";
import { PLAYER_SPEEDS, getNowPlaying, subscribeNowPlaying, type NowPlaying } from "@/lib/now-playing";

const NO_SEEK_REASON = "Cette lecture ne permet pas de se déplacer.";
const NO_SPEED_REASON = "Cette lecture ne permet pas de changer la vitesse.";

/** The app's one sound: what plays or is recorded now, and how to act on it. Null while nothing does. */
export function useSound() {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    getAudioSettings(),
  );
  const nowPlaying = useSyncExternalStore(subscribeNowPlaying, getNowPlaying, () => null);
  // Said by the shared voice's state event, for anyone not on the record.
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playText, setPlayText] = useState("");
  const [ttsModelName, setTtsModelName] = useState<string | null>(null);
  const [ttsFallbackMessage, setTtsFallbackMessage] = useState<string | null>(
    null,
  );

  // Recording & Analysis state
  const [recording, setRecording] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [asrModelName, setAsrModelName] = useState<string | null>(null);

  useEffect(() => {
    setSettings(getAudioSettings());
    const unsub = subscribeAudioSettings(setSettings);
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleAudioState = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          playing: boolean;
          paused?: boolean;
          text?: string;
          engine?: string;
          modelName?: string;
          fallbackMessage?: string;
        }>
      ).detail;
      setPlaying(!!detail?.playing);
      setPaused(!!detail?.paused);
      if (detail?.text) setPlayText(detail.text);
      if (detail?.modelName) setTtsModelName(detail.modelName);
      setTtsFallbackMessage(detail?.fallbackMessage || null);
    };

    const handleRecordingState = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          recording?: boolean;
          analyzing?: boolean;
          modelName?: string;
          engine?: string;
        }>
      ).detail;
      setRecording(!!detail?.recording);
      setAnalyzing(!!detail?.analyzing);
      if (detail?.modelName) setAsrModelName(detail.modelName);
    };

    window.addEventListener(AUDIO_STATE_EVENT, handleAudioState);
    window.addEventListener(RECORDING_STATE_EVENT, handleRecordingState);

    return () => {
      window.removeEventListener(AUDIO_STATE_EVENT, handleAudioState);
      window.removeEventListener(RECORDING_STATE_EVENT, handleRecordingState);
    };
  }, []);

  // Given up while recording: its analysis is dropped as soon as it starts.
  const dropped = useRef(false);
  useEffect(() => {
    if (!analyzing || !dropped.current) return;
    dropped.current = false;
    cancelVoiceAnalysis();
  }, [analyzing]);
  // Whole seconds of recording, for the row's own clock.
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    const timer = window.setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  if (settings.showFloatingStatus === false) return null;
  const model = settings.showModelBadge !== false;
  if (recording || analyzing)
    return {
      kind: recording ? ("recording" as const) : ("analyzing" as const),
      seconds,
      model: model ? asrModelName : null,
      finish: stopVoiceRecording,
      cancel: () => {
        if (recording) {
          dropped.current = true;
          stopVoiceRecording();
        } else cancelVoiceAnalysis();
      },
    };
  if (!nowPlaying && !playing && !paused) return null;
  // A state event with no record has only its text and can't seek.
  const view: NowPlaying = nowPlaying ?? {
    status: paused ? "paused" : "playing",
    title: playText || "Lecture à voix haute",
    href: "",
    sentence: playText || null,
    position: 0,
    duration: 0,
    estimated: false,
    speed: settings.speed,
    speeds: PLAYER_SPEEDS,
    seekBlocked: NO_SEEK_REASON,
    speedBlocked: NO_SPEED_REASON,
    modelName: ttsModelName,
    fallbackMessage: ttsFallbackMessage,
    play: resumeFrenchAudio,
    pause: pauseFrenchAudio,
    stop: stopFrenchAudio,
    seek: () => {},
    setSpeed: () => {},
  };
  const karaoke = settings.karaokeEnabled !== false;
  return {
    kind: "playback" as const,
    view,
    /** The voice's name, when Réglages shows it or a voice stands in for another. */
    model: model || view.fallbackMessage ? (view.modelName ?? null) : null,
    karaoke,
    follow: () => saveAudioSettings({ karaokeEnabled: !karaoke }),
  };
}
export type SoundNow = NonNullable<ReturnType<typeof useSound>>;
export type Playback = Extract<SoundNow, { kind: "playback" }>;
