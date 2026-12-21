// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import type { JobMarkState } from "@/components/ui/ActivityMarks";
import { ProgressBar } from "@/components/ui/Progress";
import SubjectMark, { subjectTint } from "@/components/ui/SubjectMark";
import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import {
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  ExpressionIcon,
  GoIcon,
  iconSize,
  MoreIcon,
  MoveUpIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
  RunNextIcon,
  SaveIcon,
  StopIcon,
  ProblemReportIcon,
} from "@/components/ui/icons";
import { ManualExchange } from "@/components/ui";
import { openProblemReport } from "@/components/ui/ProblemReport";
import { DismissButton } from "@/components/ui/GroupedList";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  elapsedLine,
  jobProgress,
  jobReason,
  type JobListItem,
} from "@/lib/job-list";
import s from "./WordQueuePanel.module.css";

export type QueueItem = JobListItem & { onOpen?: () => void };

const icon = iconSize.sm;
const active = (status: string) =>
  ["queued", "processing", "paused", "pausing", "waiting_input"].includes(
    status,
  );
const labels: Record<string, string> = {
  queued: "En attente",
  processing: "Préparation en cours…",
  paused: "En pause · progression conservée",
  pausing: "Pause après la réponse en cours…",
  completed: "Prêt · enregistré",
  failed: "Interrompu · réessayez pour reprendre",
  stopped: "Arrêté",
  waiting_input: "Réponse de votre assistant attendue",
};
const MARKS: Record<string, JobMarkState> = {
  processing: "running",
  pausing: "running",
  paused: "paused",
  stopped: "paused",
  completed: "done",
  failed: "failed",
};

/** With several waiting in its pool, its place says when it goes. */
const placeLine = (job: JobListItem) =>
  job.status !== "queued" || (job.placeOf ?? 1) < 2
    ? undefined
    : job.place === 1
      ? "Passe ensuite"
      : `En attente · ${job.place}ᵉ`;

/** The step being worked on counts as half done, so the bar shows something from the start. */
const stepsReached = (job: JobListItem) =>
  (job.steps ?? []).reduce((sum, step) => sum + (step.state === "done" ? 1 : step.state === "running" ? 0.5 : 0), 0);

/** A row's main action stands beside it. The rest of what's known opens under it. */
/** Each row's element id, so a removed row can leave and the others glide (lib/use-glide). */
export const jobRowId = (id: string) => `job-row-${id}`;

export default function JobQueueRow({
  job,
  now,
  busy,
  onChange,
  onRespond,
  ended,
  open,
  onOpen,
  onDismiss,
}: {
  job: QueueItem;
  /** When the list was last read, for the time so far. */
  now: number;
  busy: boolean;
  onChange: (action: string, job: QueueItem) => void;
  onRespond: (job: QueueItem, response: string) => Promise<boolean>;
  /** In the history: when it ended, in place of its state. */
  ended?: string;
  /** Held by the list: as a job moves on, its row moves to another group and starts afresh. */
  open: boolean;
  onOpen: (open: boolean) => void;
  /** In the history: takes the row off the list. The job is hidden, never stopped or deleted. */
  onDismiss?: () => void;
}) {
  const [manual, setManual] = useState(false);
  // Finished while its row was in view: the mark blooms once. A row already done stays still.
  const seen = useRef(job.status);
  const [justDone, setJustDone] = useState(false);
  useEffect(() => {
    if (job.status === "completed" && seen.current !== "completed") setJustDone(true);
    seen.current = job.status;
  }, [job.status]);
  const [response, setResponse] = useState("");
  const act = (action: string) => {
    // The learner's own action settles the row. A job only moving on by itself leaves it open.
    onOpen(false);
    onChange(action, job);
  };
  const time = elapsedLine(job, now);
  const paused = job.status === "paused";
  const pausable = ["queued", "processing", "paused", "pausing"].includes(
    job.status,
  );
  const retryable = ["failed", "stopped"].includes(job.status) && !job.archived;
  const canMove = job.status === "queued" && (job.place ?? 1) > 1;
  return (
    <li id={jobRowId(job.id)} className={s.row} data-job={job.id} data-status={job.status}>
      <div className={s.rowHead}>
        <SubjectMark
          subject={job.subject ?? "ai"}
          state={MARKS[job.status] ?? "queued"}
          progress={jobProgress(job)}
          fresh={justDone}
        />
        <span className={s.rowText}>
          {job.onOpen ? (
            <SurfaceButton className={s.rowTitle} onClick={job.onOpen}>
              {job.title}
            </SurfaceButton>
          ) : job.href ? (
            <SurfaceButton className={s.rowTitle} href={job.href}>
              {job.title}
            </SurfaceButton>
          ) : (
            <span className={s.rowTitle} data-quiet>
              {job.title}
            </span>
          )}
          <span className={s.rowLine}>
            {job.kind ? `${job.kind} · ` : ""}
            {(ended && job.ready ? `${job.ready} ${ended}` : ended) ??
              placeLine(job) ??
              (job.status === "processing" ? job.doing : job.status === "completed" ? job.ready : undefined) ??
              labels[job.status] ??
              job.status}
          </span>
          {job.progress && job.status !== "completed" && (
            <span className={s.rowProgress}>
              {job.status === "processing" && (job.steps?.length ?? 0) > 1 && (
                <ProgressBar
                  value={stepsReached(job)}
                  max={job.steps!.length}
                  label={`Avancement de ${job.title}`}
                  colour={subjectTint(job.subject ?? "ai")}
                  className={s.rowBar}
                />
              )}
              <span className={s.rowLine} data-generation-progress>
                {job.progress}
              </span>
            </span>
          )}
          {job.error && (
            <span className={s.reason}>{jobReason(job.error)}</span>
          )}
        </span>
        <span className={s.rowActions}>
          {canMove && (
            <ControlGroup aria-label={`Ordre de ${job.title}`}>
              <ControlButton
                variant="icon"
                disabled={busy}
                tooltip="Lancer ensuite"
                aria-label={`Lancer ensuite ${job.title}`}
                onClick={() => act("run_next")}
              >
                <RunNextIcon size={icon} />
              </ControlButton>
              <ControlButton
                variant="icon"
                disabled={busy}
                tooltip="Monter d’une place"
                aria-label={`Monter d’une place ${job.title}`}
                onClick={() => act("move_up")}
              >
                <MoveUpIcon size={icon} />
              </ControlButton>
            </ControlGroup>
          )}
          {pausable ? (
            <ControlButton
              variant="icon"
              disabled={busy || job.status === "pausing"}
              tooltip={paused ? "Reprendre" : "Mettre en pause"}
              aria-label={`${paused ? "Reprendre" : "Mettre en pause"} ${job.title}`}
              onClick={() => act(paused ? "resume" : "pause")}
            >
              {paused ? <PlayIcon size={icon} /> : <PauseIcon size={icon} />}
            </ControlButton>
          ) : retryable ? (
            <>
              <ControlButton
                variant="icon"
                disabled={busy}
                tooltip="Réessayer"
                aria-label={`Réessayer ${job.title}`}
                onClick={() => act("retry")}
              >
                <RestartIcon size={icon} />
              </ControlButton>
              {job.status === "failed" ? (
                <ControlButton
                  variant="icon"
                  tooltip="Report this problem"
                  aria-label={`Report the problem with ${job.title}`}
                  onClick={() => openProblemReport({ jobId: job.id })}
                >
                  <ProblemReportIcon size={icon} />
                </ControlButton>
              ) : null}
            </>
          ) : job.status === "waiting_input" ? (
            <ControlButton
              variant="icon"
              tooltip="Répondre"
              aria-label={`Répondre pour ${job.title}`}
              aria-expanded={manual}
              onClick={() => {
                setManual(!manual);
                setResponse("");
              }}
            >
              <ExpressionIcon size={icon} />
            </ControlButton>
          ) : job.onOpen ? (
            <ControlButton
              variant="icon"
              tooltip="Ouvrir"
              aria-label={`Ouvrir ${job.title}`}
              onClick={job.onOpen}
            >
              <GoIcon size={icon} />
            </ControlButton>
          ) : job.href ? (
            <ControlLink
              href={job.href}
              variant="icon"
              tooltip="Ouvrir"
              aria-label={`Ouvrir ${job.title}`}
            >
              <GoIcon size={icon} />
            </ControlLink>
          ) : null}
          <ControlButton
            variant="icon"
            tooltip="Détails et actions"
            aria-label={`Actions pour ${job.title}`}
            aria-expanded={open}
            onClick={() => onOpen(!open)}
          >
            <MoreIcon
              size={icon}
              className={s.rowMore}
              data-open={open || undefined}
            />
          </ControlButton>
          {onDismiss && <DismissButton label={`Retirer ${job.title} de l’historique`} onClick={onDismiss} />}
        </span>
      </div>
      {open && (
        <div
          className={`${s.details} motion-fade-in`}
          data-job-details={job.id}
        >
          {!!job.steps?.length && (
            <ol className={s.steps} aria-label="Étapes">
              {job.steps.map((step) => (
                <li key={step.label} className={s.step} data-state={step.state}>
                  <span className={s.stepDot}>
                    {step.state === "done" && (
                      <CorrectIcon size={iconSize.xs} />
                    )}
                  </span>
                  {step.label}
                </li>
              ))}
            </ol>
          )}
          {time && (
            <p className={s.elapsed} data-job-time>
              <DurationIcon size={icon} />
              {time}
            </p>
          )}
          {job.status === "queued" && (
            <p className={s.elapsed}>
              <DurationIcon size={icon} />
              Commence dès qu’une place se libère.
            </p>
          )}
          {job.status === "queued" && (job.placeOf ?? 1) > 1 && (
            <p className={s.elapsed}>
              Son ordre vaut parmi les générations du même genre. Celles en
              cours ne sont jamais interrompues.
            </p>
          )}
          {job.archived && (
            <p className={s.elapsed}>
              Une ancienne génération : elle se lit et se retire, sans se
              relancer.
            </p>
          )}
          <div className={s.detailActions}>
            {active(job.status) && (
              <ControlButton
                size="row"
                icon={<StopIcon size={icon} />}
                disabled={busy}
                aria-label={`Arrêter ${job.title}`}
                onClick={() => act("stop")}
              >
                Arrêter
              </ControlButton>
            )}
            {job.target !== "generation" && (
              <ControlButton
                size="row"
                icon={<DeleteIcon size={icon} />}
                disabled={busy}
                aria-label={`Retirer ${job.title}`}
                onClick={() => act("delete")}
              >
                Retirer
              </ControlButton>
            )}
          </div>
        </div>
      )}
      {manual && job.prompt && (
        <div className={s.details}>
          <ManualExchange
            prompt={job.prompt}
            response={response}
            setResponse={setResponse}
          />
          <div className={s.detailActions}>
            <ControlButton
              variant="primary"
              size="row"
              icon={<SaveIcon size={icon} />}
              disabled={busy || !response.trim()}
              onClick={async () => {
                if (await onRespond(job, response)) {
                  setManual(false);
                  setResponse("");
                }
              }}
            >
              Préparer et enregistrer la fiche
            </ControlButton>
          </div>
        </div>
      )}
    </li>
  );
}
