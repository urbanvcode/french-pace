"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  PanelBottomClose,
  Ellipsis,
  CircleAlert,
} from "lucide-react";
import { DeleteIcon, DurationIcon, PauseIcon, PlayIcon, RestartIcon, StopIcon } from "@/components/ui/icons";
import { ManualExchange } from "@/components/ui";
import { serviceError } from "@/lib/service-error";
import type { JobListItem } from "@/lib/job-list";
import s from "./WordQueuePanel.module.css";
import GenerationSparkles from "./GenerationSparkles";
import { JobMark } from "@/components/ui/ActivityMarks";
import TooltipButton from "@/components/ui/TooltipButton";
export type QueueItem = JobListItem & { onOpen?: () => void };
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
/** « Rédaction · 2 sur 4 » as how far along it is, for the ring. */
function stepsProgress(progress?: string) {
  const steps = progress?.match(/(\d+) sur (\d+)/u);
  return steps ? Number(steps[1]) / Number(steps[2]) : 0.25;
}

export default function WordQueuePanel({
  jobs,
  expanded,
  onExpand,
  settings,
  onChange,
  onSnapshot,
}: {
  jobs: QueueItem[];
  expanded: boolean;
  onExpand: () => void;
  settings: { paused: boolean; autoClose: boolean };
  onChange: () => Promise<void>;
  onSnapshot: (value: any) => void;
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const region = useRef<HTMLElement>(null);
  const menuSurface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const surface = menuSurface.current;
    if (!menu || !surface) return;
    const trigger = [
      ...(region.current?.querySelectorAll<HTMLButtonElement>(
        "button[data-queue-menu]",
      ) || []),
    ].find((button) => button.dataset.queueMenu === menu);
    if (!trigger) return;
    surface.showPopover();
    const anchor = trigger.getBoundingClientRect();
    const bounds = surface.getBoundingClientRect();
    surface.style.left = `${Math.max(12, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 12))}px`;
    surface.style.top = `${Math.max(12, Math.min(anchor.bottom + 6, window.innerHeight - bounds.height - 12))}px`;
    const close = () => setMenu(null);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
      if (surface.matches(":popover-open")) surface.hidePopover();
    };
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!region.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setMenu(null);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape, true);
    };
  }, [menu]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [response, setResponse] = useState("");
  const selected = jobs.find((job) => job.id === manual);
  async function change(action: string, job?: QueueItem) {
    setMenu(null);
    setBusy(job?.id || action);
    setError("");
    try {
      const result = await fetch("/api/ai/queue", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          id: job?.id,
          target: job?.target,
          enabled: action === "auto_close" ? !settings.autoClose : undefined,
        }),
      });
      const body = await result.json();
      if (!result.ok)
        throw new Error(body.error || "La file n’a pas pu être mise à jour.");
      onSnapshot(body);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function respond() {
    if (!selected) return;
    setBusy(selected.id);
    setError("");
    try {
      const result = await fetch("/api/vocabulary/queue", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "respond", id: selected.id, response }),
      });
      const body = await result.json();
      if (!result.ok) throw new Error(body.error);
      setManual("");
      setResponse("");
      await onChange();
    } catch (cause) {
      setError((cause as Error).message);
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
  const [justFinished, setJustFinished] = useState(false);
  useEffect(() => {
    if (pending > 0) {
      hadPending.current = true;
      setJustFinished(false);
    } else if (hadPending.current && ready > 0) {
      hadPending.current = false;
      setJustFinished(true);
    }
  }, [pending, ready]);
  const groups = [
    { title: "En cours", statuses: ["processing", "pausing"] },
    { title: "En attente", statuses: ["queued"] },
    { title: "En pause", statuses: ["paused"] },
    {
      title: "À reprendre",
      statuses: ["failed", "stopped", "waiting_input"],
    },
    { title: "Terminées", statuses: ["completed"] },
  ]
    .map((group) => ({
      ...group,
      jobs: jobs
        .filter((job) => group.statuses.includes(job.status))
        .sort(
          (a, b) =>
            Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""),
        ),
    }))
    .filter((group) => group.jobs.length > 0);
  /** A learner-facing sentence only. The original text is in Réglages > Diagnostic. */
  function plainError(message: string): string {
    if (/série invalide ou incomplète|Relecture Studio|JSON invalide/u.test(message))
      return "Le contenu n’a pas passé toutes les vérifications. Réessayez : la génération reprend à l’étape qui a échoué.";
    if (/Cannot read properties of undefined \(reading '(?:get|set)'\)/.test(message))
      return "Préparation interrompue pendant une mise à jour. Vous pouvez réessayer.";
    return serviceError(message);
  }
  return (
    <section
      ref={region}
      className={s.queue}
      data-expanded={expanded}
      data-queue-state={
        failed ? "failed" : pending ? "running" : interrupted ? "stopped" : "idle"
      }
      aria-label="File des générations IA"
    >
      <header className={s.header}>
        <button
          type="button"
          className={s.summary}
          aria-label={expanded ? "Réduire la file" : "Afficher la file"}
          aria-expanded={expanded}
          onClick={() => {
            setMenu(null);
            onExpand();
          }}
        >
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
            progress={stepsProgress(featured?.progress)}
            fresh={justFinished}
          />
          <span>
            <strong>
              {expanded
                ? "Vos générations"
                : featured?.title || "Générations terminées"}
            </strong>
            <small aria-live="polite">
              {settings.paused || pending || failed ? (
                <>
                  {settings.paused
                    ? "File en pause"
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
              ) : (
                `${ready} ${ready === 1 ? "prête" : "prêtes"}`
              )}
            </small>
          </span>
          {pending + failed + interrupted > 0 && (
            <i className={s.count} aria-hidden="true">
              {pending + failed + interrupted}
            </i>
          )}
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </header>
      <div
        className={`${s.reveal} material-frost`}
        data-open={expanded}
        data-floating-piece={expanded || undefined}
        inert={!expanded}
        aria-hidden={!expanded}
      >
        <div className={s.revealInner}>
          <div className={s.panelTools}>
            <TooltipButton
              type="button"
              tooltip="Fermer automatiquement une fois terminé"
              aria-label="Fermer automatiquement une fois terminé"
              aria-pressed={settings.autoClose}
              className={settings.autoClose ? s.selected : undefined}
              disabled={!!busy}
              onClick={() => void change("auto_close")}
            >
              <PanelBottomClose size={16} />
            </TooltipButton>
            <TooltipButton
              type="button"
              data-queue-menu="all"
              aria-label="Actions de la file"
              tooltip="Actions de la file"
              aria-expanded={menu === "all"}
              onClick={() => {
                if (!expanded) onExpand();
                setMenu(menu === "all" ? null : "all");
              }}
            >
              <Ellipsis size={17} />
            </TooltipButton>
          </div>
          {menu === "all" && (
            <div
              className={s.menu}
              ref={menuSurface}
              popover="manual"
              role="group"
              aria-label="Actions sur toute la file"
            >
              <button
                type="button"
                aria-label={
                  settings.paused ? "Tout reprendre" : "Tout mettre en pause"
                }
                disabled={!!busy || (!pending && !settings.paused)}
                onClick={() =>
                  void change(settings.paused ? "resume" : "pause")
                }
              >
                {settings.paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
                {settings.paused ? "Tout reprendre" : "Tout mettre en pause"}
              </button>
              <button
                type="button"
                aria-label="Tout arrêter"
                disabled={!!busy || !pending}
                onClick={() => void change("stop")}
              >
                <StopIcon size={12} />
                Tout arrêter
              </button>
              <button
                type="button"
                aria-label="Tout retirer de la file"
                disabled={!!busy}
                onClick={() => void change("delete")}
              >
                <DeleteIcon size={14} />
                Tout retirer
              </button>
            </div>
          )}
          <div className={s.groups}>
            {groups.map((group) => (
              <details
                key={group.title}
                className={s.group}
                open={group.title === "Terminées" ? undefined : true}
              >
                <summary className={s.groupTitle}>
                  {group.title}
                  <span>{group.jobs.length}</span>
                </summary>
                <ul className={s.list}>
                  {group.jobs.map((job) => (
                    <li key={job.id} className={s.row}>
                      <span
                        className={`${s.state} ${job.status === "failed" ? s.failed : ""}`}
                      >
                        {["processing", "pausing"].includes(job.status) ? (
                          <GenerationSparkles active={expanded} />
                        ) : job.status === "completed" ? (
                          <CheckCircle2 size={17} />
                        ) : job.status === "failed" ? (
                          <CircleAlert size={17} />
                        ) : job.status === "paused" ? (
                          <PauseIcon size={17} />
                        ) : (
                          <DurationIcon size={17} />
                        )}
                      </span>
                      <span className={s.copy}>
                        {job.onOpen ? (
                          <button
                            className={s.resultTitle}
                            onClick={job.onOpen}
                          >
                            {job.title}
                          </button>
                        ) : job.href ? (
                          <Link className={s.resultTitle} href={job.href}>
                            {job.title}
                          </Link>
                        ) : (
                          <strong>{job.title}</strong>
                        )}
                        <small>{labels[job.status] || job.status}</small>
                        {job.progress && job.status !== "completed" && (
                          <small data-generation-progress>{job.progress}</small>
                        )}
                        {job.error && (
                          <small className={s.error}>
                            {plainError(job.error)}
                          </small>
                        )}
                      </span>
                      <div className={s.actions}>
                        {["queued", "processing", "paused", "pausing"].includes(
                          job.status,
                        ) ? (
                          <TooltipButton
                            type="button"
                            disabled={!!busy || job.status === "pausing"}
                            tooltip={
                              job.status === "paused"
                                ? "Reprendre"
                                : "Mettre en pause"
                            }
                            aria-label={`${job.status === "paused" ? "Reprendre" : "Mettre en pause"} ${job.title}`}
                            onClick={() =>
                              void change(
                                job.status === "paused" ? "resume" : "pause",
                                job,
                              )
                            }
                          >
                            {job.status === "paused" ? (
                              <PlayIcon size={15} />
                            ) : (
                              <PauseIcon size={15} />
                            )}
                          </TooltipButton>
                        ) : ["failed", "stopped"].includes(job.status) && !job.archived ? (
                          <TooltipButton
                            type="button"
                            disabled={!!busy}
                            tooltip="Réessayer"
                            aria-label={`Réessayer ${job.title}`}
                            onClick={() => void change("retry", job)}
                          >
                            <RestartIcon size={16} />
                          </TooltipButton>
                        ) : job.status === "waiting_input" ? (
                          <button
                            type="button"
                            aria-label={`Répondre pour ${job.title}`}
                            onClick={() => {
                              setManual(manual === job.id ? "" : job.id);
                              setResponse("");
                            }}
                          >
                            <MessageSquareText size={15} />
                          </button>
                        ) : job.onOpen ? (
                          <TooltipButton
                            type="button"
                            tooltip="Ouvrir"
                            aria-label={`Ouvrir ${job.title}`}
                            onClick={job.onOpen}
                          >
                            <BookOpen size={16} />
                          </TooltipButton>
                        ) : job.href ? (
                          <Link
                            href={job.href}
                            title="Ouvrir"
                            aria-label={`Ouvrir ${job.title}`}
                          >
                            <BookOpen size={16} />
                          </Link>
                        ) : null}
                        <TooltipButton
                          type="button"
                          tooltip="Autres actions"
                          data-queue-menu={job.id}
                          aria-label={`Actions pour ${job.title}`}
                          aria-expanded={menu === job.id}
                          onClick={() =>
                            setMenu(menu === job.id ? null : job.id)
                          }
                        >
                          <Ellipsis size={17} />
                        </TooltipButton>
                      </div>
                      {menu === job.id && (
                        <div
                          className={s.rowMenu}
                          ref={menuSurface}
                          popover="manual"
                          role="group"
                          aria-label={`Autres actions pour ${job.title}`}
                        >
                          {active(job.status) && (
                            <button
                              type="button"
                              className={s.stop}
                              disabled={!!busy}
                              aria-label={`Arrêter ${job.title}`}
                              onClick={() => void change("stop", job)}
                            >
                              <StopIcon size={12} />
                              Arrêter
                            </button>
                          )}
                          {job.target !== "generation" && (
                            <button
                              type="button"
                              disabled={!!busy}
                              aria-label={`Retirer ${job.title}`}
                              onClick={() => void change("delete", job)}
                            >
                              <DeleteIcon size={14} />
                              Retirer de la file
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          {selected?.prompt && (
            <div className={s.manual}>
              <strong>{selected.title}</strong>
              <ManualExchange
                prompt={selected.prompt}
                response={response}
                setResponse={setResponse}
              />
              <button
                type="button"
                disabled={!!busy || !response.trim()}
                onClick={() => void respond()}
              >
                Préparer et enregistrer la fiche
              </button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {plainError(error)}
        </p>
      )}
    </section>
  );
}
