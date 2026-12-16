// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import PageWash from "@/components/ui/PageWash";
import Tabs from "@/components/ui/Tabs";
import Surface from "@/components/ui/Surface";
import SectionHeading from "@/components/ui/SectionHeading";
import DataTable from "@/components/ui/DataTable";
import { ProgressBar } from "@/components/ui/Progress";
import ModeSwitch from "@/components/ui/ModeSwitch";
import Chip from "@/components/ui/Chip";
import Toggle from "@/components/ui/Toggle";
import SearchField from "@/components/ui/SearchField";
import t from "@/components/ui/Type.module.css";
import h from "./RevisionStudio.module.css";
import r from "./RevisionSetup.module.css";
import Badge from "@/components/ui/Badge";
import ScheduledActivities from "./ScheduledActivities";
import type { SkillId } from "@/lib/skill-appearance";
import RevisionQuiz from "./RevisionQuiz";
import { Skeleton } from "@/components/ui/Progress";
import ControlButton from "@/components/ui/ControlButton";
import { Confirmation } from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import IconMark from "@/components/ui/IconMark";
import {
  AiIcon,
  BackIcon,
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  HintIcon,
  InfoIcon,
  SeriesIcon,
  ThemesIcon,
  RandomPickIcon,
  HistoryIcon,
  ActivityListIcon,
  RevisionIcon,
  PlannerIcon,
  TrainTaskIcon,
  SaveActivityIcon,
  LoadingIcon,
  PlayIcon,
  RestartIcon,
  SearchIcon,
  TranslateIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  Filter,
  GraduationCap,
  Grid2X2,
} from "lucide-react";
import { formatDuration, type RevisionMode as Mode, type RevisionSession } from "./revision-quiz";
import {
  practiceFormats,
  practiceFormatLabels,
} from "@/lib/interactive-practice";
import PracticeTargetControls from "@/components/PracticeTargetControls";

import { useRouter, useSearchParams } from "next/navigation";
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
  const router = useRouter();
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
  /** « Activités enregistrées », opened from its door in the switch's capsule. */
  const savedView = openedTab === "saved" && view === "activities" && !initialActivityId;
  const [overview, setOverview] = useState<Overview | null>(null);
  // An open activity washes the page in its competence's colour; the list keeps the flag wash.
  const [activitySkill, setActivitySkill] = useState<SkillId | undefined>();
  const [session, setSession] = useState<RevisionSession | null>(null);
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [targetMode, setTargetMode] = useState<"time" | "count">("count");
  const [targetValue, setTargetValue] = useState(5);
  const [includeOtherSaved, setIncludeOtherSaved] = useState(false);
  const [randomVocabulary, setRandomVocabulary] = useState(false);
  const [selectedSeriesIds, setSelectedSeriesIds] = useState<string[]>(initialSeriesId ? [initialSeriesId] : []);
  const [selectedVocabularyThemes, setSelectedVocabularyThemes] = useState<
    string[]
  >([]);
  const [vocabularyThemeSearch, setVocabularyThemeSearch] = useState("");
  const [seriesSearch, setSeriesSearch] = useState("");
  const [sourcePick, setSourcePick] = useState<"due" | "themes" | "series" | "random">("due");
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
  // Several series can be picked: one summary of them, with the words of all of them counted.
  const pickedSeries =
    mode === "vocabulary" || mode === "flashcards"
      ? series.filter((item) => selectedSeriesIds.includes(item.id))
      : [];
  const seriesPicked = (mode === "vocabulary" || mode === "flashcards") && selectedSeriesIds.length > 0;
  const selectedSeries =
    seriesPicked && pickedSeries.length === selectedSeriesIds.length
      ? {
          title:
            pickedSeries.length === 1 ? `« ${pickedSeries[0].title} »` : `${pickedSeries.length} séries`,
          wordCount: pickedSeries.reduce((total, item) => total + item.wordCount, 0),
          many: pickedSeries.length > 1,
        }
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
  const resumeCalloutRef = useRef<HTMLElement>(null);
  // Why the start button is disabled, shown beside it so it never looks broken.
  const startBlockedReason: string | null = overview?.active
    ? "Une séance est en cours : reprenez-la ou fermez-la en haut de la page pour en créer une nouvelle."
    : mode === "vocabulary" && sourcePick === "themes" && !selectedVocabularyThemes.length && !randomVocabulary && !seriesPicked
      ? "Choisissez au moins un thème pour continuer."
      : (mode === "vocabulary" || mode === "flashcards") && sourcePick === "series" && !seriesPicked && !randomVocabulary
        ? "Choisissez au moins une série pour continuer."
    : mode !== "flashcards" && !ready
      ? "L’IA n’est pas disponible pour le moment. Vérifiez sa connexion dans les réglages."
      : (mode === "grammar" || mode === "mixed") && selectedTopics.length === 0
        ? "Sélectionnez au moins une notion de grammaire pour continuer."
        : mode === "vocabulary" && selectedVocabularyThemes.length > 0
          ? selectedThemeWordCount < targetValue
            ? `Les thèmes choisis comptent ${selectedThemeWordCount} mot${selectedThemeWordCount > 1 ? "s" : ""} : choisissez un objectif plus petit ou ajoutez un thème.`
            : null
          : mode === "vocabulary" || mode === "mixed" || mode === "flashcards"
            ? seriesPicked
              ? !selectedSeries
                ? "Une série choisie n’est plus disponible. Choisissez-en une autre."
                : targetValue > selectedSeries.wordCount
                  ? `${selectedSeries.many ? "Ces séries comptent" : "Cette série compte"} ${selectedSeries.wordCount} mot${selectedSeries.wordCount > 1 ? "s" : ""} : choisissez un objectif plus petit ou ajoutez une série.`
                  : null
              : !overview?.savedCount
                ? "Enregistrez du vocabulaire dans Mes leçons pour commencer."
                : !includeOtherSaved && !overview.dueCount
                  ? "Aucun mot n’est dû. Activez l’ajout des cartes enregistrées pour commencer."
                  : null
            : null;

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
      seriesIds?: string[];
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
          seriesIds:
            settings?.seriesIds ??
            (mode === "vocabulary" || mode === "flashcards" ? selectedSeriesIds : []),
          themes:
            mode === "vocabulary" && !seriesPicked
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
        const activeSeries = active.meta.seriesIds?.length
          ? active.meta.seriesIds
          : active.meta.seriesId
            ? [active.meta.seriesId]
            : [];
        setSelectedSeriesIds(activeSeries);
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
          seriesIds: activeSeries,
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
      seriesIds: session.meta.seriesIds?.length
        ? session.meta.seriesIds
        : session.meta.seriesId
          ? [session.meta.seriesId]
          : [],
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

  const answeredCount = overview?.active?.questions.filter((question) => question.answer).length ?? 0;
  const modeTitle = modeOptions.find((option) => option.id === mode)?.title ?? "";
  const goalUnit = targetMode === "time" ? "min" : mode === "flashcards" ? "cartes" : "questions";
  const selectionSummary =
    mode === "vocabulary"
      ? randomVocabulary
        ? "Aléatoire · tous les thèmes"
        : selectedSeries
          ? `${selectedSeries.many ? "" : "Série "}${selectedSeries.title} · ${selectedSeries.wordCount} mots`
          : selectedVocabularyThemes.length
            ? `${selectedVocabularyThemes.length} thème${selectedVocabularyThemes.length > 1 ? "s" : ""} · ${selectedThemeWordCount} mots`
            : includeOtherSaved
              ? "Mots à réviser, puis vos autres mots"
              : `Mots à réviser · ${overview?.dueCount ?? 0}`
      : mode === "flashcards"
        ? selectedSeries
          ? `${selectedSeries.many ? "" : "Série "}${selectedSeries.title} · ${selectedSeries.wordCount} mots`
          : `${availableVocabCount} carte${availableVocabCount > 1 ? "s" : ""} disponible${availableVocabCount > 1 ? "s" : ""}`
        : selectedTopics.length
          ? `${selectedTopics.length} notion${selectedTopics.length > 1 ? "s" : ""}${mode === "mixed" ? " · mots à réviser" : ""}`
          : "Aucune notion choisie";
  const goalNote = selectedSeries
    ? `${selectedSeries.wordCount} mots dans ${selectedSeries.many ? "ces séries" : "cette série"}${selectedSeries.many ? ", avant retrait des doublons" : ""}.`
    : selectedVocabularyThemes.length
      ? `${selectedThemeWordCount} mots correspondent aux thèmes, avant retrait des doublons.`
      : mode === "mixed"
        ? `Environ ${requestedVocabCount} question${requestedVocabCount > 1 ? "s" : ""} de vocabulaire et ${targetValue - requestedVocabCount} de grammaire.`
        : mode === "grammar"
          ? "Chaque question ciblera les notions choisies."
          : targetMode === "time"
            ? "Une cible de temps reste indicative : aucune question ne disparaîtra."
            : includeOtherSaved
              ? "Les mots dus passent en premier, puis les autres mots enregistrés."
              : `${availableVocabCount} ${mode === "flashcards" ? "carte" : "mot"}${availableVocabCount > 1 ? "s" : ""} à réviser${availableVocabCount < requestedVocabCount ? ` · ${requestedVocabCount - availableVocabCount} de moins que votre objectif` : ""}.`;

  // Series tick on and off, like themes; the goal follows the words they hold together.
  const pickSeries = (seriesId: string) => {
    const next = selectedSeriesIds.includes(seriesId)
      ? selectedSeriesIds.filter((id) => id !== seriesId)
      : [...selectedSeriesIds, seriesId];
    setSelectedSeriesIds(next);
    setRandomVocabulary(false);
    if (next.length) setSelectedVocabularyThemes([]);
    const words = series
      .filter((item) => next.includes(item.id))
      .reduce((total, item) => total + item.wordCount, 0);
    if (next.length && targetValue > words) {
      const allowed = (targetMode === "time" ? [5, 10, 15] : [5, 10, 20]).filter((value) => value <= words);
      if (allowed.length) setTargetValue(allowed[allowed.length - 1]);
    }
    clearManualGeneration();
    setError("");
  };
  const seriesQuery = seriesSearch.trim().toLocaleLowerCase("fr");
  const visibleSeries = series.filter(
    (item) => !seriesQuery || item.title.toLocaleLowerCase("fr").includes(seriesQuery),
  );

  // Where the words come from: one choice, each with its own icon, then only that choice's list.
  type WordSource = "due" | "themes" | "series" | "random";
  const vocabSource: WordSource = randomVocabulary
    ? "random"
    : seriesPicked || sourcePick === "series"
      ? "series"
      : mode === "vocabulary" && (selectedVocabularyThemes.length > 0 || sourcePick === "themes")
        ? "themes"
        : "due";
  const chooseSource = (next: WordSource) => {
    setSourcePick(next);
    setSelectedVocabularyThemes([]);
    setSelectedSeriesIds([]);
    setRandomVocabulary(next === "random");
    setIncludeOtherSaved(next === "random");
    clearManualGeneration();
    setError("");
  };
  const wordSources: { id: WordSource; title: string; detail: string; icon: typeof SeriesIcon; disabled?: boolean }[] = [
    { id: "due", title: "À réviser", detail: `${overview?.dueCount ?? 0} mots dus aujourd’hui`, icon: RevisionIcon },
    ...(mode === "vocabulary"
      ? [{ id: "themes" as const, title: "Par thème", detail: "Choisissez un ou plusieurs thèmes", icon: ThemesIcon }]
      : []),
    {
      id: "series",
      title: "Par série",
      detail: series.length ? `${series.length} série${series.length > 1 ? "s" : ""} enregistrée${series.length > 1 ? "s" : ""}` : "Aucune série enregistrée",
      icon: SeriesIcon,
      disabled: !series.length,
    },
    ...(mode === "vocabulary"
      ? [{ id: "random" as const, title: "Au hasard", detail: "Dans tout votre dictionnaire", icon: RandomPickIcon }]
      : []),
  ];

  const savedWordsToggle = (label: string) => (
    <Toggle
      label={label}
      hint="Les mots à revoir passent en premier, puis les autres mots enregistrés."
      checked={includeOtherSaved}
      onChange={(event) => {
        setIncludeOtherSaved(event.target.checked);
        clearManualGeneration();
      }}
    />
  );

  const composer = (
    <div className={r.composer} data-revision-composer>
      <div className={r.main}>
        <Surface as="section" material="panel" padding="none" className={r.panel} data-revision-part>
          <span className={r.stepHead}>
            <span className={r.stepTitle}>Contenu</span>
            <span className={r.note}>Ce que la séance va vous faire travailler.</span>
          </span>
          <div className={r.modeGrid} role="group" aria-label="Contenu de la révision">
            {modeOptions.map((option) => {
              const ModeIcon =
                option.id === "vocabulary"
                  ? TranslateIcon
                  : option.id === "grammar"
                    ? GraduationCap
                    : option.id === "flashcards"
                      ? WordIcon
                      : Grid2X2;
              return (
                <SurfaceButton
                  key={option.id}
                  aria-pressed={mode === option.id}
                  className={r.option}
                  onClick={() => {
                    setMode(option.id);
                    if (option.id !== "vocabulary") {
                      setSelectedVocabularyThemes([]);
                      setRandomVocabulary(false);
                    }
                    if (option.id !== "vocabulary" && option.id !== "flashcards") setSelectedSeriesIds([]);
                    clearManualGeneration();
                    setError("");
                  }}
                >
                  <IconMark size="small">
                    <ModeIcon size={iconSize.sm} />
                  </IconMark>
                  <span className={r.optionCopy}>
                    <span className={r.optionTitle}>{option.title}</span>
                    <span className={r.note}>{option.description}</span>
                  </span>
                </SurfaceButton>
              );
            })}
          </div>
        </Surface>

        {(mode === "vocabulary" || mode === "flashcards") && (
          <Surface as="section" material="panel" padding="none" className={r.panel} data-revision-part>
            <span className={r.stepHead}>
              <span className={r.stepTitle}>{mode === "flashcards" ? "Les cartes" : "Les mots"}</span>
              <span className={r.note}>D’où viennent les mots de la séance. Vous pouvez choisir plusieurs thèmes ou plusieurs séries.</span>
            </span>
            <div className={r.sourceGrid} role="group" aria-label="Source des mots">
              {wordSources.map((source) => {
                const SourceIcon = source.icon;
                return (
                  <SurfaceButton
                    key={source.id}
                    aria-pressed={vocabSource === source.id}
                    disabled={source.disabled}
                    className={r.option}
                    onClick={() => chooseSource(source.id)}
                  >
                    <IconMark size="small">
                      <SourceIcon size={iconSize.sm} />
                    </IconMark>
                    <span className={r.optionCopy}>
                      <span className={r.optionTitle}>{source.title}</span>
                      <span className={r.note}>{source.detail}</span>
                    </span>
                  </SurfaceButton>
                );
              })}
            </div>

            {vocabSource === "due" && (
              <div className={r.panelFoot}>
                {savedWordsToggle(mode === "flashcards" ? "Inclure toutes les cartes" : "Ajouter des mots enregistrés")}
              </div>
            )}

            {vocabSource === "themes" && (
              <div className={r.sourceBody}>
                <SearchField
                  className={r.search}
                  label="Rechercher un thème de vocabulaire"
                  value={vocabularyThemeSearch}
                  onChange={(event) => setVocabularyThemeSearch(event.target.value)}
                  placeholder="Rechercher un thème…"
                />
                <div className={r.rows} role="group" aria-label="Thèmes de vocabulaire">
                  {visibleVocabularyThemes.map(({ id, label }) => {
                    const count = vocabularyThemeCounts[id] || 0;
                    const selected = selectedVocabularyThemes.includes(id);
                    return (
                      <SurfaceButton
                        key={id}
                        aria-pressed={selected}
                        className={r.row}
                        onClick={() => {
                          setSelectedVocabularyThemes((current) =>
                            current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
                          );
                          clearManualGeneration();
                          setError("");
                        }}
                      >
                        <span className={r.check} aria-hidden="true">
                          {selected && <CorrectIcon size={iconSize.xs} />}
                        </span>
                        <span className={r.optionTitle}>{label}</span>
                        <span className={r.count}>{`${count} ${count > 1 ? "mots" : "mot"}`}</span>
                      </SurfaceButton>
                    );
                  })}
                  {!visibleVocabularyThemes.length && (
                    <span className={r.empty}>Aucun thème ne correspond à cette recherche.</span>
                  )}
                </div>
              </div>
            )}

            {vocabSource === "series" && (
              <div className={r.sourceBody}>
                {series.length > 6 && (
                  <SearchField
                    className={r.search}
                    label="Rechercher une série"
                    value={seriesSearch}
                    onChange={(event) => setSeriesSearch(event.target.value)}
                    placeholder="Rechercher une série…"
                  />
                )}
                <div className={r.rows} role="group" aria-label="Séries enregistrées">
                  {visibleSeries.map((item) => {
                    const selected = selectedSeriesIds.includes(item.id);
                    return (
                      <SurfaceButton
                        key={item.id}
                        aria-pressed={selected}
                        className={r.row}
                        onClick={() => pickSeries(item.id)}
                      >
                        <span className={r.check} aria-hidden="true">
                          {selected && <CorrectIcon size={iconSize.xs} />}
                        </span>
                        <span className={r.optionTitle}>{item.title}</span>
                        <span className={r.count}>{`${item.wordCount} mots`}</span>
                      </SurfaceButton>
                    );
                  })}
                  {!visibleSeries.length && <span className={r.empty}>Aucune série ne correspond à cette recherche.</span>}
                </div>
              </div>
            )}

            {vocabSource === "random" && (
              <span className={r.note}>Les mots seront tirés au hasard dans tout votre dictionnaire, dus ou non.</span>
            )}
          </Surface>
        )}

        {(mode === "grammar" || mode === "mixed") && (
          <Surface as="section" material="panel" padding="none" className={r.panel} data-revision-part>
            <span className={r.stepHead}>
              <span className={r.stepTitle}>Notions de grammaire</span>
              <span className={r.note}>Choisissez une ou plusieurs notions. Les questions sont inédites à chaque séance.</span>
            </span>
            <div className={r.toolbar}>
              <SearchField
                className={r.search}
                label="Rechercher une notion de grammaire"
                value={topicSearch}
                onChange={(event) => setTopicSearch(event.target.value)}
                placeholder="Rechercher une notion…"
              />
              <div className={h.chipRow} role="group" aria-label="Filtrer par niveau">
                {["Tous", ...levels].map((level) => (
                  <Chip key={level} selected={topicLevel === level} onClick={() => setTopicLevel(level)}>
                    {level}
                  </Chip>
                ))}
              </div>
            </div>
            <div className={r.list} role="group" aria-label="Notions de grammaire">
              {visibleTopics.map((topic) => {
                const selected = selectedTopics.includes(topic.id);
                return (
                  <SurfaceButton
                    key={topic.id}
                    aria-pressed={selected}
                    className={`${r.option} ${r.topic}`}
                    onClick={() => toggleTopic(topic.id)}
                  >
                    <span className={r.check} aria-hidden="true">
                      {selected && <CorrectIcon size={iconSize.xs} />}
                    </span>
                    <span className={r.optionCopy}>
                      <span className={r.optionTitle}>{topic.title}</span>
                      <span className={r.note}>{topic.description}</span>
                    </span>
                    <span className={r.badges}>
                      <Badge>{topic.level}</Badge>
                      {topic.savedLesson && <Badge tone="word">Leçon</Badge>}
                    </span>
                  </SurfaceButton>
                );
              })}
              {!visibleTopics.length && (
                <span className={r.empty}>Aucune notion ne correspond à cette recherche.</span>
              )}
            </div>
            {mode === "mixed" && (
              <div className={r.panelFoot}>{savedWordsToggle("Ajouter des mots enregistrés")}</div>
            )}
          </Surface>
        )}

        {mode !== "flashcards" && (
          <details className={r.extra} open={!!practiceFocus} data-revision-extra>
            <summary className={r.foldSummary}>
              <IconMark size="small">
                <Filter size={iconSize.sm} />
              </IconMark>
              <span className={r.foldCopy}>
                <span className={r.stepTitle}>Personnaliser les questions</span>
                <span className={r.note}>Formats de réponse et point précis à travailler</span>
              </span>
              <ContinueIcon size={iconSize.md} aria-hidden="true" className={r.foldChevron} />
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

        {manualPrompt && (
          <Surface as="section" material="panel" padding="none" className={r.panel}>
            <span className={r.stepHead}>
              <span className={r.stepTitle}>Générer des questions avec l’IA</span>
              <span className={r.note}>Collez la réponse de l’IA, puis validez pour commencer.</span>
            </span>
            <ManualExchange
              prompt={manualPrompt}
              response={manualResponse}
              setResponse={setManualResponse}
              placeholder={'{"questions":[…]}'}
            />
          </Surface>
        )}
      </div>

      <Surface as="aside" material="panel" padding="none" className={`${r.panel} ${r.rail}`} aria-label="Votre séance" data-revision-part>
        <span className={r.stepHead}>
          <span className={r.stepTitle}>Votre séance</span>
        </span>
        <dl className={r.summary}>
          <div>
            <dt>Contenu</dt>
            <dd>{modeTitle}</dd>
          </div>
          <div>
            <dt>{mode === "grammar" || mode === "mixed" ? "Notions" : "Mots"}</dt>
            <dd>{selectionSummary}</dd>
          </div>
        </dl>
        <span className={r.fieldLabel}>Objectif</span>
        <Tabs<"time" | "count">
          label="Type d’objectif"
          fill
          value={targetMode}
          onChange={(next) => {
            setTargetMode(next);
            setTargetValue(5);
            clearManualGeneration();
          }}
          items={[
            { id: "time", label: "Durée", icon: <DurationIcon size={iconSize.sm} aria-hidden="true" /> },
            {
              id: "count",
              label: mode === "flashcards" ? "Cartes" : "Questions",
              icon: <ActivityListIcon size={iconSize.sm} aria-hidden="true" />,
            },
          ]}
        />
        <div
          className={r.goals}
          role="group"
          aria-label={targetMode === "time" ? "Durée cible" : "Nombre de questions"}
        >
          {(targetMode === "time" ? [5, 10, 15] : [5, 10, 20]).map((value) => (
            <SurfaceButton
              key={value}
              className={`${r.option} ${r.goal}`}
              aria-pressed={targetValue === value}
              disabled={!!selectedSeries && value > selectedSeries.wordCount}
              onClick={() => {
                setTargetValue(value);
                clearManualGeneration();
              }}
            >
              <span className={r.goalValue}>{value}</span>
              <span className={r.note}>{goalUnit}</span>
            </SurfaceButton>
          ))}
        </div>
        <span className={r.note}>{goalNote}</span>
        <span className={r.railFoot}>
          <ControlButton
            variant="primary"
            size="comfortable"
            className={r.start}
            icon={
              busy ? (
                <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
              ) : mode !== "flashcards" ? (
                <AiIcon size={iconSize.md} aria-hidden="true" />
              ) : (
                <WordIcon size={iconSize.md} aria-hidden="true" />
              )
            }
            disabled={busy || !!startBlockedReason}
            onClick={() => void beginRevision(undefined, manualResponse || undefined)}
          >
            {busy
              ? "Préparation de votre séance…"
              : manualPrompt
                ? "Valider les questions et commencer"
                : mode === "flashcards"
                  ? "Commencer les cartes"
                  : "Générer ma révision avec l’IA"}
          </ControlButton>
          {!busy && startBlockedReason ? (
            <span className={r.blocked} role="status">
              <IconMark tint="var(--tone-sand)" size="small">
                <InfoIcon size={iconSize.sm} />
              </IconMark>
              <span className={r.blockedText}>{startBlockedReason}</span>
              {overview?.active && (
                <ControlButton
                  size="row"
                  icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={() =>
                    resumeCalloutRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                >
                  Voir la séance
                </ControlButton>
              )}
            </span>
          ) : (
            <span className={r.note}>
              {selectedSeries
                ? `Les questions seront créées à partir ${selectedSeries.many ? "de" : "de la série"} ${selectedSeries.title}.`
                : mode !== "flashcards"
                  ? "Des questions inédites, rédigées en français à partir de vos mots et notions."
                  : `${overview?.dueCount ?? 0} cartes dues aujourd’hui · notez votre rappel après chaque carte.`}
            </span>
          )}
        </span>
      </Surface>
    </div>
  );

  return formatQuotedNodes(
    <div className="revision-studio practice-workspace">
      <PageWash skill={view === "activities" ? activitySkill : undefined} />
      <header className={h.head} data-activites-head>
        <div className={h.headText}>
          <h1 className={t.pageTitle}>Activités & révision</h1>
          <p className={`${t.meta} ${h.onWash}`}>Un peu de pratique. Des acquis qui restent.</p>
        </div>
      </header>

      <ModeSwitch<"activities" | "revision">
        label="Activités et révision"
        className={h.switch}
        door={[
          {
            label: savedView ? "Revenir aux activités du jour" : "Activités enregistrées",
            icon: SaveActivityIcon,
            tone: "flag-1",
            active: savedView,
            onOpen: () => router.push(savedView ? "/flashcards?tab=activities" : "/flashcards?tab=saved"),
          },
          { label: "La Revanche : vos points faibles", icon: TrainTaskIcon, tone: "flag-1", onOpen: () => router.push("/revanche") },
          { label: "Ouvrir le Planificateur", icon: PlannerIcon, tone: "flag-3", onOpen: () => router.push("/schedule") },
        ]}
        value={view === "activities" ? "activities" : "revision"}
        onChange={(next) => {
          setError("");
          if (next === "activities") {
            if (savedView) router.push("/flashcards?tab=activities");
            else setView("activities");
          }
          else setView(session?.status === "in_progress" ? "quiz" : "setup");
        }}
        items={[
          {
            id: "activities",
            label: "Activités du jour",
            icon: ActivityListIcon,
            tone: "flag-1",
          },
          {
            id: "revision",
            label: "Révision",
            icon: RevisionIcon,
            tone: "flag-3",
            count: overview?.dueCount,
            countLabel: overview ? `${overview.dueCount} à revoir · ${overview.savedCount} mots enregistrés` : undefined,
          },
        ]}
      />
      {view !== "activities" && (
        <Tabs<"session" | "history">
          label="Séances de révision"
          className={h.switch}
          value={view === "history" || view === "detail" ? "history" : "session"}
          onChange={(next) => {
            setError("");
            if (next === "history") {
              setView("history");
              setHistoryPage(1);
            } else setView(session?.status === "in_progress" ? "quiz" : "setup");
          }}
          items={[
            { id: "session", label: "Ma séance", icon: <PlayIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "history", label: "Historique", icon: <HistoryIcon size={iconSize.md} aria-hidden="true" />, count: overview?.history.total },
          ]}
        />
      )}

      <ErrorMessage message={error} report="Revision: session" />

      {view === "activities" && (
        <ScheduledActivities
          scheduleId={initialScheduleId}
          activityId={initialActivityId}
          initialAttemptId={initialAttemptId}
          initialReport={initialReport}
          saved={savedView}
          onSkill={setActivitySkill}
        />
      )}

      {view === "setup" && (
        <section className={r.setup} data-mode={mode} data-revision-setup>
          <div className={h.setupHead}>
            <SectionHeading icon={RevisionIcon} tone="flag-3">Préparer une séance</SectionHeading>
            <h2 className={t.panelTitle}>Composez votre séance.</h2>
            <p className={`${t.meta} ${h.onWash}`}>Choisissez votre contenu et votre objectif. Vous pourrez faire une pause à tout moment.</p>
          </div>

          {overview?.active && (
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${r.panel} ${r.lead} motion-enter`}
              ref={resumeCalloutRef}
              data-revision-active
            >
              <IconMark size="large">
                <HistoryIcon size={iconSize.lg} />
              </IconMark>
              <span className={r.leadCopy}>
                <span className={r.leadTitle}>
                  {legacyActive ? "Une ancienne séance doit être mise à niveau" : "Une séance est en cours"}
                </span>
                <span className={r.leadMeta}>
                  {legacyActive
                    ? "Ce format de question n’est plus proposé. Recommencez pour obtenir le nouveau quiz à choix multiple."
                    : `${overview.active.questions.length} question${overview.active.questions.length > 1 ? "s" : ""} · ${answeredCount} déjà traitée${answeredCount > 1 ? "s" : ""} · commencée le ${formatDate(overview.active.createdAt)}`}
                </span>
                {!legacyActive && (
                  <ProgressBar
                    value={answeredCount}
                    max={overview.active.questions.length}
                    label="Progression de la séance"
                    className={r.leadProgress}
                  />
                )}
                <span className={r.note}>
                  Fermer la séance l’écarte de l’historique et ne met pas à jour le calendrier de révision.
                </span>
              </span>
              <span className={r.leadActions}>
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
              </span>
            </Surface>
          )}

          {overview?.active ? (
            <details className={r.fold}>
              <summary className={r.foldSummary}>
                <IconMark size="small">
                  <PlannerIcon size={iconSize.sm} />
                </IconMark>
                <span className={r.foldCopy}>
                  <span className={r.stepTitle}>Préparer une nouvelle séance</span>
                  <span className={r.note}>Vous pourrez la lancer une fois la séance en cours terminée ou fermée.</span>
                </span>
                <ContinueIcon size={iconSize.md} aria-hidden="true" className={r.foldChevron} />
              </summary>
              {composer}
            </details>
          ) : (
            composer
          )}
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
        <Surface as="section" material="panel" padding="none" className={`revision-history ${h.panel}`}>
          <div className={h.panelHead}>
            <SectionHeading icon={HistoryIcon} tone="flag-1">Votre parcours</SectionHeading>
            <h2 className={t.panelTitle}>Historique des révisions</h2>
            <p className={t.meta}>
              Retrouvez vos séances, leurs résultats et les notions travaillées · {history?.total ?? 0} séance
              {(history?.total ?? 0) === 1 ? "" : "s"}
            </p>
          </div>
          <div className={h.toolbar}>
            <SearchField
              label="Rechercher dans l’historique"
              value={historyQuery}
              onChange={(event) => {
                setHistoryQuery(event.target.value);
                setHistoryPage(1);
              }}
              placeholder="Rechercher une notion…"
            />
            <div
              className={h.chipRow}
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
                <Chip
                  key={item.id}
                  selected={historyKind === item.id}
                  onClick={() => {
                    setHistoryKind(item.id);
                    setHistoryPage(1);
                  }}
                >
                  {item.label}
                </Chip>
              ))}
            </div>
          </div>
          <DataTable<HistoryItem>
            label="Vos révisions"
            caption="Vos séances de révision, triables"
            rows={history?.items || []}
            rowKey={(item) => item.id}
            rowLabel={(item) => `Ouvrir la révision ${modeName(item.kind)} du ${formatDate(item.completedAt || item.createdAt)}`}
            onOpen={(item) => {
              if (!busy) void openHistoryItem(item.id);
            }}
            sortState={{ column: historySort, descending: historyDirection === "desc" }}
            onSort={(next) => void updateSort(next.column)}
            columns={[
              { id: "date", label: "Date", sort: () => 0, render: (item) => formatDate(item.completedAt || item.createdAt) },
              {
                id: "content",
                label: "Contenu",
                main: true,
                render: (item) => (
                  <span className={h.cellStack}>
                    <span className={h.cellLine}>
                      {item.kind === "grammar" ? <HintIcon size={iconSize.sm} aria-hidden="true" /> : <WordIcon size={iconSize.sm} aria-hidden="true" />}
                      {modeName(item.kind)}
                    </span>
                    <span className={t.meta}>
                      {item.meta.topicTitles?.join(" · ") || item.meta.wordTitles?.join(" · ") || `${item.questionCount} questions`}
                    </span>
                  </span>
                ),
              },
              {
                id: "score",
                label: "Résultat",
                sort: () => 0,
                render: (item) => (
                  <span className={h.cellStack}>
                    <span>
                      {item.score}/{item.questionCount}
                    </span>
                    <ProgressBar value={item.score} max={item.questionCount || 1} label={`Résultat : ${item.score} sur ${item.questionCount}`} className={h.score} />
                  </span>
                ),
              },
              { id: "duration", label: "Durée", sort: () => 0, render: (item) => formatDuration(item.durationSeconds) },
            ]}
            actions={(item) => (
              <ControlButton
                variant="icon"
                danger
                tooltip="Supprimer cette révision"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteTarget(item.id);
                }}
              >
                <DeleteIcon size={iconSize.md} />
              </ControlButton>
            )}
            empty={
              <span className={h.empty}>
                <HistoryIcon size={iconSize.lg} aria-hidden="true" />
                <span className={t.body}>Aucune révision trouvée</span>
                <span className={t.meta}>Vos séances terminées apparaîtront ici.</span>
              </span>
            }
          />
          {history && history.pageCount > 1 && (
            <div className={h.pages}>
              <span className={t.meta}>
                Page {history.page} sur {history.pageCount} · {history.total} séances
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
        </Surface>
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
