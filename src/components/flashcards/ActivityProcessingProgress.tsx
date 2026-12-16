// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import {
  ClipboardCheck,
  MessageSquareText,
  ChartNoAxesColumn,
} from "lucide-react";
import GenerationSparkles from "@/components/GenerationSparkles";
import t from "@/components/ui/Type.module.css";
import s from "./ActivityPreparationProgress.module.css";

export default function ActivityProcessingProgress({
  correction = false,
}: {
  correction?: boolean;
}) {
  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [startedAt]);
  const details = [
    { label: "Vos réponses", Icon: ClipboardCheck },
    { label: "Les explications", Icon: MessageSquareText },
    { label: "Votre bilan", Icon: ChartNoAxesColumn },
  ];
  return (
    <section
      className={s.panel}
      aria-label={
        correction
          ? "Analyse de vos réponses"
          : "Enregistrement de votre progression"
      }
      aria-busy="true"
    >
      <div className={s.hero} aria-hidden="true">
        <div className={s.halo} />
        <GenerationSparkles variant="task" />
      </div>
      <div className={s.copy} role="status" aria-live="polite">
        <span className={t.label}>
          {correction ? "Un instant pour progresser" : "On garde le fil"}
        </span>
        <h3>
          {correction
            ? "Votre bilan prend forme"
            : "Votre progression s’enregistre"}
        </h3>
        <p>
          {correction
            ? "Nous analysons vos réponses pour vous proposer des explications précises et les points à retravailler."
            : "Nous enregistrons votre travail pour que vous puissiez reprendre là où vous en êtes."}
        </p>
      </div>
      {correction && (
        <ul className={s.outcomes} aria-label="Votre bilan comprendra">
          {details.map(({ label, Icon }) => (
            <li key={label}>
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      )}
      <div className={s.footer}>
        <span className={s.clock}>
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </span>
        <span>
          {correction
            ? "Le bilan s’affichera ici dès qu’il sera prêt."
            : "Enregistrement en cours."}
        </span>
      </div>
    </section>
  );
}
