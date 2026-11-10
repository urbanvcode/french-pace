"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import PageWash from "@/components/ui/PageWash";
import t from "@/components/ui/Type.module.css";
import h from "./RevisionStudio.module.css";
import ScheduledActivities from "./ScheduledActivities";
import RevisionQuiz from "./RevisionQuiz";
import { Skeleton } from "@/components/ui/Progress";
import ControlButton from "@/components/ui/ControlButton";
import { Confirmation } from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AiIcon,
  BackIcon,
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  HintIcon,
  HistoryIcon,
  LoadingIcon,
  PlayIcon,
  RestartIcon,
  SearchIcon,
  TranslateIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  Banknote,
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  Filter,
  GraduationCap,
  Grid2X2,
  HeartPulse,
  Home,
  Leaf,
  MessageCircleHeart,
  Plane,
  Radio,
  Smile,
  ShoppingBag,
  TrainFront,
  Utensils,
  UsersRound,
} from "lucide-react";
import { formatDuration, type RevisionMode as Mode, type RevisionSession } from "./revision-quiz";
import {
  practiceFormats,
  practiceFormatLabels,
} from "@/lib/interactive-practice";
import VisualOptions from "@/components/ui/VisualOptions";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import PracticeTargetControls from "@/components/PracticeTargetControls";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { VOCABULARY_THEMES } from "@/lib/vocabulary-themes";
import "./PracticeWorkspace.css";

type Topic = {
  id: string;
  title: string;
  level: string;
  description: string;
  categoryTitle: string;
  savedLesson: boolean;
};
type SeriesOption = { id: string; title: string; wordCount: number };
type HistoryItem = {
  id: string;
  kind: Mode;
  createdAt: string;
  completedAt: string | null;
  questionCount: number;
  score: number;
  durationSeconds: number | null;
  meta: RevisionSession["meta"];
  searchText: string;
};
type HistoryPage = {
  items: HistoryItem[];
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
};
type Overview = {
  savedCount: number;
  dueCount: number;
  active: RevisionSession | null;
  history: HistoryPage;
};

const modeOptions: { id: Mode; title: string; description: string }[] = [
  {
    id: "vocabulary",
    title: "Vocabulaire",
    description: "Expressions enregistrées, en priorité celles à revoir.",
  },
  {
    id: "grammar",
    title: "Grammaire",
    description:
      "Notions du catalogue, avec des questions créées pour la séance.",
  },
  {
    id: "mixed",
    title: "Un mélange des deux",
    description: "Un partage équilibré entre vocabulaire et grammaire.",
  },
  {
    id: "flashcards",
    title: "Cartes mémoire",
    description: "Retournez les cartes puis notez votre rappel.",
  },
];
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
const vocabularyThemeIcons = {
  daily: CalendarDays,
  personal: UsersRound,
  housing: Home,
  clothing: ShoppingBag,
  relations: MessageCircleHeart,
  work: BriefcaseBusiness,
  studies: GraduationCap,
  health: HeartPulse,
  transport: TrainFront,
  travel: Plane,
  food: Utensils,
  shopping: ShoppingBag,
  society: BookOpenText,
  language: TranslateIcon,
  home: Home,
  nature: Leaf,
  culture: BookOpenText,
  technology: Grid2X2,
  finance: Banknote,
  administration: ClipboardList,
  media: Radio,
  emotions: Smile,
  sports: Dumbbell,
} as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
function modeName(mode: Mode) {
  return mode === "vocabulary"
    ? "Vocabulaire"
    : mode === "grammar"
      ? "Grammaire"
      : mode === "flashcards"
        ? "Cartes mémoire"
        : mode === "essentials"
          ? "Essentiels"
          : "Mixte";
}
async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(result.error || "Impossible de charger la révision.");
  return result as T;
}

export default function RevisionStudio({
  topics,
  series,
  vocabularyThemeCounts,
  initialMode = "vocabulary",
  initialSeriesId = "",
  initialTopicId,
  initialFocus = "",
  initialTab,
  initialScheduleId,
  initialActivityId,
  initialAttemptId,
  initialReport,
}: {
  topics: Topic[];
  series: SeriesOption[];
  vocabularyThemeCounts: Record<string, number>;
  initialMode?: "vocabulary" | "grammar";
  initialSeriesId?: string;
  initialTopicId?: string;
  initialFocus?: string;
  initialTab?: string;
  initialScheduleId?: string;
  initialActivityId?: string;
  initialAttemptId?: string;
  initialReport?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  // Coming back from another page, the router reuses the props from before this page changed its
  // address, so only the address itself knows which session was open.
  const address = useSearchParams();
  const [openedSessionId] = useState(() => address.get("session"));
  const [openedTab] = useState(() => address.get("tab") ?? initialTab);
  const [view, setView] = useState<
    "setup" | "quiz" | "results" | "history" | "detail" | "activities"
  >(
    openedSessionId
      ? openedTab === "history"
        ? "detail"
        : "results"
      : openedTab === "history"
        ? "history"
        : openedTab === "revision" ||
            initialSeriesId ||
            initialTopicId ||
            initialFocus
          ? "setup"
          : "activities",
  );
  const [overview, setOverview] = useState<Overview | null>(null);
  const [session, setSession] = useState<RevisionSession | null>(null);
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [targetMode, setTargetMode] = useState<"time" | "count">("count");
  const [targetValue, setTargetValue] = useState(5);
  const [includeOtherSaved, setIncludeOtherSaved] = useState(false);
  const [randomVocabulary, setRandomVocabulary] = useState(false);
  const [selectedSeriesId, setSelectedSeriesId] = useState(initialSeriesId);
  const [selectedVocabularyThemes, setSelectedVocabularyThemes] = useState<
    string[]
  >([]);
  const [vocabularyThemeSearch, setVocabularyThemeSearch] = useState("");
  const [topicSearch, setTopicSearch] = useState("");
  const [topicLevel, setTopicLevel] = useState("Tous");
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    initialTopicId ? [initialTopicId] : [],
  );
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyKind, setHistoryKind] = useState("all");
  const [historySort, setHistorySort] = useState("date");
  const [historyDirection, setHistoryDirection] = useState<"asc" | "desc">(
    "desc",
  );
  const [historyPage, setHistoryPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [practiceFormat, setPracticeFormat] = useState("mixed");
  const [practiceFocus, setPracticeFocus] = useState(initialFocus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    const data = await getJson<Overview>("/api/practice?view=revision");
    setOverview(data);
    setHistory(data.history);
    return data;
  }, []);

  useEffect(() => {
    void loadOverview().catch((cause) =>
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de charger la page.",
      ),
    );
  }, [loadOverview]);

  const legacyActive = !!overview?.active?.questions.some(
    (question) =>
      (question.responseType as string) === "recall" ||
      ((!question.responseType || question.responseType === "choice") &&
        question.options.length !== 4),
  );
  const requestedVocabCount =
    mode === "mixed" ? Math.ceil(targetValue / 2) : targetValue;
  const selectedSeries =
    mode === "vocabulary" || mode === "flashcards"
      ? series.find((item) => item.id === selectedSeriesId)
      : undefined;
  const visibleVocabularyThemes = useMemo(() => {
    const query = vocabularyThemeSearch.trim().toLocaleLowerCase("fr");
    return VOCABULARY_THEMES.filter(
      ({ label }) => !query || label.toLocaleLowerCase("fr").includes(query),
    );
  }, [vocabularyThemeSearch]);
  const selectedThemeWordCount = selectedVocabularyThemes.reduce(
    (total, theme) => total + (vocabularyThemeCounts[theme] || 0),
    0,
  );
  const availableVocabCount =
    selectedSeries?.wordCount ??
    (includeOtherSaved ? overview?.savedCount || 0 : overview?.dueCount || 0);

  const loadHistory = useCallback(
    async (page = historyPage) => {
      const query = new URLSearchParams({
        view: "history",
        page: String(page),
        q: historyQuery,
        kind: historyKind,
        sort: historySort,
        direction: historyDirection,
      });
      const data = await getJson<HistoryPage>(`/api/practice?${query}`);
      setHistory(data);
      if (historyKind === "all" && !historyQuery)
        setOverview((current) =>
          current ? { ...current, history: data } : current,
        );
    },
    [historyDirection, historyKind, historyPage, historyQuery, historySort],
  );

  useEffect(() => {
    if (view !== "history") return;
    const timer = window.setTimeout(
      () => {
        void loadHistory(historyPage).catch((cause) =>
          setError(
            cause instanceof Error
              ? cause.message
              : "Impossible de charger l’historique.",
          ),
        );
      },
      historyQuery ? 250 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [
    view,
    historyPage,
    historyQuery,
    historyKind,
    historySort,
    historyDirection,
    loadHistory,
  ]);

  const visibleTopics = useMemo(() => {
    const query = topicSearch.trim().toLocaleLowerCase("fr");
    return topics.filter(
      (topic) =>
        (topicLevel === "Tous" || topic.level === topicLevel) &&
        (!query ||
          `${topic.title} ${topic.description} ${topic.categoryTitle}`
            .toLocaleLowerCase("fr")
            .includes(query)),
    );
  }, [topics, topicSearch, topicLevel]);

  function toggleTopic(id: string) {
    setManualPrompt("");
    setManualResponse("");
    setSelectedTopics((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function clearManualGeneration() {
    setManualPrompt("");
    setManualResponse("");
  }

  async function beginRevision(
    retrySessionId?: string,
    response?: string,
    settings?: {
      mode: Mode;
      targetMode: "time" | "count";
      targetValue: number;
      includeOtherSaved: boolean;
      topicIds: string[];
      seriesId?: string;
    },
  ) {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ prompt?: string; session?: RevisionSession }>(
        "/api/practice",
        {
          action: "startRevision",
          mode: settings?.mode ?? mode,
          targetMode: settings?.targetMode ?? targetMode,
          targetValue: settings?.targetValue ?? targetValue,
          includeOtherSaved: settings?.includeOtherSaved ?? includeOtherSaved,
          topicIds: settings?.topicIds ?? selectedTopics,
          seriesId:
            settings?.seriesId ??
            (mode === "vocabulary" || mode === "flashcards"
              ? selectedSeriesId || undefined
              : undefined),
          themes:
            mode === "vocabulary" && !selectedSeriesId
              ? selectedVocabularyThemes
              : undefined,
          randomVocabulary: mode === "vocabulary" && randomVocabulary,
          provider,
          response,
          retrySessionId,
          practiceFormat,
          focus: practiceFocus,
        },
      );
      if (result.prompt) {
        setManualPrompt(result.prompt);
        setManualResponse("");
        return;
      }
      if (!result.session)
        throw new Error("La séance n’a pas pu être préparée.");
      setSession(result.session);
      setManualPrompt("");
      setManualResponse("");
      setOverview((current) =>
        current ? { ...current, active: result.session! } : current,
      );
      setView("quiz");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de démarrer la révision.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resume(sessionToResume: RevisionSession) {
    setSession(sessionToResume);
    setView(sessionToResume.status === "completed" ? "results" : "quiz");
    setError("");
  }

  async function restart() {
    const active = overview?.active;
    if (active) {
      setBusy(true);
      setError("");
      try {
        await post("/api/practice", {
          action: "abandonRevision",
          sessionId: active.id,
        });
        setOverview((current) =>
          current ? { ...current, active: null } : current,
        );
        const activeMode = active.meta.mode || active.kind;
        setMode(activeMode);
        setTargetMode(active.meta.targetMode || "count");
        setTargetValue(active.meta.targetValue || 5);
        setSelectedSeriesId(active.meta.seriesId || "");
        const matchingTopicIds = topics
          .filter((topic) => active.meta.topicTitles?.includes(topic.title))
          .map((topic) => topic.id);
        setSelectedTopics(matchingTopicIds);
        await beginRevision(undefined, undefined, {
          mode: activeMode,
          targetMode: active.meta.targetMode || "count",
          targetValue: active.meta.targetValue || 5,
          includeOtherSaved: includeOtherSaved || legacyActive,
          topicIds: matchingTopicIds,
          seriesId: active.meta.seriesId || undefined,
        });
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Impossible de redémarrer la séance.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    await beginRevision();
  }

  async function closeActiveSession() {
    const active = overview?.active;
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/practice", {
        action: "abandonRevision",
        sessionId: active.id,
      });
      setOverview((current) =>
        current ? { ...current, active: null } : current,
      );
      setSession(null);
      setView("setup");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de fermer cette séance.",
      );
    } finally {
      setBusy(false);
    }
  }

  /** The shell has finished the session on the server: everything around it catches up. */
  function sessionFinished(finished: RevisionSession) {
    setSession(finished);
    setView("results");
    setOverview((current) => (current ? { ...current, active: null } : current));
    setHistoryPage(1);
    void loadOverview().catch(() => {});
    void loadHistory(1).catch(() => {});
  }

  /** Leaving the quiz: the session waits, and what the page says about it must be up to date. */
  function leaveQuiz() {
    setView("setup");
    void loadOverview().catch(() => {});
  }

  async function openHistoryItem(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await getJson<{ session: RevisionSession }>(
        `/api/practice?sessionId=${encodeURIComponent(id)}`,
      );
      setSession(result.session);
      setView("detail");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’ouvrir cette révision.",
      );
    } finally {
      setBusy(false);
    }
  }

  // A finished session has its own address, so coming back from another page reopens its results.
  useEffect(() => {
    if (!openedSessionId) return;
    let stale = false;
    void getJson<{ session: RevisionSession }>(`/api/practice?sessionId=${encodeURIComponent(openedSessionId)}`)
      .then((result) => {
        if (stale) return;
        setSession(result.session);
        if (result.session.status === "in_progress") setView("quiz");
      })
      .catch((cause) => {
        if (stale) return;
        setView(openedTab === "history" ? "history" : "setup");
        setError(cause instanceof Error ? cause.message : "Impossible d’ouvrir cette révision.");
      });
    return () => {
      stale = true;
    };
  }, [openedSessionId, openedTab]);
  useEffect(() => {
    if (view !== "results" && view !== "detail" && !new URLSearchParams(window.location.search).has("session")) return;
    const url = new URL(window.location.href);
    if ((view === "results" || view === "detail") && session) {
      url.searchParams.set("tab", view === "detail" ? "history" : "revision");
      url.searchParams.set("session", session.id);
    } else if (view !== "results" && view !== "detail") url.searchParams.delete("session");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [view, session]);

  async function deleteHistoryItem(id: string) {
    setBusy(true);
    setError("");
    try {
      await post("/api/practice", { action: "deleteRevision", sessionId: id });
      setDeleteTarget(null);
      await loadOverview();
      const targetPage = Math.min(
        historyPage,
        Math.max(
          1,
          Math.ceil(
            Math.max(0, (history?.total || 1) - 1) / (history?.pageSize || 20),
          ),
        ),
      );
      setHistoryPage(targetPage);
      await loadHistory(targetPage);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette révision.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function retryMissed(missedCount: number) {
    if (!session) return;
    if (session.kind === "flashcards") return;
    if (!missedCount) return;
    setMode(session.meta.mode || session.kind);
    setTargetMode("count");
    setTargetValue(missedCount <= 5 ? 5 : missedCount <= 10 ? 10 : 20);
    const result = await post<{ session?: RevisionSession }>("/api/practice", {
      action: "startRevision",
      mode: session.meta.mode || session.kind,
      targetMode: "count",
      targetValue: missedCount <= 5 ? 5 : missedCount <= 10 ? 10 : 20,
      includeOtherSaved: true,
      topicIds: [],
      provider,
      retrySessionId: session.id,
      seriesId: session.meta.seriesId || undefined,
    });
    if (!result.session)
      throw new Error(
        "Impossible de préparer la reprise des questions manquées.",
      );
    setSession(result.session);
    setOverview((current) =>
      current ? { ...current, active: result.session! } : current,
    );
    setError("");
    setView("quiz");
  }

  async function changePage(page: number) {
    setHistoryPage(page);
  }

  async function updateSort(value: string) {
    if (historySort === value)
      setHistoryDirection((current) => (current === "desc" ? "asc" : "desc"));
    else {
      setHistorySort(value);
      setHistoryDirection("desc");
    }
    setHistoryPage(1);
  }

  return formatQuotedNodes(
    <div className="revision-studio practice-workspace">
      <PageWash />
      <header className={h.head} data-activites-head>
        <div className={h.headText}>
          <h1 className={t.pageTitle}>Activités & révision</h1>
          <p className={`${t.meta} ${h.onWash}`}>Un peu de pratique. Des acquis qui restent.</p>
        </div>
        <div className={h.stats} data-head-stats>
          <span className={h.stat}>
            <WordIcon size={iconSize.md} aria-hidden="true" />
            <b>{overview?.savedCount ?? "—"}</b> mots enregistrés
          </span>
          <span className={h.stat}>
            <DurationIcon size={iconSize.md} aria-hidden="true" />
            <b>{overview?.dueCount ?? "—"}</b> à revoir
          </span>
        </div>
      </header>

      <nav
        className="revision-tabs practice-destinations"
        aria-label="Activités et révision"
      >
        <SurfaceButton
          aria-label="Activités du jour"
          aria-pressed={view === "activities"}
          className={view === "activities" ? "active" : ""}
          onClick={() => {
            setView("activities");
            setError("");
          }}
        >
          <ClipboardList size={16} /> Activités du jour
        </SurfaceButton>
        <SurfaceButton
          aria-label="Révision"
          aria-pressed={view !== "activities"}
          className={view !== "activities" ? "active" : ""}
          onClick={() => {
            setView(session?.status === "in_progress" ? "quiz" : "setup");
            setError("");
          }}
        >
          <AiIcon size={16} /> Révision
        </SurfaceButton>
      </nav>
      {view !== "activities" && (
        <nav className="revision-tabs" aria-label="Séances de révision">
          <SurfaceButton
            className={view !== "history" && view !== "detail" ? "active" : ""}
            onClick={() => {
              setView(session?.status === "in_progress" ? "quiz" : "setup");
              setError("");
            }}
          >
            <PlayIcon size={16} /> Ma séance
          </SurfaceButton>
          <SurfaceButton
            className={view === "history" || view === "detail" ? "active" : ""}
            onClick={() => {
              setView("history");
              setHistoryPage(1);
              setError("");
            }}
          >
            <HistoryIcon size={16} /> Historique{" "}
            <span>{overview?.history.total ?? "—"}</span>
          </SurfaceButton>
        </nav>
      )}

      <ErrorMessage message={error} />

      {view === "activities" && (
        <ScheduledActivities
          scheduleId={initialScheduleId}
          activityId={initialActivityId}
          initialAttemptId={initialAttemptId}
          initialReport={initialReport}
        />
      )}

      {view === "setup" && (
        <section className="revision-setup panel" data-mode={mode}>
          <div className="revision-section-heading">
            <div>
              <span className="revision-eyebrow">PRÉPARER UNE SÉANCE</span>
              <h2>Composez votre séance.</h2>
              <p>
                Choisissez votre contenu et votre objectif. Vous pourrez faire
                une pause à tout moment.
              </p>
            </div>
            <span className="revision-heading-icon">
              <AiIcon size={19} />
            </span>
          </div>

          {overview?.active && (
            <div className="revision-resume-callout">
              <span className="revision-resume-icon">
                <HistoryIcon size={18} />
              </span>
              <div>
                <b>
                  {legacyActive
                    ? "Une ancienne séance doit être mise à niveau"
                    : "Une séance est en cours"}
                </b>
                <p>
                  {legacyActive
                    ? "Ce format de question n’est plus proposé. Recommencez pour obtenir le nouveau quiz à choix multiple."
                    : `${overview.active.questions.length} question${overview.active.questions.length > 1 ? "s" : ""} · ${overview.active.questions.filter((question) => question.answer).length} déjà traitée${overview.active.questions.filter((question) => question.answer).length > 1 ? "s" : ""} · commencée le ${formatDate(overview.active.createdAt)}`}
                </p>
                <small className="revision-resume-discard-note">
                  Fermer la séance l’écarte de l’historique et ne met pas à jour
                  le calendrier de révision.
                </small>
              </div>
              <div className="revision-resume-actions">
                {!legacyActive && (
                  <ControlButton
                    variant="primary"
                    size="row"
                    icon={<PlayIcon size={iconSize.md} aria-hidden="true" />}
                    onClick={() => void resume(overview.active!)}
                  >
                    Reprendre
                  </ControlButton>
                )}
                <ControlButton
                  variant={legacyActive ? "primary" : "secondary"}
                  size="row"
                  disabled={busy}
                  icon={<RestartIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={() => void restart()}
                >
                  {legacyActive ? "Passer au nouveau format" : "Recommencer"}
                </ControlButton>
                <ControlButton
                  size="row"
                  disabled={busy}
                  icon={<CloseIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={() => void closeActiveSession()}
                >
                  Fermer sans historique
                </ControlButton>
              </div>
            </div>
          )}

          <div className="revision-setup-grid">
            <section className="revision-setup-block revision-mode-block">
              <div className="revision-step">
                <span>01</span>
                <div>
                  <h3>Le contenu</h3>
                  <p>Une séance mixte répartit les questions équitablement.</p>
                </div>
              </div>
              <div
                className="revision-mode-grid"
                role="group"
                aria-label="Contenu de la révision"
              >
                {modeOptions.map((option) => (
                  <SurfaceButton
                    key={option.id}
                    aria-pressed={mode === option.id}
                    className={`revision-mode-option ${mode === option.id ? "selected" : ""}`}
                    onClick={() => {
                      setMode(option.id);
                      if (option.id !== "vocabulary") {
                        setSelectedVocabularyThemes([]);
                        setRandomVocabulary(false);
                      }
                      if (
                        option.id !== "vocabulary" &&
                        option.id !== "flashcards"
                      )
                        setSelectedSeriesId("");
                      clearManualGeneration();
                      setError("");
                    }}
                  >
                    <span className="revision-mode-icon">
                      {option.id === "vocabulary" ? (
                        <TranslateIcon size={19} />
                      ) : option.id === "grammar" ? (
                        <GraduationCap size={19} />
                      ) : option.id === "flashcards" ? (
                        <WordIcon size={19} />
                      ) : (
                        <Grid2X2 size={19} />
                      )}
                    </span>{" "}
                    <span>
                      <b>{option.title}</b>
                      <small>{option.description}</small>
                    </span>
                  </SurfaceButton>
                ))}
              </div>
            </section>
            {(mode === "flashcards" || mode === "mixed") && (
              <section className="revision-setup-block revision-card-source">
                {mode === "flashcards" && series.length > 0 && (
                  <label className="revision-series-choice">
                    <span>
                      <b>Utiliser une série créée</b>
                      <small>
                        Générez une séance à partir des mots d’un thème choisi.
                      </small>
                    </span>
                    <VisualOptions
                      label="Utiliser une série créée"
                      value={selectedSeriesId}
                      onChange={(nextSeriesId) => {
                        const nextSeries = series.find(
                          (item) => item.id === nextSeriesId,
                        );
                        setSelectedSeriesId(nextSeriesId);
                        if (nextSeries && targetValue > nextSeries.wordCount) {
                          const allowed = (
                            targetMode === "time" ? [5, 10, 15] : [5, 10, 20]
                          ).filter((value) => value <= nextSeries.wordCount);
                          if (allowed.length)
                            setTargetValue(allowed[allowed.length - 1]);
                        }
                        clearManualGeneration();
                        setError("");
                      }}
                      options={[
                        {
                          value: "",
                          label: "Mots à réviser",
                          icon: <PracticeFormatIcon format="due" />,
                        },
                        ...series.map((item) => ({
                          value: item.id,
                          label: item.title,
                          detail: `${item.wordCount} mots`,
                          icon: <PracticeFormatIcon format="set" />,
                        })),
                      ]}
                    />
                  </label>
                )}
                {(mode === "mixed" || mode === "flashcards") &&
                  !selectedSeriesId && (
                    <label className="revision-toggle-row">
                      <span>
                        <b>
                          {mode === "flashcards"
                            ? "Inclure toutes les cartes"
                            : "Ajouter des mots enregistrés"}
                        </b>
                        <small>
                          Les mots à revoir passent en premier, puis les autres
                          mots enregistrés.
                        </small>
                      </span>
                      <input
                        type="checkbox"
                        checked={includeOtherSaved}
                        onChange={(event) => {
                          setIncludeOtherSaved(event.target.checked);
                          clearManualGeneration();
                        }}
                      />
                    </label>
                  )}
              </section>
            )}

            {mode === "vocabulary" && (
              <section className="revision-setup-block revision-vocabulary-catalog">
                <div className="revision-step">
                  <span>02</span>
                  <div>
                    <h3>Choisir un ou plusieurs thèmes</h3>
                    <p>
                      Chaque thème affiche le nombre de mots déjà enregistrés
                      dans votre dictionnaire. Vous pouvez en sélectionner
                      plusieurs.
                    </p>
                  </div>
                </div>
                {series.length > 0 && (
                  <details
                    className="revision-series-disclosure"
                    open={!!selectedSeriesId}
                  >
                    <summary>
                      Utiliser une série enregistrée{" "}
                      <span>
                        {selectedSeries?.title || `${series.length} séries`}
                      </span>
                    </summary>
                    <label
                      className={`revision-series-choice in-catalog ${randomVocabulary ? "is-disabled" : ""}`}
                    >
                      <span>
                        <b>Utiliser une série créée</b>
                        <small>
                          Choisissez une série enregistrée au lieu de thèmes.
                        </small>
                      </span>
                      <VisualOptions
                        label="Utiliser une série créée"
                        disabled={randomVocabulary}
                        value={selectedSeriesId}
                        onChange={(nextSeriesId) => {
                          const nextSeries = series.find(
                            (item) => item.id === nextSeriesId,
                          );
                          setSelectedSeriesId(nextSeriesId);
                          setRandomVocabulary(false);
                          if (nextSeriesId) setSelectedVocabularyThemes([]);
                          if (
                            nextSeries &&
                            targetValue > nextSeries.wordCount
                          ) {
                            const allowed = (
                              targetMode === "time" ? [5, 10, 15] : [5, 10, 20]
                            ).filter((value) => value <= nextSeries.wordCount);
                            if (allowed.length)
                              setTargetValue(allowed[allowed.length - 1]);
                          }
                          clearManualGeneration();
                          setError("");
                        }}
                        options={[
                          {
                            value: "",
                            label: "Mots à réviser",
                            icon: <PracticeFormatIcon format="due" />,
                          },
                          ...series.map((item) => ({
                            value: item.id,
                            label: item.title,
                            detail: `${item.wordCount} mots`,
                            icon: <PracticeFormatIcon format="set" />,
                          })),
                        ]}
                      />
                    </label>
                  </details>
                )}
                {!selectedSeriesId &&
                  selectedVocabularyThemes.length === 0 &&
                  !randomVocabulary && (
                    <label className="revision-toggle-row revision-vocabulary-toggle">
                      <span>
                        <b>Ajouter des mots enregistrés</b>
                        <small>
                          Inclure aussi les mots qui ne sont pas encore dus pour
                          révision.
                        </small>
                      </span>
                      <input
                        type="checkbox"
                        checked={includeOtherSaved}
                        onChange={(event) => {
                          setIncludeOtherSaved(event.target.checked);
                          clearManualGeneration();
                        }}
                      />
                    </label>
                  )}
                <label
                  className={`revision-search revision-vocabulary-theme-search ${randomVocabulary ? "is-disabled" : ""}`}
                >
                  <SearchIcon size={17} />
                  <input
                    disabled={randomVocabulary}
                    value={vocabularyThemeSearch}
                    onChange={(event) =>
                      setVocabularyThemeSearch(event.target.value)
                    }
                    placeholder="Rechercher un thème…"
                    aria-label="Rechercher un thème de vocabulaire"
                  />
                </label>
                <div className="revision-vocabulary-choice-row">
                  <SurfaceButton
                    className={`revision-vocabulary-default-button ${selectedVocabularyThemes.length === 0 && !selectedSeriesId && !randomVocabulary ? "selected" : ""}`}
                    aria-pressed={
                      selectedVocabularyThemes.length === 0 &&
                      !selectedSeriesId &&
                      !randomVocabulary
                    }
                    disabled={randomVocabulary}
                    onClick={() => {
                      setSelectedVocabularyThemes([]);
                      setSelectedSeriesId("");
                      setRandomVocabulary(false);
                      setIncludeOtherSaved(false);
                      clearManualGeneration();
                      setError("");
                    }}
                  >
                    <WordIcon size={15} /> Mots à réviser
                  </SurfaceButton>
                  <SurfaceButton
                    className={`revision-vocabulary-default-button revision-vocabulary-random ${randomVocabulary ? "selected" : ""}`}
                    aria-pressed={randomVocabulary}
                    onClick={() => {
                      const enableRandom = !randomVocabulary;
                      setSelectedVocabularyThemes([]);
                      setSelectedSeriesId("");
                      setRandomVocabulary(enableRandom);
                      setIncludeOtherSaved(enableRandom);
                      clearManualGeneration();
                      setError("");
                    }}
                  >
                    <AiIcon size={15} /> Aléatoire · tous les thèmes
                  </SurfaceButton>
                </div>
                <div
                  className="revision-vocabulary-theme-list"
                  role="group"
                  aria-label="Thèmes de vocabulaire"
                >
                  {visibleVocabularyThemes.map(({ id, label }) => {
                    const count = vocabularyThemeCounts[id] || 0;
                    const ThemeIcon =
                      vocabularyThemeIcons[
                        id as keyof typeof vocabularyThemeIcons
                      ] || CalendarDays;
                    const selected = selectedVocabularyThemes.includes(id);
                    return (
                      <SurfaceButton
                        key={id}
                        disabled={randomVocabulary}
                        aria-pressed={selected}
                        className={`revision-vocabulary-theme-option ${selected ? "selected" : ""}`}
                        onClick={() => {
                          setSelectedVocabularyThemes((current) =>
                            current.includes(id)
                              ? current.filter((item) => item !== id)
                              : [...current, id],
                          );
                          setSelectedSeriesId("");
                          setRandomVocabulary(false);
                          clearManualGeneration();
                          setError("");
                        }}
                      >
                        <ThemeIcon size={16} aria-hidden="true" />
                        <span>
                          <b>{label}</b>
                        </span>
                        <strong>
                          {count} {count > 1 ? "mots" : "mot"}
                        </strong>
                      </SurfaceButton>
                    );
                  })}
                  {!visibleVocabularyThemes.length && (
                    <div className="revision-no-topics">
                      Aucun thème ne correspond à cette recherche.
                    </div>
                  )}
                </div>
                <p className="revision-selected-note">
                  {randomVocabulary
                    ? "Les mots seront choisis au hasard dans l’ensemble de votre dictionnaire."
                    : selectedSeries
                      ? `Série sélectionnée : « ${selectedSeries.title} » · ${selectedSeries.wordCount} mots.`
                      : selectedVocabularyThemes.length
                        ? `${selectedVocabularyThemes.length} thème${selectedVocabularyThemes.length > 1 ? "s" : ""} sélectionné${selectedVocabularyThemes.length > 1 ? "s" : ""} · ${selectedThemeWordCount} mots au total avant retrait des doublons.`
                        : "Choisissez un ou plusieurs thèmes, ou gardez « Mots à réviser » pour l’ancien fonctionnement."}
                </p>
              </section>
            )}

            {(mode === "grammar" || mode === "mixed") && (
              <section className="revision-setup-block revision-topic-block">
                <div className="revision-step">
                  <span>02</span>
                  <div>
                    <h3>Les notions de grammaire</h3>
                    <p>
                      Choisissez une ou plusieurs notions. Les questions seront
                      inédites à chaque séance.
                    </p>
                  </div>
                </div>
                <label className="revision-search">
                  <SearchIcon size={17} />
                  <input
                    value={topicSearch}
                    onChange={(event) => setTopicSearch(event.target.value)}
                    placeholder="Rechercher une notion…"
                    aria-label="Rechercher une notion de grammaire"
                  />
                </label>
                <div
                  className="revision-level-filter"
                  role="group"
                  aria-label="Filtrer par niveau"
                >
                  {["Tous", ...levels].map((level) => (
                    <SurfaceButton
                      key={level}
                      className={topicLevel === level ? "active" : ""}
                      aria-pressed={topicLevel === level}
                      onClick={() => setTopicLevel(level)}
                    >
                      {level}
                    </SurfaceButton>
                  ))}
                </div>
                <div
                  className="revision-topic-list"
                  role="group"
                  aria-label="Notions de grammaire"
                >
                  {visibleTopics.map((topic) => (
                    <SurfaceButton
                      key={topic.id}
                      aria-pressed={selectedTopics.includes(topic.id)}
                      className={`revision-topic-option ${selectedTopics.includes(topic.id) ? "selected" : ""}`}
                      onClick={() => toggleTopic(topic.id)}
                    >
                      <span className="revision-topic-check">
                        {selectedTopics.includes(topic.id) && (
                          <CorrectIcon size={13} />
                        )}
                      </span>
                      <span className="revision-topic-copy">
                        <b>{topic.title}</b>
                        <small>{topic.description}</small>
                      </span>
                      <span className="revision-topic-level">
                        {topic.level}
                      </span>
                      {topic.savedLesson && (
                        <span className="revision-saved-mark">
                          Leçon enregistrée
                        </span>
                      )}
                    </SurfaceButton>
                  ))}
                  {!visibleTopics.length && (
                    <div className="revision-no-topics">
                      Aucune notion ne correspond à cette recherche.
                    </div>
                  )}
                </div>
                <p className="revision-selected-note">
                  {selectedTopics.length
                    ? `${selectedTopics.length} notion${selectedTopics.length > 1 ? "s" : ""} sélectionnée${selectedTopics.length > 1 ? "s" : ""}`
                    : "Sélectionnez au moins une notion pour continuer."}
                </p>
              </section>
            )}

            <section className="revision-setup-block revision-goal-block">
              <div className="revision-step">
                <span>{mode === "vocabulary" ? "03" : "03"}</span>
                <div>
                  <h3>Votre objectif</h3>
                  <p>
                    Une cible de temps reste indicative : aucune question ne
                    disparaîtra.
                  </p>
                </div>
              </div>
              <div
                className="revision-choice-tabs"
                role="group"
                aria-label="Type d’objectif"
              >
                <SurfaceButton
                  className={targetMode === "time" ? "active" : ""}
                  aria-pressed={targetMode === "time"}
                  onClick={() => {
                    setTargetMode("time");
                    setTargetValue(5);
                    clearManualGeneration();
                  }}
                >
                  Durée
                </SurfaceButton>
                <SurfaceButton
                  className={targetMode === "count" ? "active" : ""}
                  aria-pressed={targetMode === "count"}
                  onClick={() => {
                    setTargetMode("count");
                    setTargetValue(5);
                    clearManualGeneration();
                  }}
                >
                  {mode === "flashcards" ? "Cartes" : "Questions"}
                </SurfaceButton>
              </div>
              <div
                className="revision-goal-options"
                role="group"
                aria-label={
                  targetMode === "time" ? "Durée cible" : "Nombre de questions"
                }
              >
                {(targetMode === "time" ? [5, 10, 15] : [5, 10, 20]).map(
                  (value) => (
                    <SurfaceButton
                      key={value}
                      className={targetValue === value ? "active" : ""}
                      aria-pressed={targetValue === value}
                      disabled={
                        !!selectedSeries && value > selectedSeries.wordCount
                      }
                      onClick={() => {
                        setTargetValue(value);
                        clearManualGeneration();
                      }}
                    >
                      <b>{value}</b>
                      <small>
                        {targetMode === "time"
                          ? "min"
                          : mode === "flashcards"
                            ? "cartes"
                            : "questions"}
                      </small>
                    </SurfaceButton>
                  ),
                )}
              </div>
              <p className="revision-goal-note">
                {selectedSeries
                  ? `Votre séance de ${targetValue} questions utilisera « ${selectedSeries.title} » (${selectedSeries.wordCount} mots).`
                  : selectedVocabularyThemes.length
                    ? `${selectedThemeWordCount} mots correspondent aux thèmes sélectionnés, avant retrait des doublons.`
                    : mode === "mixed"
                      ? `Environ ${requestedVocabCount} question${requestedVocabCount > 1 ? "s" : ""} de vocabulaire et ${targetValue - requestedVocabCount} de grammaire.`
                      : mode === "grammar"
                        ? "Chaque question ciblera les notions sélectionnées."
                        : mode === "flashcards"
                          ? `${availableVocabCount} carte${availableVocabCount > 1 ? "s" : ""} à réviser${!includeOtherSaved && availableVocabCount < targetValue ? ` · ${availableVocabCount} disponible${availableVocabCount > 1 ? "s" : ""}` : ""}.`
                          : includeOtherSaved
                            ? "Les mots dus passeront en premier, puis les autres mots enregistrés."
                            : `${availableVocabCount} mot${availableVocabCount > 1 ? "s" : ""} ${availableVocabCount > 1 ? "dus" : "dû"} disponible${availableVocabCount > 1 ? "s" : ""}${availableVocabCount < requestedVocabCount ? ` · ${requestedVocabCount - availableVocabCount} de moins que votre objectif` : ""}.`}
              </p>
            </section>
          </div>

          {manualPrompt && (
            <div className="revision-manual-generation">
              <div className="revision-ai-label">
                <AiIcon size={15} /> Générer des questions françaises variées
                avec l’IA
              </div>
              <ManualExchange
                prompt={manualPrompt}
                response={manualResponse}
                setResponse={setManualResponse}
                placeholder={'{"questions":[…]}'}
              />
            </div>
          )}
          {mode !== "flashcards" && (
            <details className="revision-extra-settings" open={!!practiceFocus}>
              <summary>
                <Filter size={17} />
                <span>
                  Personnaliser les questions
                  <small>Formats de réponse et point précis à travailler</small>
                </span>
                <span>Options</span>
              </summary>
              <PracticeTargetControls
                format={practiceFormat}
                focus={practiceFocus}
                onFormat={(value) => {
                  setPracticeFormat(value);
                  setManualPrompt("");
                  setManualResponse("");
                }}
                onFocus={(value) => {
                  setPracticeFocus(value);
                  setManualPrompt("");
                  setManualResponse("");
                }}
              />
            </details>
          )}
          <div className="revision-start-row">
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={
                busy ? (
                  <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
                ) : mode !== "flashcards" ? (
                  <AiIcon size={iconSize.md} aria-hidden="true" />
                ) : (
                  <WordIcon size={iconSize.md} aria-hidden="true" />
                )
              }
              disabled={
                busy ||
                (mode !== "flashcards" && !ready) ||
                !!overview?.active ||
                ((mode === "grammar" || mode === "mixed") &&
                  selectedTopics.length === 0) ||
                (mode === "vocabulary" && selectedVocabularyThemes.length > 0
                  ? selectedThemeWordCount < targetValue
                  : (mode === "vocabulary" ||
                      mode === "mixed" ||
                      mode === "flashcards") &&
                    (selectedSeriesId
                      ? !selectedSeries ||
                        targetValue > selectedSeries.wordCount
                      : !overview?.savedCount ||
                        (!includeOtherSaved && !overview.dueCount)))
              }
              onClick={() =>
                void beginRevision(undefined, manualResponse || undefined)
              }
            >
              {busy
                ? "Préparation de votre séance…"
                : manualPrompt
                  ? "Valider les questions et commencer"
                  : mode === "flashcards"
                    ? "Commencer les cartes"
                    : "Générer ma révision avec l’IA"}
            </ControlButton>
            <p>
              {selectedSeries
                ? `Les questions seront créées à partir de la série « ${selectedSeries.title} ».`
                : mode !== "flashcards"
                  ? "Chaque séance reçoit des questions inédites, rédigées en français à partir de vos mots et notions."
                  : !overview?.savedCount
                    ? "Enregistrez du vocabulaire dans Mes leçons pour commencer."
                    : !includeOtherSaved && !overview.dueCount
                      ? "Aucun mot n’est dû. Activez l’ajout des cartes enregistrées pour commencer."
                      : `${overview?.dueCount ?? 0} cartes dues aujourd’hui · notez votre rappel après avoir retourné chacune d’elles.`}
            </p>
          </div>
        </section>
      )}

      {(view === "results" || view === "detail") && !session && <Skeleton lines={5} label="Chargement de la séance" />}

      {(view === "quiz" || view === "results" || view === "detail") && session && (
        <RevisionQuiz
          key={session.id}
          session={session}
          meta={`${formatDate(session.completedAt || session.createdAt)} · ${modeName(session.kind)}${session.meta.topicTitles?.length ? ` · ${session.meta.topicTitles.join(" · ")}` : ""}`}
          backLabel={view === "detail" ? "Retour à l’historique" : "Préparer une séance"}
          busy={busy}
          onExit={leaveQuiz}
          onBack={() => setView(view === "detail" ? "history" : "setup")}
          onFinished={sessionFinished}
          onRetry={(missed) =>
            void retryMissed(missed).catch((cause) =>
              setError(cause instanceof Error ? cause.message : "Impossible de reprendre les questions manquées."),
            )
          }
        />
      )}

      {view === "history" && (
        <section className="revision-history panel">
          <div className="revision-section-heading">
            <div>
              <span className="revision-eyebrow">VOTRE PARCOURS</span>
              <h2>Historique des révisions</h2>
              <p>
                Retrouvez vos séances, leurs résultats et les notions
                travaillées.
              </p>
            </div>
            <div className="revision-history-total">
              {history?.total ?? 0}
              <small>séances</small>
            </div>
          </div>
          <div className="revision-history-toolbar">
            <label className="revision-search">
              <SearchIcon size={17} />
              <input
                value={historyQuery}
                onChange={(event) => {
                  setHistoryQuery(event.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Rechercher une notion…"
                aria-label="Rechercher dans l’historique"
              />
            </label>
            <div
              className="revision-kind-filter"
              role="group"
              aria-label="Filtrer par contenu"
            >
              {[
                { id: "all", label: "Tout" },
                { id: "vocabulary", label: "Vocabulaire" },
                { id: "grammar", label: "Grammaire" },
                { id: "mixed", label: "Mixte" },
                { id: "flashcards", label: "Cartes mémoire" },
                { id: "essentials", label: "Essentiels" },
              ].map((item) => (
                <SurfaceButton
                  key={item.id}
                  className={historyKind === item.id ? "active" : ""}
                  onClick={() => {
                    setHistoryKind(item.id);
                    setHistoryPage(1);
                  }}
                >
                  <Filter size={13} />
                  {item.label}
                </SurfaceButton>
              ))}
            </div>
          </div>
          {history?.items.length ? (
            <div className="revision-table-wrap">
              <table className="revision-table">
                <thead>
                  <tr>
                    <th>
                      <SurfaceButton
                        onClick={() => void updateSort("date")}
                      >
                        Date{" "}
                        {historySort === "date"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </SurfaceButton>
                    </th>
                    <th>Contenu</th>
                    <th>
                      <SurfaceButton
                        onClick={() => void updateSort("score")}
                      >
                        Résultat{" "}
                        {historySort === "score"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </SurfaceButton>
                    </th>
                    <th>
                      <SurfaceButton
                        onClick={() => void updateSort("duration")}
                      >
                        Durée{" "}
                        {historySort === "duration"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </SurfaceButton>
                    </th>
                    <th>
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {history.items.map((item) => (
                    <tr
                      key={item.id}
                      className="revision-history-row"
                      role="link"
                      tabIndex={0}
                      aria-label={`Ouvrir la révision ${modeName(item.kind)} du ${formatDate(item.completedAt || item.createdAt)}`}
                      aria-disabled={busy}
                      onClick={() => {
                        if (!busy) void openHistoryItem(item.id);
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          !busy &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          void openHistoryItem(item.id);
                        }
                      }}
                    >
                      <td data-label="Date">
                        {formatDate(item.completedAt || item.createdAt)}
                      </td>
                      <td data-label="Contenu">
                        <span className={`revision-kind-pill ${item.kind}`}>
                          {item.kind === "grammar" ? (
                            <HintIcon size={14} />
                          ) : (
                            <WordIcon size={14} />
                          )}
                          {modeName(item.kind)}
                        </span>
                        <small>
                          {item.meta.topicTitles?.join(" · ") ||
                            item.meta.wordTitles?.join(" · ") ||
                            `${item.questionCount} questions`}
                        </small>
                      </td>
                      <td data-label="Résultat">
                        <b className="revision-result-score">
                          {item.score}/{item.questionCount}
                        </b>
                        <div className="revision-table-track">
                          <span
                            style={{
                              width: `${item.questionCount ? (item.score / item.questionCount) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td data-label="Durée">
                        {formatDuration(item.durationSeconds)}
                      </td>
                      <td className="revision-table-actions">
                        <ControlButton
                          variant="icon"
                          tooltip="Supprimer cette révision"
                          disabled={busy}
                          onClick={(event) => {
                            event.stopPropagation();
                            setDeleteTarget(item.id);
                          }}
                        >
                          <DeleteIcon size={iconSize.md} />
                        </ControlButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="revision-history-empty">
              <HistoryIcon size={22} />
              <b>Aucune révision trouvée</b>
              <p>Vos séances terminées apparaîtront ici.</p>
            </div>
          )}
          {history && history.pageCount > 1 && (
            <div className="revision-pagination">
              <span>
                Page {history.page} sur {history.pageCount} · {history.total}{" "}
                séances
              </span>
              <div>
                <ControlButton
                  size="row"
                  disabled={history.page <= 1}
                  icon={<BackIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={() => void changePage(history.page - 1)}
                >
                  Précédente
                </ControlButton>
                <ControlButton
                  size="row"
                  disabled={history.page >= history.pageCount}
                  icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={() => void changePage(history.page + 1)}
                >
                  Suivante
                </ControlButton>
              </div>
            </div>
          )}
        </section>
      )}

      <Confirmation
        open={deleteTarget !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget && !busy) void deleteHistoryItem(deleteTarget);
        }}
        title="Supprimer cette révision ?"
        description="Cette séance et ses réponses seront retirées de l’historique. Les dates de révision du vocabulaire ne changeront pas."
        icon={<DeleteIcon size={iconSize.md} aria-hidden="true" />}
        cancelLabel="Annuler"
        confirmLabel="Supprimer"
        destructive
      />
    </div>,
  );
}
