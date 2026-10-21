"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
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
    ref.current?.showModal();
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
      <VocabularyProgress
        busy={busy}
        label={label}
        completed={completed}
        total={total}
        words={words}
        families={families}
        twoPhase
      />
      <p className={s.note}>
        Les mots sont préparés d’abord, puis leurs familles et leurs fiches
        complètes. Votre progression est conservée.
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
