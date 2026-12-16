// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import GenerationSparkles from "@/components/GenerationSparkles";
import { PauseIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import s from "./VocabularyProgress.module.css";
import { vocabularyProgressPercent } from "@/lib/vocabulary-progress";

export default function VocabularyProgress({
  busy,
  completed = 0,
  total,
  words,
  families,
  label = "Préparation de la fiche…",
  twoPhase = false,
  embedded = false,
}: {
  busy: boolean;
  completed?: number;
  total?: number;
  words?: number;
  families?: number;
  label?: string;
  twoPhase?: boolean;
  embedded?: boolean;
}) {
  const determinate = total !== undefined && total > 0;
  const percent = vocabularyProgressPercent(
    completed,
    total,
    twoPhase ? words : undefined,
  );
  const Icon = percent === 100 ? SelectedIcon : PauseIcon;
  return (
    <div
      className={`${s.panel} ${embedded ? s.embedded : ""}`}
      role="status"
      aria-live="polite"
      aria-busy={busy}
    >
      <div className={s.heading}>
        {busy ? (
          !embedded && <GenerationSparkles variant="task" />
        ) : (
          <Icon size={iconSize.md} aria-hidden="true" />
        )}
        <strong>{label}</strong>
        {percent !== undefined && <span>{percent}%</span>}
      </div>
      <div
        data-busy={busy}
        className={`${s.track} ${!determinate ? s.indeterminate : ""}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={determinate ? { width: `${percent}%` } : undefined} />
      </div>
      {embedded && (
        <div className={s.stats}>
          <div>
            <strong>{words || 0}</strong>
            <span>Mots préparés</span>
          </div>
          <div>
            <strong>{families || 0}</strong>
            <span>Familles</span>
          </div>
          <div>
            <strong>
              {completed}
              <small> / {total}</small>
            </strong>
            <span>Fiches complètes</span>
          </div>
        </div>
      )}
      {!embedded && words !== undefined && (
        <small>
          {words} mots préparés · {families || 0} aperçus de famille
        </small>
      )}
      {!embedded && determinate && (
        <small>
          {completed} / {total} fiches complètes
          {busy ? " · Le lot en cours est en préparation." : ""}
        </small>
      )}
    </div>
  );
}
