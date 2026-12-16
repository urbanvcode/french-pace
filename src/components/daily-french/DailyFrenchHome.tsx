// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { type CSSProperties, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AiIcon,
  AllCategoriesIcon,
  BackIcon,
  CardsViewIcon,
  CloseIcon,
  ContinueIcon,
  DateIcon,
  DeleteIcon,
  DialogueIcon,
  ExploreIcon,
  HistoryIcon,
  LevelIcon,
  ListIcon,
  LoadingIcon,
  OptionsIcon,
  PlayIcon,
  RestartIcon,
  SearchIcon,
  SelectAllIcon,
  SelectManyIcon,
  SelectedIcon,
  StatusIcon,
  AddIcon,
  iconSize,
} from "@/components/ui/icons";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Chip, { ChipRow } from "@/components/ui/Chip";
import SearchField from "@/components/ui/SearchField";
import SelectionGlide from "@/components/ui/SelectionGlide";
import TickRing from "@/components/ui/TickRing";
import { ProgressBar } from "@/components/ui/Progress";
import { useGlide } from "@/lib/use-glide";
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
import DemoBadge from "@/components/ui/DemoBadge";
import s from "./DailyFrenchHome.module.css";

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

const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;
const slug = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, "-");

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
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [category, setCategory] = useState("Tous");
  const [view, setView] = useState<"explore" | "library">("explore");
  const [topicSearch, setTopicSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);
  const [filtersOpen, setFiltersOpen] = useState(
    historyCategory !== "Tous" || historyLevel !== "Tous",
  );
  const creatorInput = useRef<HTMLInputElement>(null);
  const topicGrid = useRef<HTMLDivElement>(null);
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
  const shownTopics = visibleTopics.slice(0, visibleCount);
  // Cards glide to their new place when a category or a search changes the collection.
  useGlide(topicGrid, "[data-topic]", shownTopics.map((topic) => topic.label).join("|"));
  const historyCategoryOptions = Array.from(
    new Set([...TOPIC_CATEGORIES, ...historyCategories]),
  ).sort((a, b) => a.localeCompare(b, "fr"));
  const filtered = !!initialSearch || historyCategory !== "Tous" || historyLevel !== "Tous";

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
        setManualRequest({ topic, category: topicCategory, daily, level: requestedLevel });
        setPrompt(result.prompt);
        selectView("explore");
        return;
      }
      if (!result.id) throw new Error("La conversation générée est incomplète. Réessayez.");
      router.push(`/daily-french/${result.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de générer cette conversation.");
    } finally {
      setBusy(false);
    }
  }

  function historyUrl(
    updates: { q?: string; category?: string; page?: number; level?: string } = {},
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
        message: "Cette conversation et ses essais enregistrés seront supprimés définitivement.",
        confirmLabel: "Supprimer la conversation",
        destructive: true,
      }))
    )
      return;
    setDeletingId(item.id);
    setError("");
    try {
      const result = await fetch(`/api/daily-french/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (!result.ok) {
        const body = await result.json().catch(() => ({}));
        throw new Error(body.error || "Impossible de supprimer cette conversation.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de supprimer cette conversation.");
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
          const result = await fetch(`/api/daily-french/${encodeURIComponent(item.id)}`, {
            method: "DELETE",
          });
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

  function chooseTopic(topic: Situation) {
    setSelectedTopic(topic);
    setCustomTopic(topic.label);
  }

  return formatQuotedNodes(
    <div className={s.studio} data-screen="daily-french">
      <PageWash />
      <header className={s.hero}>
        <div className={s.heroCopy}>
          <h1>
            Daily French<span className={s.titleDot}>.</span>
          </h1>
          <p>
            Les petits échanges font les grands progrès. Entrez dans une scène et trouvez les mots
            qui vous ressemblent.
          </p>
        </div>
        <div className={s.heroArt} aria-hidden="true">
          <span className={`${s.bubble} ${s.bubbleThem}`}>Bonjour, vous !</span>
          <span className={s.artMark}>
            <DialogueIcon size={iconSize.xl} />
          </span>
          <span className={`${s.bubble} ${s.bubbleYou}`}>À vous de jouer.</span>
        </div>
      </header>
      <div className={s.workspaceNav}>
        <Tabs
          label="Espace Daily French"
          size="row"
          value={view}
          onChange={selectView}
          items={[
            {
              id: "explore",
              label: (
                <>
                  <span className={s.wide}>Explorer les situations</span>
                  <span className={s.narrow}>Situations</span>
                </>
              ),
              ariaLabel: "Explorer les situations",
              icon: <ExploreIcon size={iconSize.md} aria-hidden="true" />,
            },
            {
              id: "library",
              label: (
                <>
                  <span className={s.wide}>Vos conversations</span>
                  <span className={s.narrow}>Conversations</span>
                </>
              ),
              ariaLabel: "Vos conversations",
              icon: <HistoryIcon size={iconSize.md} aria-hidden="true" />,
              count: totalCount,
            },
          ]}
        />
        <span className={s.navNote}>Une scène. Quelques minutes. Du français vivant.</span>
      </div>
      <ErrorMessage message={error} report="Daily French: preparation" />
      {view === "explore" ? (
        <>
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={`${s.creator} motion-enter`}
            aria-labelledby="daily-creator-title"
          >
            <div className={s.creatorHeading}>
              <span className={s.creatorMark}>
                <DialogueIcon size={iconSize.lg} />
              </span>
              <div className={s.creatorTitles}>
                <h2 id="daily-creator-title">Une situation à essayer ?</h2>
                <p>Choisissez une idée dans la collection, ou imaginez votre propre scène.</p>
              </div>
              <div className={s.levels}>
                <span className={s.levelsLabel}>
                  <LevelIcon size={iconSize.sm} aria-hidden="true" /> Niveau
                </span>
                <Tabs
                  label="Niveau de la scène"
                  size="row"
                  fill
                  value={level}
                  onChange={(next) => !busy && setLevel(next)}
                  items={LEVELS.map((value) => ({ id: value, label: value, disabled: busy }))}
                />
              </div>
            </div>
            <div className={s.createForm}>
              <SearchField
                ref={creatorInput}
                label="Situation ou idée"
                className={s.sceneInput}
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
              >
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
                    <CloseIcon size={iconSize.sm} />
                  </ControlButton>
                )}
              </SearchField>
              <ControlButton
                variant="primary"
                size="row"
                disabled={busy || !ready || customTopic.trim().length < 2}
                icon={
                  busy ? (
                    <LoadingIcon size={iconSize.md} className="spin" />
                  ) : (
                    <AiIcon size={iconSize.md} />
                  )
                }
                onClick={() =>
                  void createConversation(
                    customTopic.trim(),
                    selectedTopic?.category || "Sujet personnalisé",
                  )
                }
              >
                {busy ? "Création en cours…" : "Créer cette scène"}
                <span className={s.buttonLevel}>{level}</span>
              </ControlButton>
            </div>
            <div className={s.creatorFoot}>
              {selectedTopic ? (
                <span className={`${s.chosen} motion-fade-in`} style={categoryStyle(selectedTopic.category)}>
                  <SelectedIcon size={iconSize.sm} aria-hidden="true" />
                  {selectedTopic.category} · {selectedTopic.label}
                </span>
              ) : (
                <span>Un dialogue adapté à votre niveau, à chaque création.</span>
              )}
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
                  size="row"
                  disabled={busy || !response.trim()}
                  icon={<SelectedIcon size={iconSize.md} />}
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
                  {busy ? "Création…" : "Créer la conversation"}
                </ControlButton>
              </div>
            )}
          </Surface>
          <section className={s.catalog} aria-labelledby="daily-topics-title">
            <Surface as="aside" material="panel" padding="none" className={s.categoryRail}>
              <nav aria-label="Filtrer les situations" className={s.categoryList}>
                <SelectionGlide watch={category} />
                <SurfaceButton
                  className={s.category}
                  aria-pressed={category === "Tous"}
                  onClick={() => {
                    setCategory("Tous");
                    setVisibleCount(12);
                  }}
                >
                  <span className={s.categoryMark}>
                    <AllCategoriesIcon size={iconSize.md} aria-hidden="true" />
                  </span>
                  <span className={s.categoryName}>Toutes les situations</span>
                  <span className={s.categoryCount}>{TOPICS.length}</span>
                </SurfaceButton>
                {TOPIC_CATEGORIES.map((value) => {
                  const Glyph = CATEGORIES[value].icon;
                  return (
                    <SurfaceButton
                      key={value}
                      className={s.category}
                      style={categoryStyle(value)}
                      aria-pressed={category === value}
                      onClick={() => {
                        setCategory(value);
                        setVisibleCount(12);
                      }}
                    >
                      <span className={s.categoryMark}>
                        <Glyph size={iconSize.md} aria-hidden="true" />
                      </span>
                      <span className={s.categoryName}>{value}</span>
                      <span className={s.categoryCount}>
                        {TOPICS.filter((topic) => topic.category === value).length}
                      </span>
                    </SurfaceButton>
                  );
                })}
              </nav>
            </Surface>
            <div className={s.catalogBody}>
              <div className={s.sectionHeading}>
                <h2 id="daily-topics-title">
                  {category === "Tous" ? "De quoi voulez-vous parler ?" : category}
                </h2>
                <span className={s.resultCount}>
                  {visibleTopics.length} situation{visibleTopics.length === 1 ? "" : "s"}
                </span>
              </div>
              {topicSearch && (
                <div className={s.searchContext}>
                  <span>
                    <SearchIcon size={iconSize.sm} aria-hidden="true" /> Résultats pour{" "}
                    <strong>{topicSearch}</strong>
                  </span>
                  <ControlButton
                    variant="quiet"
                    size="row"
                    icon={<CloseIcon size={iconSize.sm} />}
                    onClick={() => setTopicSearch("")}
                  >
                    Tout afficher
                  </ControlButton>
                </div>
              )}
              <div className={s.topicGrid} ref={topicGrid}>
                {shownTopics.map((topic, index) => {
                  const Glyph = topic.icon;
                  const selected = selectedTopic?.label === topic.label;
                  const tag = situationTag(topic.label);
                  return (
                    <div
                      key={topic.label}
                      id={`topic-${slug(topic.label)}`}
                      data-topic
                      className={`${s.place} motion-enter`}
                      style={order(Math.min(index, 11))}
                    >
                      <Surface
                        as={SurfaceButton}
                        material="panel"
                        padding="none"
                        tint="own"
                        className={s.topicCard}
                        style={categoryStyle(topic.category)}
                        aria-pressed={selected}
                        onClick={() => chooseTopic(topic)}
                      >
                        <Glyph className={s.motif} aria-hidden="true" />
                        <span className={s.topicTop}>
                          <span className={s.sceneGlyph}>
                            <Glyph size={iconSize.lg} aria-hidden="true" />
                          </span>
                          {selected && (
                            <span className={`${s.topicChosen} motion-mark`}>
                              <SelectedIcon size={iconSize.lg} aria-hidden="true" />
                            </span>
                          )}
                        </span>
                        <span className={s.topicTitle}>{topic.label}</span>
                        <span className={s.topicMeta}>
                          <span className={s.topicCategory}>{topic.category}</span>
                          {tag && tag !== topic.category && <span>{tag}</span>}
                        </span>
                      </Surface>
                    </div>
                  );
                })}
              </div>
              {!visibleTopics.length && (
                <Surface material="panel" padding="none" className={`${s.empty} motion-enter`}>
                  <span className={s.emptyGlyph}>
                    <SearchIcon size={iconSize.xl} aria-hidden="true" />
                  </span>
                  <h3>Votre idée mérite sa propre scène.</h3>
                  <p>
                    Aucune situation exacte dans la collection. Créez votre dialogue à partir de la
                    description ci-dessus.
                  </p>
                  <ControlButton
                    size="row"
                    icon={<AiIcon size={iconSize.md} />}
                    onClick={() => {
                      creatorInput.current?.focus();
                      creatorInput.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                  >
                    Personnaliser ma scène
                  </ControlButton>
                </Surface>
              )}
              {visibleTopics.length > visibleCount && (
                <div className={s.moreTopics}>
                  <span>
                    {Math.min(visibleCount, visibleTopics.length)} sur {visibleTopics.length}{" "}
                    situations
                  </span>
                  <ControlButton
                    size="row"
                    icon={<AddIcon size={iconSize.md} />}
                    onClick={() => setVisibleCount(visibleCount + 12)}
                  >
                    Voir plus de situations
                  </ControlButton>
                </div>
              )}
            </div>
          </section>
        </>
      ) : (
        <section className={s.library} id="historique" aria-labelledby="daily-history-title">
          <div className={s.sectionHeading}>
            <div>
              <h2 id="daily-history-title">Vos conversations</h2>
              <p>Reprenez le fil, rejouez une scène ou essayez une autre version.</p>
            </div>
            <span className={s.resultCount}>
              {totalCount} conversation{totalCount === 1 ? "" : "s"}
            </span>
          </div>
          <div className={s.libraryToolbar}>
            <form className={s.librarySearch} onSubmit={searchHistory} role="search">
              <SearchField
                label="Rechercher dans l’historique"
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Un thème, un titre, une situation…"
              >
                <ControlButton variant="icon" tooltip="Rechercher dans l’historique" type="submit">
                  <ContinueIcon size={iconSize.md} />
                </ControlButton>
              </SearchField>
            </form>
            <ControlGroup aria-label="Options de la bibliothèque">
              <ControlButton
                variant="icon"
                tooltip="Filtres de la bibliothèque"
                aria-expanded={filtersOpen}
                aria-pressed={filtersOpen}
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <OptionsIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Vue cartes"
                aria-pressed={historyView === "cards"}
                onClick={() => setHistoryView("cards")}
              >
                <CardsViewIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Vue liste"
                aria-pressed={historyView === "list"}
                onClick={() => setHistoryView("list")}
              >
                <ListIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip={selectionMode ? "Annuler la sélection" : "Sélectionner des conversations"}
                aria-pressed={selectionMode}
                onClick={() => {
                  setSelectionMode(!selectionMode);
                  setSelectedIds([]);
                }}
              >
                {selectionMode ? <CloseIcon size={iconSize.md} /> : <SelectManyIcon size={iconSize.md} />}
              </ControlButton>
            </ControlGroup>
          </div>
          {filtersOpen && (
            <Surface material="panel" padding="none" className={`${s.libraryFilters} motion-unfold`}>
              <div className={s.filterRow}>
                <span className={s.filterLabel}>
                  <LevelIcon size={iconSize.sm} aria-hidden="true" /> Niveau
                </span>
                <ChipRow label="Filtrer l’historique par niveau">
                  {["Tous", ...LEVELS].map((value) => (
                    <Chip
                      key={value}
                      selected={historyLevel === value}
                      onClick={() => router.push(historyUrl({ level: value, page: 1 }))}
                    >
                      {value}
                    </Chip>
                  ))}
                </ChipRow>
              </div>
              <div className={s.filterRow}>
                <span className={s.filterLabel}>
                  <AllCategoriesIcon size={iconSize.sm} aria-hidden="true" /> Situation
                </span>
                <ChipRow label="Filtrer l’historique par catégorie">
                  {["Tous", ...historyCategoryOptions].map((value) => {
                    const Glyph = CATEGORIES[value]?.icon;
                    return (
                      <Chip
                        key={value}
                        selected={historyCategory === value}
                        style={categoryStyle(value)}
                        className={s.categoryChip}
                        icon={Glyph ? <Glyph size={iconSize.sm} aria-hidden="true" /> : undefined}
                        onClick={() => router.push(historyUrl({ category: value, page: 1 }))}
                      >
                        {value === "Tous" ? "Toutes" : value}
                      </Chip>
                    );
                  })}
                </ChipRow>
              </div>
            </Surface>
          )}
          {selectionMode && (
            <Surface material="panel" padding="none" className={`${s.selectionBar} motion-unfold`}>
              <ControlButton
                variant="quiet"
                size="row"
                icon={<SelectAllIcon size={iconSize.md} />}
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === history.length ? [] : history.map((item) => item.id),
                  )
                }
              >
                {selectedIds.length === history.length ? "Tout désélectionner" : "Tout sélectionner"}
              </ControlButton>
              <span aria-live="polite" className={s.selectionCount}>
                {selectedIds.length} sélectionnée{selectedIds.length === 1 ? "" : "s"}
              </span>
              <ControlButton
                variant="icon"
                size="row"
                danger
                tooltip="Supprimer la sélection"
                disabled={!selectedIds.length || bulkDeleting}
                onClick={() => void deleteSelectedConversations()}
              >
                {bulkDeleting ? (
                  <LoadingIcon size={iconSize.md} className="spin" />
                ) : (
                  <DeleteIcon size={iconSize.md} />
                )}
              </ControlButton>
            </Surface>
          )}
          {history.length ? (
            <div
              role="region"
              aria-label="Historique des conversations"
              className={`${s.historyGrid} ${historyView === "list" ? s.listView : ""}`}
            >
              {history.map((item, index) => {
                const Glyph = sceneIcon(item.topic, item.category);
                const resume = !!item.latestAttempt && !item.latestAttempt.completed;
                const done = !!item.latestAttempt?.completed;
                const state = done ? "done" : resume ? "progress" : "new";
                const href = `/daily-french/${item.id}${resume ? `?attemptId=${item.latestAttempt!.id}` : ""}`;
                const chosen = selectedIds.includes(item.id);
                return (
                  <div key={item.id} className={`${s.place} motion-enter`} style={order(Math.min(index, 11))}>
                    <Surface
                      as="article"
                      material="panel"
                      padding="none"
                      tint="own"
                      data-state={state}
                      data-chosen={chosen || undefined}
                      className={s.historyCard}
                      style={categoryStyle(item.category)}
                      onClick={(event) => {
                        // The whole card opens the conversation; its own controls keep their clicks.
                        if ((event.target as HTMLElement).closest("a, button, label, input")) return;
                        if (selectionMode)
                          setSelectedIds((current) =>
                            current.includes(item.id)
                              ? current.filter((id) => id !== item.id)
                              : [...current, item.id],
                          );
                        else router.push(href);
                      }}
                    >
                      <Glyph className={s.motif} aria-hidden="true" />
                      <div className={s.historyCardTop}>
                        <span className={s.sceneGlyph}>
                          <Glyph size={iconSize.lg} aria-hidden="true" />
                        </span>
                        <span className={s.historyKind}>
                          <span className={s.topicCategory}>{item.category}</span>
                          <span className={s.cardLevel}>
                            {item.level} · Version {item.version}
                          </span>
                        </span>
                        {selectionMode ? (
                          <TickRing
                            checked={chosen}
                            label={`Sélectionner ${item.titleFrench}`}
                            tooltip={chosen ? "Retirer de la sélection" : "Ajouter à la sélection"}
                            onToggle={() =>
                              setSelectedIds((current) =>
                                chosen ? current.filter((id) => id !== item.id) : [...current, item.id],
                              )
                            }
                          />
                        ) : (
                          <span className={s.cardState}>
                            {done ? (
                              <>
                                <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Terminée
                              </>
                            ) : resume ? (
                              <>
                                <StatusIcon size={iconSize.sm} aria-hidden="true" /> En cours
                              </>
                            ) : (
                              <>
                                <ExploreIcon size={iconSize.sm} aria-hidden="true" /> À découvrir
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <div className={s.historyCopy}>
                        <h3>
                          <a
                            href={href}
                            onClick={(event) => {
                              event.preventDefault();
                              router.push(href);
                            }}
                          >
                            {item.titleFrench}
                          </a>
                        </h3>
                        <p>{item.settingFrench}</p>
                        <DemoBadge kind="dailyConversations" id={item.id} />
                      </div>
                      {resume && (
                        <div className={s.cardProgress}>
                          <span className={s.progressLabel}>
                            <span>
                              <strong>{item.latestAttempt!.answered}</strong> réplique
                              {item.latestAttempt!.answered === 1 ? "" : "s"} sur{" "}
                              {item.latestAttempt!.turnCount}
                            </span>
                            <span>
                              {Math.round(
                                (100 * item.latestAttempt!.answered) /
                                  Math.max(1, item.latestAttempt!.turnCount),
                              )}{" "}%
                            </span>
                          </span>
                          <ProgressBar
                            label="Progression de la conversation"
                            value={item.latestAttempt!.answered}
                            max={item.latestAttempt!.turnCount}
                            colour="var(--scene-color)"
                            arrive
                          />
                        </div>
                      )}
                      <footer className={s.historyCardFooter}>
                        <span className={s.historyMeta}>
                          <span>
                            <DateIcon size={iconSize.xs} aria-hidden="true" />
                            {new Date(item.createdAt).toLocaleDateString("fr-FR", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                          <span>
                            {item.attemptCount} essai{item.attemptCount === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className={s.cardActions}>
                          <ControlGroup
                            aria-label={`Actions pour ${item.titleFrench}`}
                            className={s.cardUtilities}
                          >
                            <ControlButton
                              variant="icon"
                              tooltip="Rejouer avec les mêmes lignes"
                              onClick={() => router.push(`/daily-french/${item.id}?restart=1`)}
                            >
                              <RestartIcon size={iconSize.md} />
                            </ControlButton>
                            <ControlButton
                              variant="icon"
                              tooltip="Créer une nouvelle version"
                              disabled={busy}
                              onClick={() =>
                                void createConversation(item.topic, item.category, false, undefined, item.level)
                              }
                            >
                              <AiIcon size={iconSize.md} />
                            </ControlButton>
                            <ControlButton
                              variant="icon"
                              danger
                              tooltip={`Supprimer ${item.titleFrench}`}
                              disabled={deletingId === item.id || bulkDeleting}
                              onClick={() => void deleteConversation(item)}
                            >
                              {deletingId === item.id ? (
                                <LoadingIcon size={iconSize.md} className="spin" />
                              ) : (
                                <DeleteIcon size={iconSize.md} />
                              )}
                            </ControlButton>
                          </ControlGroup>
                          <ControlButton
                            variant="icon"
                            size="row"
                            tinted={!done}
                            className={done ? s.actionQuiet : s.actionRound}
                            tooltip={
                              resume
                                ? "Reprendre la conversation"
                                : done
                                  ? "Revoir la conversation"
                                  : "Ouvrir la conversation"
                            }
                            onClick={() => router.push(href)}
                          >
                            <PlayIcon size={iconSize.md} />
                          </ControlButton>
                        </span>
                      </footer>
                    </Surface>
                  </div>
                );
              })}
            </div>
          ) : (
            <Surface material="panel" padding="none" className={`${s.empty} motion-enter`}>
              <span className={s.emptyGlyph}>
                <DialogueIcon size={iconSize.xl} aria-hidden="true" />
              </span>
              <h3>{filtered ? "Aucune conversation trouvée." : "Le premier échange commence avec vous."}</h3>
              <p>
                {filtered
                  ? "Essayez un autre thème ou ajustez les filtres."
                  : "Choisissez une situation. Vos conversations et vos progrès trouveront leur place ici."}
              </p>
              {filtered ? (
                <ControlLink href="/daily-french#historique" icon={<CloseIcon size={iconSize.sm} />}>
                  Effacer les filtres
                </ControlLink>
              ) : (
                <ControlButton
                  size="row"
                  icon={<ExploreIcon size={iconSize.md} />}
                  onClick={() => selectView("explore")}
                >
                  Explorer les situations
                </ControlButton>
              )}
            </Surface>
          )}
          {pageCount > 1 && (
            <nav className={s.pagination} aria-label="Pages de conversations">
              {page > 1 ? (
                <ControlLink href={historyUrl({ page: page - 1 })} icon={<BackIcon size={iconSize.sm} />}>
                  Plus récent
                </ControlLink>
              ) : (
                <span />
              )}
              <span>
                Page {page} sur {pageCount}
              </span>
              {page < pageCount ? (
                <ControlLink href={historyUrl({ page: page + 1 })} icon={<ContinueIcon size={iconSize.sm} />}>
                  Plus ancien
                </ControlLink>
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
