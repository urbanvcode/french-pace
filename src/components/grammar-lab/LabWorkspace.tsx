"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownAZ,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  GitBranch,
  Layers3,
  Link2,
  ListChecks,
  LoaderCircle,
  MapPin,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Tags,
  Trash2,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import TooltipButton from "@/components/ui/TooltipButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import QuotedText from "@/components/ui/QuotedText";
import {
  GRAMMAR_TOPICS,
  type GrammarCategory,
  type GrammarTopic,
} from "@/lib/grammar-topics";
import {
  GRAMMAR_CATEGORIES,
  LAB_LEVELS,
  filterLabTopics,
  topicTags,
} from "@/lib/grammar-lab/catalogue";
import type { LabHistoryPage, LabHistoryItem } from "@/lib/grammar-lab/history";
import { skillColors } from "@/lib/skill-appearance";
import s from "./LabWorkspace.module.css";
const categoryIcons: Record<GrammarCategory, LucideIcon> = {
  temps: Clock3,
  modes: Compass,
  verbes: GitBranch,
  pronoms: UsersRound,
  accords: ListChecks,
  phrases: MessageSquareText,
};
const typeIcons: Record<string, LucideIcon> = {
  tense: Clock3,
  mood: Compass,
  verb: GitBranch,
  pronoun: UsersRound,
  structure: MessageSquareText,
  determiner: Tags,
  agreement: Link2,
  preposition: MapPin,
  other: BookOpen,
};
type Reference = {
  id: string;
  title: string;
  level: string;
  category: GrammarCategory;
};
export default function LabWorkspace({
  initialHistory,
  references,
}: {
  initialHistory: LabHistoryPage;
  references: Reference[];
}) {
  const router = useRouter(),
    { provider, ready } = useAIProvider(),
    { confirm, confirmDialog } = useConfirmDialog();
  const [topic, setTopic] = useState(""),
    [selected, setSelected] = useState<GrammarTopic | null>(null),
    [level, setLevel] = useState("B1"),
    [context, setContext] = useState(""),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("all"),
    [catalogueLevel, setCatalogueLevel] = useState("all"),
    [sort, setSort] = useState<"level" | "az">("level"),
    [creating, setCreating] = useState(false),
    [createError, setCreateError] = useState("");
  const [history, setHistory] = useState(initialHistory),
    [historyQuery, setHistoryQuery] = useState(""),
    [historyCategory, setHistoryCategory] = useState("all"),
    [historyLevel, setHistoryLevel] = useState("all"),
    [tag, setTag] = useState(""),
    [historySort, setHistorySort] = useState("recent"),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0),
    [loading, setLoading] = useState(false),
    [historyError, setHistoryError] = useState(""),
    [working, setWorking] = useState<Record<string, string>>({});
  const topics = useMemo(
    () => filterLabTopics(query, category, catalogueLevel, sort),
    [query, category, catalogueLevel, sort],
  );
  const groups =
    sort === "az"
      ? [{ level: "", topics }]
      : LAB_LEVELS.map((level) => ({
          level,
          topics: topics.filter((t) => t.level === level),
        })).filter((g) => g.topics.length);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setHistoryError("");
        try {
          const params = new URLSearchParams({
            q: historyQuery,
            category: historyCategory,
            level: historyLevel,
            tag,
            sort: historySort,
            page: String(page),
          });
          const r = await fetch(`/api/grammar-lab?${params}`, {
            signal: controller.signal,
            cache: "no-store",
          });
          const data = await r.json();
          if (!r.ok) throw new Error(data.error);
          if (!controller.signal.aborted) setHistory(data);
        } catch (e) {
          if (!controller.signal.aborted)
            setHistoryError(
              e instanceof Error
                ? e.message
                : "Impossible de charger les leçons.",
            );
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      historyQuery ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    historyQuery,
    historyCategory,
    historyLevel,
    tag,
    historySort,
    page,
    refresh,
  ]);
  function choose(item: GrammarTopic) {
    setSelected(item);
    setTopic(item.title);
    setLevel(item.level);
    setQuery("");
    setCreateError("");
    if (window.innerWidth <= 620)
      requestAnimationFrame(() =>
        document.getElementById("lab-composer")?.scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        }),
      );
  }
  async function create() {
    setCreating(true);
    setCreateError("");
    try {
      const result = await post<{ href: string }>("/api/grammar-lab/generate", {
        topic: selected?.concept || topic,
        topicId: selected?.id,
        level,
        context,
        provider,
      });
      router.push(result.href);
      router.refresh();
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "La création a échoué.");
    } finally {
      setCreating(false);
    }
  }
  async function regenerate(item: LabHistoryItem) {
    setWorking((w) => ({ ...w, [item.id]: "regenerate" }));
    setHistoryError("");
    try {
      await post(`/api/grammar-lab/${item.id}/revision`, {
        revisionId: item.revisionId,
        mode: "full",
        provider,
      });
      setRefresh((n) => n + 1);
    } catch (e) {
      setHistoryError(
        e instanceof Error ? e.message : "La version précédente est conservée.",
      );
    } finally {
      setWorking((w) => {
        const n = { ...w };
        delete n[item.id];
        return n;
      });
    }
  }
  async function remove(item: LabHistoryItem) {
    if (
      !(await confirm({
        title: "Supprimer cette leçon ?",
        message: `${item.title} : ses versions et ses réponses seront également supprimées de l’atelier.`,
        confirmLabel: "Supprimer la leçon",
        destructive: true,
      }))
    )
      return;
    setWorking((w) => ({ ...w, [item.id]: "delete" }));
    setHistoryError("");
    try {
      const r = await fetch(`/api/grammar-lab/${item.id}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revisionId: item.revisionId }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setPage(1);
      setRefresh((n) => n + 1);
    } catch (e) {
      setHistoryError(
        e instanceof Error ? e.message : "La suppression a échoué.",
      );
    } finally {
      setWorking((w) => {
        const n = { ...w };
        delete n[item.id];
        return n;
      });
    }
  }
  const SelectedIcon = selected
    ? typeIcons[selected.type] || BookOpen
    : Sparkles;
  return (
    <div
      className={s.workspace}
      style={{ "--grammar": skillColors.grammar } as CSSProperties}
      data-grammar-lab="workspace"
    >
      <header className={s.pageHeader}>
        <span className={s.pageIcon}>
          <SpellCheck size={27} />
        </span>
        <div>
          <div className={s.eyebrow}>
            VOTRE ATELIER <span>Aperçu</span>
          </div>
          <h1>Grammaire</h1>
          <p>Une notion à explorer. Une leçon à garder.</p>
        </div>
        <a className={s.historyShortcut} href="#mes-lecons">
          <Layers3 size={16} />
          Mes leçons<span>{history.allTotal}</span>
          <ArrowRight size={15} />
        </a>
      </header>
      <section
        className={s.explorer}
        aria-label="Préparer et explorer une leçon"
      >
        <aside id="lab-composer" className={s.composer}>
          <div className={s.sectionLabel}>
            <Plus size={15} />
            UNE NOUVELLE LEÇON
          </div>
          <h2>Que souhaitez-vous éclaircir ?</h2>
          <p className={s.description}>
            Choisissez une notion ou décrivez votre propre sujet.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <label className={s.searchField}>
              <Search size={18} />
              <span className={s.srOnly}>Votre sujet</span>
              <input
                value={topic}
                disabled={creating}
                onChange={(e) => {
                  setTopic(e.target.value);
                  setSelected(null);
                  setQuery(e.target.value);
                }}
                placeholder="Chercher ou décrire un sujet…"
                minLength={2}
                maxLength={300}
                required
              />
              {topic && (
                <button
                  type="button"
                  aria-label="Effacer le sujet"
                  disabled={creating}
                  onClick={() => {
                    setTopic("");
                    setSelected(null);
                    setQuery("");
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </label>
            <div className={s.selection} key={selected?.id || "custom"}>
              {topic.trim().length >= 2 ? (
                <>
                  <div className={s.selectionHeading}>
                    <span className={s.selectionIcon}>
                      <SelectedIcon size={21} />
                    </span>
                    <small>
                      {selected ? "NOTION SÉLECTIONNÉE" : "SUJET PERSONNALISÉ"}
                    </small>
                  </div>
                  <h3>
                    <QuotedText text={selected?.title || topic} />
                  </h3>
                  {selected ? (
                    <>
                      <p>{selected.description}</p>
                      <div className={s.tags}>
                        {topicTags(selected).map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p>
                      Votre leçon sera construite autour de cette question, même
                      si elle ne figure pas au catalogue.
                    </p>
                  )}
                </>
              ) : (
                <div className={s.emptySelection}>
                  <span>
                    <BookOpen size={26} />
                  </span>
                  <strong>Un point de départ, à votre rythme.</strong>
                  <p>
                    Explorez les notions à droite ou partez d’une phrase qui
                    vous pose question.
                  </p>
                </div>
              )}
            </div>
            <label className={s.levelControl}>
              Niveau de la leçon
              <select
                aria-label="Votre niveau"
                value={level}
                disabled={creating}
                onChange={(e) => setLevel(e.target.value)}
              >
                {LAB_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <details className={s.context}>
              <summary>
                <SlidersHorizontal size={15} />
                Préciser mon besoin
                <ChevronDown size={14} />
              </summary>
              <label htmlFor="lab-context">
                Une situation ou une difficulté précise
              </label>
              <textarea
                id="lab-context"
                disabled={creating}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                maxLength={1200}
                rows={3}
                placeholder="Ex. : choisir un pronom avec deux verbes…"
              />
            </details>
            <button
              className={s.createButton}
              disabled={!ready || creating || topic.trim().length < 2}
            >
              {creating ? (
                <LoaderCircle size={17} className={s.spinner} />
              ) : (
                <Sparkles size={17} />
              )}{" "}
              {creating ? "Préparation de la leçon…" : "Créer ma leçon"}
              <ArrowRight size={16} />
            </button>
            {creating && (
              <p role="status" className={s.status}>
                Rédaction et relecture en cours. Retrouvez l’avancement dans la
                file IA.
              </p>
            )}
            {createError && (
              <p role="alert" className={s.error}>
                {createError}
              </p>
            )}
          </form>
        </aside>
        <div className={s.catalogue}>
          <header className={s.catalogueHeader}>
            <div>
              <small>LE CATALOGUE</small>
              <h2>Explorer les notions</h2>
            </div>
            <span>{GRAMMAR_TOPICS.length} notions</span>
          </header>
          <div
            className={s.categories}
            role="group"
            aria-label="Catégories de grammaire"
          >
            <button
              aria-pressed={category === "all"}
              onClick={() => setCategory("all")}
            >
              <Layers3 size={15} />
              Tout
            </button>
            {GRAMMAR_CATEGORIES.map((c) => {
              const Icon = categoryIcons[c.id];
              return (
                <button
                  key={c.id}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  <Icon size={16} />
                  {c.shortTitle}
                  <small>
                    {GRAMMAR_TOPICS.filter((t) => t.category === c.id).length}
                  </small>
                </button>
              );
            })}
          </div>
          <div className={s.catalogueTools}>
            <div
              className={s.levels}
              role="group"
              aria-label="Niveau des notions"
            >
              {["all", ...LAB_LEVELS].map((l) => (
                <button
                  key={l}
                  aria-pressed={catalogueLevel === l}
                  onClick={() => setCatalogueLevel(l)}
                >
                  {l === "all" ? "Tous" : l}
                </button>
              ))}
            </div>
            <div
              className={s.sortSwitch}
              role="group"
              aria-label="Ordre des notions"
              data-sort={sort}
            >
              <button
                aria-pressed={sort === "level"}
                onClick={() => setSort("level")}
              >
                Par niveau
              </button>
              <button
                aria-pressed={sort === "az"}
                onClick={() => setSort("az")}
              >
                <ArrowDownAZ size={14} />
                A–Z
              </button>
            </div>
          </div>
          <div className={s.resultsHeading}>
            <span>
              {category === "all"
                ? "Toutes les notions"
                : GRAMMAR_CATEGORIES.find((c) => c.id === category)?.title}
            </span>
            <small>
              {topics.length} résultat{topics.length === 1 ? "" : "s"}
              {query && (
                <>
                  {" "}
                  pour <strong>{query}</strong>{" "}
                  <button
                    aria-label="Réinitialiser la recherche de notions"
                    onClick={() => setQuery("")}
                  >
                    <X size={12} />
                  </button>
                </>
              )}
            </small>
          </div>
          <div
            className={s.topicScroller}
            role="region"
            tabIndex={0}
            aria-label="Catalogue des notions"
          >
            <div
              key={`${category}-${catalogueLevel}-${query}-${sort}`}
              className={s.topicResults}
            >
              {groups.map((group) => (
                <section key={group.level || "az"} className={s.topicGroup}>
                  {group.level && (
                    <h3>
                      <span>{group.level}</span>
                      <small>{group.topics.length} notions</small>
                    </h3>
                  )}
                  <div className={s.topicGrid}>
                    {group.topics.map((item, i) => {
                      const Icon = typeIcons[item.type] || BookOpen;
                      return (
                        <button
                          key={item.id}
                          data-topic-id={item.id}
                          className={s.topicCard}
                          aria-pressed={selected?.id === item.id}
                          disabled={creating}
                          style={{ "--item": Math.min(i, 8) } as CSSProperties}
                          onClick={() => choose(item)}
                        >
                          <span className={s.topicIcon}>
                            <Icon size={19} />
                          </span>
                          <div className={s.topicCopy}>
                            <h4>{item.title}</h4>
                            <p>{item.description}</p>
                            <div className={s.topicMeta}>
                              <span>
                                {
                                  GRAMMAR_CATEGORIES.find(
                                    (c) => c.id === item.category,
                                  )?.shortTitle
                                }
                              </span>
                              {sort === "az" && <span>{item.level}</span>}
                              {topicTags(item)
                                .slice(0, 2)
                                .map((t) => (
                                  <small key={t}>{t}</small>
                                ))}
                            </div>
                          </div>
                          <ChevronRight className={s.topicArrow} size={16} />
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
              {topics.length === 0 && (
                <div className={s.noTopics}>
                  <Sparkles size={27} />
                  <h3>Votre sujet sort du catalogue ?</h3>
                  <p>
                    Créez une leçon personnalisée depuis le panneau de
                    préparation.
                  </p>
                  <button
                    onClick={() => {
                      setCategory("all");
                      setCatalogueLevel("all");
                      setQuery("");
                    }}
                  >
                    Revoir toutes les notions
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      <section
        id="mes-lecons"
        className={s.history}
        aria-labelledby="lab-history-title"
      >
        <header className={s.historyHeader}>
          <span className={s.historyIcon}>
            <Layers3 size={23} />
          </span>
          <div>
            <small>VOTRE BIBLIOTHÈQUE</small>
            <h2 id="lab-history-title">
              Mes leçons <span>{history.allTotal}</span>
            </h2>
          </div>
          <p>Vos créations et leurs versions, au même endroit.</p>
        </header>
        <div className={s.historyFilters}>
          <label className={s.historySearch}>
            <Search size={16} />
            <input
              aria-label="Rechercher dans mes leçons"
              value={historyQuery}
              onChange={(e) => {
                setHistoryQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Titre, sujet ou tag…"
            />
          </label>
          <select
            aria-label="Catégorie des leçons"
            value={historyCategory}
            onChange={(e) => {
              setHistoryCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Toutes les catégories</option>
            {GRAMMAR_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortTitle}
              </option>
            ))}
          </select>
          <select
            aria-label="Niveau des leçons"
            value={historyLevel}
            onChange={(e) => {
              setHistoryLevel(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tous les niveaux</option>
            {LAB_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select
            aria-label="Tag des leçons"
            value={tag}
            onChange={(e) => {
              setTag(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tous les tags</option>
            {tag && !history.tags.some((t) => t.label === tag) && (
              <option>{tag}</option>
            )}
            {history.tags.map((t) => (
              <option key={t.label} value={t.label}>
                {t.label} ({t.count})
              </option>
            ))}
          </select>
          <select
            aria-label="Trier les leçons"
            value={historySort}
            onChange={(e) => {
              setHistorySort(e.target.value);
              setPage(1);
            }}
          >
            <option value="recent">Plus récentes</option>
            <option value="oldest">Plus anciennes</option>
            <option value="az">Titre A–Z</option>
          </select>
        </div>
        {historyError && (
          <p role="alert" className={s.error}>
            {historyError}
            <button onClick={() => setRefresh((n) => n + 1)}>Actualiser</button>
          </p>
        )}
        <div className={s.historyRows} aria-busy={loading}>
          {history.items.map((item, i) => {
            const Icon = categoryIcons[item.category];
            return (
              <article
                className={s.historyRow}
                key={`${item.id}-${item.revisionId}`}
                data-history-lesson={item.id}
                style={{ "--item": i } as CSSProperties}
              >
                <Link className={s.lessonLink} href={`/grammar-lab/${item.id}`}>
                  <span className={s.savedIcon}>
                    <Icon size={20} />
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <div className={s.savedMeta}>
                      <span>{item.level}</span>
                      <span>
                        {
                          GRAMMAR_CATEGORIES.find((c) => c.id === item.category)
                            ?.shortTitle
                        }
                      </span>
                      <span>Version {item.number}</span>
                      {item.tags[0] && (
                        <span className={s.mobileTag}>{item.tags[0]}</span>
                      )}
                    </div>
                  </div>
                </Link>
                <div className={s.savedTags}>
                  {item.tags.slice(0, 2).map((t) => (
                    <button
                      key={t}
                      title={t}
                      aria-label={`Filtrer par le tag ${t}`}
                      onClick={() => {
                        setTag(t);
                        setPage(1);
                      }}
                    >
                      {t}
                    </button>
                  ))}
                  {item.tags.length > 2 && (
                    <small title={item.tags.slice(2).join(", ")}>
                      +{item.tags.length - 2}
                    </small>
                  )}
                </div>
                <time dateTime={item.updatedAt}>
                  {new Date(item.updatedAt).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "short",
                  })}
                </time>
                <div className={s.rowActions}>
                  <TooltipButton
                    tooltip="Régénérer la leçon"
                    aria-label={`Régénérer ${item.title}`}
                    disabled={!ready || !!working[item.id]}
                    onClick={() => void regenerate(item)}
                  >
                    {working[item.id] === "regenerate" ? (
                      <LoaderCircle size={16} className={s.spinner} />
                    ) : (
                      <RefreshCw size={16} />
                    )}
                  </TooltipButton>
                  <TooltipButton
                    tooltip="Supprimer la leçon"
                    aria-label={`Supprimer ${item.title}`}
                    disabled={!!working[item.id]}
                    onClick={() => void remove(item)}
                  >
                    <Trash2 size={16} />
                  </TooltipButton>
                </div>
              </article>
            );
          })}
          {!history.items.length && !loading && (
            <div className={s.emptyHistory}>
              <BookOpen size={25} />
              <h3>
                {history.allTotal
                  ? "Aucune leçon pour ces filtres."
                  : "Vos leçons prendront place ici."}
              </h3>
              <p>
                {history.allTotal
                  ? "Modifiez la recherche, la catégorie ou les tags."
                  : "Choisissez une notion ou créez votre propre sujet pour commencer."}
              </p>
            </div>
          )}
        </div>
        <footer className={s.historyFooter}>
          <span role="status">
            {loading
              ? "Actualisation…"
              : `${history.total} leçon${history.total === 1 ? "" : "s"}`}
          </span>
          <nav aria-label="Pages des leçons">
            <button
              aria-label="Page précédente"
              disabled={loading || history.page <= 1}
              onClick={() => setPage(history.page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {history.page} / {history.pageCount}
            </span>
            <button
              aria-label="Page suivante"
              disabled={loading || history.page >= history.pageCount}
              onClick={() => setPage(history.page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </nav>
        </footer>
      </section>
      <details className={s.referenceShelf}>
        <summary>
          <BookOpen size={17} />
          <span>Parcours de démonstration</span>
          <small>{references.length}</small>
          <ChevronDown size={15} />
        </summary>
        <p>
          Des exemples prêts à ouvrir pour découvrir les différents formats de
          leçon.
        </p>
        <div>
          {references.map((r) => (
            <Link key={r.id} href={`/grammar-lab/${r.id}`}>
              <span>{r.level}</span>
              {r.title}
              <ArrowRight size={14} />
            </Link>
          ))}
        </div>
      </details>
      {confirmDialog}
    </div>
  );
}
