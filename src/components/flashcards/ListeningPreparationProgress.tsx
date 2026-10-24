"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { Cpu } from "lucide-react";
import type { ListeningAudioProgress } from "@/lib/listening-audio";
import { listeningPreparationLabel, listeningPreparationPercent } from "@/lib/listening-audio-progress";
import { skillColors } from "@/lib/skill-appearance";
import s from "./ActivityListeningPlayer.module.css";

export default function ListeningPreparationProgress({ progress }: { progress: ListeningAudioProgress }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - progress.startedAt) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [progress.startedAt]);
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  return <section className={s.preparation} aria-label="Préparation audio" style={{ "--listen": skillColors.listening } as CSSProperties}>
    <div className={s.preparationHeading}>
      <strong>{listeningPreparationLabel(progress)}</strong>
      <span>{listeningPreparationPercent(progress)} %</span>
    </div>
    <progress aria-label="Progression de la préparation audio" max={100} value={listeningPreparationPercent(progress)} />
    <div className={s.preparationDetails} aria-live="polite">
      <span>{progress.completed} / {progress.total} passages prêts</span>
      {progress.speakerName && <span>Voix de {progress.speakerName}</span>}
      {progress.cachedTurns > 0 && <span>{progress.cachedTurns} en mémoire</span>}
      <span>{clock} écoulées</span>
    </div>
    <div className={s.preparationDevice}>
      <Cpu size={15} />
      {progress.engine ? <span>{progress.engine.startsWith("qwen-") ? "Qwen · local" : progress.engine} · {progress.device === "gpu" ? `GPU · ${progress.deviceName || "CUDA"}` : progress.device === "cpu" ? "CPU" : progress.device === "remote" ? "Service vocal distant" : "Détection du moteur"}</span> : <span>Vérification du moteur vocal et du cache</span>}
    </div>
  </section>;
}
