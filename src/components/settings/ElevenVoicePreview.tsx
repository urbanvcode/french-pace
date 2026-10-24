"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import { stopFrenchAudio } from "@/lib/audioSettings";
import s from "./AudioLab.module.css";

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
    <TooltipButton
      className={s.icon}
      disabled={!url}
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
      {playing ? <Pause size={17} /> : <Play size={17} />}
    </TooltipButton>
  );
}
