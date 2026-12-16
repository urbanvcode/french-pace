// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { CorrectIcon, iconSize } from "@/components/ui/icons";
import GenerationSparkles from "@/components/GenerationSparkles";
import styles from "./GenerationProgress.module.css";

/** « 1:05 », « 0:42 »: a short elapsed time. */
const clock = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * A programme being prepared batch by batch. The bar counts the days already prepared; while a batch
 * runs, a soft stretch beyond it grows with the time the batches have taken so far, and a ticking
 * line says how long the batch has run and roughly how long is left, so a slow AI never looks stuck.
 */
export default function GenerationProgress({
  completed = 0,
  total,
  busy,
  ready = false,
  saving = false,
  paused = false,
  batchStartedAt,
  averageBatchMs,
  batchDays,
}: {
  completed?: number;
  total?: number;
  busy: boolean;
  ready?: boolean;
  saving?: boolean;
  paused?: boolean;
  /** When the batch now running was sent (ms since the epoch). */
  batchStartedAt?: number;
  /** How long the finished batches took on average. */
  averageBatchMs?: number;
  /** How many days a batch has covered on average. */
  batchDays?: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  const ticking = busy && !saving && !!batchStartedAt;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking, batchStartedAt]);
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
  const elapsed = ticking ? now - batchStartedAt! : 0;
  const left = known && !ready ? Math.max(0, total! - done) : 0;
  // The running batch's share, estimated from the batches before it; never claims it is finished.
  const estimate =
    ticking && known && averageBatchMs && batchDays
      ? Math.min(left, batchDays * Math.min(0.9, elapsed / averageBatchMs))
      : 0;
  const remainingMs =
    ticking && averageBatchMs && batchDays && left
      ? Math.max(0, (left / batchDays) * averageBatchMs - elapsed)
      : 0;
  return (
    <section
      className={styles.panel}
      aria-label="Préparation du programme"
      aria-busy={busy}
    >
      <div className={styles.heading} role="status" aria-live="polite">
        {busy ? (
          <GenerationSparkles variant="task" />
        ) : ready ? (
          <CorrectIcon size={iconSize.lg} aria-hidden="true" />
        ) : null}
        <strong>{label}</strong>
        {percent !== undefined && (
          <span className={styles.percent}>{percent}%</span>
        )}
      </div>
      <div className={styles.track}>
        <progress
          className={styles.bar}
          aria-label="Progression de la préparation"
          max={known ? total : 100}
          {...(known || ready ? { value: ready ? total || 100 : done } : {})}
        />
        {estimate > 0 && (
          <span
            className={styles.estimate}
            aria-hidden="true"
            style={{ "--from": done / total!, "--span": estimate / total! } as CSSProperties}
          />
        )}
      </div>
      <p>
        {known
          ? `${done} / ${total} jours du parcours préparés`
          : "Organisation du programme et préparation du premier lot."}
      </p>
      {busy && !saving && (
        <small data-part="batch-clock">
          {ticking
            ? `Lot en cours depuis ${clock(elapsed)}` +
              (remainingMs > 0
                ? ` · encore environ ${Math.max(1, Math.round(remainingMs / 60_000))} min`
                : "") +
              ". Gardez cette page ouverte : vous pourrez reprendre si vous la fermez."
            : "Le lot en cours est en préparation. La barre avance après chaque lot terminé."}
        </small>
      )}
    </section>
  );
}
