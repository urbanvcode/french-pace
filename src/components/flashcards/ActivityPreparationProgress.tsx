// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { FileText, ShieldCheck } from "lucide-react";
import { ConfirmIcon, SelectedIcon } from "@/components/ui/icons";
import {
  activityPreparationLabels,
  type ActivityPreparation,
} from "@/lib/activity-preparation";
import GenerationSparkles from "@/components/GenerationSparkles";
import t from "@/components/ui/Type.module.css";
import s from "./ActivityPreparationProgress.module.css";

export default function ActivityPreparationProgress({
  preparation,
}: {
  preparation: ActivityPreparation;
  listening: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const update = () =>
      setElapsed(
        Math.max(0, Math.floor((Date.now() - preparation.startedAt) / 1000)),
      );
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [preparation.startedAt]);
  const index = {
    queued: -1,
    content: 0,
    checking: 1,
    repairing: 0,
    saving: 1,
    audio: 2,
    ready: 2,
    failed: -1,
  }[preparation.stage];
  const steps = [
    { label: "Contenu", Icon: FileText },
    { label: "Contrôles", Icon: ShieldCheck },
    { label: "Prêt", Icon: SelectedIcon },
  ];
  const finished = preparation.stage === "ready";
  const failed = preparation.stage === "failed";
  const queued = preparation.stage === "queued";
  const label = activityPreparationLabels[preparation.stage];
  return (
    <section
      className={s.panel}
      aria-label="Progression de votre activité"
      aria-busy={!finished && !failed}
    >
      <div className={s.hero} aria-hidden="true">
        <div className={s.halo} />
        {finished ? (
          <SelectedIcon className={s.ready} size={48} />
        ) : (
          <GenerationSparkles
            variant={queued ? "queue" : "task"}
            active={!failed}
          />
        )}
      </div>
      <div className={s.copy} role="status" aria-live="polite">
        <span className={t.label}>
          {queued
            ? "Dans un instant"
            : finished
              ? "Tout est prêt"
              : failed
                ? "Préparation interrompue"
                : "Un instant pour apprendre"}
        </span>
        <h3>{label}</h3>
        <p>
          {queued
            ? "Votre activité démarre dès qu’une place se libère."
            : failed
              ? "Vous pourrez relancer la préparation depuis votre activité."
              : finished
                ? "Votre prochaine pratique vous attend."
                : "Une pratique à votre niveau, des consignes claires et des réponses vérifiées."}
        </p>
      </div>
      <ol className={s.steps}>
        {steps.map(({ label, Icon }, step) => {
          const complete = finished || step < index;
          return (
            <li
              key={label}
              aria-current={!finished && step === index ? "step" : undefined}
              data-complete={complete}
            >
              <span className={s.stepIcon}>
                {complete ? <ConfirmIcon size={16} /> : <Icon size={16} />}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
      <div className={s.footer}>
        <span className={s.clock}>
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </span>
        <span>
          {queued
            ? "En attente"
            : finished
              ? "Préparation terminée"
              : failed
                ? "Préparation arrêtée"
                : preparation.round && preparation.maxRounds && preparation.round > 1
                  ? `Version ${preparation.round} sur ${preparation.maxRounds} · la précédente a été corrigée après vérification.`
                  : "Chaque étape se met à jour automatiquement."}
        </span>
      </div>
    </section>
  );
}
