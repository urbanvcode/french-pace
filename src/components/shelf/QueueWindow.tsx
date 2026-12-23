// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import QueueSettings from "@/components/QueueSettings";
import { openCreator } from "@/components/create/events";
import { ManualExchange } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import { openProblemReport } from "@/components/ui/ProblemReport";
import { SoundIcon } from "@/components/ui/SoundIcon";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, ClearListIcon, DeleteIcon, DisclosureIcon, DismissIcon, ExpressionIcon, HistoryIcon, LessonIcon, MoreIcon, MoveUpIcon, RefreshIcon, RunNextIcon, SaveIcon, SettingsIcon, UndoIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { subjectTint } from "@/components/ui/SubjectMark";
import { usePanelPrefs } from "@/lib/panel-prefs";
import { groupRows, spanLabel, type GroupMode } from "@/lib/row-groups";
import type { JobSubject } from "@/lib/job-subject";
import { elapsedLine, endedAgo, jobReason, newestFirst, type JobListItem } from "@/lib/job-list";
import type { WordContextResult } from "@/lib/word-context-result";
import type { SkillId } from "@/lib/skill-appearance";
import { tint, type View } from "./row-parts";
import type { Queue } from "./useQueue";
import v from "./Windows.module.css";

const DAY_MS = 12 * 3_600_000;
/** Time to change one's mind after clearing lines, before the list is really told. */
const UNDO_MS = 6000;
const LABELS: Record<string, string> = {
  processing: "Préparation en cours…",
  paused: "En pause · progression conservée",
  pausing: "Pause après la réponse en cours…",
  failed: "Interrompu · réessayez pour reprendre",
  stopped: "Arrêté",
  waiting_input: "Réponse de votre assistant attendue",
};
const colour = (job: JobListItem) => (job.subject ? subjectTint(job.subject) : "var(--tint-flag-a)");

/** What a line is about, as its skill's icon in its colour. */
export function Mark({ subject }: { subject?: JobSubject }) {
  const Icon = subject && subject in skillIcons ? skillIcons[subject as SkillId] : LessonIcon;
  return (
    <i className={v.mark} style={subject ? tint(subjectTint(subject)) : undefined}>
      <Icon size={iconSize.md} aria-hidden="true" />
    </i>
  );
}

/** A group's title, how many it holds, and the button that empties it, in plain sight. */
export function Titled({ name, count, onClear }: { name: string; count: number; onClear?: () => void }) {
  return (
    <div className={v.titled}>
      <h3>
        {name} <span>{count}</span>
      </h3>
      {onClear && (
        <ControlButton variant="quiet" icon={<ClearListIcon size={iconSize.md} aria-hidden="true" />} aria-label={`Vider : ${name}`} onClick={onClear}>
          Vider
        </ControlButton>
      )}
    </div>
  );
}

/** Takes lines off the list alone, a moment later, so one press brings them back. What was made stays. */
function useCleared(hide: (ids: string[]) => void) {
  const [cleared, setCleared] = useState<string[]>([]);
  const waiting = useRef<string[]>([]);
  const send = useRef(hide);
  useEffect(() => {
    send.current = hide;
  });
  const flush = () => {
    if (waiting.current.length) send.current(waiting.current);
    waiting.current = [];
  };
  useEffect(() => {
    if (!waiting.current.length) return;
    const timer = window.setTimeout(flush, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [cleared]);
  // Closed before the moment is over: the lines go all the same.
  useEffect(() => () => flush(), []);
  return {
    cleared,
    waiting: waiting.current.length > 0,
    clear: (ids: string[]) => {
      waiting.current = [...waiting.current, ...ids];
      setCleared((now) => [...now, ...ids]);
    },
    undo: () => {
      const back = waiting.current;
      waiting.current = [];
      setCleared((now) => now.filter((id) => !back.includes(id)));
    },
  };
}

function Undo({ onUndo }: { onUndo: () => void }) {
  return (
    <div className={v.undo} role="status">
      Liste vidée. Vos résultats sont toujours là.
      <ControlButton variant="quiet" icon={<UndoIcon size={iconSize.md} aria-hidden="true" />} onClick={onUndo}>
        Annuler
      </ControlButton>
    </div>
  );
}

type Open = (result: WordContextResult) => void;
/** What is ready: dense lines, each one press from its result. In the history, alike ones fold into one line. */
function Ready({ jobs, now, fold, onOpen, onClear }: { jobs: JobListItem[]; now: number; fold?: GroupMode; onOpen: Open; onClear: (ids: string[]) => void }) {
  const [unfolded, setUnfolded] = useState<string | null>(null);
  if (fold) {
    const timeOf = (job: JobListItem) => {
      const time = job.endedAt ?? Date.parse(job.createdAt || "");
      return Number.isFinite(time) ? time : undefined;
    };
    return (
      <ul className={v.dense} aria-label="Historique des préparations">
        {groupRows(jobs, { mode: fold, keyOf: (job) => job.id, kindOf: (job) => job.title, timeOf }).map((group) => {
          const [first] = group.items;
          if (group.items.length < 2) return <li key={first.id}><Ready jobs={[first]} now={now} onOpen={onOpen} onClear={onClear} /></li>;
          const open = unfolded === first.id;
          const title = fold === "kind" ? first.title : "Séance de travail";
          return (
            <li key={first.id} data-group={fold} style={tint(fold === "kind" ? colour(first) : "var(--tint-flag-a)")}>
              <SurfaceButton aria-expanded={open} onClick={() => setUnfolded(open ? null : first.id)}>
                <Mark subject={fold === "kind" ? first.subject : undefined} />
                <b>{title}</b>
                <small>
                  × {group.items.length} · {spanLabel(group)}
                </small>
              </SurfaceButton>
              <TooltipButton tooltip="Tout retirer de la liste" aria-label={`Retirer ces ${group.items.length} préparations de la liste`} onClick={() => onClear(group.items.map((job) => job.id))}>
                <DismissIcon size={iconSize.md} aria-hidden="true" />
              </TooltipButton>
              {open && <Ready jobs={group.items} now={now} onOpen={onOpen} onClear={onClear} />}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className={v.dense}>
      {jobs.map((job) => {
        const inside = (
          <>
            <Mark subject={job.subject} />
            <b>{job.title}</b>
            <small title={elapsedLine(job, now) || undefined}>{endedAgo(job, now)}</small>
          </>
        );
        const result = job.contextResult;
        return (
          <li key={job.id} data-job={job.id} data-status={job.status} style={tint(colour(job))}>
            {result ? <SurfaceButton onClick={() => onOpen(result)}>{inside}</SurfaceButton> : job.href ? <SurfaceButton href={job.href}>{inside}</SurfaceButton> : <span>{inside}</span>}
            <TooltipButton tooltip="Retirer de la liste" aria-label={`Retirer ${job.title} de la liste`} onClick={() => onClear([job.id])}>
              <DismissIcon size={iconSize.md} aria-hidden="true" />
            </TooltipButton>
          </li>
        );
      })}
    </ul>
  );
}

/** A job under way, or one that waits for the learner: its name, where it is, its steps, and what can be done. */
function Working({ job, queue }: { job: JobListItem; queue: Queue }) {
  const [details, setDetails] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [response, setResponse] = useState("");
  const act = (action: string) => {
    // The learner's own action settles the line. A job only moving on by itself leaves it open.
    setDetails(false);
    void queue.change({ action, id: job.id, target: job.target });
  };
  const stuck = job.status === "failed" || job.status === "stopped";
  const paused = job.status === "paused";
  const time = elapsedLine(job, queue.now);
  const main = stuck ? (job.archived ? null : { name: "Réessayer", action: "retry", icon: <RefreshIcon size={iconSize.md} aria-hidden="true" /> }) : job.status === "waiting_input" ? null : { name: paused ? "Reprendre" : "Mettre en pause", action: paused ? "resume" : "pause", icon: <SoundIcon shape={paused ? "play" : "pause"} /> };
  return (
    <div className={v.now} data-job={job.id} data-status={job.status} style={tint(stuck ? "var(--tint-flag-b)" : colour(job))}>
      <span>
        <b>{job.title}</b>
        <small data-generation-progress>
          {job.kind ? `${job.kind} · ` : ""}
          {(job.status === "processing" && (job.progress || job.doing)) || LABELS[job.status] || job.status}
        </small>
        {job.error && !details && (
          <small className={v.reason} data-short>
            {jobReason(job.error)}
          </small>
        )}
      </span>
      {main && (
        <TooltipButton tooltip={main.name} aria-label={`${main.name} ${job.title}`} disabled={queue.busy || job.status === "pausing"} onClick={() => act(main.action)}>
          {main.icon}
        </TooltipButton>
      )}
      {job.status === "waiting_input" && (
        <TooltipButton tooltip="Répondre" aria-label={`Répondre pour ${job.title}`} aria-expanded={answering} onClick={() => setAnswering(!answering)}>
          <ExpressionIcon size={iconSize.md} aria-hidden="true" />
        </TooltipButton>
      )}
      {stuck ? (
        job.target !== "generation" && (
          <TooltipButton tooltip="Retirer" aria-label={`Retirer ${job.title}`} disabled={queue.busy} onClick={() => act("delete")}>
            <DismissIcon size={iconSize.md} aria-hidden="true" />
          </TooltipButton>
        )
      ) : (
        <TooltipButton tooltip="Arrêter" aria-label={`Arrêter ${job.title}`} disabled={queue.busy} onClick={() => act("stop")}>
          <SoundIcon shape="stop" />
        </TooltipButton>
      )}
      <TooltipButton tooltip="Détails et actions" aria-label={`Actions pour ${job.title}`} aria-expanded={details} onClick={() => setDetails(!details)}>
        <MoreIcon size={iconSize.md} aria-hidden="true" />
      </TooltipButton>
      {!!job.steps?.length && (
        <ol aria-label="Étapes" style={{ gridTemplateColumns: `repeat(${job.steps.length}, 1fr)` }}>
          {job.steps.map((step) => (
            <li key={step.label} aria-label={step.label} data-state={step.state} data-done={step.state === "done" || undefined} data-now={(job.status === "processing" && step.state === "running") || undefined} />
          ))}
        </ol>
      )}
      {details && (
        <div className={v.details} data-job-details={job.id}>
          {!!job.steps?.length && <p>{job.steps.map((step) => `${step.state === "done" ? "✓ " : ""}${step.label}`).join(" · ")}</p>}
          {job.error && <p className={v.reason}>{jobReason(job.error)}</p>}
          {time && <p data-job-time>{time}</p>}
          {job.archived && <p>Une ancienne préparation : elle se lit et se retire, sans se relancer.</p>}
          <ul>
            <li>
              <SurfaceButton href="/aide/pendant-une-preparation" data-queue-why>
                Pourquoi ce temps ?
              </SurfaceButton>
            </li>
            <li>
              <SurfaceButton onClick={() => openProblemReport({ jobId: job.id })}>Signaler un problème</SurfaceButton>
            </li>
            {!stuck && job.target !== "generation" && (
              <li>
                <SurfaceButton onClick={() => act("delete")}>Retirer de la file</SurfaceButton>
              </li>
            )}
          </ul>
        </div>
      )}
      {answering && job.prompt && (
        <div className={v.details}>
          <ManualExchange prompt={job.prompt} response={response} setResponse={setResponse} />
          <ControlButton
            variant="primary"
            size="row"
            icon={<SaveIcon size={iconSize.md} aria-hidden="true" />}
            disabled={queue.busy || !response.trim()}
            onClick={async () => {
              if (await queue.respond(job, response)) {
                setAnswering(false);
                setResponse("");
              }
            }}
          >
            Préparer et enregistrer la fiche
          </ControlButton>
        </div>
      )}
    </div>
  );
}

/** What is being made, on one line each; what waits behind it, folded; then a dense list of what is ready. */
export default function QueueWindow({ queue, view, go, onOpen }: { queue: Queue; view: View; go: (view: View) => void; onOpen: Open }) {
  const { items, now, settings, choices } = queue;
  const [folding, setFolding] = useState<boolean | null>(null);
  const { confirm, confirmDialog } = useConfirmDialog();
  const [{ grouping }, setPrefs] = usePanelPrefs();
  const { cleared, waiting, clear, undo } = useCleared((ids) => void queue.change({ action: "hide", ids }));
  const ready = items.filter((job) => job.status === "completed" && !cleared.includes(job.id)).sort(newestFirst);
  const of = (...statuses: string[]) => items.filter((job) => statuses.includes(job.status));
  const stuck = of("failed", "stopped");
  const active = [...of("processing", "pausing"), ...of("waiting_input"), ...of("paused"), ...stuck];
  const line = of("queued").sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
  // Open by itself when nothing else is there to see, else as the learner leaves it.
  const unfolded = folding ?? !active.length;
  const going = active.length - stuck.length + line.length;
  const problem = queue.error && (
    <p role="alert" className={v.reason}>
      {jobReason(queue.error)}
    </p>
  );

  if (view === "settings") return <QueueSettings choices={choices} onSnapshot={queue.apply} linkToSettings />;
  if (view === "history")
    return (
      <>
        {ready.length ? (
          <>
            <Titled name="Terminées" count={ready.length} onClear={() => void queue.change({ action: "clear_finished" })} />
            <Tabs<GroupMode>
              size="row"
              label="Regrouper"
              value={grouping}
              onChange={(next) => setPrefs({ grouping: next })}
              items={[
                { id: "kind", label: "Par genre", icon: <LessonIcon size={iconSize.md} aria-hidden="true" /> },
                { id: "session", label: "Par séance", icon: <HistoryIcon size={iconSize.md} aria-hidden="true" /> },
              ]}
            />
            <Ready jobs={ready} now={now} fold={grouping} onOpen={onOpen} onClear={clear} />
          </>
        ) : (
          <p className={v.calm}>L’historique est vide. Vos résultats, eux, restent.</p>
        )}
        {waiting && <Undo onUndo={undo} />}
        {problem}
      </>
    );

  const today = ready.filter((job) => now - (job.endedAt ?? now) < DAY_MS);
  const before = ready.filter((job) => !today.includes(job));
  return (
    <>
      {confirmDialog}
      {!going && !stuck.length && (
        <div className={v.now} data-idle>
          <span>
            <b>Rien en préparation</b>
          </span>
          <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={() => openCreator("activity")}>
            Créer
          </ControlButton>
        </div>
      )}
      {active.map((job) => (
        <Working key={job.id} job={job} queue={queue} />
      ))}
      {line.length > 0 && (
        <div className={v.behind}>
          <SurfaceButton aria-expanded={unfolded} data-standing={folding === null || undefined} onClick={() => setFolding(!unfolded)}>
            {line.length > 1 ? `${line.length} attendent leur tour` : "1 attend son tour"}
            <DisclosureIcon size={iconSize.md} aria-hidden="true" />
          </SurfaceButton>
          {unfolded && (
            <ol>
              {line.map((job) => {
                // Its order counts among the jobs of its own kind; one under way is never cut short.
                const first = (job.place ?? 1) < 2;
                const alone = (job.placeOf ?? 1) < 2;
                return (
                  <li key={job.id} data-job={job.id} data-status="queued">
                    <span>
                      {job.title}
                      {!alone && <small>{first ? "passe ensuite" : `${job.place}ᵉ`}</small>}
                    </span>
                    {!alone && (
                      <>
                    <TooltipButton tooltip="Lancer ensuite" aria-label={`Lancer ensuite ${job.title}`} disabled={first || queue.busy} onClick={() => void queue.change({ action: "run_next", id: job.id, target: job.target })}>
                      <RunNextIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                    <TooltipButton tooltip="Monter d’une place" aria-label={`Monter d’une place ${job.title}`} disabled={first || queue.busy} onClick={() => void queue.change({ action: "move_up", id: job.id, target: job.target })}>
                      <MoveUpIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                      </>
                    )}
                    <TooltipButton tooltip="Mettre en pause" aria-label={`Mettre en pause ${job.title}`} disabled={queue.busy} onClick={() => void queue.change({ action: "pause", id: job.id, target: job.target })}>
                      <SoundIcon shape="pause" />
                    </TooltipButton>
                    <TooltipButton tooltip="Arrêter" aria-label={`Arrêter ${job.title}`} disabled={queue.busy} onClick={() => void queue.change({ action: "stop", id: job.id, target: job.target })}>
                      <SoundIcon shape="stop" />
                    </TooltipButton>
                  </li>
                );
              })}
              <li data-note>Chacune commence dès qu’une place se libère. L’ordre vaut entre préparations du même genre.</li>
            </ol>
          )}
        </div>
      )}
      {(going > 1 || settings.paused) && (
        <div className={v.every} role="group" aria-label="Toute la file">
          <ControlButton size="row" icon={<SoundIcon shape={settings.paused ? "play" : "pause"} />} disabled={queue.busy} onClick={() => void queue.change({ action: settings.paused ? "resume" : "pause" })}>
            {settings.paused ? "Tout reprendre" : "Tout mettre en pause"}
          </ControlButton>
          <ControlButton
            size="row"
            icon={<SoundIcon shape="stop" />}
            disabled={queue.busy || !going}
            onClick={() => void queue.change({ action: "stop" })}
          >
            Tout arrêter
          </ControlButton>
          <TooltipButton
            className={v.jump}
            tooltip="Tout retirer de la file"
            aria-label="Tout retirer de la file"
            disabled={queue.busy}
            onClick={async () => {
              if (await confirm({ title: "Tout retirer de la file ?", message: "Ce qui attend ou est en cours est abandonné. Vos résultats restent.", destructive: true })) void queue.change({ action: "delete" });
            }}
          >
            <DeleteIcon size={iconSize.md} aria-hidden="true" />
          </TooltipButton>
        </div>
      )}
      {problem}
      {[
        { name: "Prêtes aujourd’hui", list: today },
        { name: "Plus tôt", list: before },
      ].map(({ name, list }) =>
        list.length ? (
          <section key={name} className={v.group}>
            <Titled name={name} count={list.length} onClear={() => clear(list.map((job) => job.id))} />
            <Ready jobs={list} now={now} onOpen={onOpen} onClear={clear} />
          </section>
        ) : null,
      )}
      {waiting && <Undo onUndo={undo} />}
      <div className={v.stay}>
        <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("history")}>
          Historique
        </ControlButton>
        <ControlButton variant="icon" size="row" tooltip="Régler cette liste" aria-label="Régler cette liste" onClick={() => go("settings")}>
          <SettingsIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
      </div>
    </>
  );
}
