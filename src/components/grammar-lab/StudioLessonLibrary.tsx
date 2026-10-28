"use client";
import Link from "next/link";
import TooltipButton from "@/components/ui/TooltipButton";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  CheckCheck,
  X,
  ArrowUpRight,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  RotateCcw,
  MoreHorizontal,
  Trash2,
  BookOpen,
  Search,
  ArrowRight,
  ArrowLeft,
  Clock3,
  GitBranch,
  Layers3,
  MessageCircle,
  Compass,
} from "lucide-react";
import {
  GRAMMAR_TOPICS,
  GRAMMAR_CATEGORIES,
  normalizeTopicText,
} from "@/lib/grammar-topics";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import type { StudioLesson } from "@/lib/grammar-lab/studio-fixtures";
import s from "./StudioLessonLibrary.module.css";
type Saved = {
  id: string;
  title: string;
  level: string;
  createdAt: string;
  format: "studio" | "original";
  tags: string[];
  category?: keyof typeof categoryIcons;
};
const categoryIcons = {
  temps: Clock3,
  modes: Compass,
  verbes: GitBranch,
  pronoms: MessageCircle,
  accords: Layers3,
  phrases: BookOpen,
};
type Available = Pick<Saved, "id" | "title" | "level" | "format"> & {
  topic: string;
  topicIds: string[];
};
function savedHref(lesson: Pick<Saved, "format" | "id">) {
  return lesson.format === "original"
    ? "/grammar/" + encodeURIComponent(lesson.id)
    : "/grammar?lesson=" + encodeURIComponent(lesson.id);
}
const searchTerms = (value: string) =>
  normalizeTopicText(value)
    .replace(/[’']/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(
      (t) =>
        t &&
        ![
          "le",
          "la",
          "les",
          "l",
          "de",
          "du",
          "des",
          "d",
          "un",
          "une",
          "et",
        ].includes(t),
    );
const api = "/api/grammar-lab/studio/lessons";
export default function StudioLessonLibrary({
  onOpen,
}: {
  onOpen: (lesson: StudioLesson) => void;
}) {
  const params = useSearchParams();
  const { provider, ready } = useAIProvider(),
    [composer, setComposer] = useState(false),
    [availability, setAvailability] = useState<Available[]>([]),
    [customVersion, setCustomVersion] = useState(false),
    [sort, setSort] = useState<"title" | "category" | "level" | "createdAt">(
      "createdAt",
    ),
    [direction, setDirection] = useState<"asc" | "desc">("desc"),
    topicInput = useRef<HTMLInputElement>(null),
    [topic, setTopic] = useState(""),
    [topicId, setTopicId] = useState<string | undefined>(),
    [level, setLevel] = useState("B1"),
    [category, setCategory] = useState("all"),
    [context, setContext] = useState(""),
    [busy, setBusy] = useState(false),
    [queueGenerating, setQueueGenerating] = useState(false),
    [busyRow, setBusyRow] = useState<string | null>(null),
    [confirmDelete, setConfirmDelete] = useState<string | null>(null),
    [expandedRow, setExpandedRow] = useState<string | null>(null),
    [deleting, setDeleting] = useState(false),
    [refresh, setRefresh] = useState(0),
    regenerationIds = useRef(new Map<string, string>()),
    [error, setError] = useState(""),
    [saved, setSaved] = useState<Saved[]>([]),
    [page, setPage] = useState(0),
    [search, setSearch] = useState(""),
    [loading, setLoading] = useState(true),
    [total, setTotal] = useState(0),
    [visible, setVisible] = useState(6),
    requestId = useRef<string | null>(null),
    alive = useRef(true);
  useEffect(() => {
    if (params.get("create") === "1") {
      setComposer(true);
      setTopic(params.get("topic") || "");
      const requestedTopic = GRAMMAR_TOPICS.find(
        (item) => item.id === params.get("topicId"),
      );
      setTopicId(requestedTopic?.id);
      const requestedLevel = params.get("level");
      if (
        requestedLevel &&
        ["A1", "A2", "B1", "B2", "C1", "C2"].includes(requestedLevel)
      )
        setLevel(requestedLevel);
    }
  }, [params]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const listLocked = busy || queueGenerating;
  useEffect(() => {
    let completed: Set<string> | null = null;
    const update = (event: Event) => {
      const jobs =
        (event as CustomEvent<{ id: string; label?: string; status: string }[]>)
          .detail || [];
      const nextCompleted = new Set(
        jobs
          .filter(
            (job) =>
              /studio/i.test(job.label || "") && job.status === "completed",
          )
          .map((job) => job.id),
      );
      if (completed && [...nextCompleted].some((id) => !completed!.has(id)))
        setRefresh((value) => value + 1);
      completed = nextCompleted;
      setQueueGenerating(
        jobs.some(
          (job) =>
            /studio/i.test(job.label || "") &&
            ["queued", "processing", "pausing", "paused"].includes(job.status),
        ),
      );
    };
    window.addEventListener("frenchprep:ai-queue-status", update);
    return () =>
      window.removeEventListener("frenchprep:ai-queue-status", update);
  }, []);
  useEffect(() => {
    let cancelled = false;
    if (listLocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetch(
      `${api}?page=${page}&search=${encodeURIComponent(search)}&sort=${sort}&direction=${direction}`,
      {
        cache: "no-store",
      },
    )
      .then(async (r) => {
        if (!r.ok) throw new Error("Chargement impossible");
        return r.json();
      })
      .then((data) => {
        if (!cancelled) {
          setSaved(data.lessons || []);
          setTotal(data.total || 0);
        }
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Vos leçons n’ont pas pu être chargées. Réessayez en actualisant la page.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, listLocked, search, refresh, sort, direction]);
  useEffect(() => {
    let active = true;
    void fetch(api + "?availability=1", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Disponibilité indisponible");
        return response.json();
      })
      .then((data) => {
        if (active)
          setAvailability(
            (data.lessons || []).filter((lesson: Available) =>
              Array.isArray(lesson.topicIds),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refresh]);
  const matchingLessons = topic.trim()
    ? availability.filter((lesson) => {
        const haystack = searchTerms(lesson.title + " " + lesson.topic).join(
          " ",
        );
        const terms = searchTerms(topic);
        return (
          terms.length > 0 && terms.every((term) => haystack.includes(term))
        );
      })
    : [];
  const availableFor = (id: string) =>
    availability.find((lesson) => lesson.topicIds.includes(id));
  const existingLesson = topicId
    ? availableFor(topicId) || matchingLessons[0]
    : matchingLessons.find(
        (lesson) =>
          normalizeTopicText(lesson.title) === normalizeTopicText(topic) ||
          normalizeTopicText(lesson.topic) === normalizeTopicText(topic),
      ) || matchingLessons[0];
  const topics = GRAMMAR_TOPICS.filter(
    (t) =>
      (category === "all" || t.category === category) &&
      (!topic ||
        topicId ||
        `${t.title} ${t.description}`
          .toLowerCase()
          .includes(topic.toLowerCase())),
  );
  const groups = GRAMMAR_CATEGORIES.map((cat) =>
    GRAMMAR_TOPICS.filter((t) => t.category === cat.id),
  );
  const catalogueTopics =
    category === "all" && !topic
      ? Array.from(
          { length: Math.max(...groups.map((g) => g.length)) },
          (_, index) => groups.flatMap((g) => (g[index] ? [g[index]] : [])),
        ).flat()
      : topics;
  const selectedTopic = GRAMMAR_TOPICS.find((notion) => notion.id === topicId);
  const focused = !!selectedTopic && composer;
  const SelectedIcon = selectedTopic
    ? categoryIcons[selectedTopic.category]
    : Sparkles;
  function changeTopic() {
    setTopicId(undefined);
    setTopic("");
    setSearch("");
    setPage(0);
    setComposer(false);
    setCustomVersion(false);
  }
  async function generate(target?: Saved) {
    if (!target && existingLesson && !customVersion) {
      location.assign(savedHref(existingLesson));
      return;
    }
    if (busy || deleting || !ready || (!target && topic.trim().length < 2))
      return;
    setBusy(true);
    setError("");
    setBusyRow(target?.id || null);
    if (target && !regenerationIds.current.has(target.id))
      regenerationIds.current.set(target.id, crypto.randomUUID());
    requestId.current ??= crypto.randomUUID();
    try {
      const data = await post<{ lesson: StudioLesson }>(`${api}/generate`, {
        topic: target?.title || topic,
        topicId: target ? undefined : topicId,
        level: target?.level || level,
        context: target ? "" : context,
        provider,
        replacementSource: target
          ? { id: target.id, format: target.format }
          : undefined,
        requestId: target
          ? regenerationIds.current.get(target.id)
          : requestId.current,
      });
      if (!alive.current) return;
      onOpen(data.lesson);
      setComposer(false);
      requestId.current = null;
      if (target) regenerationIds.current.delete(target.id);
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "La leçon n’a pas pu être créée. Votre leçon actuelle est conservée.",
        );
    } finally {
      if (alive.current) {
        setBusy(false);
        setBusyRow(null);
      }
    }
  }
  async function remove(target: Saved) {
    if (busy || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch(
        target.format === "original" ? "/api/library" : api,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            target.format === "original"
              ? {
                  items: [
                    { id: target.id, kind: "grammar", entity: "grammarLesson" },
                  ],
                }
              : { id: target.id },
          ),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "La suppression a échoué.");
      if (!alive.current) return;
      setSaved((rows) => rows.filter((l) => l.id !== target.id));
      setTotal((count) => Math.max(0, count - 1));
      setPage((value) => (saved.length === 1 ? Math.max(0, value - 1) : value));
      setRefresh((value) => value + 1);
      setConfirmDelete(null);
    } catch (cause) {
      if (alive.current)
        setError(
          cause instanceof Error ? cause.message : "La suppression a échoué.",
        );
    } finally {
      if (alive.current) setDeleting(false);
    }
  }
  return (
    <section className={s.library} aria-label="Créer et retrouver une leçon">
      {error && (
        <div role="alert" className={s.error}>
          {error.length > 240 ? (
            <>
              <p>
                La génération n’a pas abouti. Votre leçon enregistrée est
                conservée.
              </p>
              <details>
                <summary>Détails techniques</summary>
                <p>{error}</p>
              </details>
            </>
          ) : (
            error
          )}
        </div>
      )}
      <form
        className={s.explorer}
        id="nouvelle-lecon"
        aria-label="Créer une leçon Studio"
        onSubmit={(event) => {
          event.preventDefault();
          void generate();
        }}
      >
        {!focused && (
          <div className={s.discovery}>
            <header className={s.sectionHeading}>
              <div>
                <span className={s.eyebrow}>À EXPLORER</span>
                <h2>Trouvez votre prochain déclic.</h2>
                <p>
                  Une notion précise, une difficulté, une envie de mieux dire.
                </p>
              </div>
              <button
                className={s.customButton}
                type="button"
                onClick={() => {
                  setComposer(true);
                  setCustomVersion(true);
                  topicInput.current?.focus();
                }}
              >
                <Sparkles size={17} />
                Sujet libre
                <ArrowUpRight size={14} />
              </button>
            </header>
            <div
              className={s.categories}
              role="group"
              aria-label="Catégories de grammaire"
            >
              {GRAMMAR_CATEGORIES.map((cat) => {
                const Icon = categoryIcons[cat.id];
                return (
                  <button
                    type="button"
                    key={cat.id}
                    data-category={cat.id}
                    aria-pressed={category === cat.id}
                    onClick={() => {
                      setCategory(category === cat.id ? "all" : cat.id);
                      setVisible(6);
                    }}
                  >
                    <span className={s.categoryIcon}>
                      <Icon size={24} strokeWidth={1.6} />
                    </span>
                    <strong>{cat.shortTitle}</strong>
                    <small>
                      {
                        GRAMMAR_TOPICS.filter((t) => t.category === cat.id)
                          .length
                      }{" "}
                      notions
                    </small>
                    <span className={s.categoryDot} />
                  </button>
                );
              })}
            </div>
            <div className={s.exploreTools}>
              <label className={s.search}>
                <Search size={17} />
                <input
                  ref={topicInput}
                  aria-label="Sujet de la leçon"
                  placeholder="Chercher une notion ou décrire mon sujet…"
                  value={topic}
                  maxLength={300}
                  disabled={busy}
                  onChange={(event) => {
                    setTopic(event.target.value);
                    setSearch(event.target.value);
                    setPage(0);
                    setTopicId(undefined);
                    setComposer(!!event.target.value);
                    setVisible(6);
                    requestId.current = null;
                  }}
                />
                {topic && (
                  <button
                    type="button"
                    aria-label="Effacer le sujet"
                    onClick={() => {
                      setTopic("");
                      setTopicId(undefined);
                      setComposer(false);
                      setSearch("");
                      setPage(0);
                      setCustomVersion(false);
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
              <button
                className={s.allTopics}
                type="button"
                aria-pressed={category === "all"}
                onClick={() => {
                  setCategory("all");
                  setVisible(6);
                }}
              >
                <Layers3 size={15} />
                Toutes les notions<small>{GRAMMAR_TOPICS.length}</small>
              </button>
            </div>
            {topic.trim() && matchingLessons.length > 0 && (
              <div className={s.matches} aria-label="Leçons déjà disponibles">
                <header>
                  <CheckCheck size={17} />
                  <strong>Déjà dans votre bibliothèque</strong>
                  <small>{matchingLessons.length}</small>
                </header>
                {matchingLessons.slice(0, 3).map((lesson) => (
                  <Link key={lesson.id} href={savedHref(lesson)}>
                    <BookOpen size={17} />
                    <span>
                      {lesson.title}
                      <small>
                        {lesson.level} · Ouvrir la leçon enregistrée
                      </small>
                    </span>
                    <ArrowRight size={15} />
                  </Link>
                ))}
              </div>
            )}
            <div
              className={s.catalogue}
              data-selected={(!!topicId && composer) || undefined}
              aria-label="Catalogue de grammaire"
            >
              {(topicId && composer
                ? catalogueTopics.filter((t) => t.id === topicId)
                : catalogueTopics.slice(0, visible)
              ).map((t) => {
                const Icon = categoryIcons[t.category];
                return (
                  <button
                    type="button"
                    key={t.id}
                    data-category={t.category}
                    aria-pressed={topicId === t.id}
                    onClick={() => {
                      setCustomVersion(false);
                      setSearch(t.title);
                      setPage(0);
                      setTopic(t.title);
                      setTopicId(t.id);
                      setLevel(t.level);
                      setComposer(true);
                      requestId.current = null;
                    }}
                  >
                    <span className={s.topicIcon}>
                      <Icon size={19} />
                    </span>
                    <span className={s.topicCopy}>
                      <strong>{t.title}</strong>
                      <small>{t.description}</small>
                    </span>
                    <span className={s.levelBadge}>{t.level}</span>
                    {availableFor(t.id) && (
                      <span className={s.availableBadge}>
                        <CheckCheck size={12} />
                        Déjà disponible
                      </span>
                    )}
                    <ArrowUpRight className={s.topicArrow} size={15} />
                  </button>
                );
              })}
            </div>
            {!(topicId && composer) && catalogueTopics.length > visible && (
              <button
                type="button"
                className={s.more}
                onClick={() => setVisible((v) => v + 6)}
              >
                Explorer davantage
                <ChevronDown size={15} />
              </button>
            )}
            {!catalogueTopics.length && (
              <p className={s.noMatch}>
                Cette notion n’est pas au catalogue ? Créez votre propre leçon
                ci-dessous.
              </p>
            )}
          </div>
        )}
        {composer && (
          <div
            className={s.composer}
            data-focused={focused || undefined}
            data-category={selectedTopic?.category}
          >
            {focused && (
              <div className={s.selectedPath}>
                <button type="button" onClick={changeTopic} disabled={busy}>
                  <ArrowLeft size={15} />
                  Changer de notion
                </button>
                <span>NOTION SÉLECTIONNÉE</span>
              </div>
            )}
            <div className={s.composerHeading}>
              <span className={s.composerIcon}>
                <SelectedIcon size={focused ? 28 : 20} strokeWidth={1.6} />
              </span>
              <div>
                <small>
                  {existingLesson && !customVersion
                    ? "LEÇON DISPONIBLE"
                    : topicId
                      ? "VOTRE NOTION"
                      : "SUR MESURE"}
                </small>
                <h3>{topic || "Votre sujet, votre leçon."}</h3>
              </div>
              {!focused && (
                <button
                  type="button"
                  aria-label="Fermer la préparation"
                  disabled={busy}
                  onClick={() => setComposer(false)}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            {focused && (
              <p className={s.selectedDescription}>
                {selectedTopic?.description}
              </p>
            )}
            {existingLesson && !customVersion && (
              <p className={s.existingNote}>
                Une leçon enregistrée correspond à cette notion :{" "}
                <strong>{existingLesson.title}</strong>. Retrouvez-la
                directement, sans nouvelle génération.
              </p>
            )}
            {(!existingLesson || customVersion) && (
              <div className={s.composerFields}>
                <div
                  className={s.levels}
                  role="group"
                  aria-label="Niveau de la leçon"
                >
                  <span>Votre niveau</span>
                  <div>
                    {["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
                      <button
                        type="button"
                        key={l}
                        aria-pressed={level === l}
                        disabled={busy}
                        onClick={() => {
                          setLevel(l);
                          requestId.current = null;
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                <label className={s.context}>
                  Préciser mon besoin <small>facultatif</small>
                  <input
                    aria-label="Contexte de la leçon"
                    placeholder="Au travail, pour un examen, en voyage…"
                    value={context}
                    maxLength={1200}
                    disabled={busy}
                    onChange={(event) => {
                      setContext(event.target.value);
                      requestId.current = null;
                    }}
                  />
                </label>
              </div>
            )}
            <footer>
              <span>
                <BookOpen size={15} />
                {existingLesson && !customVersion
                  ? "Votre leçon et ses exercices sont prêts."
                  : "Comprendre, voir des exemples, pratiquer."}
              </span>
              {existingLesson && !customVersion ? (
                <div className={s.existingActions}>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomVersion(true);
                      setComposer(true);
                    }}
                  >
                    Créer une version personnalisée
                  </button>
                  <Link
                    className={s.openExisting}
                    href={savedHref(existingLesson)}
                  >
                    <BookOpen size={16} />
                    Ouvrir ma leçon
                    <ArrowRight size={15} />
                  </Link>
                </div>
              ) : (
                <>
                  <button
                    type="submit"
                    disabled={busy || !ready || topic.trim().length < 2}
                  >
                    <Sparkles size={16} />
                    {busy && !busyRow
                      ? "Préparation et vérification…"
                      : "Créer ma leçon"}
                    <ArrowRight size={15} />
                  </button>
                </>
              )}
            </footer>
          </div>
        )}
      </form>
      <section className={s.saved} aria-label="Leçons Studio enregistrées">
        <header className={s.libraryHeading}>
          <div>
            <span className={s.eyebrow}>VOTRE BIBLIOTHÈQUE</span>
            <h2>
              Mes leçons <span>{total}</span>
            </h2>
          </div>
          <label className={s.search}>
            <Search size={17} />
            <input
              disabled={listLocked}
              aria-label="Rechercher mes leçons"
              placeholder="Rechercher dans mes leçons…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
            />
          </label>
        </header>
        <div
          className={s.mobileSort}
          role="group"
          aria-label="Trier les leçons"
        >
          <span>Trier par</span>
          {(
            [
              { key: "title", label: "Leçon" },
              { key: "category", label: "Type" },
              { key: "level", label: "Niveau" },
              { key: "createdAt", label: "Date" },
            ] as const
          ).map((column) => (
            <button
              type="button"
              key={column.key}
              disabled={listLocked}
              aria-pressed={sort === column.key}
              onClick={() => {
                if (listLocked) return;
                setSort(column.key);
                setDirection(
                  sort === column.key
                    ? direction === "asc"
                      ? "desc"
                      : "asc"
                    : column.key === "createdAt"
                      ? "desc"
                      : "asc",
                );
                setPage(0);
              }}
            >
              {column.label}
              {sort === column.key ? (
                direction === "asc" ? (
                  <ArrowUp size={12} />
                ) : (
                  <ArrowDown size={12} />
                )
              ) : null}
            </button>
          ))}
        </div>
        <div
          className={s.table}
          role="table"
          aria-label="Bibliothèque des leçons"
          aria-busy={loading}
        >
          <div className={s.tableHead} role="row">
            {(
              [
                { key: "title", label: "Leçon" },
                { key: "category", label: "Type" },
                { key: "level", label: "Niveau" },
                { key: "createdAt", label: "Créée le" },
              ] as const
            ).map((column) => (
              <div
                key={column.key}
                role="columnheader"
                aria-sort={
                  sort === column.key
                    ? direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
              >
                <button
                  type="button"
                  disabled={listLocked}
                  onClick={() => {
                    if (listLocked) return;
                    setSort(column.key);
                    setDirection(
                      sort === column.key
                        ? direction === "asc"
                          ? "desc"
                          : "asc"
                        : column.key === "createdAt"
                          ? "desc"
                          : "asc",
                    );
                    setPage(0);
                  }}
                >
                  {column.label}
                  {sort === column.key ? (
                    direction === "asc" ? (
                      <ArrowUp size={13} />
                    ) : (
                      <ArrowDown size={13} />
                    )
                  ) : (
                    <ArrowUpDown size={13} />
                  )}
                </button>
              </div>
            ))}
            <span role="columnheader" aria-label="Actions" />
          </div>
          <div role="rowgroup">
            {saved.map((l) => {
              const cat = l.category || "phrases";
              const Icon = categoryIcons[cat] || BookOpen;
              return (
                <div
                  className={s.savedRow}
                  data-generating={busyRow === l.id || undefined}
                  role="row"
                  key={l.format + l.id}
                >
                  <div className={s.lessonCell} role="cell">
                    <Link
                      className={s.rowLink}
                      href={
                        l.format === "original"
                          ? "/grammar/" + encodeURIComponent(l.id)
                          : "/grammar?lesson=" + encodeURIComponent(l.id)
                      }
                      aria-label={l.title}
                    >
                      <span className={s.savedIcon} data-category={cat}>
                        <Icon size={20} strokeWidth={1.6} />
                      </span>
                      <span className={s.savedCopy}>
                        <strong>{l.title}</strong>
                      </span>
                    </Link>
                  </div>
                  <div className={s.typeCell} role="cell">
                    {GRAMMAR_CATEGORIES.find((c) => c.id === cat)?.shortTitle ||
                      "Grammaire"}
                  </div>
                  <div className={s.levelCell} role="cell">
                    <span>{l.level}</span>
                  </div>
                  <div className={s.dateCell} role="cell">
                    {new Date(l.createdAt).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                  <div className={s.optionCell} role="cell">
                    <TooltipButton
                      tooltip={
                        busyRow === l.id
                          ? "Préparation et vérification de la nouvelle leçon…"
                          : "Options de la leçon"
                      }
                      className={s.optionsButton}
                      type="button"
                      aria-label={"Options pour " + l.title}
                      aria-expanded={expandedRow === l.id}
                      onClick={() => {
                        setExpandedRow((id) => (id === l.id ? null : l.id));
                        setConfirmDelete(null);
                      }}
                    >
                      <MoreHorizontal size={19} />
                    </TooltipButton>
                  </div>
                  {expandedRow === l.id && (
                    <div className={s.rowDetail} role="cell">
                      <div className={s.tags}>
                        {l.tags?.map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </div>
                      <div className={s.rowActions}>
                        <button
                          type="button"
                          disabled={busy || deleting || !ready}
                          onClick={() => void generate(l)}
                          aria-label={"Régénérer " + l.title}
                        >
                          <RotateCcw size={14} />
                          {busyRow === l.id ? "Préparation…" : "Régénérer"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || deleting}
                          onClick={() => setConfirmDelete(l.id)}
                          aria-label={"Supprimer " + l.title}
                        >
                          <Trash2 size={14} />
                          Supprimer
                        </button>
                      </div>
                    </div>
                  )}
                  {busyRow === l.id && (
                    <span className={s.srOnly} role="status">
                      Préparation et vérification de la nouvelle leçon.
                    </span>
                  )}
                  {confirmDelete === l.id && (
                    <div className={s.deleteConfirm} role="cell">
                      <p>
                        Supprimer cette leçon et ses exercices enregistrés ?
                      </p>
                      <button
                        disabled={deleting}
                        onClick={() => void remove(l)}
                      >
                        {deleting ? "Suppression…" : "Confirmer"}
                      </button>
                      <button
                        disabled={deleting}
                        onClick={() => setConfirmDelete(null)}
                      >
                        Annuler
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {!loading && !total && (
          <div className={s.empty}>
            <BookOpen size={28} />
            <h3>
              {search
                ? "Aucune leçon trouvée"
                : "Vos idées prennent place ici."}
            </h3>
            <p>
              {search
                ? "Essayez un autre mot ou une autre notion."
                : "Choisissez une notion ci-dessus pour créer votre première leçon."}
            </p>
          </div>
        )}
        {loading && (
          <p className={s.loading} role="status">
            Chargement de vos leçons…
          </p>
        )}
        <footer className={s.pagination}>
          <span>
            {total
              ? `${page * 8 + 1}–${Math.min((page + 1) * 8, total)} sur ${total} leçons`
              : "0 leçon"}
          </span>
          {total > 8 && (
            <nav aria-label="Pages de leçons">
              <button
                disabled={listLocked || !page}
                aria-label="Leçons précédentes"
                onClick={() => setPage((p) => p - 1)}
              >
                <ArrowLeft size={15} />
              </button>
              <span>
                {page + 1} / {Math.ceil(total / 8)}
              </span>
              <button
                disabled={listLocked || (page + 1) * 8 >= total}
                aria-label="Leçons suivantes"
                onClick={() => setPage((p) => p + 1)}
              >
                <ArrowRight size={15} />
              </button>
            </nav>
          )}
        </footer>
      </section>
    </section>
  );
}
