"use client";

import { CheckCircle2, LoaderCircle } from "lucide-react";
import styles from "./GenerationProgress.module.css";

export default function GenerationProgress({
  completed = 0,
  total,
  busy,
  ready = false,
  saving = false,
  paused = false,
}: {
  completed?: number;
  total?: number;
  busy: boolean;
  ready?: boolean;
  saving?: boolean;
  paused?: boolean;
}) {
  const known = !!total && total > 0;
  const done = ready ? total || 0 : Math.min(completed, total || completed);
  const percent = ready
    ? 100
    : known
      ? Math.floor((done / total!) * 100)
      : undefined;
  const label = saving
    ? "Enregistrement des séances…"
    : ready
      ? "Aperçu prêt"
      : busy
        ? "Préparation de vos activités…"
        : paused
          ? "Préparation interrompue"
          : "En attente du prochain lot";
  return (
    <section
      className={styles.panel}
      aria-label="Préparation du programme"
      aria-busy={busy}
    >
      <div className={styles.heading} role="status" aria-live="polite">
        {busy ? (
          <LoaderCircle
            size={20}
            className={styles.spinner}
            aria-hidden="true"
          />
        ) : ready ? (
          <CheckCircle2 size={20} aria-hidden="true" />
        ) : null}
        <strong>{label}</strong>
        {percent !== undefined && (
          <span className={styles.percent}>{percent}%</span>
        )}
      </div>
      <progress
        className={styles.bar}
        aria-label="Progression de la préparation"
        max={known ? total : 100}
        {...(known || ready ? { value: ready ? total || 100 : done } : {})}
      />
      <p>
        {known
          ? `${done} / ${total} jours du parcours préparés`
          : "Organisation du programme et préparation du premier lot."}
      </p>
      {busy && !saving && (
        <small>
          Le lot en cours est en préparation. La barre avance après chaque lot
          terminé.
        </small>
      )}
    </section>
  );
}
