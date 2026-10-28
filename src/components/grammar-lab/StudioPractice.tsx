"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ListFilter,
  PenLine,
  Sparkles,
  History,
  Plus,
  RotateCcw,
  Trash2,
  ChevronDown,
  Search,
  LoaderCircle,
  Clock3,
  Check,
  Layers3,
  MousePointer2,
  TextCursorInput,
  Blocks,
  Link2,
  ArrowLeftRight,
  AudioLines,
  Volume2,
  Languages,
  MessagesSquare,
  WandSparkles,
  BriefcaseBusiness,
  Plane,
  MessageCircle,
  GraduationCap,
} from "lucide-react";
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
    icon: MousePointer2,
    tone: "blue",
  },
  {
    id: "typed_gap",
    label: "Compléter",
    hint: "Retrouver la forme manquante",
    preview: "Je  ___  demain.",
    icon: TextCursorInput,
    tone: "violet",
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
    id: "transform",
    label: "Transformer",
    hint: "Dire autrement, garder le sens",
    preview: "Avant  →  Après",
    icon: ArrowLeftRight,
    tone: "blue",
  },
  {
    id: "repair",
    label: "Corriger",
    hint: "Repérer et réparer une erreur",
    preview: "Relire  →  Ajuster",
    icon: PenLine,
    tone: "amber",
  },
  {
    id: "listen_repeat",
    label: "Écouter et répéter",
    hint: "Passer du son à la parole",
    preview: "Écouter  ·  Dire",
    icon: Volume2,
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
    id: "listening_gaps",
    label: "Compléter à l’écoute",
    hint: "Retrouver les mots entendus",
    preview: "Écouter  →  ___",
    icon: AudioLines,
    tone: "violet",
  },
  {
    id: "translation",
    label: "Traduire",
    hint: "Exprimer le sens en français",
    preview: "EN  →  FR",
    icon: Languages,
    tone: "amber",
  },
  {
    id: "dialogue",
    label: "Répondre",
    hint: "Trouver une réponse naturelle",
    preview: "Question  →  Réponse",
    icon: MessageCircle,
    tone: "cyan",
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
    [moreFormats, setMoreFormats] = useState(false),
    [contextOpen, setContextOpen] = useState(false),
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
      <div className={e.workspace}>
        <div className={e.seriesSummary}>
          <small>Série en cours</small>
          <h3>{selected?.title || "Vos exercices"}</h3>
          {selected && (
            <span>
              {selected.count} questions · {date(selected.createdAt)}
            </span>
          )}
        </div>
        <div
          className={e.actions}
          role="group"
          aria-label="Gérer les séries et les essais"
        >
          <button
            className={e.primary}
            onClick={() => {
              setComposer((v) => !v);
              setHistory(false);
            }}
            aria-expanded={composer}
          >
            <Plus size={17} />
            Nouvelle série
          </button>
          <button
            onClick={() => {
              setHistory((v) => !v);
              setComposer(false);
              changed();
            }}
            aria-expanded={history}
          >
            <History size={17} />
            Mes séries <span>{sets.total}</span>
          </button>
          <button
            disabled={!selected || loading}
            onClick={() => selected && choose(selected, undefined, true)}
            title="Recommencer les questions de cette série"
          >
            <RotateCcw size={16} />
            Nouvel essai
          </button>
        </div>
      </div>
      {error && (
        <div className={e.error} role="alert">
          {error}
          <p>
            La série ouverte et vos réponses enregistrées restent disponibles.
          </p>
        </div>
      )}
      {composer && (
        <form
          className={e.composer}
          onSubmit={(ev) => {
            ev.preventDefault();
            void generate();
          }}
          aria-label="Créer une série d’exercices"
        >
          <div className={e.sectionHeading}>
            <span className={e.icon}>
              <Sparkles size={19} />
            </span>
            <div>
              <h3>À votre façon.</h3>
              <p>
                Choisissez un rythme, une façon de jouer avec la langue. Nous
                préparons une série rien que pour cette leçon.
              </p>
            </div>
          </div>
          <p className={e.selectionHint}>
            Composez votre mélange{" "}
            <span>
              Plusieurs types au choix ·{" "}
              {format === "mixed"
                ? "sélection variée"
                : `${typeCount} sélectionné${typeCount > 1 ? "s" : ""}`}
            </span>
          </p>
          <div
            className={e.formatChoices}
            role="group"
            aria-label="Choisir un format"
          >
            {FORMAT_TILES.filter((_, i) => i < 7 || moreFormats).map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={selectedTypes.includes(tile.id)}
                  onClick={() => {
                    toggleType(tile.id);
                  }}
                  className={`${e.formatTile} ${tile.id === "mixed" ? e.mixedTile : ""}`}
                  data-tone={tile.tone}
                >
                  <span className={e.tileIcon}>
                    <Icon size={20} />
                  </span>
                  <span className={e.tileCopy}>
                    <strong>{tile.label}</strong>
                    <small>{tile.hint}</small>
                  </span>
                  <span className={e.tilePreview} aria-hidden="true">
                    {tile.preview}
                  </span>
                  <span className={e.tileCheck} aria-hidden="true">
                    {selectedTypes.includes(tile.id) && <Check size={12} />}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className={e.moreFormats}
            aria-expanded={moreFormats}
            onClick={() => setMoreFormats((v) => !v)}
          >
            <Plus size={14} />
            {moreFormats
              ? "Revenir aux essentiels"
              : "Explorer les formats audio et conversation"}
          </button>
          <div className={e.rhythmSection}>
            <div className={e.builderLabel}>
              <Clock3 size={15} />
              <span>Votre rythme</span>
              <small>{count} questions</small>
            </div>
            <div
              className={e.rhythms}
              role="group"
              aria-label="Nombre de questions"
            >
              {[
                { n: 4, label: "L’essentiel" },
                { n: 6, label: "Le bon équilibre" },
                { n: 8, label: "Aller plus loin" },
                { n: 10, label: "Se dépasser" },
              ].map((pace, i) => (
                <button
                  type="button"
                  key={pace.n}
                  disabled={busy || pace.n < typeCount}
                  aria-pressed={count === pace.n}
                  onClick={() => {
                    setCount(pace.n);
                    requestId.current = null;
                  }}
                >
                  <span className={e.paceGraphic} aria-hidden="true">
                    {[0, 1, 2, 3].map((bar) => (
                      <i key={bar} data-filled={bar <= i} />
                    ))}
                  </span>
                  <strong>{pace.n}</strong>
                  <small>{pace.label}</small>
                </button>
              ))}
            </div>
          </div>
          <div className={e.contextSection}>
            <button
              type="button"
              className={e.contextToggle}
              aria-expanded={contextOpen}
              onClick={() => setContextOpen((v) => !v)}
            >
              <WandSparkles size={17} />
              <span>
                Le rendre plus personnel
                <small>Une situation, un objectif, une envie.</small>
              </span>
              <Plus size={16} />
            </button>
            {contextOpen && (
              <div className={e.contextContent}>
                <div
                  className={e.contextPresets}
                  role="group"
                  aria-label="Idées de contexte"
                >
                  {[
                    { label: "Au quotidien", icon: MessageCircle },
                    { label: "Au travail", icon: BriefcaseBusiness },
                    { label: "En voyage", icon: Plane },
                    { label: "Préparer un examen", icon: GraduationCap },
                  ].map((preset) => {
                    const Icon = preset.icon;
                    return (
                      <button
                        type="button"
                        key={preset.label}
                        aria-pressed={focus === preset.label}
                        onClick={() => {
                          setFocus(preset.label);
                          requestId.current = null;
                        }}
                        disabled={busy}
                      >
                        <Icon size={14} />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <label className={e.personalContext}>
                  <span className={s.srOnly}>Préciser mon besoin</span>
                  <input
                    aria-label="Préciser mon besoin"
                    value={focus}
                    maxLength={600}
                    disabled={busy}
                    onChange={(ev) => {
                      setFocus(ev.target.value);
                      requestId.current = null;
                    }}
                    placeholder="Ou racontez-nous ce que vous aimeriez pratiquer…"
                  />
                </label>
              </div>
            )}
          </div>
          <div className={e.formFooter}>
            <span>
              {busy ? (
                <>
                  <LoaderCircle size={15} className={e.spin} />
                  Préparation et vérification… vous pouvez continuer le quiz.
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  {count} questions ·{" "}
                  {format === "mixed"
                    ? "Un peu de tout"
                    : selectedTypes
                        .map(
                          (id) => FORMAT_TILES.find((t) => t.id === id)?.label,
                        )
                        .join(" + ")}
                </>
              )}
            </span>
            <button
              type="submit"
              className={e.primary}
              disabled={busy || !ready}
            >
              <Sparkles size={16} />
              {busy ? "En cours…" : "Générer la série"}
            </button>
          </div>
        </form>
      )}
      {deleteTarget && (
        <div className={e.confirm} role="alert">
          <div>
            <b>
              {deleteTarget.kind === "set"
                ? "Supprimer cette série et ses séances ?"
                : "Supprimer cette séance ?"}
            </b>
            <p>La leçon et les autres séries seront conservées.</p>
          </div>
          <button onClick={() => setDeleteTarget(null)}>Annuler</button>
          <button className={e.danger} onClick={() => void remove()}>
            Supprimer
          </button>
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
          <LoaderCircle size={16} className={e.spin} />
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
              writingAssistance={{
                key: `studio-${lesson.id}-quiz-${filter}`,
                focusOnly: true,
                context: {
                  title: lesson.title,
                  instructions: lesson.objective,
                  focusItems: lesson.concepts.map((c) => c.label),
                },
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}
