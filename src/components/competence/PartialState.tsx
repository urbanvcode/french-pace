// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon, LoadingIcon, RestartIcon, WarningIcon } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { partialCopy, type ShellPart } from "./shell-logic";
import s from "./PartialState.module.css";

/**
 * Something is only partly there: a generation that stopped halfway, or a lesson with some parts
 * written and others not. It says what is ready, keeps it, and offers to try the rest again.
 *
 * Deliberately general: `parts` can be the stages of a job or the parts of a lesson, and the
 * caller decides what a retry does. No wording about errors, providers or models.
 */
export default function PartialState({
  parts,
  title,
  note,
  onRetry,
  onRetryPart,
  retrying = false,
  retryLabel = "Réessayer",
  actions,
  children,
}: {
  parts: ShellPart[];
  /** Replaces the heading chosen from how much is ready. */
  title?: string;
  /** A learner-facing sentence about what happened. Replaces the default note. */
  note?: ReactNode;
  /** Try everything that isn't ready again. */
  onRetry?: () => void;
  /** Try one missing part again; shows a small round button beside it. */
  onRetryPart?: (id: string) => void;
  retrying?: boolean;
  retryLabel?: string;
  /** Other actions beside the retry, for example continuing with what is ready. */
  actions?: ReactNode;
  /** What is ready, shown below the list: the finished parts themselves. */
  children?: ReactNode;
}) {
  const copy = partialCopy(parts);
  const ready = parts.filter((part) => part.status === "ready");
  const missing = parts.length - ready.length;
  return (
    <Surface padding="roomy" className={`${s.state} motion-enter`} data-partial-state>
      <div className={s.head}>
        <span className={s.mark} aria-hidden="true">
          <WarningIcon size={20} />
        </span>
        <div className={s.titles}>
          <h3 className={s.title}>{title ?? copy.title}</h3>
          {(note ?? copy.note) && <p className={s.note}>{note ?? copy.note}</p>}
        </div>
        <Badge tone="partial" className={s.count}>
          {ready.length} sur {parts.length}
        </Badge>
      </div>

      <ul className={s.parts} aria-label="État de chaque partie">
        {parts.map((part) => (
          <li key={part.id} className={s.part} data-state={part.status}>
            <span className={s.partMark} aria-hidden="true">
              {part.status === "ready" ? (
                <CorrectIcon size={14} />
              ) : (
                <span className={s.dot} />
              )}
            </span>
            <span className={s.partLabel}>{part.label}</span>
            <span className={s.partState}>
              {part.status === "ready" ? "Prêt" : "Pas encore prêt"}
            </span>
            {part.status === "missing" && onRetryPart && (
              <ControlButton
                variant="icon"
                tooltip={`Réessayer : ${part.label}`}
                disabled={retrying}
                onClick={() => onRetryPart(part.id)}
              >
                <RestartIcon size={16} />
              </ControlButton>
            )}
          </li>
        ))}
      </ul>

      {children && <div className={s.ready}>{children}</div>}

      {(onRetry || actions) && (
        <div className={s.actions}>
          {actions}
          {onRetry && missing > 0 && (
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={
                retrying ? (
                  <LoadingIcon size={16} className="motion-turn" />
                ) : (
                  <RestartIcon size={16} />
                )
              }
              // Stays readable while it works (a disabled button fades); a second click does nothing.
              aria-disabled={retrying || undefined}
              aria-busy={retrying}
              onClick={() => {
                if (!retrying) onRetry();
              }}
            >
              {retrying ? "Nouvelle tentative…" : retryLabel}
            </ControlButton>
          )}
        </div>
      )}
    </Surface>
  );
}
