"use client";
import { useEffect, useState } from "react";
import { Check, FileText, ShieldCheck, CheckCircle2 } from "lucide-react";
import {
  activityPreparationLabels,
  type ActivityPreparation,
} from "@/lib/activity-preparation";
import s from "./ScheduledActivities.module.css";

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
    { label: "Prêt", Icon: CheckCircle2 },
  ];
  return (
    <section
      className={s.preparationFlow}
      aria-label="Progression de votre activité"
    >
      <ol
        className={s.preparationSteps}
        style={{
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        }}
      >
        {steps.map(({ label, Icon }, step) => (
          <li
            key={label}
            aria-current={step === index ? "step" : undefined}
            data-complete={step < index}
          >
            {step < index ? <Check size={19} /> : <Icon size={19} />}
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <p role="status">
        {preparation.stage === "audio"
          ? activityPreparationLabels.ready
          : activityPreparationLabels[preparation.stage]}
      </p>
      <small>
        {preparation.stage === "queued"
          ? "La demande attend son tour. Aucun nouvel essai n’est nécessaire."
          : `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")} écoulées · Les étapes se mettent à jour automatiquement.`}
      </small>
    </section>
  );
}
