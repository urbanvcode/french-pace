"use client";

import { useEffect, useState } from "react";
import { JobMark, type JobMarkState } from "@/components/ui/ActivityMarks";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  ExpressionIcon,
  iconSize,
  MoreIcon,
  OpenIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
  SaveIcon,
  StopIcon,
} from "@/components/ui/icons";
import { ManualExchange } from "@/components/ui";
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

/** A row's main action stands beside it. The rest of what's known opens under it. */
export default function JobQueueRow({
  job,
  now,
  busy,
  onChange,
  onRespond,
  ended,
}: {
  job: QueueItem;
  /** When the list was last read, for the time so far. */
  now: number;
  busy: boolean;
  onChange: (action: string, job: QueueItem) => void;
  onRespond: (job: QueueItem, response: string) => Promise<boolean>;
  /** In the history: when it ended, in place of its state. */
  ended?: string;
}) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const [response, setResponse] = useState("");
  // An action settles the row: what it offers changes with its new state.
  useEffect(() => setOpen(false), [job.status]);
  const act = (action: string) => {
    setOpen(false);
    onChange(action, job);
  };
  const time = elapsedLine(job, now);
  const paused = job.status === "paused";
  const pausable = ["queued", "processing", "paused", "pausing"].includes(
    job.status,
  );
  const retryable = ["failed", "stopped"].includes(job.status) && !job.archived;
  return (
    <li className={s.row} data-job={job.id} data-status={job.status}>
      <div className={s.rowHead}>
        <JobMark
          state={MARKS[job.status] ?? "queued"}
          progress={jobProgress(job)}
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
            {ended ?? labels[job.status] ?? job.status}
          </span>
          {job.progress && job.status !== "completed" && (
            <span className={s.rowLine} data-generation-progress>
              {job.progress}
            </span>
          )}
          {job.error && (
            <span className={s.reason}>{jobReason(job.error)}</span>
          )}
        </span>
        <span className={s.rowActions}>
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
            <ControlButton
              variant="icon"
              disabled={busy}
              tooltip="Réessayer"
              aria-label={`Réessayer ${job.title}`}
              onClick={() => act("retry")}
            >
              <RestartIcon size={icon} />
            </ControlButton>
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
              size="row"
              icon={<OpenIcon size={icon} />}
              aria-label={`Ouvrir ${job.title}`}
              onClick={job.onOpen}
            >
              Ouvrir
            </ControlButton>
          ) : job.href ? (
            <ControlLink
              href={job.href}
              size="row"
              icon={<OpenIcon size={icon} />}
              aria-label={`Ouvrir ${job.title}`}
            >
              Ouvrir
            </ControlLink>
          ) : null}
          <ControlButton
            variant="icon"
            tooltip="Détails et actions"
            aria-label={`Actions pour ${job.title}`}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <MoreIcon
              size={icon}
              className={s.rowMore}
              data-open={open || undefined}
            />
          </ControlButton>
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
