// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { JobMark, MarkLook } from "@/components/ui/ActivityMarks";
import SubjectMark from "@/components/ui/SubjectMark";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import GroupedList, { ListViewTools } from "@/components/ui/GroupedList";
import {
  ClearListIcon,
  CloseIcon,
  HelpIcon,
  DeleteIcon,
  iconSize,
  MoreIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
} from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import {
  endedAgo,
  jobProgress,
  jobReason,
  justFinished,
  newestFirst,
  type JobSnapshot,
} from "@/lib/job-list";
import type { QueueChoices } from "@/lib/job-queue-settings";
import { changeQueue, type QueueChange } from "@/lib/job-queue-client";
import { usePanelPrefs } from "@/lib/panel-prefs";
import { groupRows, spanLabel } from "@/lib/row-groups";
import { useLinkOpened } from "@/lib/use-link-opened";
import JobQueueRow, { jobRowId, type QueueItem } from "./JobQueueRow";
import { leaveThen, useGlide } from "@/lib/use-glide";
import QueueSettings from "./QueueSettings";
import s from "./WordQueuePanel.module.css";

export type { QueueItem };

const icon = iconSize.sm;
const active = (status: string) =>
  ["queued", "processing", "paused", "pausing", "waiting_input"].includes(
    status,
  );
const GROUPS = [
  { title: "En cours", statuses: ["processing", "pausing"] },
  { title: "En attente", statuses: ["queued"] },
  { title: "En pause", statuses: ["paused"] },
  { title: "À reprendre", statuses: ["failed", "stopped", "waiting_input"] },
  { title: "Terminées", statuses: ["completed"] },
];
/** Keeps the rows through the panel's closing, which is this long at most. */
const CLOSING_MS = 450;
/** A short history: the list itself can hold every job the learner chose to keep. */
const HISTORY_SHOWN = 30;
type Tab = "now" | "history" | "settings";

export default function WordQueuePanel({
  jobs,
  now,
  expanded,
  onExpand,
  settings,
  choices,
  onChange,
  onSnapshot,
}: {
  jobs: QueueItem[];
  /** When the list was last read. */
  now: number;
  expanded: boolean;
  onExpand: () => void;
  settings: JobSnapshot["settings"];
  choices: QueueChoices;
  onChange: () => Promise<void>;
  onSnapshot: (value: JobSnapshot) => void;
}) {
  const region = useRef<HTMLElement>(null);
  const remember = useGlide(region, "li[id]", jobs.map((job) => job.id).join());
  const summary = useRef<HTMLButtonElement>(null);
  // Closed from inside (its « Fermer » or Escape): the keyboard goes back to the summary, not the page.
  const closeToSummary = () => {
    if (expanded) onExpand();
    summary.current?.focus({ preventScroll: true });
  };
  // A job's result is opening, so the list makes way for it.
  useLinkOpened(region, () => {
    if (expanded) onExpand();
  });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function change(update: QueueChange, marker: string) {
    setBusy(marker);
    setError("");
    try {
      onSnapshot(await changeQueue(update));
      return true;
    } catch (cause) {
      setError((cause as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  }
  async function respond(job: QueueItem, response: string) {
    setBusy(job.id);
    setError("");
    try {
      const result = await fetch("/api/vocabulary/queue", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "respond", id: job.id, response }),
      });
      const body = await result.json();
      if (!result.ok) throw new Error(body.error);
      await onChange();
      return true;
    } catch (cause) {
      setError((cause as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  }
  const pending = jobs.filter((job) => active(job.status)).length;
  const ready = jobs.filter((job) => job.status === "completed").length;
  const featured =
    jobs.find((job) => job.status === "processing") ||
    jobs.find((job) =>
      ["queued", "paused", "pausing", "waiting_input"].includes(job.status),
    ) ||
    jobs.find((job) => job.status === "failed");
  const failed = jobs.filter((job) => job.status === "failed").length;
  // Stopped by the learner: not an error, but still waiting to be resumed.
  const interrupted = jobs.filter((job) => job.status === "stopped").length;
  // The moment the last job finishes, once: a list already done when the page opens stays still.
  const hadPending = useRef(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (pending > 0) {
      hadPending.current = true;
      setFresh(false);
    } else if (hadPending.current && ready > 0) {
      hadPending.current = false;
      setFresh(true);
    }
  }, [pending, ready]);
  // A closed panel holds no rows, so their marks aren't left running out of sight.
  const [rowsShown, setRowsShown] = useState(expanded);
  useEffect(() => {
    if (expanded) {
      setRowsShown(true);
      return;
    }
    const timer = window.setTimeout(() => setRowsShown(false), CLOSING_MS);
    return () => clearTimeout(timer);
  }, [expanded]);
  const history = jobs
    .filter((job) => job.status === "completed")
    .sort(newestFirst);
  const [{ size, grouping }] = usePanelPrefs();
  // Similar finished jobs fold together (lib/row-groups.ts), by the time each ended.
  const historyGroups = groupRows(history.slice(0, HISTORY_SHOWN), {
    mode: grouping,
    keyOf: (job) => job.id,
    kindOf: (job) => job.title,
    timeOf: (job) => {
      const time = job.endedAt ?? Date.parse(job.createdAt || "");
      return Number.isFinite(time) ? time : undefined;
    },
  });
  // Off the list only: the job is hidden as « Vider l’historique » does, what it made stays.
  // Rows taken off the list leave (slide and fade) before they go, and the rows below glide up.
  const rowsOf = (ids: string[]) => ids.map((id) => document.getElementById(jobRowId(id)));
  const hide = (ids: string[]) =>
    void leaveThen(rowsOf(ids), () => {
      remember();
      return change({ action: "hide", ids }, "hide");
    });
  const current = jobs.filter(
    (job) => job.status !== "completed" || justFinished(job, now),
  );
  // Until the learner picks one: what's running, or what ran if nothing is.
  const [picked, setPicked] = useState<Tab | null>(null);
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(new Set());
  const tab: Tab =
    picked ?? (!current.length && history.length ? "history" : "now");
  const rowProps = (job: QueueItem) => ({
    open: openRows.has(job.id),
    onOpen: (open: boolean) =>
      setOpenRows((now) => {
        const next = new Set(now);
        if (open) next.add(job.id);
        else next.delete(job.id);
        return next;
      }),
    now,
    busy: !!busy,
    onChange: (action: string, row: QueueItem) =>
      void (action === "delete"
        ? leaveThen(rowsOf([row.id]), () => {
            remember();
            return change({ action, id: row.id, target: row.target }, row.id);
          })
        : change({ action, id: row.id, target: row.target }, row.id)),
    onRespond: respond,
  });
  const groups = GROUPS.map((group) => ({
    ...group,
    jobs: current
      .filter((job) => group.statuses.includes(job.status))
      .sort(
        (a, b) =>
          (a.place ?? 0) - (b.place ?? 0) ||
          Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""),
      ),
  })).filter((group) => group.jobs.length > 0);
  const router = useRouter();
  return (
    <section
      ref={region}
      className={s.queue}
      data-expanded={expanded}
      data-queue-state={
        failed
          ? "failed"
          : pending
            ? "running"
            : interrupted
              ? "stopped"
              : "idle"
      }
      aria-label="File des générations IA"
    >
      <header>
        <SurfaceButton
          ref={summary}
          className={s.summary}
          aria-label={expanded ? "Réduire la file" : "Afficher la file"}
          aria-expanded={expanded}
          data-shelf-mark
          onClick={onExpand}
        >
          <MarkLook.Provider value="drawn">
          <JobMark
            state={
              failed || interrupted
                ? "failed"
                : pending && !settings.paused
                  ? "running"
                  : settings.paused
                    ? "paused"
                    : "done"
            }
            progress={jobProgress(featured)}
            fresh={fresh}
          />
          </MarkLook.Provider>
          <span className={s.summaryText}>
            <strong>
              {expanded
                ? "Vos générations"
                : featured?.title ||
                  (ready ? "Générations terminées" : "Vos générations")}
            </strong>
            <small aria-live="polite">
              {settings.paused || pending || failed ? (
                <>
                  {settings.paused
                    ? "File en pause"
                    : pending === 1 && featured?.progress
                      ? featured.progress
                      : pending > 0 && `${pending} en cours ou en attente`}
                  {(settings.paused || pending > 0) && failed > 0 && " · "}
                  {failed > 0 && (
                    <span className={s.failedText}>
                      {failed === 1
                        ? "1 n’a pas abouti"
                        : `${failed} n’ont pas abouti`}
                    </span>
                  )}
                </>
              ) : interrupted ? (
                `${interrupted} à reprendre`
              ) : ready ? (
                `${ready} ${ready === 1 ? "prête" : "prêtes"}`
              ) : (
                "Rien en cours"
              )}
            </small>
          </span>
          {pending + failed + interrupted > 0 && (
            <i className={s.count} aria-hidden="true">
              {pending + failed + interrupted}
            </i>
          )}
          <MoreIcon
            size={iconSize.md}
            className={s.summaryChevron}
            data-open={expanded || undefined}
          />
        </SurfaceButton>
      </header>
      <div
        className={`${s.reveal} material-frost`}
        data-open={expanded}
        data-panel-size={size}
        data-floating-piece={expanded || undefined}
        inert={!expanded}
        aria-hidden={!expanded}
        onKeyDown={(event) => {
          // Not a dialog or a menu opened from here (a portal still bubbles here): it closes itself.
          if (event.key !== "Escape" || event.defaultPrevented) return;
          if (!event.currentTarget.contains(event.target as Node)) return;
          event.preventDefault();
          // A row's details open inside: Escape folds them first, back on their button, and only
          // closes the queue when nothing in it is open.
          const unfolded = event.currentTarget.querySelector<HTMLElement>("button[aria-expanded='true']");
          if (unfolded) {
            unfolded.click();
            unfolded.focus({ preventScroll: true });
            return;
          }
          closeToSummary();
        }}
      >
        <div className={s.revealInner}>
          <header className={s.panelHead}>
            <span className={s.panelTitle}>Vos générations</span>
            <span className={s.panelTools}>
              <ListViewTools grouping={tab === "history"} />
              <ControlButton
                variant="icon"
                size="row"
                tooltip="Pourquoi ce temps ?"
                data-queue-why
                onClick={() => {
                  closeToSummary();
                  router.push("/aide/pendant-une-preparation");
                }}
              >
                <HelpIcon size={icon} />
              </ControlButton>
              <ControlButton
                variant="icon"
                size="row"
                tooltip="Fermer la file"
                onClick={closeToSummary}
              >
                <CloseIcon size={icon} />
              </ControlButton>
            </span>
          </header>
          <Tabs
            label="Vos générations"
            fill
            className={s.tabs}
            value={tab}
            onChange={setPicked}
            items={[
              { id: "now", label: "En cours" },
              { id: "history", label: "Historique" },
              { id: "settings", label: "Réglages" },
            ]}
          />
          {rowsShown && tab === "now" && (
            <div className={`scroll-gutter ${s.groups}`}>
              {!groups.length && (
                <p className={s.empty}>
                  Aucun travail en cours. Ce que vous lancez apparaît ici, et
                  les résultats restent dans l’historique.
                </p>
              )}
              {groups.map((group) => (
                <details
                  key={group.title}
                  className={s.group}
                  open={group.title === "Terminées" ? undefined : true}
                >
                  <summary className={s.groupTitle}>
                    <MoreIcon size={iconSize.xs} className={s.groupChevron} />
                    {group.title}
                    <span>{group.jobs.length}</span>
                  </summary>
                  <ul className={s.rows}>
                    {group.jobs.map((job) => (
                      <JobQueueRow key={job.id} job={job} {...rowProps(job)} />
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
          {rowsShown && tab === "history" && (
            <div className={`scroll-gutter ${s.groups}`} data-queue-history>
              {history.length ? (
                <GroupedList
                  className={s.rows}
                  aria-label="Historique des générations"
                  groups={historyGroups}
                  renderRow={(job) => (
                    <JobQueueRow
                      key={job.id}
                      job={job}
                      ended={endedAgo(job, now)}
                      onDismiss={() => hide([job.id])}
                      {...rowProps(job)}
                    />
                  )}
                  head={(group) => ({
                    mark:
                      grouping === "kind" ? (
                        <SubjectMark subject={group.items[0].subject ?? "ai"} state="done" />
                      ) : (
                        <JobMark state="done" />
                      ),
                    title: grouping === "kind" ? group.items[0].title : "Séance de travail",
                    line: `${endedAgo(group.items[0], now)} · ${spanLabel(group)}`,
                  })}
                  onDismissGroup={(group) => hide(group.items.map((job) => job.id))}
                  dismissLabel={(group) => `Retirer ces ${group.items.length} générations de l’historique`}
                />
              ) : (
                <p className={s.empty}>Rien de terminé pour le moment.</p>
              )}
            </div>
          )}
          {rowsShown && tab === "settings" && (
            <div className={`scroll-gutter ${s.groups}`}>
              <QueueSettings
                choices={choices}
                onSnapshot={onSnapshot}
                linkToSettings
              />
            </div>
          )}
          {tab === "now" && (
            <div className={s.panelFoot}>
              <ControlGroup aria-label="Actions sur toute la file">
                <ControlButton
                  variant="icon"
                  tooltip={
                    settings.paused ? "Tout reprendre" : "Tout mettre en pause"
                  }
                  disabled={!!busy || (!pending && !settings.paused)}
                  onClick={() =>
                    void change(
                      { action: settings.paused ? "resume" : "pause" },
                      "all",
                    )
                  }
                >
                  {settings.paused ? (
                    <PlayIcon size={icon} />
                  ) : (
                    <PauseIcon size={icon} />
                  )}
                </ControlButton>
                <ControlButton
                  variant="icon"
                  tooltip="Tout arrêter"
                  disabled={!!busy || !pending}
                  onClick={() => void change({ action: "stop" }, "all")}
                >
                  <StopIcon size={icon} />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  tooltip="Tout retirer de la file"
                  disabled={!!busy}
                  onClick={() => void change({ action: "delete" }, "all")}
                >
                  <DeleteIcon size={icon} />
                </ControlButton>
              </ControlGroup>
            </div>
          )}
          {tab === "history" && !!history.length && (
            <div className={s.panelFoot}>
              <ControlButton
                size="row"
                icon={<ClearListIcon size={icon} />}
                disabled={!!busy}
                onClick={() => void change({ action: "clear_finished" }, "all")}
              >
                Vider l’historique
              </ControlButton>
            </div>
          )}
          {error && (
            <p role="alert" className={s.reason}>
              {jobReason(error)}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
