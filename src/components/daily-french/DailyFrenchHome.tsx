"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import Link from "next/link";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCheck,
  CheckSquare,
  Compass,
  Grid2X2,
  Layers,
  List,
  MessageCircle,
  MessagesSquare,
  Search,
  WandSparkles,
} from "lucide-react";
import { AddIcon, AiIcon, BackIcon, CloseIcon, ContinueIcon, CorrectIcon, DeleteIcon, DurationIcon, HistoryIcon, LoadingIcon, OptionsIcon, PlayIcon, RestartIcon } from "@/components/ui/icons";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import {
  CATEGORIES,
  LEVELS,
  TOPICS,
  TOPIC_CATEGORIES,
  categoryStyle,
  sceneIcon,
  situationTag,
  type Situation,
} from "./scenes";
import s from "./DailyFrench.module.css";

export type DailyHistoryRow = {
  id: string;
  topic: string;
  category: string;
  level: string;
  titleFrench: string;
  settingFrench: string;
  version: number;
  createdAt: string;
  attemptCount: number;
  latestAttempt: {
    id: string;
    currentTurn: number;
    answered: number;
    turnCount: number;
    completed: boolean;
    updatedAt: string;
  } | null;
};

export default function DailyFrenchHome({
  history,
  page,
  pageCount,
  totalCount,
  search: initialSearch,
  historyCategory,
  historyCategories,
  historyLevel,
}: {
  history: DailyHistoryRow[];
  page: number;
  pageCount: number;
  totalCount: number;
  search: string;
  historyCategory: string;
  historyCategories: string[];
  historyLevel: string;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [category, setCategory] = useState("Tous");
  const [view, setView] = useState<"explore" | "library">("explore");
  const [topicSearch, setTopicSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);
  const [filtersOpen, setFiltersOpen] = useState(
    historyCategory !== "Tous" || historyLevel !== "Tous",
  );
  const creatorInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function readHash() {
      setView(window.location.hash === "#historique" ? "library" : "explore");
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  useEffect(() => {
    setHistorySearch(initialSearch);
    if (
      initialSearch ||
      historyCategory !== "Tous" ||
      historyLevel !== "Tous" ||
      page > 1 ||
      window.location.hash === "#historique"
    )
      setView("library");
  }, [initialSearch, historyCategory, historyLevel, page]);
  function selectView(next: "explore" | "library") {
    setView(next);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}${next === "library" ? "#historique" : ""}`,
    );
  }
  const [selectedTopic, setSelectedTopic] = useState<Situation | null>(null);
  const [customTopic, setCustomTopic] = useState("");
  const [historySearch, setHistorySearch] = useState(initialSearch);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyView, setHistoryView] = useState<"cards" | "list">("cards");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [manualRequest, setManualRequest] = useState<{
    topic: string;
    category: string;
    daily: boolean;
    level: string;
  } | null>(null);
  const visibleTopics = useMemo(
    () =>
      TOPICS.filter(
        (item) =>
          (category === "Tous" || item.category === category) &&
          (!topicSearch.trim() ||
            item.label
              .toLocaleLowerCase("fr")
              .includes(topicSearch.trim().toLocaleLowerCase("fr"))),
      ),
    [category, topicSearch],
  );
  const historyCategoryOptions = Array.from(
    new Set([...TOPIC_CATEGORIES, ...historyCategories]),
  ).sort((a, b) => a.localeCompare(b, "fr"));

  async function createConversation(
    topic: string,
    topicCategory: string,
    daily = false,
    aiResponse?: string,
    requestedLevel = level,
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ prompt?: string; id?: string }>(
        "/api/daily-french/generate",
        {
          topic,
          category: topicCategory,
          level: requestedLevel,
          provider,
          daily,
          response: aiResponse || undefined,
        },
      );
      if (result.prompt) {
        setManualRequest({
          topic,
          category: topicCategory,
          daily,
          level: requestedLevel,
        });
        setPrompt(result.prompt);
        selectView("explore");
        return;
      }
      if (!result.id)
        throw new Error("La conversation générée est incomplète. Réessayez.");
      router.push(`/daily-french/${result.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de générer cette conversation.",
      );
    } finally {
      setBusy(false);
    }
  }

  function historyUrl(
    updates: {
      q?: string;
      category?: string;
      page?: number;
      level?: string;
    } = {},
  ) {
    const params = new URLSearchParams();
    const q = updates.q ?? initialSearch;
    const selectedCategory = updates.category ?? historyCategory;
    const selectedLevel = updates.level ?? historyLevel;
    const nextPage = updates.page ?? page;
    if (q.trim()) params.set("q", q.trim());
    if (selectedCategory !== "Tous") params.set("category", selectedCategory);
    if (selectedLevel !== "Tous") params.set("level", selectedLevel);
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return `/daily-french${query ? `?${query}` : ""}#historique`;
  }

  function searchHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(historyUrl({ q: historySearch, page: 1 }));
  }

  async function deleteConversation(item: DailyHistoryRow) {
    if (
      !(await confirm({
        title: `Supprimer « ${item.titleFrench} » ?`,
        message:
          "Cette conversation et ses essais enregistrés seront supprimés définitivement.",
        confirmLabel: "Supprimer la conversation",
        destructive: true,
      }))
    )
      return;
    setDeletingId(item.id);
    setError("");
    try {
      const result = await fetch(
        `/api/daily-french/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      if (!result.ok) {
        const body = await result.json().catch(() => ({}));
        throw new Error(
          body.error || "Impossible de supprimer cette conversation.",
        );
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette conversation.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteSelectedConversations() {
    const selected = history.filter((item) => selectedIds.includes(item.id));
    if (
      !selected.length ||
      !(await confirm({
        title: `Supprimer ${selected.length} conversation${selected.length === 1 ? "" : "s"} ?`,
        message:
          "Les conversations sélectionnées et leurs essais enregistrés seront supprimés définitivement.",
        confirmLabel: `Supprimer ${selected.length} élément${selected.length === 1 ? "" : "s"}`,
        destructive: true,
      }))
    )
      return;
    setBulkDeleting(true);
    setError("");
    try {
      let failed = 0;
      for (const item of selected) {
        try {
          const result = await fetch(
            `/api/daily-french/${encodeURIComponent(item.id)}`,
            { method: "DELETE" },
          );
          if (!result.ok) failed++;
        } catch {
          failed++;
        }
      }
      setSelectedIds([]);
      setSelectionMode(false);
      router.refresh();
      if (failed)
        setError(
          `${failed} conversation${failed === 1 ? " n’a pas" : "s n’ont pas"} pu être supprimée${failed === 1 ? "" : "s"}.`,
        );
    } catch {
      setError("Impossible de supprimer la sélection. Réessayez.");
    } finally {
      setBulkDeleting(false);
    }
  }

  return formatQuotedNodes(
    <div className={s.studio}>
      <header className={s.hero}>
        <div className={s.heroCopy}>
          <span className={s.kicker}>LE FRANÇAIS DU QUOTIDIEN</span>
          <h1>
            Daily French<span className={s.titleDot}>.</span>
          </h1>
          <p>
            Les petits échanges font les grands progrès.
            <br />
            Entrez dans une scène et trouvez les mots qui vous ressemblent.
          </p>
        </div>
        <div className={s.heroArt} aria-hidden="true">
          <span className={s.artOrbit} />
          <span className={s.artMain}>
            <MessagesSquare size={39} strokeWidth={1.2} />
          </span>
          <span className={s.artGreeting}>Bonjour, vous !</span>
          <span className={s.artReply}>
            <span /> À vous de jouer.
          </span>
          <span className={s.artSpark}>
            <AiIcon size={17} strokeWidth={1.4} />
          </span>
        </div>
      </header>
      <div className={s.workspaceNav}>
        <nav className={s.viewTabs} aria-label="Espace Daily French">
          <ControlButton
            aria-pressed={view === "explore"}
            onClick={() => selectView("explore")}
          >
            <Compass size={16} /> Explorer les situations
          </ControlButton>
          <ControlButton
            aria-pressed={view === "library"}
            onClick={() => selectView("library")}
          >
            <HistoryIcon size={16} /> Vos conversations
          </ControlButton>
        </nav>
        <span className={s.navNote}>
          <MessageCircle size={14} /> Une scène. Quelques minutes. Du français
          vivant.
        </span>
      </div>
      <ErrorMessage message={error} />
      {view === "explore" ? (
        <>
          <section className={s.creator} aria-labelledby="daily-creator-title">
            <div className={s.creatorHeading}>
              <div className={s.creatorIntro}>
                <span className={s.creatorMark}>
                  <WandSparkles size={22} strokeWidth={1.5} />
                </span>
                <div>
                  <span className={s.kicker}>VOTRE PROCHAINE CONVERSATION</span>
                  <h2 id="daily-creator-title">Une situation à essayer ?</h2>
                </div>
              </div>
              <div
                className={s.levels}
                role="group"
                aria-label="Niveau de la scène"
              >
                <span>Niveau</span>
                {LEVELS.map((value) => (
                  <ControlButton
                    key={value}
                    aria-pressed={level === value}
                    disabled={busy}
                    onClick={() => setLevel(value)}
                  >
                    {value}
                  </ControlButton>
                ))}
              </div>
            </div>
            <p className={s.creatorHelp}>
              Choisissez une idée dans la collection, ou imaginez votre propre
              scène.
            </p>
            <div className={s.createForm}>
              <label className={s.sceneInput}>
                <Search size={18} />
                <input
                  ref={creatorInput}
                  aria-label="Situation ou idée"
                  list="daily-french-scene-suggestions"
                  value={customTopic}
                  onChange={(event) => {
                    const value = event.target.value;
                    setCustomTopic(value);
                    setTopicSearch(value);
                    setVisibleCount(12);
                    setSelectedTopic(
                      TOPICS.find(
                        (topic) =>
                          topic.label.toLocaleLowerCase("fr") ===
                          value.trim().toLocaleLowerCase("fr"),
                      ) || null,
                    );
                  }}
                  maxLength={120}
                  placeholder="Ex. commander un plat sans gluten…"
                  autoComplete="off"
                  disabled={busy}
                />
                <datalist id="daily-french-scene-suggestions">
                  {TOPICS.map((topic) => (
                    <option key={topic.label} value={topic.label} />
                  ))}
                </datalist>
                {customTopic && (
                  <ControlButton
                    variant="icon"
                    tooltip="Effacer la situation"
                    onClick={() => {
                      setCustomTopic("");
                      setTopicSearch("");
                      setSelectedTopic(null);
                      creatorInput.current?.focus();
                    }}
                    disabled={busy}
                  >
                    <CloseIcon size={15} />
                  </ControlButton>
                )}
              </label>
              <ControlButton
                variant="primary"
                disabled={busy || !ready || customTopic.trim().length < 2}
                onClick={() =>
                  void createConversation(
                    customTopic.trim(),
                    selectedTopic?.category || "Sujet personnalisé",
                  )
                }
              >
                {busy ? (
                  <LoadingIcon size={16} className="spin" />
                ) : (
                  <AiIcon size={16} />
                )}
                {busy ? "Création en cours…" : "Créer cette scène"}
                <span className={s.buttonLevel}>{level}</span>
              </ControlButton>
            </div>
            <div className={s.creatorFoot}>
              <span>
                {selectedTopic ? (
                  <>
                    <CorrectIcon size={13} /> {selectedTopic.category} ·{" "}
                    {selectedTopic.label}
                  </>
                ) : (
                  <>
                    <Layers size={13} /> Un dialogue adapté à votre niveau, à
                    chaque création.
                  </>
                )}
              </span>
              <span>Votre progression sera enregistrée.</span>
            </div>
            {prompt && manualRequest && (
              <div className={s.manual}>
                <ManualExchange
                  prompt={prompt}
                  response={response}
                  setResponse={setResponse}
                  placeholder={'{"titleFrench":"…","turns":[…]}'}
                />
                <ControlButton
                  variant="primary"
                  disabled={busy || !response.trim()}
                  onClick={() =>
                    void createConversation(
                      manualRequest.topic,
                      manualRequest.category,
                      manualRequest.daily,
                      response,
                      manualRequest.level,
                    )
                  }
                >
                  <CorrectIcon size={16} />
                  {busy ? "Création…" : "Créer la conversation"}
                </ControlButton>
              </div>
            )}
          </section>
          <section className={s.catalog} aria-labelledby="daily-topics-title">
            <aside className={s.categoryRail}>
              <span className={s.kicker}>AU FIL DE VOTRE VIE</span>
              <nav aria-label="Filtrer les situations">
                <button
                  className={s.category}
                  aria-pressed={category === "Tous"}
                  onClick={() => {
                    setCategory("Tous");
                    setVisibleCount(12);
                  }}
                >
                  <Layers size={16} />
                  <span>Toutes les situations</span>
                  <small>{TOPICS.length}</small>
                </button>
                {TOPIC_CATEGORIES.map((value) => {
                  const Glyph = CATEGORIES[value].icon;
                  return (
                    <button
                      key={value}
                      className={s.category}
                      style={categoryStyle(value)}
                      aria-pressed={category === value}
                      onClick={() => {
                        setCategory(value);
                        setVisibleCount(12);
                      }}
                    >
                      <Glyph size={16} />
                      <span>{value}</span>
                      <small>
                        {
                          TOPICS.filter((topic) => topic.category === value)
                            .length
                        }
                      </small>
                    </button>
                  );
                })}
              </nav>
              <div className={s.railNote}>
                <BookOpen size={18} strokeWidth={1.4} />
                <p>
                  Un mot, une expression, un déclic.
                  <br />
                  Votre coach vous accompagne dans chaque échange.
                </p>
              </div>
            </aside>
            <div className={s.catalogBody}>
              <div className={s.sectionHeading}>
                <div>
                  <span className={s.kicker}>LA COLLECTION</span>
                  <h2 id="daily-topics-title">
                    {category === "Tous"
                      ? "De quoi voulez-vous parler ?"
                      : category}
                  </h2>
                </div>
                <span className={s.resultCount}>
                  {visibleTopics.length} situation
                  {visibleTopics.length === 1 ? "" : "s"}
                </span>
              </div>
              {topicSearch && (
                <div className={s.searchContext}>
                  <span>
                    Résultats pour <strong>{topicSearch}</strong>
                  </span>
                  <ControlButton
                    variant="quiet"
                    onClick={() => setTopicSearch("")}
                  >
                    <CloseIcon size={13} /> Tout afficher
                  </ControlButton>
                </div>
              )}
              <div className={s.topicGrid}>
                {visibleTopics.slice(0, visibleCount).map((topic) => {
                  const Glyph = topic.icon;
                  const selected = selectedTopic?.label === topic.label;
                  return (
                    <button
                      className={`${s.topicCard} ${selected ? s.topicSelected : ""}`}
                      style={categoryStyle(topic.category)}
                      key={topic.label}
                      aria-pressed={selected}
                      onClick={() => {
                        setSelectedTopic(topic);
                        setCustomTopic(topic.label);
                      }}
                    >
                      <div className={s.topicTop}>
                        <span className={s.sceneGlyph}>
                          <Glyph size={24} strokeWidth={1.5} />
                        </span>
                        <span className={s.topicArrow}>
                          {selected ? (
                            <CorrectIcon size={16} />
                          ) : (
                            <ContinueIcon size={16} />
                          )}
                        </span>
                      </div>
                      <span className={s.topicCategory}>{topic.category}</span>
                      <h3>{topic.label}</h3>
                      <span className={s.topicTag}>
                        {situationTag(topic.label)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {!visibleTopics.length && (
                <div className={s.empty}>
                  <Search size={28} strokeWidth={1.3} />
                  <h3>Votre idée mérite sa propre scène.</h3>
                  <p>
                    Aucune situation exacte dans la collection. Créez votre
                    dialogue à partir de la description ci-dessus.
                  </p>
                  <ControlButton
                    onClick={() => {
                      creatorInput.current?.focus();
                      creatorInput.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }}
                  >
                    <WandSparkles size={15} /> Personnaliser ma scène
                  </ControlButton>
                </div>
              )}
              {visibleTopics.length > visibleCount && (
                <div className={s.moreTopics}>
                  <span>
                    {Math.min(visibleCount, visibleTopics.length)} sur{" "}
                    {visibleTopics.length} situations
                  </span>
                  <ControlButton
                    onClick={() => setVisibleCount(visibleCount + 12)}
                  >
                    <AddIcon size={15} /> Voir plus de situations
                  </ControlButton>
                </div>
              )}
            </div>
          </section>
        </>
      ) : (
        <section
          className={s.library}
          id="historique"
          aria-labelledby="daily-history-title"
        >
          <div className={s.sectionHeading}>
            <div>
              <span className={s.kicker}>VOTRE BIBLIOTHÈQUE</span>
              <h2 id="daily-history-title">Vos conversations</h2>
              <p>
                Reprenez le fil, rejouez une scène ou essayez une autre version.
              </p>
            </div>
            <span className={s.resultCount}>
              {totalCount} conversation{totalCount === 1 ? "" : "s"}
            </span>
          </div>
          <div className={s.libraryToolbar}>
            <form className={s.librarySearch} onSubmit={searchHistory}>
              <Search size={17} />
              <input
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Un thème, un titre, une situation…"
                aria-label="Rechercher dans l’historique"
              />
              <ControlButton
                variant="icon"
                tooltip="Rechercher dans l’historique"
                type="submit"
              >
                <ContinueIcon size={17} />
              </ControlButton>
            </form>
            <ControlGroup aria-label="Options de la bibliothèque">
              <ControlButton
                variant="icon"
                tooltip="Filtres de la bibliothèque"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <OptionsIcon size={17} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Vue cartes"
                aria-pressed={historyView === "cards"}
                onClick={() => setHistoryView("cards")}
              >
                <Grid2X2 size={17} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Vue liste"
                aria-pressed={historyView === "list"}
                onClick={() => setHistoryView("list")}
              >
                <List size={17} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip={
                  selectionMode
                    ? "Annuler la sélection"
                    : "Sélectionner des conversations"
                }
                aria-pressed={selectionMode}
                onClick={() => {
                  setSelectionMode(!selectionMode);
                  setSelectedIds([]);
                }}
              >
                {selectionMode ? <CloseIcon size={17} /> : <CheckSquare size={17} />}
              </ControlButton>
            </ControlGroup>
          </div>
          {filtersOpen && (
            <div className={s.libraryFilters}>
              <div role="group" aria-label="Filtrer l’historique par niveau">
                <span>Niveau</span>
                {["Tous", ...LEVELS].map((value) => (
                  <Link
                    key={value}
                    href={historyUrl({ level: value, page: 1 })}
                    aria-current={historyLevel === value ? "true" : undefined}
                  >
                    {value}
                  </Link>
                ))}
              </div>
              <div role="group" aria-label="Filtrer l’historique par catégorie">
                <span>Situation</span>
                {["Tous", ...historyCategoryOptions].map((value) => (
                  <Link
                    key={value}
                    href={historyUrl({ category: value, page: 1 })}
                    aria-current={
                      historyCategory === value ? "true" : undefined
                    }
                  >
                    {value === "Tous" ? "Toutes" : value}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {selectionMode && (
            <div className={s.selectionBar}>
              <ControlButton
                variant="quiet"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === history.length
                      ? []
                      : history.map((item) => item.id),
                  )
                }
              >
                <CheckCheck size={15} />
                {selectedIds.length === history.length
                  ? "Tout désélectionner"
                  : "Tout sélectionner"}
              </ControlButton>
              <span aria-live="polite">
                {selectedIds.length} sélectionnée
                {selectedIds.length === 1 ? "" : "s"}
              </span>
              <ControlButton
                variant="icon"
                tooltip="Supprimer la sélection"
                disabled={!selectedIds.length || bulkDeleting}
                onClick={() => void deleteSelectedConversations()}
              >
                {bulkDeleting ? (
                  <LoadingIcon size={16} className="spin" />
                ) : (
                  <DeleteIcon size={16} />
                )}
              </ControlButton>
            </div>
          )}
          {history.length ? (
            <div
              role="region"
              aria-label="Historique des conversations"
              className={`${s.historyGrid} ${historyView === "list" ? s.listView : ""}`}
            >
              {history.map((item) => {
                const Glyph = sceneIcon(item.topic, item.category);
                const resume =
                  item.latestAttempt && !item.latestAttempt.completed;
                const href = `/daily-french/${item.id}${resume ? `?attemptId=${item.latestAttempt!.id}` : ""}`;
                return (
                  <article
                    className={`${s.historyCard} ${selectedIds.includes(item.id) ? s.historySelected : ""}`}
                    key={item.id}
                    style={categoryStyle(item.category)}
                  >
                    <div className={s.historyCardTop}>
                      <span className={s.sceneGlyph}>
                        <Glyph size={22} strokeWidth={1.5} />
                      </span>
                      <div>
                        <span className={s.topicCategory}>{item.category}</span>
                        <span className={s.cardLevel}>
                          {item.level} <i /> Version {item.version}
                        </span>
                      </div>
                      {selectionMode && (
                        <label className={s.selectBox}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={(event) =>
                              setSelectedIds((current) =>
                                event.target.checked
                                  ? [...current, item.id]
                                  : current.filter((id) => id !== item.id),
                              )
                            }
                            aria-label={`Sélectionner ${item.titleFrench}`}
                          />
                        </label>
                      )}
                      <span className={s.cardState}>
                        {item.latestAttempt?.completed ? (
                          <>
                            <CorrectIcon size={11} /> Terminée
                          </>
                        ) : resume ? (
                          <>
                            <DurationIcon size={11} /> En cours
                          </>
                        ) : (
                          "À découvrir"
                        )}
                      </span>
                    </div>
                    <div className={s.historyCopy}>
                      <h3>
                        <Link href={href}>{item.titleFrench}</Link>
                      </h3>
                      <p>{item.settingFrench}</p>
                    </div>
                    <div className={s.historyMeta}>
                      <span>
                        <DurationIcon size={12} />
                        {new Date(item.createdAt).toLocaleDateString("fr-FR", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                      <span>
                        {item.attemptCount} essai
                        {item.attemptCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    {resume && (
                      <div className={s.cardProgress}>
                        <progress
                          aria-label="Progression de la conversation"
                          value={item.latestAttempt!.answered}
                          max={item.latestAttempt!.turnCount}
                        />
                        <span>
                          {item.latestAttempt!.answered}/
                          {item.latestAttempt!.turnCount}
                        </span>
                      </div>
                    )}
                    <footer className={s.historyCardFooter}>
                      <span className={s.topicTag}>
                        {situationTag(`${item.topic} ${item.titleFrench}`)}
                      </span>
                      <div className={s.cardActions}>
                        <ControlGroup
                          aria-label={`Actions pour ${item.titleFrench}`}
                        >
                          <ControlButton
                            variant="icon"
                            tooltip="Rejouer avec les mêmes lignes"
                            onClick={() =>
                              router.push(`/daily-french/${item.id}?restart=1`)
                            }
                          >
                            <RestartIcon size={15} />
                          </ControlButton>
                          <ControlButton
                            variant="icon"
                            tooltip="Créer une nouvelle version"
                            disabled={busy}
                            onClick={() =>
                              void createConversation(
                                item.topic,
                                item.category,
                                false,
                                undefined,
                                item.level,
                              )
                            }
                          >
                            <WandSparkles size={15} />
                          </ControlButton>
                          <ControlButton
                            variant="icon"
                            tooltip={`Supprimer ${item.titleFrench}`}
                            disabled={deletingId === item.id || bulkDeleting}
                            onClick={() => void deleteConversation(item)}
                          >
                            {deletingId === item.id ? (
                              <LoadingIcon size={15} className="spin" />
                            ) : (
                              <DeleteIcon size={15} />
                            )}
                          </ControlButton>
                        </ControlGroup>
                        <ControlButton
                          variant="icon"
                          size="row"
                          emphasis
                          tooltip={
                            resume
                              ? "Reprendre la conversation"
                              : "Ouvrir la conversation"
                          }
                          onClick={() => router.push(href)}
                        >
                          <PlayIcon size={17} />
                        </ControlButton>
                      </div>
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={`${s.empty} ${s.libraryEmpty}`}>
              <span className={s.emptyGlyph}>
                <MessagesSquare size={34} strokeWidth={1.3} />
              </span>
              <h3>
                {initialSearch ||
                historyCategory !== "Tous" ||
                historyLevel !== "Tous"
                  ? "Aucune conversation trouvée."
                  : "Le premier échange commence avec vous."}
              </h3>
              <p>
                {initialSearch ||
                historyCategory !== "Tous" ||
                historyLevel !== "Tous"
                  ? "Essayez un autre thème ou ajustez les filtres."
                  : "Choisissez une situation. Vos conversations et vos progrès trouveront leur place ici."}
              </p>
              {initialSearch ||
              historyCategory !== "Tous" ||
              historyLevel !== "Tous" ? (
                <Link className={s.pillLink} href="/daily-french#historique">
                  <CloseIcon size={14} /> Effacer les filtres
                </Link>
              ) : (
                <ControlButton onClick={() => selectView("explore")}>
                  <Compass size={15} /> Explorer les situations
                </ControlButton>
              )}
            </div>
          )}
          {pageCount > 1 && (
            <nav className={s.pagination} aria-label="Pages de conversations">
              {page > 1 ? (
                <Link
                  className={s.pillLink}
                  href={historyUrl({ page: page - 1 })}
                >
                  <BackIcon size={14} /> Plus récent
                </Link>
              ) : (
                <span />
              )}
              <span>
                Page {page} sur {pageCount}
              </span>
              {page < pageCount ? (
                <Link
                  className={s.pillLink}
                  href={historyUrl({ page: page + 1 })}
                >
                  Plus ancien <ContinueIcon size={14} />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      )}
      {confirmDialog}
    </div>,
  );
}
