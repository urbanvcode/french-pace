// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ListFilter, PenLine, ChevronDown, Search, Layers3, TextCursorInput, Blocks, Link2, ArrowLeftRight, AudioLines, Languages, MessagesSquare, BriefcaseBusiness, Plane, MessageCircle, GraduationCap } from "lucide-react";
import { AddIcon, AiIcon, CorrectIcon, DeleteIcon, HistoryIcon, ListenIcon, LoadingIcon, PointerIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import PracticeRunner, {
  type PracticeRunnerAdapter,
} from "@/components/PracticeRunner";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  practiceFormatLabels,
  selectedPracticeFormats,
  togglePracticeFormat,
} from "@/lib/interactive-practice";
import StudioHistory from "./StudioHistory";
import type { StudioLesson } from "@/lib/grammar-lab/studio-fixtures";
import { STUDIO_FORMATS } from "@/lib/grammar-lab/studio-practice";
import type { listStudioSets } from "@/lib/grammar-lab/studio-exercises";
import s from "./StudioViewer.module.css";
import e from "./StudioExercises.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import TextField from "@/components/ui/TextField";
import b from "./StudioSeriesBuilder.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
type SetList = Awaited<ReturnType<typeof listStudioSets>>;
type SetItem = SetList["sets"][number];

const api = "/api/grammar-lab/studio/exercises";
const FORMAT_TILES = [
  {
    id: "mixed",
    label: "Un peu de tout",
    hint: "Varier les façons de réfléchir",
    preview: "Choisir · construire · écrire",
    icon: Layers3,
    tone: "violet",
  },
  {
    id: "choice",
    label: "Choisir",
    hint: "Reconnaître la bonne réponse",
    preview: "A   B   C",
    icon: PointerIcon,
    tone: "blue",
  },
  {
    id: "sentence_builder",
    label: "Assembler",
    hint: "Remettre les mots en place",
    preview: "mot  +  mot  +  mot",
    icon: Blocks,
    tone: "amber",
  },
  {
    id: "matching",
    label: "Associer",
    hint: "Relier les bonnes idées",
    preview: "A ↔ 1   B ↔ 2",
    icon: Link2,
    tone: "cyan",
  },
  {
    id: "listen_repeat",
    label: "Écouter et répéter",
    hint: "Passer du son à la parole",
    preview: "Écouter  ·  Dire",
    icon: ListenIcon,
    tone: "cyan",
  },
  {
    id: "listen_build",
    label: "Écouter et assembler",
    hint: "Reconstruire la phrase entendue",
    preview: "Son  →  Mots",
    icon: AudioLines,
    tone: "blue",
  },
  {
    id: "conversation_gaps",
    label: "Dialoguer",
    hint: "Faire avancer une conversation",
    preview: "A  ↔  B",
    icon: MessagesSquare,
    tone: "violet",
  },
] as const;
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Impossible de charger les séries.");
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
export default function StudioPractice({ lesson }: { lesson: StudioLesson }) {
  const { provider, ready } = useAIProvider();
  const [sets, setSets] = useState<SetList>({ sets: [], total: 0, page: 0 }),
    [selected, setSelected] = useState<SetItem | null>(null);
  const [filter, setFilter] = useState("all"),
    [target, setTarget] = useState<{
      sessionId?: string;
      replay?: boolean;
      review?: boolean;
      nonce: number;
    }>({ nonce: 0 });
  const [history, setHistory] = useState(false),
    [composer, setComposer] = useState(false),
    [format, setFormat] = useState("mixed"),
    [count, setCount] = useState(6),
    [focus, setFocus] = useState("");
  const [page, setPage] = useState(0),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [deleteTarget, setDeleteTarget] = useState<{
      id: string;
      kind: "set" | "attempt";
    } | null>(null),
    [tick, setTick] = useState(0);
  const requestId = useRef<string | null>(null),
    alive = useRef(true),
    activeSessionId = useRef<string | null>(null),
    activeSelection = useRef("");
  activeSelection.current = `${selected?.id}:${filter}:${target.nonce}`;
  const changed = useCallback(() => setTick((v) => v + 1), []);
  const selectedTypes = selectedPracticeFormats(format);
  const typeCount = format === "mixed" ? 1 : selectedTypes.length;
  function toggleType(id: string) {
    const next = togglePracticeFormat(format, id),
      n = selectedPracticeFormats(next).length;
    if (n > 10) return;
    setFormat(next);
    if (n > count) setCount([4, 6, 8, 10].find((v) => v >= n) || 10);
    requestId.current = null;
  }
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    void post<{ setId: string | null }>(api, {
      action: "initialize",
      lessonId: lesson.id,
    })
      .then(async (initialized) => {
        const data = await get<SetList>(`${api}?lessonId=${lesson.id}`);
        let saved: { setId: string; sessionId: string; filter: string } | null =
          null;
        try {
          saved = JSON.parse(
            localStorage.getItem(
              `frenchprep.studio.exercise-selection:${lesson.id}`,
            ) || "null",
          );
        } catch {}
        let savedSet: SetItem | undefined;
        if (saved?.setId)
          try {
            savedSet = await get<SetItem>(
              `${api}?setInfo=${encodeURIComponent(saved.setId)}`,
            );
          } catch {
            saved = null;
          }
        if (!cancelled) {
          setSets(data);
          if (!data.sets.length) setComposer(true);
          setSelected(
            savedSet ||
              data.sets.find((s) => s.id === initialized.setId) ||
              data.sets[0] ||
              null,
          );
          if (saved) {
            setFilter(saved.filter || "all");
            setTarget({ sessionId: saved.sessionId, nonce: 0 });
          }
          setLoading(false);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, [lesson.id]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let cancelled = false;
    void get<SetList>(
      `${api}?lessonId=${lesson.id}&page=${page}&search=${encodeURIComponent(query)}`,
    )
      .then((data) => {
        if (!cancelled) setSets(data);
      })
      .catch((cause) => {
        if (!cancelled) setError(cause.message);
      });
    return () => {
      cancelled = true;
    };
  }, [lesson.id, page, query, tick]);
  const adapter = useMemo<PracticeRunnerAdapter | null>(
    () =>
      selected
        ? {
            storageKey: `frenchprep.quiz.studio.saved:${selected.id}:${filter}:${target.sessionId || "active"}:${target.nonce}`,
            serverOwned: true,
            labSession: true,
            start: async () => {
              const data = await post<
                Awaited<ReturnType<PracticeRunnerAdapter["start"]>>
              >(api, {
                action: "start",
                setId: selected.id,
                sessionId: target.sessionId,
                replay: target.replay || false,
                review: target.review || false,
                format: filter,
              }).catch((cause) => {
                if (
                  target.sessionId &&
                  cause instanceof Error &&
                  cause.message.includes("séance n’existe plus")
                )
                  return post<
                    Awaited<ReturnType<PracticeRunnerAdapter["start"]>>
                  >(api, {
                    action: "start",
                    setId: selected.id,
                    format: filter,
                  });
                throw cause;
              });
              if (
                activeSelection.current !==
                `${selected.id}:${filter}:${target.nonce}`
              )
                return data;
              activeSessionId.current = data.id;
              try {
                localStorage.setItem(
                  `frenchprep.studio.exercise-selection:${lesson.id}`,
                  JSON.stringify({
                    setId: selected.id,
                    sessionId: data.id,
                    filter,
                  }),
                );
              } catch {}
              changed();
              return data;
            },
            answer: async (input) => {
              const result = await post<
                Awaited<ReturnType<PracticeRunnerAdapter["answer"]>>
              >(api, { action: "answer", ...input });
              changed();
              return result;
            },
            saveProgress: (sessionId, cursor) =>
              post(api, { action: "progress", sessionId, cursor }),
          }
        : null,
    [selected, filter, target, changed],
  );
  function choose(
    set: SetItem,
    sessionId?: string,
    replay = false,
    review = false,
  ) {
    setSelected(set);
    setFilter("all");
    setTarget((v) => ({ sessionId, replay, review, nonce: v.nonce + 1 }));

    setHistory(false);
    setError("");
  }
  async function generate() {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const data = await post<{ setId: string }>(`${api}/generate`, {
        lessonId: lesson.id,
        provider,
        format,
        count,
        focus,
        requestId: requestId.current,
      });
      if (!alive.current) return;
      const list = await get<SetList>(`${api}?lessonId=${lesson.id}`);
      setSets(list);
      const next = list.sets.find((s) => s.id === data.setId);
      if (next) choose(next);
      setPage(0);
      setSearch("");
      setQuery("");
      setComposer(false);
      requestId.current = null;
      changed();
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "La génération a échoué. Votre série précédente reste disponible.",
        );
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function remove() {
    if (!deleteTarget) return;
    setError("");
    try {
      await post(api, { action: "delete", ...deleteTarget });
      if (deleteTarget.kind === "set" && selected?.id === deleteTarget.id) {
        setSelected(null);
        const list = await get<SetList>(`${api}?lessonId=${lesson.id}`);
        setSets(list);
        if (list.sets[0]) choose(list.sets[0]);
      } else if (
        deleteTarget.kind === "attempt" &&
        (target.sessionId === deleteTarget.id ||
          activeSessionId.current === deleteTarget.id)
      )
        setTarget((v) => ({ nonce: v.nonce + 1 }));
      setDeleteTarget(null);
      changed();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Suppression impossible.",
      );
    }
  }
  return (
    <section className={s.practiceMode} aria-label="Exercices de grammaire">
      <header className={s.practiceHeader}>
        <span className={s.sectionLabel}>
          <PenLine size={16} />
          Exercices
        </span>
        <h2>{lesson.title}</h2>
        <p>
          Une série à votre rythme. Reprenez vos essais ou créez de nouveaux
          exercices ciblés.
        </p>
      </header>
      {/* The open series and what you can do with it (12 Nov): the shared pill buttons. */}
      <div className={`${b.bar} material-panel`}>
        <div className={b.summary}>
          <small>Série en cours</small>
          <h3>{selected?.title || "Vos exercices"}</h3>
          {selected && (
            <span>
              {selected.count} questions · {date(selected.createdAt)}
            </span>
          )}
        </div>
        <div className={b.barActions} role="group" aria-label="Gérer les séries et les essais">
          <ControlButton
            variant={composer ? "secondary" : "primary"}
            size="row"
            icon={<AddIcon size={iconSize.md} aria-hidden="true" />}
            aria-expanded={composer}
            onClick={() => {
              setComposer((v) => !v);
              setHistory(false);
            }}
          >
            Nouvelle série
          </ControlButton>
          <ControlButton
            size="row"
            icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />}
            aria-expanded={history}
            onClick={() => {
              setHistory((v) => !v);
              setComposer(false);
              changed();
            }}
          >
            Mes séries · {sets.total}
          </ControlButton>
          <ControlButton
            size="row"
            icon={<RestartIcon size={iconSize.md} aria-hidden="true" />}
            disabled={!selected || loading}
            onClick={() => selected && choose(selected, undefined, true)}
          >
            Nouvel essai
          </ControlButton>
        </div>
      </div>
      {error && (
        <div className={e.error} role="alert">
          {error}
          <ReportFailureButton where="Grammar studio: practice" error={error} />
          <p>
            La série ouverte et vos réponses enregistrées restent disponibles.
          </p>
        </div>
      )}
      {composer && (
        <form
          className={`${b.builder} material-panel`}
          onSubmit={(ev) => {
            ev.preventDefault();
            void generate();
          }}
          aria-label="Créer une série d’exercices"
        >
          <header className={b.head}>
            <span className={b.headMark} aria-hidden="true">
              <AiIcon size={iconSize.md} />
            </span>
            <div>
              <h3>Une série à votre façon</h3>
              <p>
                Choisissez les types d’exercices, leur nombre et, si vous voulez, une situation. Nous
                préparons une série rien que pour cette leçon.
              </p>
            </div>
          </header>

          <section className={b.step} aria-labelledby="series-types">
            <div className={b.stepHead}>
              <span className={b.stepNumber}>1</span>
              <h4 id="series-types">Les types d’exercices</h4>
              <small>
                Plusieurs au choix ·{" "}
                {format === "mixed"
                  ? "un peu de tout"
                  : `${typeCount} choisi${typeCount > 1 ? "s" : ""}`}
              </small>
            </div>
            <div className={b.tiles} role="group" aria-label="Choisir les types d’exercices">
              {FORMAT_TILES.map((tile) => {
                const Icon = tile.icon;
                const on = selectedTypes.includes(tile.id);
                return (
                  <SurfaceButton
                    key={tile.id}
                    type="button"
                    disabled={busy}
                    aria-pressed={on}
                    onClick={() => toggleType(tile.id)}
                    className={b.tile}
                    data-tone={tile.tone}
                  >
                    <span className={b.tileMark} aria-hidden="true">
                      <Icon size={iconSize.md} />
                    </span>
                    <span className={b.tileCopy}>
                      <strong>{tile.label}</strong>
                      <small>{tile.hint}</small>
                    </span>
                    <span className={b.tilePreview} aria-hidden="true">
                      {tile.preview}
                    </span>
                    <span className={b.tileCheck} aria-hidden="true">
                      {on && <CorrectIcon size={iconSize.xs} />}
                    </span>
                  </SurfaceButton>
                );
              })}
            </div>
          </section>

          <section className={b.step} aria-labelledby="series-count">
            <div className={b.stepHead}>
              <span className={b.stepNumber}>2</span>
              <h4 id="series-count">Le nombre de questions</h4>
              <small>{count} questions</small>
            </div>
            <div className={b.paces} role="group" aria-label="Nombre de questions">
              {[
                { n: 4, label: "L’essentiel" },
                { n: 6, label: "Le bon équilibre" },
                { n: 8, label: "Aller plus loin" },
                { n: 10, label: "Se dépasser" },
              ].map((pace, i) => (
                <SurfaceButton
                  type="button"
                  key={pace.n}
                  className={b.pace}
                  disabled={busy || pace.n < typeCount}
                  aria-pressed={count === pace.n}
                  onClick={() => {
                    setCount(pace.n);
                    requestId.current = null;
                  }}
                >
                  <span className={b.paceBars} aria-hidden="true">
                    {[0, 1, 2, 3].map((bar) => (
                      <i key={bar} data-filled={bar <= i} />
                    ))}
                  </span>
                  <strong>{pace.n}</strong>
                  <small>{pace.label}</small>
                </SurfaceButton>
              ))}
            </div>
          </section>

          <section className={b.step} aria-labelledby="series-context">
            <div className={b.stepHead}>
              <span className={b.stepNumber}>3</span>
              <h4 id="series-context">Une situation</h4>
              <small>Facultatif</small>
            </div>
            <div className={b.contexts} role="group" aria-label="Idées de situation">
              {[
                { label: "Au quotidien", icon: MessageCircle },
                { label: "Au travail", icon: BriefcaseBusiness },
                { label: "En voyage", icon: Plane },
                { label: "Préparer un examen", icon: GraduationCap },
              ].map((preset) => {
                const Icon = preset.icon;
                return (
                  <Chip
                    key={preset.label}
                    selected={focus === preset.label}
                    disabled={busy}
                    icon={<Icon size={iconSize.sm} aria-hidden="true" />}
                    onClick={() => {
                      setFocus(focus === preset.label ? "" : preset.label);
                      requestId.current = null;
                    }}
                  >
                    {preset.label}
                  </Chip>
                );
              })}
            </div>
            <TextField
              label="Ou dites-le avec vos mots"
              value={focus}
              maxLength={600}
              disabled={busy}
              onChange={(ev) => {
                setFocus(ev.target.value);
                requestId.current = null;
              }}
              placeholder="Par exemple : raconter un souvenir de voyage"
            />
          </section>

          <footer className={b.foot}>
            <span className={b.recap} aria-live="polite">
              {busy ? (
                <>
                  <LoadingIcon size={iconSize.sm} className="motion-turn" aria-hidden="true" />
                  Préparation et vérification… vous pouvez continuer le quiz.
                </>
              ) : (
                <>
                  {count} questions ·{" "}
                  {format === "mixed"
                    ? "Un peu de tout"
                    : selectedTypes
                        .map((id) => FORMAT_TILES.find((t) => t.id === id)?.label)
                        .join(" + ")}
                  {focus ? ` · ${focus}` : ""}
                </>
              )}
            </span>
            <ControlButton
              type="submit"
              variant="primary"
              size="row"
              icon={<AiIcon size={iconSize.md} aria-hidden="true" />}
              disabled={busy || !ready}
            >
              {busy ? "En cours…" : "Générer la série"}
            </ControlButton>
          </footer>
        </form>
      )}
      {deleteTarget && (
        <div className={`${e.confirm} material-panel`} role="alert">
          <div>
            <b>
              {deleteTarget.kind === "set"
                ? "Supprimer cette série et ses séances ?"
                : "Supprimer cette séance ?"}
            </b>
            <p>La leçon et les autres séries seront conservées.</p>
          </div>
          <SurfaceButton onClick={() => setDeleteTarget(null)}>Annuler</SurfaceButton>
          <SurfaceButton className={e.danger} onClick={() => void remove()}>
            Supprimer
          </SurfaceButton>
        </div>
      )}
      {history && (
        <StudioHistory
          lessonId={lesson.id}
          activeSet={selected}
          refresh={tick}
          onOpen={choose}
          onDelete={setDeleteTarget}
        />
      )}
      {loading && (
        <p className={e.loading}>
          <LoadingIcon size={16} className={e.spin} />
          Chargement de vos exercices…
        </p>
      )}
      {selected && adapter && (
        <>
          <div className={s.sharedQuiz}>
            <PracticeRunner
              key={adapter.storageKey}
              kind="grammar"
              reference={`studio-${lesson.id}`}
              adapter={adapter}
              autoStart
            />
          </div>
        </>
      )}
    </section>
  );
}
