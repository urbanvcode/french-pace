// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { formatDuration } from "@/lib/format-duration";
import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { Skeleton } from "@/components/ui/Progress";
import RingMeter from "@/components/ui/RingMeter";
import Surface from "@/components/ui/Surface";
import type { SkillId } from "@/lib/skill-appearance";
import t from "@/components/ui/Type.module.css";
import {
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  HistoryIcon,
  PlayIcon,
  ReportIcon,
  iconSize,
} from "@/components/ui/icons";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorMessage } from "@/components/ui";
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
export default function AttemptHistory({
  reference,
  family,
  currentId,
  refreshKey,
  onCurrentDeleted,
  skill,
  compact = false,
}: {
  reference: string;
  family: "reading" | "competency";
  currentId?: string;
  refreshKey?: string;
  onCurrentDeleted: () => void;
  /** The competence of this series: a finished attempt then shows its score as a ring of its colour. */
  skill?: SkillId;
  /**
   * The bilan's side column (13.9): no helper line, each row's date as its name, and the way to its
   * bilan as a round button beside delete, so a narrow column holds a row on two lines at most.
   */
  compact?: boolean;
}) {
  const router = useRouter();
  const [attempts, setAttempts] = useState<Attempt[]>([]),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const { confirm, confirmDialog } = useConfirmDialog();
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
  const hrefOf = (id: string) =>
    `${family === "reading" ? `/study/${reference}?mode=reading` : `/exams/${reference}?view=exam`}&attempt=${id}`;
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
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={`${s.history} motion-enter`}
      data-compact={compact || undefined}
      aria-labelledby={`${reference}-attempts`}
    >
      <header className={s.head}>
        <span className={s.icon} aria-hidden="true">
          <HistoryIcon size={iconSize.lg} />
        </span>
        <div className={s.headCopy}>
          <h2 id={`${reference}-attempts`} className={t.panelTitle}>
            Mes tentatives
          </h2>
          {!compact && (
            <span className={t.meta}>
              Vos passages sur cette série, avec leurs résultats et réponses.
            </span>
          )}
        </div>
        <Badge>{attempts.length}</Badge>
      </header>
      <ErrorMessage message={error} />
      {loading ? (
        <Skeleton lines={2} label="Chargement des tentatives…" />
      ) : !attempts.length ? (
        <p className={t.meta}>
          Votre première tentative apparaîtra ici. Vous pourrez retrouver ses
          réponses et la supprimer après l’épreuve.
        </p>
      ) : (
        <ul className={s.list}>
          {attempts.map((a, i) => {
            const done = a.status === "completed";
            const share = done && skill && a.total ? (a.score ?? 0) / a.total : null;
            return (
              <li
                key={a.id}
                className={`${s.row} motion-enter`}
                data-done={done || undefined}
                data-current={a.id === currentId || undefined}
                style={{ "--motion-order": i } as CSSProperties}
              >
                {share !== null && skill ? (
                  <RingMeter share={share} tone={skill} size="sm" className={s.ring}>
                    {Math.round(share * 100)}%
                  </RingMeter>
                ) : (
                  <span className={s.statusIcon} aria-hidden="true">
                    {done ? <CorrectIcon size={iconSize.sm} /> : <PlayIcon size={iconSize.sm} />}
                  </span>
                )}
                <div className={s.copy}>
                  <span className={s.name}>
                    {compact
                      ? new Date(a.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })
                      : a.mode === "simulation"
                        ? "Simulation"
                        : "Pratique accompagnée"}
                    {a.id === currentId && <Badge>Affichée</Badge>}
                  </span>
                  <span className={`${t.meta} ${s.meta}`}>
                    {compact
                      ? a.mode === "simulation"
                        ? "Simulation"
                        : "Pratique"
                      : new Date(a.date).toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                    {a.seconds != null && (
                      <span className={s.duration}>
                        <DurationIcon size={iconSize.xs} aria-hidden="true" /> {formatDuration(a.seconds)}
                      </span>
                    )}
                  </span>
                  <span className={s.tags}>
                    <Badge tone={done ? "neutral" : "warn"}>
                      {done
                        ? `${a.marks || `${a.score ?? 0}/${a.total ?? 0}`} · terminée`
                        : "En cours"}
                    </Badge>
                    {a.estimateStatus === "provisional" && (
                      <Badge>
                        CECR {a.cefr} · NCLC {a.nclc}
                      </Badge>
                    )}
                  </span>
                </div>
                <div className={s.actions}>
                  {compact ? (
                    a.id !== currentId && (
                      <ControlButton
                        variant="icon"
                        tooltip={done ? "Voir le bilan" : "Reprendre"}
                        aria-label={`${done ? "Voir le bilan" : "Reprendre"} : tentative du ${new Date(a.date).toLocaleString("fr-FR")}`}
                        onClick={() => router.push(hrefOf(a.id))}
                      >
                        {done ? <ReportIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
                      </ControlButton>
                    )
                  ) : (
                    <ControlLink
                      href={hrefOf(a.id)}
                      icon={done ? <ReportIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
                    >
                      {done ? "Voir le bilan" : "Reprendre"}
                    </ControlLink>
                  )}
                  {done && (
                    <ControlButton
                      variant="icon"
                      size={compact ? "default" : "row"}
                      danger
                      disabled={!!busy}
                      onClick={() => void remove(a)}
                      aria-label={`Supprimer la tentative du ${new Date(a.date).toLocaleString("fr-FR")}`}
                      tooltip="Supprimer cette tentative"
                    >
                      <DeleteIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {confirmDialog}
    </Surface>
  );
}
