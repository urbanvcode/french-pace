"use client";
import { formatDuration } from "@/lib/format-duration";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  History,
  Trash2,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  PlayCircle,
} from "lucide-react";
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
    <section className={s.history}>
      <header>
        <span className={s.icon}>
          <History size={22} />
        </span>
        <div>
          <span className="eyebrow">CETTE ÉPREUVE</span>
          <h2>Mes tentatives</h2>
          <p>Vos passages sur cette série, avec leurs résultats et réponses.</p>
        </div>
        <span className={s.count}>{attempts.length}</span>
      </header>
      <ErrorMessage message={error} />
      {loading ? (
        <p className="muted">Chargement des tentatives…</p>
      ) : !attempts.length ? (
        <p className={s.empty}>
          Votre première tentative apparaîtra ici. Vous pourrez retrouver ses
          réponses et la supprimer après l’épreuve.
        </p>
      ) : (
        <div className={s.list}>
          {attempts.map((a) => (
            <article key={a.id} className={a.id === currentId ? s.current : ""}>
              <span className={s.statusIcon}>
                {a.status === "completed" ? (
                  <CheckCircle2 size={20} />
                ) : (
                  <PlayCircle size={20} />
                )}
              </span>
              <div className={s.copy}>
                <b>
                  {a.mode === "simulation"
                    ? "Simulation"
                    : "Pratique accompagnée"}
                  {a.id === currentId && (
                    <span className={s.active}>Affichée</span>
                  )}
                </b>
                <small>
                  {new Date(a.date).toLocaleString("fr-FR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {a.seconds != null && (
                    <>
                      {" "}
                      · <Clock size={12} /> {formatDuration(a.seconds)}
                    </>
                  )}
                </small>
                <div className={s.tags}>
                  <span>
                    {a.status === "completed"
                      ? `${a.marks || `${a.score ?? 0}/${a.total ?? 0}`} · terminée`
                      : "En cours"}
                  </span>
                  {a.estimateStatus === "provisional" && (
                    <span>
                      CECR {a.cefr} · NCLC {a.nclc}
                    </span>
                  )}
                </div>
              </div>
              <div className={s.actions}>
                <Link
                  className="button small"
                  href={`${family === "reading" ? `/study/${reference}?mode=reading` : `/exams/${reference}?view=exam`}&attempt=${a.id}`}
                >
                  <ArrowUpRight size={15} />
                  {a.status === "completed" ? "Voir le bilan" : "Reprendre"}
                </Link>
                {a.status === "completed" && (
                  <button
                    className={s.delete}
                    disabled={!!busy}
                    onClick={() => void remove(a)}
                    aria-label={`Supprimer la tentative du ${new Date(a.date).toLocaleString("fr-FR")}`}
                    title="Supprimer cette tentative"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {confirmDialog}
    </section>
  );
}
