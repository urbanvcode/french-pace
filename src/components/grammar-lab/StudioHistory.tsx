// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { Search, BookOpen, ArrowLeft, ArrowRight } from "lucide-react";
import { AiIcon, PlayIcon, DeleteIcon, DurationIcon, HistoryIcon, LoadingIcon, RestartIcon, SelectedIcon } from "@/components/ui/icons";
import {
  practiceFormatLabels,
  selectedPracticeFormats,
} from "@/lib/interactive-practice";
import type {
  listStudioSets,
  listStudioAttempts,
} from "@/lib/grammar-lab/studio-exercises";
import s from "./StudioHistory.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
type Sets = Awaited<ReturnType<typeof listStudioSets>>;
type SetItem = Sets["sets"][number];
type Attempts = Awaited<ReturnType<typeof listStudioAttempts>>;
const api = "/api/grammar-lab/studio/exercises";
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Historique indisponible.");
  return data;
}
function date(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
function formats(value: string) {
  return selectedPracticeFormats(value)
    .map(
      (v) => practiceFormatLabels[v as keyof typeof practiceFormatLabels] || v,
    )
    .join(" · ");
}
export default function StudioHistory({
  lessonId,
  activeSet,
  refresh,
  onOpen,
  onDelete,
}: {
  lessonId: string;
  activeSet: SetItem | null;
  refresh: number;
  onOpen: (
    set: SetItem,
    sessionId?: string,
    replay?: boolean,
    review?: boolean,
  ) => void;
  onDelete: (value: { id: string; kind: "set" | "attempt" }) => void;
}) {
  const [sets, setSets] = useState<Sets>({ sets: [], total: 0, page: 0 }),
    [browse, setBrowse] = useState<SetItem | null>(activeSet),
    [attempts, setAttempts] = useState<Attempts>({
      attempts: [],
      total: 0,
      page: 0,
    });
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [attemptPage, setAttemptPage] = useState(0),
    [status, setStatus] = useState("all"),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(0);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let cancelled = false;
    void get<Sets>(
      `${api}?lessonId=${lessonId}&page=${page}&search=${encodeURIComponent(query)}`,
    )
      .then((data) => {
        if (cancelled) return;
        setSets(data);
        if (!browse)
          setBrowse(
            data.sets.find((v) => v.id === activeSet?.id) ||
              data.sets[0] ||
              null,
          );
      })
      .catch((cause) => {
        if (!cancelled) setError(cause.message);
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId, page, query, refresh]);
  useEffect(() => {
    if (!browse) {
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setError("");
    void get<Attempts>(
      `${api}?setId=${encodeURIComponent(browse.id)}&page=${attemptPage}&status=${status}`,
    )
      .then((data) => {
        if (!cancelled) setAttempts(data);
      })
      .catch((cause) => {
        if (cancelled) return;
        if (cause.message.includes("n’existe plus")) {
          setBrowse(activeSet);
          setAttemptPage(0);
        } else setError(cause.message);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [browse, attemptPage, status, refresh]);
  function inspect(set: SetItem) {
    setBrowse(set);
    setAttemptPage(0);
    setStatus("all");
  }
  return (
    <section className={s.library} aria-label="Historique des exercices">
      <header className={s.header}>
        <span className={s.headingIcon}>
          <HistoryIcon size={19} />
        </span>
        <div>
          <h3>Votre bibliothèque</h3>
          <p>Vos séries et vos essais, au même endroit.</p>
        </div>
        <label className={s.search}>
          <Search size={15} />
          <input
            aria-label="Chercher dans mes séries"
            placeholder="Rechercher une série…"
            value={search}
            onChange={(ev) => setSearch(ev.target.value)}
          />
        </label>
      </header>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <div className={s.browser}>
        <div className={s.catalog}>
          <div className={s.paneLabel}>
            Séries <span>{sets.total}</span>
          </div>
          <div
            className={s.seriesList}
            role="group"
            aria-label="Séries enregistrées"
          >
            {sets.sets.map((set) => (
              <SurfaceButton
                key={set.id}
                className={s.series}
                aria-pressed={browse?.id === set.id}
                onClick={() => inspect(set)}
              >
                <span className={s.seriesIcon}>
                  {set.source === "prepared" ? (
                    <BookOpen size={16} />
                  ) : (
                    <AiIcon size={16} />
                  )}
                </span>
                <span className={s.seriesText}>
                  <strong>{set.title}</strong>
                  <small>
                    {set.count} questions · {date(set.createdAt)}
                  </small>
                </span>
                <span
                  className={s.seriesState}
                  data-status={set.latestAttempt?.status || "new"}
                >
                  {set.latestAttempt ? (
                    set.latestAttempt.status === "completed" ? (
                      <SelectedIcon size={13} />
                    ) : (
                      <DurationIcon size={13} />
                    )
                  ) : (
                    <span className={s.newDot} />
                  )}
                </span>
              </SurfaceButton>
            ))}
          </div>
          {!sets.sets.length && (
            <p className={s.empty}>Aucune série trouvée.</p>
          )}
          {sets.total > 10 && (
            <nav className={s.pager} aria-label="Pages des séries">
              <ControlButton
                variant="icon"
                size="inline"
                tooltip="Séries précédentes"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                <ArrowLeft size={14} />
              </ControlButton>
              <span>
                {page + 1} / {Math.ceil(sets.total / 10)}
              </span>
              <ControlButton
                variant="icon"
                size="inline"
                tooltip="Séries suivantes"
                disabled={(page + 1) * 10 >= sets.total}
                onClick={() => setPage((p) => p + 1)}
              >
                <ArrowRight size={14} />
              </ControlButton>
            </nav>
          )}
        </div>
        <div className={s.detail} aria-label="Essais de la série sélectionnée">
          {browse && (
            <>
              <div className={s.detailHeader}>
                <div>
                  <span className={s.paneLabel}>
                    {browse.source === "prepared"
                      ? "Découverte"
                      : "Série enregistrée"}
                  </span>
                  <h4>{browse.title}</h4>
                  <p>
                    {browse.count} questions · {formats(browse.format)}
                  </p>
                  {browse.focus && <p className={s.focus}>{browse.focus}</p>}
                </div>
                {browse.source === "generated" && (
                  <ControlButton
                    variant="icon"
                    size="inline"
                    danger
                    tooltip={`Supprimer la série ${browse.title}`}
                    onClick={() => onDelete({ id: browse.id, kind: "set" })}
                  >
                    <DeleteIcon size={15} />
                  </ControlButton>
                )}
              </div>
              <div className={s.detailActions}>
                <SurfaceButton
                  className={s.practice}
                  onClick={() =>
                    onOpen(
                      browse,
                      browse.latestAttempt?.status === "active"
                        ? browse.latestAttempt.id
                        : undefined,
                      false,
                    )
                  }
                >
                  <PlayIcon size={13} />
                  {browse.latestAttempt?.status === "active"
                    ? "Reprendre"
                    : "Pratiquer"}
                </SurfaceButton>
                <SurfaceButton onClick={() => onOpen(browse, undefined, true)}>
                  <RestartIcon size={13} />
                  Nouvel essai
                </SurfaceButton>
                <span>
                  {attempts.total} {attempts.total === 1 ? "essai" : "essais"}
                </span>
              </div>
              <div
                className={s.filters}
                role="group"
                aria-label="Filtrer les essais"
              >
                {[
                  { id: "all", label: "Tout" },
                  { id: "active", label: "En cours" },
                  { id: "completed", label: "Terminés" },
                ].map((item) => (
                  <SurfaceButton
                    key={item.id}
                    aria-pressed={status === item.id}
                    onClick={() => {
                      setStatus(item.id);
                      setAttemptPage(0);
                    }}
                  >
                    {item.label}
                  </SurfaceButton>
                ))}
              </div>
              <div className={s.attemptList} aria-busy={busy}>
                {busy ? (
                  <div className={s.empty}>
                    <LoadingIcon size={16} className={s.spin} />
                    Chargement…
                  </div>
                ) : (
                  attempts.attempts.map((attempt) => (
                    <div key={attempt.id} className={s.attempt}>
                      <span className={s.attemptIcon}>
                        {attempt.status === "completed" ? (
                          <SelectedIcon size={16} />
                        ) : (
                          <DurationIcon size={16} />
                        )}
                      </span>
                      <SurfaceButton
                        className={s.openAttempt}
                        onClick={() =>
                          onOpen(
                            browse,
                            attempt.id,
                            false,
                            attempt.status === "completed",
                          )
                        }
                      >
                        <strong>{date(attempt.createdAt)}</strong>
                        <small>{formats(attempt.format)}</small>
                      </SurfaceButton>
                      <div className={s.result}>
                        {attempt.status === "completed" ? (
                          <>
                            <b>
                              {attempt.score}
                              <small>/{attempt.total}</small>
                            </b>
                            {attempt.firstScore !== attempt.score && (
                              <small>
                                Premier : {attempt.firstScore}/{attempt.total}
                              </small>
                            )}
                          </>
                        ) : (
                          <>
                            <span>
                              {attempt.answered}/{attempt.total} faites
                            </span>
                            <i>
                              <i
                                style={{
                                  width: `${(attempt.answered / attempt.total) * 100}%`,
                                }}
                              />
                            </i>
                          </>
                        )}
                      </div>
                      <SurfaceButton
                        className={s.resume}
                        onClick={() =>
                          onOpen(
                            browse,
                            attempt.id,
                            false,
                            attempt.status === "completed",
                          )
                        }
                      >
                        {attempt.status === "completed"
                          ? "Résultats"
                          : "Reprendre"}
                        <ArrowRight size={13} />
                      </SurfaceButton>
                      <ControlButton
                        variant="icon"
                        size="inline"
                        danger
                        tooltip={`Supprimer la séance du ${date(attempt.createdAt)}`}
                        onClick={() =>
                          onDelete({ id: attempt.id, kind: "attempt" })
                        }
                      >
                        <DeleteIcon size={14} />
                      </ControlButton>
                    </div>
                  ))
                )}
              </div>
              {!busy && !attempts.total && (
                <div className={s.empty}>
                  <HistoryIcon size={22} />
                  <strong>
                    {status === "all"
                      ? "Tout commence par un premier essai."
                      : "Aucun essai dans cette vue."}
                  </strong>
                  <p>Seules les séances avec des réponses apparaissent ici.</p>
                </div>
              )}
              {attempts.total > 10 && (
                <nav className={s.pager} aria-label="Pages des essais">
                  <ControlButton
                    variant="icon"
                    size="inline"
                    tooltip="Essais précédents"
                    disabled={attemptPage === 0}
                    onClick={() => setAttemptPage((p) => p - 1)}
                  >
                    <ArrowLeft size={14} />
                  </ControlButton>
                  <span>
                    {attemptPage + 1} / {Math.ceil(attempts.total / 10)}
                  </span>
                  <ControlButton
                    variant="icon"
                    size="inline"
                    tooltip="Essais suivants"
                    disabled={(attemptPage + 1) * 10 >= attempts.total}
                    onClick={() => setAttemptPage((p) => p + 1)}
                  >
                    <ArrowRight size={14} />
                  </ControlButton>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
