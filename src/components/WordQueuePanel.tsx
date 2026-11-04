"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  RotateCcw,
  Trash2,
  MessageSquareText,
  Square,
  Pause,
  Play,
  PanelBottomClose,
  Ellipsis,
  CircleAlert,
} from "lucide-react";
import { ManualExchange } from "@/components/ui";
import s from "./WordQueuePanel.module.css";
import GenerationSparkles from "./GenerationSparkles";
export type QueueItem = {
  id: string;
  target: "word" | "ai" | "generation";
  /** Stage summary for a staged generation, such as « Rédaction · 2 sur 4 ». */
  progress?: string;
  title: string;
  status: string;
  detail?: string;
  error?: string;
  href?: string;
  onOpen?: () => void;
  prompt?: string;
  createdAt?: string;
};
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
      if (job?.target === "generation") {
        // Staged generations have their own API; the shared pause still reaches them.
        const result = await fetch(
          `/api/generation/jobs/${encodeURIComponent(job.id)}/${action}`,
          { method: "POST" },
        );
        if (!result.ok)
          throw new Error(
            (await result.json().catch(() => null))?.error ||
              "La génération n’a pas pu être mise à jour.",
          );
        await onChange();
        return;
      }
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
  const interrupted = jobs.filter((job) =>
    ["failed", "stopped"].includes(job.status),
  ).length;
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
  /** A learner-facing sentence first; validation details stay available. */
  function plainError(message: string): { summary: string; detail?: string } {
    if (/série invalide ou incomplète|Relecture Studio|JSON invalide/u.test(message))
      return {
        summary:
          "Le contenu n’a pas passé toutes les vérifications. Réessayez : la génération reprend à l’étape qui a échoué.",
        detail: message,
      };
    if (/^Codex n’a pas pu terminer la demande|Local AI timed out|could not (?:finish|complete) the request|did not reply within|ran out of time|returned an empty reply|aucune réponse/u.test(message))
      return {
        summary:
          "La connexion à l’IA s’est interrompue. Réessayez dans un instant; le travail déjà validé est conservé.",
        detail: message,
      };
    return { summary: friendlyError(message) };
  }
  function friendlyError(message: string) {
    return /Cannot read properties of undefined \(reading '(?:get|set)'\)/.test(
      message,
    )
      ? "Préparation interrompue pendant une mise à jour. Vous pouvez réessayer."
      : message;
  }
  return (
    <section
      ref={region}
      className={s.queue}
      data-expanded={expanded}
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
          {pending && !settings.paused ? (
            <GenerationSparkles variant="queue" />
          ) : interrupted ? (
            <CircleAlert size={22} />
          ) : settings.paused ? (
            <Pause size={22} />
          ) : (
            <CheckCircle2 size={22} />
          )}
          <span>
            <strong>
              {expanded
                ? "Vos générations"
                : featured?.title || "Générations terminées"}
            </strong>
            <small aria-live="polite">
              {settings.paused
                ? "File en pause"
                : pending
                  ? `${pending} en cours ou en attente`
                  : interrupted
                    ? `${interrupted} à reprendre`
                    : `${ready} ${ready === 1 ? "prête" : "prêtes"}`}
            </small>
          </span>
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        {expanded && (
          <>
            <button
              type="button"
              title="Fermer automatiquement une fois terminé"
              aria-label="Fermer automatiquement une fois terminé"
              aria-pressed={settings.autoClose}
              className={settings.autoClose ? s.selected : undefined}
              disabled={!!busy}
              onClick={() => void change("auto_close")}
            >
              <PanelBottomClose size={16} />
            </button>
            <button
              type="button"
              data-queue-menu="all"
              aria-label="Actions de la file"
              title="Actions de la file"
              aria-expanded={menu === "all"}
              onClick={() => {
                if (!expanded) onExpand();
                setMenu(menu === "all" ? null : "all");
              }}
            >
              <Ellipsis size={17} />
            </button>
          </>
        )}
      </header>
      <div
        className={s.reveal}
        data-open={expanded}
        inert={!expanded}
        aria-hidden={!expanded}
      >
        <div className={s.revealInner}>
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
                {settings.paused ? <Play size={14} /> : <Pause size={14} />}
                {settings.paused ? "Tout reprendre" : "Tout mettre en pause"}
              </button>
              <button
                type="button"
                aria-label="Tout arrêter"
                disabled={!!busy || !pending}
                onClick={() => void change("stop")}
              >
                <Square size={12} />
                Tout arrêter
              </button>
              <button
                type="button"
                aria-label="Tout retirer de la file"
                disabled={!!busy}
                onClick={() => void change("delete")}
              >
                <Trash2 size={14} />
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
                          <Pause size={17} />
                        ) : (
                          <Clock3 size={17} />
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
                            {plainError(job.error).summary}
                            {plainError(job.error).detail && (
                              <details className={s.errorDetail}>
                                <summary>Détail technique</summary>
                                {plainError(job.error).detail}
                              </details>
                            )}
                          </small>
                        )}
                      </span>
                      <div className={s.actions}>
                        {["queued", "processing", "paused", "pausing"].includes(
                          job.status,
                        ) ? (
                          <button
                            type="button"
                            disabled={!!busy || job.status === "pausing"}
                            title={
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
                              <Play size={15} />
                            ) : (
                              <Pause size={15} />
                            )}
                          </button>
                        ) : ["failed", "stopped"].includes(job.status) ? (
                          <button
                            type="button"
                            disabled={!!busy}
                            title="Réessayer"
                            aria-label={`Réessayer ${job.title}`}
                            onClick={() => void change("retry", job)}
                          >
                            <RotateCcw size={16} />
                          </button>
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
                          <button
                            type="button"
                            title="Ouvrir"
                            aria-label={`Ouvrir ${job.title}`}
                            onClick={job.onOpen}
                          >
                            <BookOpen size={16} />
                          </button>
                        ) : job.href ? (
                          <Link
                            href={job.href}
                            title="Ouvrir"
                            aria-label={`Ouvrir ${job.title}`}
                          >
                            <BookOpen size={16} />
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          title="Autres actions"
                          data-queue-menu={job.id}
                          aria-label={`Actions pour ${job.title}`}
                          aria-expanded={menu === job.id}
                          onClick={() =>
                            setMenu(menu === job.id ? null : job.id)
                          }
                        >
                          <Ellipsis size={17} />
                        </button>
                      </div>
                      {menu === job.id && (
                        <div
                          className={s.rowMenu}
                          ref={menuSurface}
                          popover="manual"
                          role="group"
                          aria-label={`Autres actions pour ${job.title}`}
                        >
                          {job.detail && (
                            <p className={s.engineDetail}>{job.detail}</p>
                          )}
                          {active(job.status) && (
                            <button
                              type="button"
                              className={s.stop}
                              disabled={!!busy}
                              aria-label={`Arrêter ${job.title}`}
                              onClick={() => void change("stop", job)}
                            >
                              <Square size={12} />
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
                              <Trash2 size={14} />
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
          {friendlyError(error)}
        </p>
      )}
    </section>
  );
}
