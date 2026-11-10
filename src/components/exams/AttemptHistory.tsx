"use client";
import { formatDuration } from "@/lib/format-duration";
import { useEffect, useState, type CSSProperties } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorMessage } from "@/components/ui";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { Skeleton } from "@/components/ui/Progress";
import RingMeter from "@/components/ui/RingMeter";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  ContinueIcon,
  DeleteIcon,
  DurationIcon,
  HistoryIcon,
  OpenIcon,
  PauseIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./AttemptHistory.module.css";
type Attempt = {
  id: string;
  date: string;
  status: string;
  mode: string;
  seconds: number | null;
  score: number;
  total: number;
  marks: string;
  cefr?: string;
  nclc?: string;
  estimateStatus?: string;
};

/** A finished attempt's share of right answers, when its marks are a plain score. */
function shareOf(attempt: Attempt) {
  const raw = /^(\d+)\/(\d+)$/.exec(attempt.marks || `${attempt.score ?? 0}/${attempt.total ?? 0}`);
  if (!raw || !Number(raw[2])) return null;
  return Number(raw[1]) / Number(raw[2]);
}

/**
 * « Mes tentatives » (quiz results catch-up, 10 Nov): the learner's passes at one series, newest
 * first, in one glass panel. A finished pass shows its score as a small ring in the competence's
 * colour, the one on screen is tinted and named, one that is still open says so; each opens its
 * bilan or resumes, and a finished one can be deleted after a confirmation.
 */
export default function AttemptHistory({
  reference,
  family,
  currentId,
  refreshKey,
  onCurrentDeleted,
}: {
  reference: string;
  family: "reading" | "competency";
  currentId?: string;
  refreshKey?: string;
  onCurrentDeleted: () => void;
}) {
  const [attempts, setAttempts] = useState<Attempt[]>([]),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const { confirm, confirmDialog } = useConfirmDialog();
  // A reading series is the reading competence; an exam set's competence isn't known here.
  const tone = family === "reading" ? "reading" : "flag-1";
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/exams/attempts?${new URLSearchParams({ reference, family })}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (active) setAttempts(data.attempts);
      })
      .catch((e) => {
        if (active) setError(String(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reference, family, refreshKey]);
  async function remove(a: Attempt) {
    if (
      !(await confirm({
        title: "Supprimer cette tentative ?",
        message:
          "Son résultat et ses réponses seront supprimés. La série de questions reste disponible pour une nouvelle tentative.",
        confirmLabel: "Supprimer la tentative",
        destructive: true,
      }))
    )
      return;
    setBusy(a.id);
    setError("");
    try {
      const r = await fetch("/api/exams/attempts", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference, family, attemptId: a.id }),
        }),
        out = await r.json();
      if (!r.ok) throw new Error(out.error);
      setAttempts((list) => list.filter((item) => item.id !== a.id));
      if (a.id === currentId) onCurrentDeleted();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <Surface as="section" material="panel" padding="roomy" className={s.history} aria-labelledby="attempt-history-title" data-attempt-history data-tone={tone}>
      <header className={s.head}>
        <RowMark icon={HistoryIcon} tone={tone} size="lg" />
        <div className={s.headText}>
          <h2 id="attempt-history-title" className={t.panelTitle}>
            Mes tentatives
          </h2>
          <p className={t.meta}>Vos passages sur cette série, avec leurs résultats et réponses.</p>
        </div>
        {!loading && attempts.length > 0 && (
          <Badge aria-label={`${attempts.length} tentative${attempts.length > 1 ? "s" : ""}`}>{attempts.length}</Badge>
        )}
      </header>
      <ErrorMessage message={error} />
      {loading ? (
        <Skeleton lines={2} label="Chargement des tentatives" />
      ) : !attempts.length ? (
        <p className={`${t.meta} ${s.empty}`} data-attempts-empty>
          <HistoryIcon size={iconSize.lg} aria-hidden="true" className={s.emptyIcon} />
          <span>
            Votre première tentative apparaîtra ici. Vous pourrez retrouver ses réponses et la supprimer après
            l’épreuve.
          </span>
        </p>
      ) : (
        <ol className={s.list}>
          {attempts.map((a, order) => {
            const done = a.status === "completed";
            const current = a.id === currentId;
            const share = done ? shareOf(a) : null;
            const when = new Date(a.date).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
            const href = `${family === "reading" ? `/study/${reference}?mode=reading` : `/exams/${reference}?view=exam`}&attempt=${a.id}`;
            return (
              <li
                key={a.id}
                className={`${s.row} motion-enter`}
                style={{ "--motion-order": order } as CSSProperties}
                data-attempt={a.id}
                data-current={current || undefined}
                data-state={done ? "done" : "open"}
              >
                <span className={s.mark}>
                  {share !== null ? (
                    <RingMeter share={share} tone={tone} size="sm">
                      {Math.round(share * 100)}
                    </RingMeter>
                  ) : (
                    <span className={s.openMark} aria-hidden="true">
                      {done ? <OpenIcon size={iconSize.md} /> : <PauseIcon size={iconSize.md} />}
                    </span>
                  )}
                </span>
                <div className={s.copy}>
                  <span className={s.title}>
                    {a.mode === "simulation" ? "Simulation chronométrée" : "Pratique accompagnée"}
                    {current && <Badge className={s.shown}>Affichée</Badge>}
                  </span>
                  <span className={`${t.meta} ${s.meta}`}>
                    {when}
                    {a.seconds != null && (
                      <span className={s.time}>
                        <DurationIcon size={iconSize.xs} aria-hidden="true" />
                        {formatDuration(a.seconds)}
                      </span>
                    )}
                  </span>
                  <span className={s.tags}>
                    {done ? (
                      <span className={s.marks}>
                        {a.marks || `${a.score ?? 0}/${a.total ?? 0}`}
                        {share !== null && <span className="sr-only"> ({Math.round(share * 100)} %)</span>}
                      </span>
                    ) : (
                      <Badge tone="warn">En cours</Badge>
                    )}
                    {a.estimateStatus === "provisional" && (
                      <Badge>
                        CECR {a.cefr} · NCLC {a.nclc}
                      </Badge>
                    )}
                  </span>
                </div>
                <div className={s.actions}>
                  <ControlLink
                    href={href}
                    size="row"
                    variant={current ? "quiet" : "secondary"}
                    icon={done ? <OpenIcon size={iconSize.md} aria-hidden="true" /> : <ContinueIcon size={iconSize.md} aria-hidden="true" />}
                    aria-label={`${done ? "Voir le bilan" : "Reprendre"} : tentative du ${when}`}
                  >
                    {done ? "Voir le bilan" : "Reprendre"}
                  </ControlLink>
                  {done && (
                    <ControlButton
                      variant="icon"
                      size="row"
                      danger
                      tooltip="Supprimer cette tentative"
                      aria-label={`Supprimer la tentative du ${when}`}
                      disabled={!!busy}
                      onClick={() => void remove(a)}
                    >
                      <DeleteIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {confirmDialog}
    </Surface>
  );
}
