"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  AllCategoriesIcon,
  BackIcon,
  ContinueIcon,
  EssentialsIcon,
  GoIcon,
  HintIcon,
  LevelIcon,
  LoadingIcon,
  NextIcon,
  PlayIcon,
  PreviousIcon,
  QuestionsIcon,
  SearchIcon,
  SelectedIcon,
  StatusIcon,
  UpcomingIcon,
  WordIcon,
  essentialCategoryIcons,
  iconSize,
} from "@/components/ui/icons";
import { ErrorMessage, post } from "@/components/ui";
import { Confirmation } from "@/components/ui/Dialog";
import EssentialsQuiz from "@/components/vocabulary/EssentialsQuiz";
import NeighborhoodMap from "@/components/vocabulary/EssentialsMap";
import type { EssentialSession } from "@/components/vocabulary/essentials-quiz";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { EssentialsExamples, ReferenceLayout } from "@/components/vocabulary/EssentialsReference";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { EssentialCategory, EssentialTopic } from "@/lib/vocabulary-essentials";
import type { Provider } from "@/lib/ai/client";
import s from "./EssentialsHub.module.css";

type EssentialProgress = { startedAt: string; lastOpenedAt: string; learnedAt: string | null; lastScore: number | null; lastQuestionCount: number | null; lastPracticeAt: string | null };
type Topic = Omit<EssentialTopic, "drills"> & { drillCount: number };
type EssentialsData = { categories: { id: EssentialCategory; title: string; description: string }[]; topics: Topic[]; progress: Record<string, EssentialProgress>; activeSession: EssentialSession | null; otherRevisionActive: boolean };
type Level = "Tous" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

const LEVELS: Level[] = ["Tous", "A1", "A2", "B1", "B2", "C1", "C2"];
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
function normalizeSearch(value: string) { return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr"); }
function searchable(topic: Topic) { return normalizeSearch([topic.title, topic.summary, topic.lessonFrench, topic.lessonEnglish, ...(topic.searchTerms || []), ...topic.terms.flatMap((term) => [term.french, term.english]), ...topic.examples.flatMap((example) => [example.french, example.english])].join(" ")); }
function formatDate(value?: string | null) { return value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value)) : ""; }
const french = (text: string) => <InteractiveText text={text} className="" />;

/** Puts the open notion in the address without a server round trip, so Back returns to the shelf. */
function setTopicParam(id: string | null) {
  const query = new URLSearchParams(window.location.search);
  if (id) query.set("topic", id);
  else query.delete("topic");
  window.history.pushState(null, "", `/vocabulary?${query}`);
}

/**
 * Repères essentiels, rethought (12.9; the user: "Completely rethink"). Two places instead of a list
 * beside a pane: the shelf shows every notion at once, grouped by theme, as cards that say their
 * level and where you are with them; a notion opens as its own page at the full width, read top to
 * bottom (what to remember, the reference, examples), with its practice in its head and a way to the
 * next notion at its foot. The practice itself is the shared quiz, unchanged.
 */
export default function EssentialsHub() {
  const { provider, ready } = useAIProvider();
  const params = useSearchParams();
  const topicId = params.get("topic") || "";
  const [data, setData] = useState<EssentialsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EssentialCategory | "all">("all");
  const [level, setLevel] = useState<Level>("Tous");
  const [session, setSession] = useState<EssentialSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [aiCount, setAiCount] = useState<"5" | "10" | "20">("5");
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async (resume = true) => {
    setLoading(true);
    try {
      const response = await fetch("/api/vocabulary/essentials", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de charger les repères essentiels.");
      setData(result as EssentialsData);
      if (resume && result.activeSession) setSession(result.activeSession);
      else if (resume) setSession(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger le catalogue."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const topics = useMemo(() => data?.topics || [], [data]);
  const progressFor = (id: string) => data?.progress[id];
  const filtered = useMemo(() => topics.filter((topic) => (category === "all" || topic.category === category) && (level === "Tous" || topic.level === level || topic.terms.some((term) => term.level === level)) && (!query.trim() || searchable(topic).includes(normalizeSearch(query.trim())))), [topics, category, level, query]);
  const selected = topics.find((topic) => topic.id === topicId) || null;

  async function open(id: string | null) {
    setTopicParam(id);
    setError("");
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
    if (!id) return;
    try {
      const result = await post<{ progress: EssentialProgress }>("/api/vocabulary/essentials", { action: "openTopic", topicId: id });
      setData((current) => current ? { ...current, progress: { ...current.progress, [id]: result.progress } } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’ouvrir cette notion."); }
  }
  async function markLearned(topic: Topic, learned: boolean) {
    setError("");
    try {
      const result = await post<{ progress: EssentialProgress }>("/api/vocabulary/essentials", { action: "markLearned", topicId: topic.id, learned });
      setData((current) => current ? { ...current, progress: { ...current.progress, [topic.id]: result.progress } } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer votre progression."); }
  }
  async function startPractice(topic: Topic, source: "curated" | "ai") {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ session?: EssentialSession }>("/api/vocabulary/essentials", { action: "start", topicId: topic.id, source, count: Number(aiCount), provider: provider as Provider });
      if (!result.session) throw new Error("La séance n’a pas pu être préparée.");
      setSession(result.session);
      setData((current) => current ? { ...current, activeSession: result.session! } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de préparer les questions."); }
    finally { setBusy(false); }
  }
  async function closeSession() {
    if (!session || busy) return;
    setBusy(true); setError("");
    try {
      await post("/api/vocabulary/essentials", { action: "close", sessionId: session.id });
      setSession(null); setShowCloseDialog(false); await load(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de fermer la séance."); }
    finally { setBusy(false); }
  }

  if (loading && !data)
    return (
      <Surface as="section" material="panel" padding="none" className={s.loading} role="status">
        <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
        <span className={t.meta}>Préparation du catalogue…</span>
      </Surface>
    );

  return (
    <section className={s.root} aria-label="Repères essentiels de français" data-essentials-view={session ? "quiz" : selected ? "topic" : "shelf"}>
      <div ref={top} className={s.anchor} />
      {error && <ErrorMessage message={error} />}
      {session ? (
        <section className={s.session}>
          <EssentialsQuiz key={session.id} session={session} onExit={() => setShowCloseDialog(true)} onFinished={() => void load(false)} onBack={() => { setSession(null); void load(false); }} />
          <Confirmation open={showCloseDialog} destructive onCancel={() => { if (!busy) setShowCloseDialog(false); }} onConfirm={() => void closeSession()} title="Fermer cette séance ?" description="Votre progression actuelle ne sera pas ajoutée à l’historique. Vous pourrez reprendre cette notion plus tard." cancelLabel="Continuer la séance" confirmLabel="Fermer sans historique" />
        </section>
      ) : selected ? (
        <TopicPage
          key={selected.id}
          topic={selected}
          progress={progressFor(selected.id)}
          neighbours={neighbours(filtered.some((topic) => topic.id === selected.id) ? filtered : topics, selected.id)}
          busy={busy}
          practiceBlocked={!!data?.otherRevisionActive}
          aiReady={ready || provider === "manual"}
          aiCount={aiCount}
          setAiCount={setAiCount}
          onBack={() => void open(null)}
          onOpen={(id) => void open(id)}
          onLearned={(learned) => void markLearned(selected, learned)}
          onPractice={(source) => void startPractice(selected, source)}
        />
      ) : (
        <Shelf
          data={data}
          filtered={filtered}
          query={query}
          setQuery={setQuery}
          category={category}
          setCategory={setCategory}
          level={level}
          setLevel={setLevel}
          progressFor={progressFor}
          onOpen={(id) => void open(id)}
          onResume={() => data?.activeSession && setSession(data.activeSession)}
        />
      )}
    </section>
  );
}

function neighbours(list: Topic[], id: string) {
  const index = list.findIndex((topic) => topic.id === id);
  return { previous: index > 0 ? list[index - 1] : null, next: index >= 0 && index < list.length - 1 ? list[index + 1] : null };
}

/* ───────────── The shelf ───────────── */

function Shelf({ data, filtered, query, setQuery, category, setCategory, level, setLevel, progressFor, onOpen, onResume }: {
  data: EssentialsData | null;
  filtered: Topic[];
  query: string;
  setQuery: (value: string) => void;
  category: EssentialCategory | "all";
  setCategory: (value: EssentialCategory | "all") => void;
  level: Level;
  setLevel: (value: Level) => void;
  progressFor: (id: string) => EssentialProgress | undefined;
  onOpen: (id: string) => void;
  onResume: () => void;
}) {
  const topics = data?.topics || [];
  const learned = topics.filter((topic) => progressFor(topic.id)?.learnedAt).length;
  const groups = (data?.categories || []).map((item) => ({ ...item, topics: filtered.filter((topic) => topic.category === item.id) })).filter((group) => group.topics.length);
  const active = data?.activeSession;
  let index = 0;
  return (
    <>
      <Surface as="header" material="panel" padding="none" tint="vocabulary" className={`${s.shelfHead} motion-enter`} style={order(0)}>
        <div className={s.shelfTitle}>
          <RowMark icon={EssentialsIcon} tone="vocabulary" size="lg" />
          <div className={s.stack}>
            <h2 className={t.panelTitle}>Les repères essentiels</h2>
            <p className={`${t.meta} ${s.muted}`}>Nombres, dates, couleurs, mots de la maison… Ouvrez une notion, écoutez-la, puis vérifiez vos acquis.</p>
          </div>
          <dl className={s.tally} aria-label="Votre progression">
            <dt className={t.meta}>Notions apprises</dt>
            <dd>
              <span className={s.tallyValue}>{learned}</span>
              <span className={t.meta}> / {topics.length}</span>
            </dd>
          </dl>
        </div>
        {active && (
          <div className={s.resume}>
            <UpcomingIcon size={iconSize.md} aria-hidden="true" className={s.resumeMark} />
            <span className={s.stack}>
              <span className={t.label}>Une séance est en cours</span>
              <span className={`${t.meta} ${s.muted}`}>
                {active.meta.topicTitles?.[0]} · {active.questions.filter((question) => question.answer).length} / {active.questionCount} questions traitées
              </span>
            </span>
            <ControlButton variant="primary" size="row" icon={<PlayIcon size={iconSize.md} />} onClick={onResume}>
              Reprendre
            </ControlButton>
          </div>
        )}
        {data?.otherRevisionActive && !active && (
          <div className={s.resume}>
            <UpcomingIcon size={iconSize.md} aria-hidden="true" className={s.resumeMark} />
            <span className={`${t.meta} ${s.muted}`}>Une autre séance est en cours. Terminez-la ou fermez-la avant de commencer un nouvel entraînement.</span>
            <ControlLink href="/flashcards" icon={<GoIcon size={iconSize.md} />}>
              Ouvrir la séance
            </ControlLink>
          </div>
        )}
        <div className={s.find}>
          <SearchField label="Rechercher dans les repères essentiels" placeholder="Un mot, une notion ou une traduction…" value={query} onChange={(event) => setQuery(event.target.value)} className={s.search} />
          <Tabs<Level>
            label="Niveau"
            size="row"
            value={level}
            onChange={setLevel}
            items={LEVELS.map((item) => ({ id: item, label: item, ariaLabel: item === "Tous" ? "Tous les niveaux" : `Niveau ${item}`, icon: item === "Tous" ? <LevelIcon size={iconSize.sm} aria-hidden="true" /> : undefined }))}
          />
        </div>
        <ChipRow label="Filtrer par thème" className={s.themes}>
          <Chip selected={category === "all"} icon={<AllCategoriesIcon size={iconSize.sm} aria-hidden="true" />} count={topics.length} onClick={() => setCategory("all")}>
            Tout
          </Chip>
          {data?.categories.map((item) => {
            const Icon = essentialCategoryIcons[item.id] || EssentialsIcon;
            const count = topics.filter((topic) => topic.category === item.id).length;
            return (
              <Chip key={item.id} selected={category === item.id} icon={<Icon size={iconSize.sm} aria-hidden="true" />} count={count} onClick={() => setCategory(category === item.id ? "all" : item.id)}>
                {item.title}
              </Chip>
            );
          })}
        </ChipRow>
      </Surface>

      {groups.length ? (
        groups.map((group) => {
          const Icon = essentialCategoryIcons[group.id] || EssentialsIcon;
          return (
            <section key={group.id} className={s.group} aria-label={group.title}>
              <div className={s.groupHead}>
                <SectionHeading icon={Icon} tone="vocabulary">{group.title}</SectionHeading>
                <span className={`${t.meta} ${s.muted}`}>{group.description}</span>
              </div>
              <div className={s.cards}>
                {group.topics.map((topic) => (
                  <div key={topic.id} className="motion-enter motion-release" style={order(Math.min(index++, 12))}>
                    <TopicCard topic={topic} progress={progressFor(topic.id)} onOpen={() => onOpen(topic.id)} />
                  </div>
                ))}
              </div>
            </section>
          );
        })
      ) : (
        <Surface as="div" material="panel" padding="none" className={s.empty}>
          <RowMark icon={SearchIcon} tone="vocabulary" size="lg" />
          <h3 className={t.panelTitle}>Aucune notion trouvée</h3>
          <p className={`${t.meta} ${s.muted}`}>Essayez un autre mot ou retirez un filtre.</p>
        </Surface>
      )}
    </>
  );
}

function TopicCard({ topic, progress, onOpen }: { topic: Topic; progress?: EssentialProgress; onOpen: () => void }) {
  const Icon = essentialCategoryIcons[topic.category] || EssentialsIcon;
  const learned = !!progress?.learnedAt;
  const scored = progress?.lastScore !== null && progress?.lastScore !== undefined;
  return (
    <Surface as={SurfaceButton} material="panel" padding="none" className={`${s.card} ${learned ? s.learned : ""} motion-lift`} onClick={onOpen} data-topic={topic.id} aria-label={`${topic.title} · ${topic.level}${learned ? " · apprise" : ""}`}>
      <span className={s.cardTop}>
        <RowMark icon={Icon} tone="vocabulary" />
        <Badge>{topic.level}</Badge>
      </span>
      <span className={s.cardText}>
        <span className={s.cardTitle}>{topic.title}</span>
        <span className={`${t.meta} ${s.muted} ${s.clamp}`}>{topic.summary}</span>
      </span>
      <span className={s.cardFoot}>
        <span className={`${t.meta} ${s.state}`}>
          {learned ? (
            <><SelectedIcon size={iconSize.sm} aria-hidden="true" className={s.tick} /> Apprise</>
          ) : scored ? (
            <><QuestionsIcon size={iconSize.sm} aria-hidden="true" /> Dernier résultat {progress!.lastScore}/{progress!.lastQuestionCount ?? 0}</>
          ) : progress ? (
            <><StatusIcon size={iconSize.sm} aria-hidden="true" /> Commencée</>
          ) : (
            <><WordIcon size={iconSize.sm} aria-hidden="true" /> {topic.terms.length} mots</>
          )}
        </span>
        <span className={s.round} aria-hidden="true">
          <ContinueIcon size={iconSize.md} />
        </span>
      </span>
    </Surface>
  );
}

/* ───────────── A notion ───────────── */

function TopicPage({ topic, progress, neighbours: near, busy, practiceBlocked, aiReady, aiCount, setAiCount, onBack, onOpen, onLearned, onPractice }: {
  topic: Topic;
  progress?: EssentialProgress;
  neighbours: { previous: Topic | null; next: Topic | null };
  busy: boolean;
  practiceBlocked: boolean;
  aiReady: boolean;
  aiCount: "5" | "10" | "20";
  setAiCount: (value: "5" | "10" | "20") => void;
  onBack: () => void;
  onOpen: (id: string) => void;
  onLearned: (learned: boolean) => void;
  onPractice: (source: "curated" | "ai") => void;
}) {
  const Icon = essentialCategoryIcons[topic.category] || EssentialsIcon;
  const learned = !!progress?.learnedAt;
  return (
    <>
      <div className={s.crumbs}>
        <ControlButton variant="secondary" size="row" icon={<BackIcon size={iconSize.md} />} onClick={onBack}>
          Tous les repères
        </ControlButton>
      </div>
      <Surface as="header" material="panel" padding="none" tint="vocabulary" className={`${s.topicHead} motion-enter`} style={order(0)}>
        <div className={s.topicTitle}>
          <RowMark icon={Icon} tone="vocabulary" size="lg" />
          <div className={s.stack}>
            <span className={`${t.meta} ${s.kicker}`}>
              {topic.categoryLabel} <Badge>{topic.level}</Badge>
            </span>
            <h2 className={t.pageTitle}>{topic.title}</h2>
            <p className={`${t.body} ${s.muted}`}>{topic.summary}</p>
          </div>
        </div>
        <div className={s.practice}>
          <span className={`${t.meta} ${s.practiceLine}`}>
            {learned ? (
              <><SelectedIcon size={iconSize.sm} aria-hidden="true" className={s.tick} /> Apprise le {formatDate(progress?.learnedAt)}</>
            ) : progress?.lastPracticeAt ? (
              <>Dernier entraînement · {formatDate(progress.lastPracticeAt)}</>
            ) : (
              <>Apprenez d’abord, puis vérifiez vos acquis.</>
            )}
            {practiceBlocked && <> · Une autre séance est en cours : terminez-la avant de commencer.</>}
          </span>
          <span className={s.practiceActions}>
            <ControlButton variant={learned ? "quiet" : "secondary"} size="row" icon={<SelectedIcon size={iconSize.md} />} aria-pressed={learned} onClick={() => onLearned(!learned)}>
              {learned ? "Retirer le statut" : "Marquer comme appris"}
            </ControlButton>
            <ControlButton variant="primary" size="row" icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <PlayIcon size={iconSize.md} />} disabled={busy || practiceBlocked} onClick={() => onPractice("curated")}>
              Pratique guidée · {topic.drillCount} questions
            </ControlButton>
            <span className={s.aiPractice}>
              <Tabs<"5" | "10" | "20">
                label="Nombre de questions avec l’IA"
                size="row"
                value={aiCount}
                onChange={setAiCount}
                items={["5", "10", "20"].map((n) => ({ id: n as "5" | "10" | "20", label: n, ariaLabel: `${n} questions` }))}
              />
              <ControlButton variant="secondary" size="row" icon={<AiIcon size={iconSize.md} />} disabled={busy || practiceBlocked || !aiReady} onClick={() => onPractice("ai")}>
                Questions avec l’IA
              </ControlButton>
            </span>
          </span>
        </div>
      </Surface>

      <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(1)} aria-labelledby={`${topic.id}-remember`}>
        <SectionHeading icon={WordIcon} tone="vocabulary" as="h3">
          <span id={`${topic.id}-remember`}>À retenir</span>
        </SectionHeading>
        <p lang="fr" className={`${t.body} ${s.lesson}`}>{french(topic.lessonFrench)}</p>
        <p lang="en" className={`${t.meta} ${s.muted}`}>{topic.lessonEnglish}</p>
        <div className={s.tip}>
          <HintIcon size={iconSize.md} aria-hidden="true" className={s.tipMark} />
          <span className={s.stack}>
            <span className={t.label}>Repère utile</span>
            <span lang="fr" className={t.body}>{french(topic.tipFrench)}</span>
            <span lang="en" className={`${t.meta} ${s.muted}`}>{topic.tipEnglish}</span>
          </span>
        </div>
      </Surface>

      <ReferenceLayout topic={topic} order={2} />
      {topic.id === "espace-positions" && <NeighborhoodMap />}
      <EssentialsExamples topic={topic} order={3} />

      <nav className={s.pager} aria-label="Notions voisines">
        {near.previous ? (
          <SurfaceButton className={s.near} onClick={() => onOpen(near.previous!.id)}>
            <PreviousIcon size={iconSize.md} aria-hidden="true" />
            <span className={s.stack}>
              <span className={`${t.meta} ${s.muted}`}>Notion précédente</span>
              <span className={s.nearTitle}>{near.previous.title}</span>
            </span>
          </SurfaceButton>
        ) : <span />}
        {near.next && (
          <SurfaceButton className={`${s.near} ${s.nearNext}`} onClick={() => onOpen(near.next!.id)}>
            <span className={s.stack}>
              <span className={`${t.meta} ${s.muted}`}>Notion suivante</span>
              <span className={s.nearTitle}>{near.next.title}</span>
            </span>
            <NextIcon size={iconSize.md} aria-hidden="true" />
          </SurfaceButton>
        )}
      </nav>
    </>
  );
}
