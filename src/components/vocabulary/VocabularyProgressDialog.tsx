// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import GenerationSparkles from "@/components/GenerationSparkles";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { RowMark } from "@/components/ui/SectionHeading";
import { CloseIcon, PauseIcon, PlayIcon, SelectedIcon, SeriesIcon, iconSize } from "@/components/ui/icons";
import VocabularyProgress from "./VocabularyProgress";
import s from "./VocabularyProgressDialog.module.css";

/**
 * A series being prepared (12.9): the shared Dialog, its state as the title, the two-phase progress
 * and the one next step. Closing it leaves the work running.
 */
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
    <Dialog
      open
      onClose={onClose}
      className={s.dialog}
      icon={
        <span className={s.mark} aria-hidden="true">
          {busy ? <GenerationSparkles variant="task" /> : <RowMark icon={complete ? SelectedIcon : busy ? SeriesIcon : PauseIcon} tone="vocabulary" size="lg" />}
        </span>
      }
      title="Préparation des fiches"
      description={<span role="status" aria-live="polite">{label}</span>}
      actions={
        <>
          <ControlButton variant="secondary" size="comfortable" icon={<CloseIcon size={iconSize.md} />} onClick={onClose}>
            {busy ? "Continuer en arrière-plan" : waiting ? "Afficher la demande" : complete ? "Voir les fiches" : "Fermer"}
          </ControlButton>
          {!busy && !waiting && !complete && (
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} />} onClick={onResume}>
              Reprendre la génération
            </ControlButton>
          )}
        </>
      }
    >
      <div className={s.body}>
        <VocabularyProgress busy={busy} label="Progression de la série" completed={completed} total={total} words={words} families={families} twoPhase embedded />
        <p className={s.note}>Votre progression est conservée. Vous pouvez continuer à apprendre pendant la préparation.</p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
