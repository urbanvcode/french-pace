// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import { PlayIcon, iconSize } from "@/components/ui/icons";
import { stopFrenchAudio } from "@/lib/audioSettings";

/**
 * Plays a voice's existing ElevenLabs sample (no synthesis, no credits). A round icon control, so it
 * sits in a ControlGroup capsule too; while it plays, the sound bars show and a press pauses it.
 */
export default function ElevenVoicePreview({
  url,
  name,
}: {
  url?: string;
  name: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const stop = () => {
      audio.current?.pause();
      setPlaying(false);
    };
    window.addEventListener("eleven-voice-preview", stop);
    return () => {
      stop();
      window.removeEventListener("eleven-voice-preview", stop);
    };
  }, [url]);
  async function play() {
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    window.dispatchEvent(new Event("eleven-voice-preview"));
    stopFrenchAudio();
    setFailed(false);
    if (!audio.current || audio.current.src !== url) {
      audio.current?.pause();
      audio.current = new Audio(url);
      audio.current.onended = () => setPlaying(false);
      audio.current.onerror = () => {
        setPlaying(false);
        setFailed(true);
      };
    }
    try {
      await audio.current.play();
      setPlaying(true);
    } catch {
      setFailed(true);
      setPlaying(false);
    }
  }
  return (
    <ControlButton
      variant="icon"
      disabled={!url}
      aria-pressed={playing}
      tooltip={
        !url
          ? "Extrait indisponible"
          : failed
            ? "Extrait indisponible · réessayer"
            : playing
              ? "Mettre l’extrait en pause"
              : "Écouter l’extrait existant · aucune synthèse"
      }
      aria-label={`${playing ? "Mettre en pause" : "Écouter"} l’extrait de ${name}`}
      onClick={() => void play()}
    >
      {playing ? <SoundBars /> : <PlayIcon size={iconSize.md} />}
    </ControlButton>
  );
}
