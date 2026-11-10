"use client";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import QuotedText from "@/components/ui/QuotedText";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import SkillMark from "@/components/ui/SkillMark";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
import Tabs from "@/components/ui/Tabs";
import SearchField from "@/components/ui/SearchField";
import TextArea from "@/components/ui/TextArea";
import FilterGroup from "@/components/ui/FilterGroup";
import { RowMark } from "@/components/ui/SectionHeading";
import {
  AiIcon,
  AllCategoriesIcon,
  AlphabeticalIcon,
  CloseIcon,
  DeleteIcon,
  DisclosureIcon,
  GoIcon,
  KeywordIcon,
  LevelIcon,
  LoadingIcon,
  MyLessonsIcon,
  NextIcon,
  NotionIcon,
  OptionsIcon,
  PreviousIcon,
  RefreshIcon,
  SelectedIcon,
  SortIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { GRAMMAR_TOPICS, type GrammarCategory, type GrammarTopic } from "@/lib/grammar-topics";
import SelectionGlide from "@/components/ui/SelectionGlide";
import {
  GRAMMAR_CATEGORIES,
  LAB_LEVELS,
  filterLabTopics,
  topicTags,
} from "@/lib/grammar-lab/catalogue";
import type { LabHistoryPage, LabHistoryItem } from "@/lib/grammar-lab/history";
import { grammarCategoryIcons, grammarTypeIcon } from "./grammar-marks";
import s from "./LabWorkspace.module.css";

type Reference = {
  id: string;
  title: string;
  level: string;
  category: (typeof GRAMMAR_CATEGORIES)[number]["id"];
};

const categoryName = (id: string) =>
  GRAMMAR_CATEGORIES.find((c) => c.id === id)?.shortTitle;

export default function LabWorkspace({
  initialHistory,
  references,
  take,
}: {
  initialHistory: LabHistoryPage;
  references: Reference[];
  /** Design takes for the top of the page, compared live with the user (12.11): ?take=a or b. */
  take?: "a" | "b";
}) {
  const router = useRouter(),
    { provider, ready } = useAIProvider(),
    { confirm, confirmDialog } = useConfirmDialog();
  const [topic, setTopic] = useState(""),
    [selected, setSelected] = useState<GrammarTopic | null>(null),
    [level, setLevel] = useState("B1"),
    [context, setContext] = useState(""),
    [contextOpen, setContextOpen] = useState(false),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("all"),
    [catalogueLevel, setCatalogueLevel] = useState("all"),
    [sort, setSort] = useState<"level" | "az">("level"),
    [creating, setCreating] = useState(false),
    [createError, setCreateError] = useState(""),
    [shelfOpen, setShelfOpen] = useState(false);
  const [history, setHistory] = useState(initialHistory),
    [historyQuery, setHistoryQuery] = useState(""),
    [historyCategory, setHistoryCategory] = useState(""),
    [historyLevel, setHistoryLevel] = useState(""),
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
            category: historyCategory || "all",
            level: historyLevel || "all",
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
  function clearTopic() {
    setTopic("");
    setSelected(null);
    setQuery("");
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
  const SelectedMark = selected ? grammarTypeIcon(selected.type) : AiIcon;
  const levelBadge = (l: string) => <span className={s.levelTag}>{l}</span>;
  const pageHead = (
      <header className={s.pageHead}>
        <div className={s.headCopy}>
          <span className={s.kicker}>
            <SkillMark skill="grammar" size="md" />
            <span className={`${t.label} ${s.onWash}`}>Votre atelier</span>
            <Badge>Aperçu</Badge>
          </span>
          <h1 className={t.pageTitle}>Grammaire</h1>
          <p className={t.meta}>Une notion à explorer. Une leçon à garder.</p>
        </div>
        <ControlLink
          href="#mes-lecons"
          icon={<MyLessonsIcon size={iconSize.md} aria-hidden="true" />}
        >
          Mes leçons
          <span className={s.count}>{history.allTotal}</span>
        </ControlLink>
      </header>
  );
  const topicField = (
    <>
<SearchField
              label="Votre sujet"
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
            >
              {topic && (
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Effacer le sujet"
                  disabled={creating}
                  onClick={clearTopic}
                >
                  <CloseIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </SearchField>
    </>
  );
  const selectionBlock = (
    <>
<div
              className={`${s.selection} motion-fade-in`}
              key={selected?.id || (topic.trim().length >= 2 ? "custom" : "empty")}
              aria-live="polite"
            >
              {topic.trim().length >= 2 ? (
                <>
                  <span className={s.selectionLabel}>
                    <RowMark icon={SelectedMark} tone="grammar" />
                    <span className={t.label}>
                      {selected ? "Notion choisie" : "Sujet personnalisé"}
                    </span>
                    {selected && <span className={s.levelTag}>{selected.level}</span>}
                  </span>
                  <h3 className={s.selectionTitle}>
                    <QuotedText text={selected?.title || topic} />
                  </h3>
                  {selected ? (
                    <>
                      <p className={t.meta}>{selected.description}</p>
                      <div className={s.tags}>
                        {topicTags(selected).map((tg) => (
                          <Badge key={tg}>{tg}</Badge>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className={t.meta}>
                      Votre leçon sera construite autour de cette question, même
                      si elle ne figure pas au catalogue.
                    </p>
                  )}
                </>
              ) : (
                <div className={s.emptySelection}>
                  <RowMark icon={NotionIcon} tone="grammar" size="lg" />
                  <strong className={s.emptyTitle}>
                    Un point de départ, à votre rythme.
                  </strong>
                  <p className={t.meta}>
                    Explorez les notions à droite ou partez d’une phrase qui
                    vous pose question.
                  </p>
                </div>
              )}
            </div>
    </>
  );
  const levelBlock = (
    <>
<div className={s.levelControl}>
              <span className={t.label} id="lab-level-label">
                Niveau de la leçon
              </span>
              <div className={s.levelChoices} role="group" aria-labelledby="lab-level-label">
                {LAB_LEVELS.map((l) => (
                  <Chip
                    key={l}
                    selected={level === l}
                    disabled={creating}
                    aria-label={`Niveau ${l}`}
                    onClick={() => setLevel(l)}
                  >
                    {l}
                  </Chip>
                ))}
              </div>
            </div>
    </>
  );
  const contextBlock = (
    <>
<div className={s.context}>
              <ControlButton
                variant="quiet"
                size="row"
                icon={<OptionsIcon size={iconSize.md} aria-hidden="true" />}
                aria-expanded={contextOpen}
                aria-controls="lab-context-panel"
                className={s.contextToggle}
                onClick={() => setContextOpen((o) => !o)}
              >
                Préciser mon besoin
                <DisclosureIcon
                  size={iconSize.sm}
                  aria-hidden="true"
                  className={s.disclosure}
                  data-open={contextOpen || undefined}
                />
              </ControlButton>
              {contextOpen && (
                <div id="lab-context-panel" className="motion-unfold">
                  <TextArea
                    id="lab-context"
                    label="Une situation ou une difficulté précise"
                    disabled={creating}
                    value={context}
                    onChange={(e) => setContext(e.target.value)}
                    maxLength={1200}
                    rows={3}
                    placeholder="Ex. : choisir un pronom avec deux verbes…"
                  />
                </div>
              )}
            </div>
    </>
  );
  const createBlock = (
    <>
<ControlButton
              type="submit"
              variant="primary"
              size="comfortable"
              className={s.create}
              disabled={!ready || creating || topic.trim().length < 2}
              icon={
                creating ? (
                  <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
                ) : (
                  <AiIcon size={iconSize.md} aria-hidden="true" />
                )
              }
            >
              {creating ? "Préparation de la leçon…" : "Créer ma leçon"}
            </ControlButton>
            {creating && (
              <p role="status" className={t.meta}>
                Rédaction et relecture en cours. Retrouvez l’avancement dans la
                file IA.
              </p>
            )}
            {createError && (
              <p role="alert" className={s.error}>
                {createError}
              </p>
            )}
    </>
  );
  const categoryChips = (
    <>
<div
            className={s.categories}
            role="group"
            aria-label="Catégories de grammaire"
          >
            <Chip
              selected={category === "all"}
              icon={<AllCategoriesIcon size={iconSize.sm} aria-hidden="true" />}
              onClick={() => setCategory("all")}
            >
              Tout
            </Chip>
            {GRAMMAR_CATEGORIES.map((c) => {
              const Icon = grammarCategoryIcons[c.id];
              return (
                <Chip
                  key={c.id}
                  selected={category === c.id}
                  icon={<Icon size={iconSize.sm} aria-hidden="true" />}
                  count={GRAMMAR_TOPICS.filter((tp) => tp.category === c.id).length}
                  onClick={() => setCategory(c.id)}
                >
                  {c.shortTitle}
                </Chip>
              );
            })}
          </div>
    </>
  );
  const catalogueTools = (
    <>
<div className={s.tools}>
            <Tabs
              label="Niveau des notions"
              value={catalogueLevel}
              onChange={setCatalogueLevel}
              size="row"
              items={[
                { id: "all", label: "Tous", icon: <LevelIcon size={iconSize.sm} aria-hidden="true" /> },
                ...LAB_LEVELS.map((l) => ({ id: l, label: l })),
              ]}
            />
            <Tabs
              label="Ordre des notions"
              value={sort}
              onChange={setSort}
              size="row"
              items={[
                { id: "level", label: "Par niveau", icon: <LevelIcon size={iconSize.sm} aria-hidden="true" /> },
                { id: "az", label: "A–Z", ariaLabel: "Ordre alphabétique", icon: <AlphabeticalIcon size={iconSize.sm} aria-hidden="true" /> },
              ]}
            />
          </div>
    </>
  );
  const catalogueResults = (
    <>
<div className={s.resultsHead}>
            <span className={t.label}>
              {category === "all"
                ? "Toutes les notions"
                : GRAMMAR_CATEGORIES.find((c) => c.id === category)?.title}
            </span>
            <span className={`${t.meta} ${s.resultCount}`}>
              {topics.length} résultat{topics.length === 1 ? "" : "s"}
              {query && (
                <>
                  {" "}pour <strong className={s.query}>{query}</strong>
                  <ControlButton
                    variant="icon"
                    size="inline"
                    tooltip="Réinitialiser la recherche de notions"
                    onClick={() => setQuery("")}
                  >
                    <CloseIcon size={iconSize.xs} />
                  </ControlButton>
                </>
              )}
            </span>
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
                    <h3 className={s.groupHead}>
                      {levelBadge(group.level)}
                      <span className={t.meta}>{group.topics.length} notions</span>
                    </h3>
                  )}
                  <div className={s.topicGrid}>
                    {group.topics.map((item, i) => {
                      const Icon = grammarTypeIcon(item.type);
                      const chosen = selected?.id === item.id;
                      return (
                        <SurfaceButton
                          key={item.id}
                          data-topic-id={item.id}
                          className={`${s.topic} motion-enter`}
                          aria-pressed={chosen}
                          disabled={creating}
                          style={{ "--motion-order": Math.min(i, 8) } as CSSProperties}
                          onClick={() => choose(item)}
                        >
                          <RowMark icon={Icon} tone="grammar" />
                          <span className={s.topicCopy}>
                            <span className={s.topicTitle}>{item.title}</span>
                            <span className={s.topicText}>{item.description}</span>
                            <span className={s.topicMeta}>
                              <span className={s.topicCategory}>
                                {categoryName(item.category)}
                              </span>
                              {sort === "az" && levelBadge(item.level)}
                              {topicTags(item)
                                .slice(0, 2)
                                .map((tg) => (
                                  <span key={tg} className={s.tag}>{tg}</span>
                                ))}
                            </span>
                          </span>
                          <span className={s.topicGo} aria-hidden="true">
                            {chosen ? (
                              <SelectedIcon size={iconSize.md} />
                            ) : (
                              <NextIcon size={iconSize.md} />
                            )}
                          </span>
                        </SurfaceButton>
                      );
                    })}
                  </div>
                </section>
              ))}
              {topics.length === 0 && (
                <div className={s.empty}>
                  <RowMark icon={AiIcon} tone="grammar" size="lg" />
                  <h3 className={s.emptyTitle}>Votre sujet sort du catalogue ?</h3>
                  <p className={t.meta}>
                    Créez une leçon personnalisée depuis le panneau de
                    préparation.
                  </p>
                  <ControlButton
                    size="row"
                    icon={<AllCategoriesIcon size={iconSize.md} aria-hidden="true" />}
                    onClick={() => {
                      setCategory("all");
                      setCatalogueLevel("all");
                      setQuery("");
                    }}
                  >
                    Revoir toutes les notions
                  </ControlButton>
                </div>
              )}
            </div>
          </div>
    </>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void create();
  };
  return (
    <div className={s.workspace} data-grammar-lab="workspace" data-take={take || undefined}>
      <PageWash skill="grammar" />
      {take !== "a" && pageHead}
      {take === "a" ? (
        <>
          <Surface
            as="section"
            id="lab-composer"
            material="panel"
            padding="none"
            tint="grammar"
            className={`${s.ask} motion-enter`}
          >
            <form className={s.askForm} onSubmit={submit}>
              <div className={s.askTop}>
                <span className={s.kicker}>
                  <SkillMark skill="grammar" size="md" />
                  <h1 className={s.askBrand}>Grammaire</h1>
                  <Badge>Aperçu</Badge>
                </span>
                <ControlLink
                  href="#mes-lecons"
                  icon={<MyLessonsIcon size={iconSize.md} aria-hidden="true" />}
                >
                  Mes leçons
                  <span className={s.count}>{history.allTotal}</span>
                </ControlLink>
              </div>
              <div className={s.askHead}>
                <h2 className={s.askTitle}>Que souhaitez-vous éclaircir ?</h2>
                <p className={t.meta}>
                  Choisissez une notion dans le catalogue ou décrivez votre propre sujet.
                </p>
              </div>
              <div className={s.askRow}>
                <div className={s.askField}>{topicField}</div>
                <div className={s.askLevel}>
                  <Tabs
                    label="Votre niveau"
                    value={level}
                    onChange={(l) => !creating && setLevel(l)}
                    size="row"
                    items={LAB_LEVELS.map((l) => ({ id: l, label: l }))}
                  />
                </div>
                <div className={s.askCreate}>{createBlock}</div>
              </div>
              {topic.trim().length >= 2 && (
                <div className={s.askSelection}>{selectionBlock}</div>
              )}
              {contextBlock}
            </form>
          </Surface>
          <Surface
            as="div"
            material="panel"
            padding="none"
            className={`${s.catalogue} ${s.catalogueWide} motion-enter`}
            style={{ "--motion-order": 1 } as CSSProperties}
          >
            <header className={s.catalogueHead}>
              <h2 className={t.panelTitle}>Explorer les notions</h2>
              <Badge>{GRAMMAR_TOPICS.length} notions</Badge>
            </header>
            {categoryChips}
            {catalogueTools}
            {catalogueResults}
          </Surface>
        </>
      ) : take === "b" ? (
        <>
          <div
            className={s.categoryTiles}
            role="group"
            aria-label="Catégories de grammaire"
          >
            <SelectionGlide watch={category} />
            {[
              {
                id: "all",
                shortTitle: "Tout",
                description: "Toutes les notions du catalogue, de A1 à C2.",
              },
              ...GRAMMAR_CATEGORIES,
            ].map((c, i) => {
              const Icon =
                c.id === "all"
                  ? AllCategoriesIcon
                  : grammarCategoryIcons[c.id as GrammarCategory];
              return (
                <SurfaceButton
                  key={c.id}
                  aria-pressed={category === c.id}
                  className={`${s.categoryTile} motion-enter`}
                  style={{ "--motion-order": i } as CSSProperties}
                  onClick={() => setCategory(c.id)}
                >
                  <span className={s.tileTop}>
                    <RowMark icon={Icon} tone="grammar" />
                    <span className={s.tileName}>{c.shortTitle}</span>
                    <span className={s.tileCount}>
                      {c.id === "all"
                        ? GRAMMAR_TOPICS.length
                        : GRAMMAR_TOPICS.filter((tp) => tp.category === c.id).length}
                    </span>
                  </span>
                  <span className={s.tileText}>{c.description}</span>
                </SurfaceButton>
              );
            })}
          </div>
          <section
            className={s.explorerB}
            aria-label="Préparer et explorer une leçon"
          >
            <Surface
              as="div"
              material="panel"
              padding="none"
              className={`${s.catalogue} motion-enter`}
              style={{ "--motion-order": 2 } as CSSProperties}
            >
              <div className={s.toolbarB}>
                <div className={s.askField}>{topicField}</div>
                {catalogueTools}
              </div>
              {catalogueResults}
            </Surface>
            <Surface
              as="aside"
              id="lab-composer"
              material="panel"
              padding="none"
              tint="grammar"
              className={`${s.composer} motion-enter`}
              style={{ "--motion-order": 3 } as CSSProperties}
            >
              <div className={s.panelHead}>
                <h2 className={t.panelTitle}>Votre leçon</h2>
                <p className={t.meta}>
                  Une notion du catalogue, ou le sujet tapé dans la recherche.
                </p>
              </div>
              <form className={s.form} onSubmit={submit}>
                {selectionBlock}
                {levelBlock}
                {contextBlock}
                {createBlock}
              </form>
            </Surface>
          </section>
        </>
      ) : (
        <section
          className={s.explorer}
          aria-label="Préparer et explorer une leçon"
        >
          <Surface
            as="aside"
            id="lab-composer"
            material="panel"
            padding="none"
            tint="grammar"
            className={`${s.composer} motion-enter`}
          >
            <div className={s.panelHead}>
              <h2 className={t.panelTitle}>Que souhaitez-vous éclaircir ?</h2>
              <p className={t.meta}>
                Choisissez une notion ou décrivez votre propre sujet.
              </p>
            </div>
            <form className={s.form} onSubmit={submit}>
              {topicField}
              {selectionBlock}
              {levelBlock}
              {contextBlock}
              {createBlock}
            </form>
          </Surface>
          <Surface
            as="div"
            material="panel"
            padding="none"
            className={`${s.catalogue} motion-enter`}
            style={{ "--motion-order": 1 } as CSSProperties}
          >
            <header className={s.catalogueHead}>
              <h2 className={t.panelTitle}>Explorer les notions</h2>
              <Badge>{GRAMMAR_TOPICS.length} notions</Badge>
            </header>
            {categoryChips}
            {catalogueTools}
            {catalogueResults}
          </Surface>
        </section>
      )}
      <Surface
        as="section"
        material="panel"
        padding="none"
        id="mes-lecons"
        className={`${s.history} motion-enter`}
        style={{ "--motion-order": 2 } as CSSProperties}
        aria-labelledby="lab-history-title"
      >
        <header className={s.historyHead}>
          <RowMark icon={MyLessonsIcon} tone="grammar" size="lg" />
          <div className={s.historyTitle}>
            <h2 id="lab-history-title" className={t.panelTitle}>
              Mes leçons <span className={s.count}>{history.allTotal}</span>
            </h2>
            <p className={t.meta}>Vos créations et leurs versions, au même endroit.</p>
          </div>
        </header>
        <div className={s.filters}>
          <SearchField
            label="Rechercher dans mes leçons"
            className={s.historySearch}
            value={historyQuery}
            onChange={(e) => {
              setHistoryQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Titre, sujet ou tag…"
          />
          <FilterGroup
            label="Catégorie"
            allLabel="Toutes les catégories"
            icon={<AllCategoriesIcon size={iconSize.md} aria-hidden="true" />}
            value={historyCategory}
            onChange={(v) => {
              setHistoryCategory(v);
              setPage(1);
            }}
            options={GRAMMAR_CATEGORIES.map((c) => {
              const Icon = grammarCategoryIcons[c.id];
              return {
                value: c.id,
                label: c.shortTitle,
                icon: <Icon size={iconSize.md} aria-hidden="true" />,
                colour: "var(--skill-grammar)",
              };
            })}
          />
          <FilterGroup
            label="Niveau"
            allLabel="Tous les niveaux"
            icon={<LevelIcon size={iconSize.md} aria-hidden="true" />}
            value={historyLevel}
            onChange={(v) => {
              setHistoryLevel(v);
              setPage(1);
            }}
            options={LAB_LEVELS.map((l) => ({ value: l, label: l, icon: levelBadge(l) }))}
          />
          <FilterGroup
            label="Tag"
            allLabel="Tous les tags"
            icon={<KeywordIcon size={iconSize.md} aria-hidden="true" />}
            value={tag}
            onChange={(v) => {
              setTag(v);
              setPage(1);
            }}
            options={[
              ...(tag && !history.tags.some((tg) => tg.label === tag)
                ? [{ value: tag, label: tag }]
                : []),
              ...history.tags.map((tg) => ({
                value: tg.label,
                label: `${tg.label} (${tg.count})`,
              })),
            ]}
          />
          <FilterGroup
            label="Ordre"
            allLabel="Plus récentes"
            icon={<SortIcon size={iconSize.md} aria-hidden="true" />}
            value={historySort === "recent" ? "" : historySort}
            onChange={(v) => {
              setHistorySort(v || "recent");
              setPage(1);
            }}
            options={[
              { value: "oldest", label: "Plus anciennes" },
              { value: "az", label: "Titre A–Z" },
            ]}
          />
        </div>
        {historyError && (
          <p role="alert" className={s.error}>
            {historyError}
            <ControlButton
              size="row"
              variant="quiet"
              icon={<RefreshIcon size={iconSize.md} aria-hidden="true" />}
              onClick={() => setRefresh((n) => n + 1)}
            >
              Actualiser
            </ControlButton>
          </p>
        )}
        <div className={s.rows} aria-busy={loading}>
          {history.items.map((item, i) => {
            const Icon = grammarCategoryIcons[item.category];
            return (
              <article
                className={`${s.row} motion-enter`}
                key={`${item.id}-${item.revisionId}`}
                data-history-lesson={item.id}
                style={{ "--motion-order": Math.min(i, 8) } as CSSProperties}
              >
                <SurfaceButton className={s.rowLink} href={`/grammar-lab/${item.id}`}>
                  <RowMark icon={Icon} tone="grammar" />
                  <span className={s.rowCopy}>
                    <span className={s.rowTitle}>{item.title}</span>
                    <span className={s.rowMeta}>
                      {levelBadge(item.level)}
                      <span>{categoryName(item.category)}</span>
                      <span>Version {item.number}</span>
                      {item.tags[0] && (
                        <span className={s.mobileTag}>{item.tags[0]}</span>
                      )}
                    </span>
                  </span>
                </SurfaceButton>
                <div className={s.rowTags}>
                  {item.tags.slice(0, 2).map((tg) => (
                    <Chip
                      key={tg}
                      className={s.rowTag}
                      selected={tag === tg}
                      title={tg}
                      aria-label={`Filtrer par le tag ${tg}`}
                      onClick={() => {
                        setTag(tg);
                        setPage(1);
                      }}
                    >
                      {tg}
                    </Chip>
                  ))}
                  {item.tags.length > 2 && (
                    <span className={t.meta} title={item.tags.slice(2).join(", ")}>
                      +{item.tags.length - 2}
                    </span>
                  )}
                </div>
                <time className={`${t.meta} ${s.rowDate}`} dateTime={item.updatedAt}>
                  {new Date(item.updatedAt).toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "short",
                  })}
                </time>
                <ControlGroup className={s.rowActions} aria-label={`Actions pour ${item.title}`}>
                  <ControlButton
                    variant="icon"
                    tooltip="Régénérer la leçon"
                    aria-label={`Régénérer ${item.title}`}
                    disabled={!ready || !!working[item.id]}
                    onClick={() => void regenerate(item)}
                  >
                    {working[item.id] === "regenerate" ? (
                      <LoadingIcon size={iconSize.md} className="motion-turn" />
                    ) : (
                      <RefreshIcon size={iconSize.md} />
                    )}
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    danger
                    tooltip="Supprimer la leçon"
                    aria-label={`Supprimer ${item.title}`}
                    disabled={!!working[item.id]}
                    onClick={() => void remove(item)}
                  >
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
              </article>
            );
          })}
          {!history.items.length && !loading && (
            <div className={s.empty}>
              <RowMark icon={NotionIcon} tone="grammar" size="lg" />
              <h3 className={s.emptyTitle}>
                {history.allTotal
                  ? "Aucune leçon pour ces filtres."
                  : "Vos leçons prendront place ici."}
              </h3>
              <p className={t.meta}>
                {history.allTotal
                  ? "Modifiez la recherche, la catégorie ou les tags."
                  : "Choisissez une notion ou créez votre propre sujet pour commencer."}
              </p>
            </div>
          )}
        </div>
        <footer className={s.historyFoot}>
          <span role="status" className={t.meta}>
            {loading
              ? "Actualisation…"
              : `${history.total} leçon${history.total === 1 ? "" : "s"}`}
          </span>
          <ControlGroup aria-label="Pages des leçons" className={s.pager}>
            <ControlButton
              variant="icon"
              tooltip="Page précédente"
              disabled={loading || history.page <= 1}
              onClick={() => setPage(history.page - 1)}
            >
              <PreviousIcon size={iconSize.md} />
            </ControlButton>
            <span className={`${t.meta} ${s.pageNumber}`}>
              {history.page} / {history.pageCount}
            </span>
            <ControlButton
              variant="icon"
              tooltip="Page suivante"
              disabled={loading || history.page >= history.pageCount}
              onClick={() => setPage(history.page + 1)}
            >
              <NextIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </footer>
      </Surface>
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={s.shelf}
        aria-labelledby="lab-shelf-title"
      >
        <SurfaceButton
          className={s.shelfHead}
          aria-expanded={shelfOpen}
          aria-controls="lab-shelf-list"
          onClick={() => setShelfOpen((o) => !o)}
        >
          <RowMark icon={NotionIcon} tone="grammar" />
          <span id="lab-shelf-title" className={s.shelfTitle}>
            Parcours de démonstration
          </span>
          <span className={s.count}>{references.length}</span>
          <DisclosureIcon
            size={iconSize.md}
            aria-hidden="true"
            className={s.disclosure}
            data-open={shelfOpen || undefined}
          />
        </SurfaceButton>
        {shelfOpen && (
          <div id="lab-shelf-list" className={`${s.shelfBody} motion-unfold`}>
            <p className={t.meta}>
              Des exemples prêts à ouvrir pour découvrir les différents formats de
              leçon.
            </p>
            <div className={s.shelfList}>
              {references.map((r) => {
                const Icon = grammarCategoryIcons[r.category];
                return (
                  <SurfaceButton key={r.id} href={`/grammar-lab/${r.id}`} className={s.shelfItem}>
                    <Icon size={iconSize.sm} aria-hidden="true" className={s.shelfIcon} />
                    {levelBadge(r.level)}
                    <span className={s.shelfName}>{r.title}</span>
                    <GoIcon size={iconSize.sm} aria-hidden="true" className={s.shelfGo} />
                  </SurfaceButton>
                );
              })}
            </div>
          </div>
        )}
      </Surface>
      {confirmDialog}
    </div>
  );
}

