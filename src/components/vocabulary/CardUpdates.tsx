"use client";
import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Pause,
  Play,
  RotateCcw,
  LoaderCircle,
  BookOpen,
  Clock3,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Network,
} from "lucide-react";
import { useRouter } from "next/navigation";
import TooltipButton from "@/components/ui/TooltipButton";
import { ManualExchange, post } from "@/components/ui";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./CardUpdates.module.css";
import { serviceError } from "@/lib/service-error";
import VocabularyProgress from "./VocabularyProgress";
import RandomWordActions from "./RandomWordActions";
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
export default function CardUpdates({ count, seriesId, listId, iconOnly = false, onComplete }: {
  count: number; seriesId?: string; listId?: string; iconOnly?: boolean; onComplete?: () => void;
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
    void refresh();
    return () => {
      running.current = false;
    };
  }, [endpoint]);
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
  return (
    <div className={`${s.root} ${iconOnly ? s.iconOnly : ""}`}>
      {!scoped && !iconOnly && <RandomWordActions />}
      <TooltipButton
        className="button word-action-icon-button"
        tooltip={scoped ? `${title} · ${count} mots` : `Actualiser les fiches · ${outdated} à actualiser`}
        aria-label={title}
        disabled={scoped && count === 0}
        onClick={() => {
          setOpen(true);
          void refresh();
        }}
      >
        {busy ? (
          <LoaderCircle size={17} className="spin" />
        ) : (
          <RefreshCw size={17} />
        )}
      </TooltipButton>
      {!iconOnly && <span className={s.count}>
        <BookOpen size={16} aria-hidden="true" /> {count} fiche
        {count === 1 ? "" : "s"}
      </span>}
      {open && (
        <PlannerDialog
          wide
          title={title}
          titleIcon={<BookOpen size={22} />}
          onClose={() => {
            running.current = false;
            setOpen(false);
          }}
        >
          <div className={s.panel}>
            <div className={s.intro}>
              <span className={s.emblem}>
                <Sparkles size={25} />
              </span>
              <div>
                <span className={s.eyebrow}>VOTRE DICTIONNAIRE, ENRICHI</span>
                <h3>{scoped && (!job || job.ready) ? `Régénérer ces ${count} mots ?` : scoped ? "Les mêmes mots, de nouvelles fiches" : "Des fiches complètes, mot par mot"}</h3>
                <p>
                  {scoped ? "Régénérez uniquement les mots de cette collection : définitions, exemples, famille, synonymes et antonymes." : "Exemples, famille, synonymes et antonymes réunis dans chaque fiche."}
                </p>
              </div>
            </div>
            <div className={s.metrics}>
              <div>
                <BookOpen size={17} />
                <span>
                  Fiches à traiter<strong>{job?.total ?? outdated}</strong>
                </span>
              </div>
              <div>
                <Clock3 size={17} />
                <span>
                  Temps actif
                  <strong aria-label="Temps écoulé">{duration}</strong>
                </span>
              </div>
              <div>
                <Sparkles size={17} />
                <span>
                  Fournisseur<strong>{provider}</strong>
                </span>
              </div>
            </div>
            {busy && !job && (
              <VocabularyProgress
                busy
                total={outdated || count}
                label="Préparation de la liste des fiches…"
              />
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
                <span>
                  {done} / {job.total} · {job.completed} actualisées ·{" "}
                  {job.skipped} ignorées · {job.failed} en échec
                </span>
                {busy && (
                  <div className={s.stage}>
                    <Network size={16} />
                    <span>
                      {job.currentStage || "Préparation du contenu"}
                      {!!job.totalCurrentFamilies &&
                        ` · ${job.currentFamilies || 0}/${job.totalCurrentFamilies} aperçus de famille`}
                    </span>
                  </div>
                )}
              </div>
            )}
            <div className={s.saved}>
              <ShieldCheck size={18} />
              <p>
                <strong>Vos progrès sont conservés.</strong> Chaque fiche
                terminée est sauvegardée. Une reprise continue le travail
                restant.
              </p>
            </div>
            {job?.prompt && !busy && (
              <ManualExchange
                prompt={job.prompt}
                response={response}
                setResponse={setResponse}
              />
            )}{" "}
            {error && <p role="alert">{serviceError(error)}</p>}
            {!!job?.failed && (
              <details>
                <summary>{job.failed} fiches à réessayer</summary>
                {job.failures?.map((entry, i) => (
                  <p key={i}>
                    {entry.word || "Fiche"} : {serviceError(entry.error)}
                  </p>
                ))}
              </details>
            )}
            <div className={s.actions}>
              {busy ? (
                <button
                  className="button"
                  disabled={pauseRequested}
                  onClick={() => {
                    running.current = false;
                    setPauseRequested(true);
                    if (job?.jobId?.startsWith("job-"))
                      void post("/api/vocabulary/updates", { action: "pause", jobId: job.jobId, provider }).catch(() => {});
                  }}
                >
                  <Pause size={16} />{" "}
                  {pauseRequested
                    ? "Mise en pause…"
                    : "Pause après la demande en cours"}
                </button>
              ) : (
                <button
                  className="button primary"
                  disabled={
                    !ready ||
                    (!outdated && (!job || job.ready)) ||
                    (!!job?.prompt && !response.trim())
                  }
                  onClick={() => void run()}
                >
                  <Play size={16} />
                  {job && !job.ready
                    ? job.prompt
                      ? "Valider et continuer"
                      : "Reprendre"
                    : scoped ? "Confirmer et régénérer" : "Commencer"}
                </button>
              )}
              {scoped && !busy && (!job || job.ready) && (
                <button className="button" onClick={() => setOpen(false)}>Annuler</button>
              )}
              {!!job?.failed && !busy && (
                <button className="button" onClick={() => void run(true)}>
                  <RotateCcw size={16} /> Réessayer les échecs
                </button>
              )}
            </div>
          </div>
        </PlannerDialog>
      )}
    </div>
  );
}
