// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import PageWash from "@/components/ui/PageWash";
import Tabs from "@/components/ui/Tabs";
import Surface from "@/components/ui/Surface";
import DataTable from "@/components/ui/DataTable";
import { ProgressBar } from "@/components/ui/Progress";
import Chip from "@/components/ui/Chip";
import Toggle from "@/components/ui/Toggle";
import SearchField from "@/components/ui/SearchField";
import t from "@/components/ui/Type.module.css";
import h from "./RevisionStudio.module.css";
import r from "./RevisionSetup.module.css";
import ScheduledActivities from "./ScheduledActivities";
import { skillColors, type SkillId } from "@/lib/skill-appearance";
import PageHero from "./PageHero";
import RevisionQuiz from "./RevisionQuiz";
import { Skeleton } from "@/components/ui/Progress";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { Confirmation } from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import IconMark from "@/components/ui/IconMark";
import {
  AddIcon,
  AiIcon,
  AllCategoriesIcon,
  BackIcon,
  CardsIcon,
  CloseIcon,
  ContinueIcon,
  DeleteIcon,
  DisclosureIcon,
  DurationIcon,
  LessonIcon,
  HintIcon,
  SeriesIcon,
  ThemesIcon,
  RandomPickIcon,
  HistoryIcon,
  ActivityListIcon,
  RevisionIcon,
  PlannerIcon,
  LoadingIcon,
  PlayIcon,
  RestartIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { formatDuration, type RevisionMode as Mode, type RevisionSession } from "./revision-quiz";
import {
  practiceFormats,
  practiceFormatLabels,
  selectedPracticeFormats,
  togglePracticeFormat,
} from "@/lib/interactive-practice";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import { openCreator } from "@/components/create/events";
import SkillDrawing from "@/components/ui/SkillDrawing";
import TextField from "@/components/ui/TextField";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
    description: "Des questions sur vos mots",
  },
  {
    id: "grammar",
    title: "Grammaire",
    description: "Des questions sur vos notions",
  },
  {
    id: "mixed",
    title: "Un mélange",
    description: "Des mots et de la grammaire",
  },
  {
    id: "flashcards",
    title: "Cartes mémoire",
    description: "Des cartes à retourner",
  },
];
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];

const modeTones: Record<Mode, string> = { vocabulary: skillColors.vocabulary, grammar: skillColors.grammar, mixed: skillColors.speaking, flashcards: skillColors.reading, essentials: skillColors.vocabulary };

/** One question of the set-up: its name at the left, its answers in a line. */
function Setting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={r.setting}>
      <h2>{name}</h2>
      <div>{children}</div>
    </div>
  );
}

const SHOWN = 12;
type Item = { id: string; label: string; count?: number; hint?: string; marked?: boolean };
/** Themes, series or notions as words you tick: the first ones, a search, and the rest on demand. */
function Choices({ label, search, items, picked, onPick }: { label: string; search: string; items: Item[]; picked: string[]; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  // What was ticked when the list opened comes first, then holds its place while you tick.
  const [first] = useState(() => new Set(picked));
  const needle = query.trim().toLocaleLowerCase("fr");
  const found = items
    .filter((item) => !needle || `${item.label} ${item.hint ?? ""}`.toLocaleLowerCase("fr").includes(needle))
    .sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  const shown = all || needle ? found : found.slice(0, SHOWN);
  return (
    <div className={r.choices}>
      {items.length > SHOWN && <SearchField className={r.search} label={search} placeholder="Rechercher…" value={query} onChange={(event) => setQuery(event.target.value)} />}
      <div className={r.chips} role="group" aria-label={label}>
        {shown.map((item) => (
          <Chip key={item.id} selected={picked.includes(item.id)} count={item.count} title={item.hint} icon={item.marked ? <LessonIcon size={iconSize.sm} aria-hidden="true" /> : undefined} onClick={() => onPick(item.id)}>
            {item.label}
          </Chip>
        ))}
        {!shown.length && <span className={r.note}>Aucun résultat. Essayez un autre mot.</span>}
      </div>
      {!all && !needle && found.length > SHOWN && (
        <ControlButton variant="quiet" size="row" icon={<DisclosureIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setAll(true)}>
          Voir les autres
        </ControlButton>
      )}
    </div>
  );
}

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
  const [sourcePick, setSourcePick] = useState<"due" | "themes" | "series" | "random">("due");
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
  const goalUnit = targetMode === "time" ? "min" : mode === "flashcards" ? "cartes" : "questions";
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
              : availableVocabCount < requestedVocabCount
                ? `Vous avez ${availableVocabCount} ${mode === "flashcards" ? "carte" : "mot"}${availableVocabCount > 1 ? "s" : ""} à revoir : la séance sera plus courte.`
                : "";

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

  const chooseMode = (next: Mode) => {
    setMode(next);
    if (next !== "vocabulary") {
      setSelectedVocabularyThemes([]);
      setRandomVocabulary(false);
    }
    if (next !== "vocabulary" && next !== "flashcards") setSelectedSeriesIds([]);
    clearManualGeneration();
    setError("");
  };
  const pickTheme = (id: string) => {
    setSelectedVocabularyThemes((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
    clearManualGeneration();
    setError("");
  };
  /** The session in one line, beside the button that prepares it. */
  const about =
    mode === "grammar" || mode === "mixed"
      ? selectedTopics.length === 1
        ? (topics.find((topic) => topic.id === selectedTopics[0])?.title ?? "une notion")
        : `${selectedTopics.length} notions`
      : vocabSource === "random"
        ? "des mots au hasard"
        : selectedSeries
          ? selectedSeries.title
          : selectedVocabularyThemes.length === 1
            ? (VOCABULARY_THEMES.find((theme) => theme.id === selectedVocabularyThemes[0])?.label ?? "un thème")
            : selectedVocabularyThemes.length
              ? `${selectedVocabularyThemes.length} thèmes`
              : "vos mots à revoir";
  const goalWords = targetMode === "time" ? `${targetValue} minutes` : `${targetValue} ${mode === "flashcards" ? "cartes" : "questions"}`;
  const starting = busy || !!startBlockedReason;

  const composer = (
    <div className={r.composer} data-revision-composer>
      <div className={r.kinds} role="group" aria-label="Contenu de la révision" data-revision-part>
        {modeOptions.map((option) => {
          const ModeIcon = option.id === "flashcards" ? CardsIcon : AllCategoriesIcon;
          return (
            <SurfaceButton key={option.id} aria-pressed={mode === option.id} aria-label={`${option.title}. ${option.description}`} className={r.kind} style={{ "--tone": modeTones[option.id] } as CSSProperties} onClick={() => chooseMode(option.id)}>
              <span className={r.picture}>{option.id === "vocabulary" || option.id === "grammar" ? <SkillDrawing skill={option.id} /> : <ModeIcon size={iconSize.xl} aria-hidden="true" />}</span>
              <b>{option.title}</b>
              <small>{option.description}</small>
            </SurfaceButton>
          );
        })}
      </div>

      <Surface as="section" material="surface" padding="none" className={r.panel} aria-label="Votre séance" data-revision-part>
        {(mode === "vocabulary" || mode === "flashcards") && (
          <Setting name={mode === "flashcards" ? "Quelles cartes" : "Quels mots"}>
            <Tabs<WordSource>
              size="row"
              label="Source des mots"
              value={vocabSource}
              onChange={chooseSource}
              items={wordSources.map(({ id, title, icon: SourceIcon, disabled }) => ({ id, label: title, disabled, icon: <SourceIcon size={iconSize.md} aria-hidden="true" /> }))}
            />
            {vocabSource === "due" && savedWordsToggle(mode === "flashcards" ? "Inclure toutes les cartes" : "Ajouter des mots enregistrés")}
            {vocabSource === "random" && <span className={r.note}>Tirés dans tout votre dictionnaire, dus ou non.</span>}
          </Setting>
        )}
        {(mode === "vocabulary" || mode === "flashcards") && vocabSource === "themes" && (
          <Setting name="Quels thèmes">
            <Choices label="Thèmes de vocabulaire" search="Rechercher un thème de vocabulaire" items={VOCABULARY_THEMES.map(({ id, label }) => ({ id, label, count: vocabularyThemeCounts[id] || 0 }))} picked={selectedVocabularyThemes} onPick={pickTheme} />
          </Setting>
        )}
        {(mode === "vocabulary" || mode === "flashcards") && vocabSource === "series" && (
          <Setting name="Quelles séries">
            <Choices label="Séries enregistrées" search="Rechercher une série" items={series.map((item) => ({ id: item.id, label: item.title, count: item.wordCount }))} picked={selectedSeriesIds} onPick={pickSeries} />
          </Setting>
        )}
        {(mode === "grammar" || mode === "mixed") && (
          <Setting name="Quelles notions">
            <Tabs<string> size="row" label="Filtrer par niveau" value={topicLevel} onChange={setTopicLevel} items={["Tous", ...levels].map((id) => ({ id, label: id }))} />
            <Choices
              key={topicLevel}
              label="Notions de grammaire"
              search="Rechercher une notion de grammaire"
              items={topics.filter((topic) => topicLevel === "Tous" || topic.level === topicLevel || selectedTopics.includes(topic.id)).map((topic) => ({ id: topic.id, label: topic.title, hint: `${topic.description} ${topic.categoryTitle}, ${topic.level}${topic.savedLesson ? ", vous avez la leçon" : ""}`, marked: topic.savedLesson }))}
              picked={selectedTopics}
              onPick={toggleTopic}
            />
            {mode === "mixed" && savedWordsToggle("Ajouter des mots enregistrés")}
          </Setting>
        )}
        <Setting name="Combien">
          <Tabs<"time" | "count">
            size="row"
            label="Type d’objectif"
            value={targetMode}
            onChange={(next) => {
              setTargetMode(next);
              setTargetValue(5);
              clearManualGeneration();
            }}
            items={[
              { id: "count", label: mode === "flashcards" ? "Cartes" : "Questions", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "time", label: "Minutes", icon: <DurationIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
          <span className={r.chips} role="group" aria-label={targetMode === "time" ? "Durée cible" : "Nombre de questions"}>
            {(targetMode === "time" ? [5, 10, 15] : [5, 10, 20]).map((value) => (
              <Chip
                key={value}
                aria-label={`${value} ${goalUnit}`}
                selected={targetValue === value}
                disabled={!!selectedSeries && value > selectedSeries.wordCount}
                onClick={() => {
                  setTargetValue(value);
                  clearManualGeneration();
                }}
              >
                {value}
              </Chip>
            ))}
          </span>
          {goalNote && <span className={r.note}>{goalNote}</span>}
        </Setting>
        {mode !== "flashcards" && (
          <Setting name="Quelles questions">
            <span className={r.chips} role="group" aria-label="Type de réponse">
              {practiceFormats.map((id) => (
                <Chip
                  key={id}
                  icon={<PracticeFormatIcon format={id} />}
                  selected={selectedPracticeFormats(practiceFormat).includes(id)}
                  onClick={() => {
                    setPracticeFormat(togglePracticeFormat(practiceFormat, id));
                    clearManualGeneration();
                  }}
                >
                  {practiceFormatLabels[id]}
                </Chip>
              ))}
            </span>
            <TextField
              className={r.focus}
              label="Point précis à travailler"
              value={practiceFocus}
              maxLength={600}
              placeholder="Facultatif. Ex. ne… jamais / ne… plus"
              onChange={(event) => {
                setPracticeFocus(event.target.value);
                clearManualGeneration();
              }}
            />
          </Setting>
        )}
        {manualPrompt && (
          <Setting name="Avec votre IA">
            <ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} placeholder={'{"questions":[…]}'} />
          </Setting>
        )}
        <footer className={r.go}>
          <span>
            <b>{!busy && startBlockedReason ? "Encore un choix" : `${goalWords} sur ${about}`}</b>
            {!busy && startBlockedReason && (
              <span className={r.note} role="status">
                {startBlockedReason}
              </span>
            )}
          </span>
          {overview?.active && (
            <ControlButton size="row" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={() => resumeCalloutRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}>
              Voir la séance
            </ControlButton>
          )}
          <ControlButton
            variant="primary"
            size="row"
            icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" /> : mode !== "flashcards" ? <AiIcon size={iconSize.md} aria-hidden="true" /> : <CardsIcon size={iconSize.md} aria-hidden="true" />}
            disabled={starting}
            onClick={() => void beginRevision(undefined, manualResponse || undefined)}
          >
            {busy ? "Préparation de votre séance…" : manualPrompt ? "Valider les questions et commencer" : mode === "flashcards" ? "Commencer les cartes" : "Préparer ma révision"}
          </ControlButton>
        </footer>
      </Surface>
    </div>
  );

  const modes = (
    <Tabs<"activities" | "revision">
      label="Activités et révision"
      size="row"
      value={view === "activities" ? "activities" : "revision"}
      onChange={(next) => {
        setError("");
        if (next === "activities") setView("activities");
        else setView(session?.status === "in_progress" ? "quiz" : "setup");
      }}
      items={[
        { id: "activities", label: "Activités", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
        { id: "revision", label: "Révision", icon: <RevisionIcon size={iconSize.md} aria-hidden="true" /> },
      ]}
    />
  );
  const sessions = (
    <Tabs<"session" | "history">
      label="Séances de révision"
      size="row"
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
        { id: "history", label: "Historique", icon: <HistoryIcon size={iconSize.md} aria-hidden="true" /> },
      ]}
    />
  );

  return formatQuotedNodes(
    <div className="revision-studio practice-workspace">
      <PageWash skill={view === "activities" ? activitySkill : view === "setup" && (mode === "vocabulary" || mode === "grammar") ? mode : undefined} />
      {/* An open activity, a session or its results lead with their own title. */}
      {(view === "quiz" || view === "results" || view === "detail" || (view === "activities" && initialActivityId)) && <h1 className="sr-only">Activités & révision</h1>}
      {(view === "setup" || view === "history") && (
        <PageHero
          top={
            <>
              {modes}
              {sessions}
            </>
          }
          title={view === "setup" ? "Que voulez-vous revoir ?" : "Vos séances passées"}
          note={view === "setup" ? "Ce que vous connaissez déjà, pour ne pas l’oublier." : "Leur score, et leur correction."}
        />
      )}
      {(view === "quiz" || view === "results" || view === "detail") && (
        <div className={h.head}>
          {modes}
          {sessions}
        </div>
      )}

      <ErrorMessage message={error} report="Revision: session" />

      {view === "activities" && (
        <ScheduledActivities
          scheduleId={initialScheduleId}
          activityId={initialActivityId}
          initialAttemptId={initialAttemptId}
          initialReport={initialReport}
          saved={savedView}
          head={
            <>
              {modes}
              <ControlLink href="/schedule" variant="icon" size="row" className={h.toPlanner} tooltip="Planifier" aria-label="Planifier">
                <PlannerIcon size={iconSize.md} aria-hidden="true" />
              </ControlLink>
              <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} aria-label="Créer une activité pour aujourd’hui" onClick={() => openCreator("activity")}>
                Créer
              </ControlButton>
            </>
          }
          onSkill={setActivitySkill}
        />
      )}

      {view === "setup" && (
        <section className={r.setup} data-mode={mode} data-revision-setup>
          {overview?.active && (
            <Surface
              as="section"
              material="surface"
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
        <Surface as="section" material="surface" padding="none" className={`revision-history ${h.panel}`}>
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
