// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { ProgressBar } from "@/components/ui/Progress";
import { describeAudioEngine, recordDiagnostic } from "@/lib/diagnostic-log";
import type { ListeningAudioProgress } from "@/lib/listening-audio";
import { listeningPreparationLabel, listeningPreparationPercent } from "@/lib/listening-audio-progress";
import s from "./ActivityListeningPlayer.module.css";

/** The audio being prepared: what it's doing, its share on the shared bar, and the details. */
export default function ListeningPreparationProgress({ progress }: { progress: ListeningAudioProgress }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - progress.startedAt) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [progress.startedAt]);
  useEffect(() => {
    if (!progress.engine) return;
    recordDiagnostic("Préparation audio", describeAudioEngine(progress));
  }, [progress.engine, progress.device, progress.deviceName]);
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const percent = listeningPreparationPercent(progress);
  return (
    <section className={`${s.preparation} motion-fade-in`} aria-label="Préparation audio">
      <div className={s.preparationHeading}>
        <span>{listeningPreparationLabel(progress)}</span>
        <span>{percent} %</span>
      </div>
      <ProgressBar
        value={percent}
        max={100}
        label="Progression de la préparation audio"
        colour="var(--skill-listening)"
      />
      <div className={s.preparationDetails} aria-live="polite">
        <span>{progress.completed} / {progress.total} passages prêts</span>
        {progress.speakerName && <span>Voix de {progress.speakerName}</span>}
        {progress.cachedTurns > 0 && <span>{progress.cachedTurns} en mémoire</span>}
        <span>{clock} écoulées</span>
        <span>{progress.engine ? "Voix en préparation" : "Vérification des voix et de la mémoire"}</span>
      </div>
    </section>
  );
}
