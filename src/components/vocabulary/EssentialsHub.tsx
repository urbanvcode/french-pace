// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import FilterGroup from "@/components/ui/FilterGroup";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  DisclosureIcon,
  EssentialsIcon,
  HintIcon,
  LevelIcon,
  LoadingIcon,
  PlayIcon,
  SearchIcon,
  SelectedIcon,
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
 * Repères essentiels, rethought (12.9). The user asked for a rethink, found separate pages "difficult
 * to navigate" and chose « Side list, always visible »: every notion in one slim list on the left,
 * grouped by theme (the open notion's theme unfolded, all of them while searching or filtering),
 * with the search, the level and the tally at its head; the open notion fills the right, read top to
 * bottom (what to remember, the reference, examples) with its practice in its head. On a phone the
 * list comes first. The practice itself is the shared quiz, unchanged.
 */
export default function EssentialsHub() {
  const { provider, ready } = useAIProvider();
  const params = useSearchParams();
  const topicId = params.get("topic") || "";
  const [data, setData] = useState<EssentialsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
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
  const filtered = useMemo(() => topics.filter((topic) => (level === "Tous" || topic.level === level || topic.terms.some((term) => term.level === level)) && (!query.trim() || searchable(topic).includes(normalizeSearch(query.trim())))), [topics, level, query]);
  const selected = topics.find((topic) => topic.id === topicId) || filtered[0] || topics[0] || null;

  async function open(id: string | null) {
    setTopicParam(id);
    setError("");
    // The list stays where it is; the notion starts at its top.
    requestAnimationFrame(() => {
      const box = top.current?.getBoundingClientRect();
      if (box && box.top < 0) top.current?.scrollIntoView({ block: "start" });
    });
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
    <section className={s.root} aria-label="Repères essentiels de français" data-essentials-view={session ? "quiz" : "topic"}>
      {error && <ErrorMessage message={error} report="Vocabulary: essentials" />}
      {session ? (
        <section className={s.session}>
          <div ref={top} className={s.anchor} />
          <EssentialsQuiz key={session.id} session={session} onExit={() => setShowCloseDialog(true)} onFinished={() => void load(false)} onBack={() => { setSession(null); void load(false); }} />
          <Confirmation open={showCloseDialog} destructive onCancel={() => { if (!busy) setShowCloseDialog(false); }} onConfirm={() => void closeSession()} title="Fermer cette séance ?" description="Votre progression actuelle ne sera pas ajoutée à l’historique. Vous pourrez reprendre cette notion plus tard." cancelLabel="Continuer la séance" confirmLabel="Fermer sans historique" />
        </section>
      ) : (
        <div className={s.layout}>
          <SideList
            data={data}
            filtered={filtered}
            selectedId={selected?.id || ""}
            query={query}
            setQuery={setQuery}
            level={level}
            setLevel={setLevel}
            progressFor={progressFor}
            onOpen={(id) => void open(id)}
            onResume={() => data?.activeSession && setSession(data.activeSession)}
          />
          <div className={s.main}>
            <div ref={top} className={s.anchor} />
            {selected ? (
              <TopicPage
                key={selected.id}
                topic={selected}
                progress={progressFor(selected.id)}
                busy={busy}
                practiceBlocked={!!data?.otherRevisionActive}
                aiReady={ready || provider === "manual"}
                aiCount={aiCount}
                setAiCount={setAiCount}
                onLearned={(learned) => void markLearned(selected, learned)}
                onPractice={(source) => void startPractice(selected, source)}
              />
            ) : (
              <Surface as="div" material="panel" padding="none" className={s.empty}>
                <RowMark icon={SearchIcon} tone="vocabulary" size="lg" />
                <h3 className={t.panelTitle}>Aucune notion trouvée</h3>
                <p className={`${t.meta} ${s.muted}`}>Essayez un autre mot ou retirez un filtre.</p>
              </Surface>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ───────────── The side list ───────────── */

function SideList({ data, filtered, selectedId, query, setQuery, level, setLevel, progressFor, onOpen, onResume }: {
  data: EssentialsData | null;
  filtered: Topic[];
  selectedId: string;
  query: string;
  setQuery: (value: string) => void;
  level: Level;
  setLevel: (value: Level) => void;
  progressFor: (id: string) => EssentialProgress | undefined;
  onOpen: (id: string) => void;
  onResume: () => void;
}) {
  const topics = data?.topics || [];
  const learned = topics.filter((topic) => progressFor(topic.id)?.learnedAt).length;
  const narrowing = !!query.trim() || level !== "Tous";
  const selectedCategory = topics.find((topic) => topic.id === selectedId)?.category;
  const [unfolded, setUnfolded] = useState<Set<string>>(() => new Set(selectedCategory ? [selectedCategory] : []));
  useEffect(() => {
    if (selectedCategory) setUnfolded((current) => (current.has(selectedCategory) ? current : new Set(current).add(selectedCategory)));
  }, [selectedCategory]);
  const groups = (data?.categories || []).map((item) => ({ ...item, topics: filtered.filter((topic) => topic.category === item.id) })).filter((group) => group.topics.length);
  const active = data?.activeSession;
  return (
    <Surface as="aside" material="panel" padding="none" className={s.side} aria-label="Toutes les notions">
      <div className={s.sideHead}>
        <span className={s.sideTitle}>
          <RowMark icon={EssentialsIcon} tone="vocabulary" />
          <span className={s.stack}>
            <h2 className={s.sideName}>Les repères essentiels</h2>
            <span className={`${t.meta} ${s.muted}`}>
              <span className={s.tallyValue}>{learned}</span> / {topics.length} notions apprises
            </span>
          </span>
        </span>
        <SearchField label="Rechercher dans les repères essentiels" placeholder="Un mot, une notion…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <FilterGroup
          label="Niveau"
          allLabel="Tous les niveaux"
          icon={<LevelIcon size={iconSize.md} aria-hidden="true" />}
          value={level === "Tous" ? "" : level}
          onChange={(value) => setLevel((value || "Tous") as Level)}
          options={LEVELS.filter((item) => item !== "Tous").map((item) => ({ value: item, label: `Niveau ${item}`, icon: <Badge>{item}</Badge> }))}
        />
        {active && (
          <SurfaceButton className={s.resume} onClick={onResume}>
            <PlayIcon size={iconSize.md} aria-hidden="true" className={s.resumeMark} />
            <span className={s.stack}>
              <span className={t.label}>Reprendre la séance</span>
              <span className={`${t.meta} ${s.muted}`}>
                {active.meta.topicTitles?.[0]} · {active.questions.filter((question) => question.answer).length} / {active.questionCount}
              </span>
            </span>
          </SurfaceButton>
        )}
        {data?.otherRevisionActive && !active && (
          <span className={`${t.meta} ${s.notice}`}>
            <UpcomingIcon size={iconSize.sm} aria-hidden="true" className={s.resumeMark} />
            <span>
              Une autre séance est en cours. <a href="/flashcards">Ouvrir la séance</a>
            </span>
          </span>
        )}
      </div>
      <nav className={s.groups} aria-label="Notions par thème">
        {groups.length ? (
          groups.map((group) => {
            const Icon = essentialCategoryIcons[group.id] || EssentialsIcon;
            const open = narrowing || unfolded.has(group.id);
            const done = group.topics.filter((topic) => progressFor(topic.id)?.learnedAt).length;
            return (
              <div key={group.id} className={s.group}>
                <SurfaceButton
                  className={s.groupHead}
                  aria-expanded={open}
                  onClick={() =>
                    setUnfolded((current) => {
                      const next = new Set(current);
                      if (next.has(group.id)) next.delete(group.id);
                      else next.add(group.id);
                      return next;
                    })
                  }
                >
                  <Icon size={iconSize.sm} aria-hidden="true" className={s.groupMark} />
                  <span className={s.groupName}>{group.title}</span>
                  <span className={`${t.meta} ${s.muted}`}>{done ? `${done}/${group.topics.length}` : group.topics.length}</span>
                  <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={`${s.chevron} ${open ? s.chevronOpen : ""}`} />
                </SurfaceButton>
                {open && (
                  <ul className={`${s.rows} motion-unfold`}>
                    {group.topics.map((topic) => {
                      const learnedTopic = !!progressFor(topic.id)?.learnedAt;
                      const current = topic.id === selectedId;
                      return (
                        <li key={topic.id}>
                          <SurfaceButton
                            className={`${s.row} ${learnedTopic ? s.learned : ""}`}
                            aria-current={current ? "page" : undefined}
                            data-topic={topic.id}
                            onClick={() => onOpen(topic.id)}
                          >
                            <span className={s.rowTitle}>{topic.title}</span>
                            {learnedTopic && <SelectedIcon size={iconSize.sm} aria-label="Apprise" className={s.tick} />}
                            <span className={s.rowLevel}>{topic.level}</span>
                          </SurfaceButton>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        ) : (
          <p className={`${t.meta} ${s.muted} ${s.none}`}>Aucune notion trouvée.</p>
        )}
      </nav>
    </Surface>
  );
}

/* ───────────── A notion ───────────── */

function TopicPage({ topic, progress, busy, practiceBlocked, aiReady, aiCount, setAiCount, onLearned, onPractice }: {
  topic: Topic;
  progress?: EssentialProgress;
  busy: boolean;
  practiceBlocked: boolean;
  aiReady: boolean;
  aiCount: "5" | "10" | "20";
  setAiCount: (value: "5" | "10" | "20") => void;
  onLearned: (learned: boolean) => void;
  onPractice: (source: "curated" | "ai") => void;
}) {
  const Icon = essentialCategoryIcons[topic.category] || EssentialsIcon;
  const learned = !!progress?.learnedAt;
  return (
    <>
      <Surface as="header" material="panel" padding="none" tint="vocabulary" className={`${s.topicHead} motion-enter`} style={order(0)} data-topic-head>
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
            {progress?.lastScore !== null && progress?.lastScore !== undefined && (
              <> · Dernier résultat : {progress.lastScore}/{progress.lastQuestionCount ?? 0}</>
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

    </>
  );
}
