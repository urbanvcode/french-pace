// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { RowMark } from "@/components/ui/SectionHeading";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  CancelIcon,
  ConnectionIcon,
  ConnectorIcon,
  DurationIcon,
  LoadingIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  RestartIcon,
  SaveIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./CardUpdates.module.css";
import { serviceError } from "@/lib/service-error";
import VocabularyProgress from "./VocabularyProgress";
import RandomWordActions from "./RandomWordActions";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
type Job = {
  jobId: string;
  ready: boolean;
  status: string;
  completed: number;
  skipped: number;
  failed: number;
  total: number;
  elapsedMs?: number;
  currentStage?: string;
  currentFamilies?: number;
  totalCurrentFamilies?: number;
  currentWord?: string;
  prompt?: string;
  failures?: { word?: string; error: string }[];
};
export default function CardUpdates({ count, seriesId, listId, iconOnly = false, grouped = false, onComplete }: {
  count: number; seriesId?: string; listId?: string; iconOnly?: boolean;
  /** The icon-only trigger sits inside a ControlGroup capsule: it takes the capsule's icon size. */
  grouped?: boolean; onComplete?: () => void;
}) {
  const router = useRouter(),
    { provider, ready } = useAIProvider();
  const scoped = !!(seriesId || listId);
  const title = scoped ? "Régénérer les mots de cette collection" : "Actualiser les fiches";
  const query = new URLSearchParams(seriesId ? { seriesId } : listId ? { listId } : {});
  const endpoint = `/api/vocabulary/updates${query.size ? `?${query}` : ""}`;
  const [open, setOpen] = useState(false),
    [outdated, setOutdated] = useState(0),
    [job, setJob] = useState<Job | null>(null),
    [busy, setBusy] = useState(false),
    [pauseRequested, setPauseRequested] = useState(false),
    [error, setError] = useState(""),
    [response, setResponse] = useState("");
  const running = useRef(false);
  const requestStarted = useRef<number | null>(null);
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  async function refresh() {
    try {
      const r = await fetch(endpoint, { cache: "no-store" });
      if (!r.ok) throw new Error("Impossible de charger l’état des fiches.");
      const data = await r.json();
      setOutdated(data.outdated);
      if (!running.current) setJob(data.job);
    } catch (e) {
      setError(e instanceof Error ? e.message : "État indisponible.");
    }
  }
  useEffect(() => {
    // Speed (12.9 follow-up): a series' or list's button shows its own word count, and its window
    // reloads the state when it opens, so only the whole dictionary's button reads it on load
    // (a series page used to send one request per card before the lists could load).
    if (!scoped) void refresh();
    return () => {
      running.current = false;
    };
  }, [endpoint, scoped]);
  async function run(retry = false) {
    running.current = true;
    setBusy(true);
    setPauseRequested(false);
    setError("");
    try {
      let current = job;
      if (retry && current)
        current = await post<Job>("/api/vocabulary/updates", {
          action: "retry",
          jobId: current.jobId,
          provider,
        });
      if (!current || (current.ready && !retry))
        current = await post<Job>("/api/vocabulary/updates", {
          action: "create",
          provider,
          ...(seriesId ? { seriesId } : listId ? { listId } : {}),
        });
      setJob(current);
      let pasted = response;
      setResponse("");
      while (running.current && !current!.ready) {
        requestStarted.current = Date.now();
        current = await post<Job>("/api/vocabulary/updates", {
          action: "advance",
          jobId: current!.jobId,
          provider,
          ...(pasted ? { response: pasted } : {}),
        });
        pasted = "";
        requestStarted.current = null;
        setJob(current);
        if (current.prompt) break;
      }
      setJob(current);
      if (current?.ready) {
        router.refresh();
        onComplete?.();
        const r = await fetch(endpoint);
        if (r.ok) setOutdated((await r.json()).outdated);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Actualisation interrompue. Vos fiches déjà mises à jour sont conservées.",
      );
      // Recover the durable checkpoint even if the response was lost after a save.
      try {
        const r = await fetch(endpoint, { cache: "no-store" });
        if (r.ok) {
          const data = await r.json();
          setJob(data.job);
          setOutdated(data.outdated);
        }
      } catch {}
    } finally {
      requestStarted.current = null;
      setBusy(false);
      running.current = false;
    }
  }
  const done = job ? job.completed + job.skipped + job.failed : 0;
  const elapsed = Math.floor(
    ((job?.elapsedMs || 0) +
      (busy && requestStarted.current
        ? Math.max(0, tick - requestStarted.current)
        : 0)) /
      1000,
  );
  const duration = `${Math.floor(elapsed / 60)} min ${String(elapsed % 60).padStart(2, "0")} s`;
  const trigger = (
    <ControlButton
      variant="icon"
      size={iconOnly && !grouped ? "row" : "default"}
      tooltip={scoped ? `${title} · ${count} mots` : `Actualiser les fiches · ${outdated} à actualiser`}
      aria-label={title}
      disabled={scoped && count === 0}
      onClick={() => {
        setOpen(true);
        void refresh();
      }}
    >
      {busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <RefreshIcon size={iconSize.md} />}
    </ControlButton>
  );
  const closeDialog = () => {
    running.current = false;
    setOpen(false);
  };
  return (
    <>
      {iconOnly ? (
        trigger
      ) : (
        <ControlGroup className={s.root} aria-label="Fiches de la collection">
          {!scoped && <RandomWordActions />}
          {trigger}
          <span className={s.count}>
            <WordIcon size={iconSize.sm} aria-hidden="true" /> {count} fiche
            {count === 1 ? "" : "s"}
          </span>
        </ControlGroup>
      )}
      <Dialog
        open={open}
        onClose={closeDialog}
        size="wide"
        closeButton
        scrollBody
        className={s.dialog}
        icon={<RowMark icon={AiIcon} tone="vocabulary" size="lg" />}
        title={title}
        description={
          scoped
            ? "Régénérez uniquement les mots de cette collection : définitions, exemples, famille, synonymes et antonymes."
            : "Exemples, famille, synonymes et antonymes réunis dans chaque fiche."
        }
        actions={
          <>
            {scoped && !busy && (!job || job.ready) && (
              <ControlButton variant="secondary" size="comfortable" icon={<CancelIcon size={iconSize.md} />} onClick={() => setOpen(false)}>
                Annuler
              </ControlButton>
            )}
            {!!job?.failed && !busy && (
              <ControlButton variant="secondary" size="comfortable" icon={<RestartIcon size={iconSize.md} />} onClick={() => void run(true)}>
                Réessayer les échecs
              </ControlButton>
            )}
            {!!job?.failed && !busy && (
              <ReportFailureButton size="row" where="Vocabulary: card updates" error={`${job.failed} cards failed`} />
            )}
            {busy ? (
              <ControlButton
                variant="secondary"
                size="comfortable"
                icon={<PauseIcon size={iconSize.md} />}
                disabled={pauseRequested}
                onClick={() => {
                  running.current = false;
                  setPauseRequested(true);
                  if (job?.jobId?.startsWith("job-"))
                    void post("/api/vocabulary/updates", { action: "pause", jobId: job.jobId, provider }).catch(() => {});
                }}
              >
                {pauseRequested ? "Mise en pause…" : "Pause après la demande en cours"}
              </ControlButton>
            ) : (
              <ControlButton
                variant="primary"
                size="comfortable"
                icon={<PlayIcon size={iconSize.md} />}
                disabled={!ready || (!outdated && (!job || job.ready)) || (!!job?.prompt && !response.trim())}
                onClick={() => void run()}
              >
                {job && !job.ready
                  ? job.prompt
                    ? "Valider et continuer"
                    : "Reprendre"
                  : scoped
                    ? "Confirmer et régénérer"
                    : "Commencer"}
              </ControlButton>
            )}
          </>
        }
      >
        <div className={s.panel}>
          <h3 className={s.lead}>
            {scoped && (!job || job.ready)
              ? `Régénérer ces ${count} mots ?`
              : scoped
                ? "Les mêmes mots, de nouvelles fiches"
                : "Des fiches complètes, mot par mot"}
          </h3>
          <dl className={s.metrics}>
            <div>
              <dt className={t.meta}>
                <WordIcon size={iconSize.sm} aria-hidden="true" /> Fiches à traiter
              </dt>
              <dd>{job?.total ?? outdated}</dd>
            </div>
            <div>
              <dt className={t.meta}>
                <DurationIcon size={iconSize.sm} aria-hidden="true" /> Temps actif
              </dt>
              <dd aria-label="Temps écoulé">{duration}</dd>
            </div>
            <div>
              <dt className={t.meta}>
                <ConnectionIcon size={iconSize.sm} aria-hidden="true" /> Fournisseur
              </dt>
              <dd>{provider}</dd>
            </div>
          </dl>
          {busy && !job && (
            <VocabularyProgress busy total={outdated || count} label="Préparation de la liste des fiches…" />
          )}
          {job && (
            <div className={s.progress} role="status">
              <VocabularyProgress
                busy={busy}
                completed={done}
                total={job.total}
                label={
                  busy
                    ? pauseRequested
                      ? "Mise en pause après la demande en cours…"
                      : job.currentWord || "Préparation de la fiche…"
                    : job.ready
                      ? "Actualisation terminée"
                      : "Prête à reprendre"
                }
              />
              <span className={t.meta}>
                {done} / {job.total} · {job.completed} actualisées · {job.skipped} ignorées · {job.failed} en échec
              </span>
              {busy && (
                <span className={`${t.meta} ${s.stage}`}>
                  <ConnectorIcon size={iconSize.sm} aria-hidden="true" />
                  {job.currentStage || "Préparation du contenu"}
                  {!!job.totalCurrentFamilies &&
                    ` · ${job.currentFamilies || 0}/${job.totalCurrentFamilies} aperçus de famille`}
                </span>
              )}
            </div>
          )}
          <p className={`${t.meta} ${s.saved}`}>
            <SaveIcon size={iconSize.sm} aria-hidden="true" />
            <span>
              <strong>Vos progrès sont conservés.</strong> Chaque fiche terminée est sauvegardée. Une reprise
              continue le travail restant.
            </span>
          </p>
          {job?.prompt && !busy && (
            <ManualExchange prompt={job.prompt} response={response} setResponse={setResponse} />
          )}
          {error && <p role="alert" className="error">{serviceError(error)}</p>}
          {!!job?.failed && (
            <details className={s.failures}>
              <summary>{job.failed} fiches à réessayer</summary>
              {job.failures?.map((entry, i) => (
                <p key={i} className={t.meta}>
                  {entry.word || "Fiche"} : {serviceError(entry.error)}
                </p>
              ))}
            </details>
          )}
        </div>
      </Dialog>
    </>
  );
}
