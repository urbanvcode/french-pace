"use client";
import { LoaderCircle, CheckCircle2, PauseCircle } from "lucide-react";
import s from "./VocabularyProgress.module.css";

export default function VocabularyProgress({
  busy,
  completed = 0,
  total,
  words,
  families,
  label = "Préparation de la fiche…",
}: {
  busy: boolean;
  completed?: number;
  total?: number;
  words?: number;
  families?: number;
  label?: string;
}) {
  const determinate = total !== undefined && total > 0;
  const percent = determinate
    ? Math.min(100, Math.round((completed / total) * 100))
    : undefined;
  const Icon = busy
    ? LoaderCircle
    : percent === 100
      ? CheckCircle2
      : PauseCircle;
  return (
    <div className={s.panel} role="status" aria-live="polite" aria-busy={busy}>
      <div className={s.heading}>
        <Icon
          size={18}
          className={busy ? s.spinner : undefined}
          aria-hidden="true"
        />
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
      {words !== undefined && (
        <small>
          {words} mots préparés · {families || 0} aperçus de famille
        </small>
      )}
      {determinate && (
        <small>
          {completed} / {total} fiches complètes
          {busy ? " · Le lot en cours est en préparation." : ""}
        </small>
      )}
    </div>
  );
}
