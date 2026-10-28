"use client";

import { useEffect, useId, useRef } from "react";
import GenerationSparkles from "@/components/GenerationSparkles";
import { X, CheckCircle2, PauseCircle } from "lucide-react";
import VocabularyProgress from "./VocabularyProgress";
import s from "./VocabularyProgressDialog.module.css";

export default function VocabularyProgressDialog({
  busy,
  error,
  waiting,
  completed,
  total,
  words,
  families,
  phase,
  onClose,
  onResume,
}: {
  busy: boolean;
  error: string;
  waiting: boolean;
  completed: number;
  total: number;
  words: number;
  families: number;
  phase: "words" | "families";
  onClose: () => void;
  onResume: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    ref.current?.focus();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  const complete = completed >= total && total > 0;
  const label = busy
    ? phase === "words"
      ? "Préparation des mots…"
      : "Préparation des familles et des fiches…"
    : error
      ? "Préparation interrompue"
      : waiting
        ? "En attente de votre réponse IA"
        : complete
          ? "Vos fiches sont prêtes"
          : "Préparation en pause";
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby={id}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <span>VOTRE SÉRIE DE VOCABULAIRE</span>
          <h2 id={id}>Préparation des fiches</h2>
        </div>
        <button
          type="button"
          aria-label="Masquer la progression"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      <div className={s.hero} aria-hidden="true">
        <div className={s.halo} />
        {busy ? (
          <GenerationSparkles variant="task" />
        ) : complete ? (
          <CheckCircle2 size={44} />
        ) : (
          <PauseCircle size={44} />
        )}
      </div>
      <div className={s.intro} role="status" aria-live="polite">
        <span>
          {busy
            ? "UN MOT APRÈS L’AUTRE"
            : complete
              ? "PRÊT À APPRENDRE"
              : "À VOTRE RYTHME"}
        </span>
        <h3>{label}</h3>
        <p>Des mots utiles, leurs liens et les repères pour les retenir.</p>
      </div>
      <VocabularyProgress
        busy={busy}
        label="Progression de la série"
        completed={completed}
        total={total}
        words={words}
        families={families}
        twoPhase
        embedded
      />
      <p className={s.note}>
        Votre progression est conservée. Vous pouvez continuer à apprendre
        pendant la préparation.
      </p>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <footer>
        <button type="button" className="button" onClick={onClose}>
          {busy
            ? "Continuer en arrière-plan"
            : waiting
              ? "Afficher la demande"
              : complete
                ? "Voir les fiches"
                : "Fermer"}
        </button>
        {!busy && !waiting && !complete && (
          <button type="button" className="button primary" onClick={onResume}>
            Reprendre la génération
          </button>
        )}
      </footer>
    </dialog>
  );
}
