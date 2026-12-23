// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { SoundIcon } from "@/components/ui/SoundIcon";
import { preparationTitles, type ActivityPreparation } from "@/lib/activity-preparation";
import { controlJob, type JobControl } from "@/lib/job-control";
import type { SkillId } from "@/lib/skill-appearance";
import Making from "./Making";

const AT: Record<ActivityPreparation["stage"], number> = { queued: -1, content: 0, checking: 1, repairing: 0, saving: 1, audio: 2, ready: 2, failed: -1 };
/** A new activity on its way: where it is, and how long it has taken. */
export default function ActivityPreparationProgress({ preparation, skill, children }: { preparation: ActivityPreparation; skill?: SkillId; /** What to press once it is there. */ children?: ReactNode }) {
  const { stage, round, maxRounds, job } = preparation;
  // What was just asked, until the next reading of the queue says it too.
  const [asked, setAsked] = useState<{ action: JobControl; from: string } | null>(null), [error, setError] = useState("");
  const waiting = asked && job && asked.from === job.status ? asked.action : "";
  const pausing = waiting === "pause" || job?.status === "pausing", paused = job?.status === "paused" && waiting !== "resume";
  const change = async (action: JobControl) => {
    if (!job) return;
    setAsked({ action, from: job.status });
    setError("");
    if (await controlJob(job.id, action)) return;
    setAsked(null);
    setError("La demande n’a pas abouti. Réessayez dans un instant.");
  };
  return (
    <Making
      name="Progression de votre activité"
      skill={skill}
      startedAt={preparation.startedAt}
      state={paused || stage === "queued" ? "waiting" : stage === "ready" || stage === "failed" ? stage : "working"}
      title={paused ? "En pause" : preparationTitles[stage]}
      text={paused ? "Ce qui est fait est gardé. Reprenez quand vous voulez." : pausing ? "La pause commence dès que l’étape en cours se termine." : stage === "queued" ? "Elle démarre dès qu’une place se libère." : stage === "failed" ? "Vous pourrez relancer la préparation depuis votre activité." : stage === "ready" ? "Votre prochaine pratique vous attend." : "À votre niveau, avec des réponses vérifiées."}
      steps={["Écrire le contenu", "Vérifier les réponses", skill === "listening" ? "Préparer les voix" : "Prêt"]}
      at={AT[stage]}
      actions={children}
      controls={
        job && (
          <>
            {paused ? (
              <ControlButton variant="icon" tooltip="Reprendre" onClick={() => void change("resume")}><SoundIcon shape="play" /></ControlButton>
            ) : (
              <ControlButton variant="icon" tooltip={pausing ? "Pause demandée" : "Mettre en pause"} disabled={pausing || !!waiting} onClick={() => void change("pause")}><SoundIcon shape="pause" /></ControlButton>
            )}
            <ControlButton variant="icon" tooltip="Arrêter" disabled={waiting === "stop"} onClick={() => void change("stop")}><SoundIcon shape="stop" /></ControlButton>
          </>
        )
      }
      error={error}
      note={round && maxRounds && round > 1 ? `Version ${round} sur ${maxRounds} : la précédente a été corrigée après vérification.` : undefined}
    />
  );
}
