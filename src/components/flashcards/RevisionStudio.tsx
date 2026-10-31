"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduledActivities from "./ScheduledActivities";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { CircleAlert } from "lucide-react";
import InteractivePracticeAnswer from "@/components/InteractivePracticeAnswer";
import {
  practiceFormats,
  practiceFormatLabels,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import VisualOptions from "@/components/ui/VisualOptions";
import { interactiveResponseComplete } from "@/lib/interactive-practice";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import PracticeTargetControls from "@/components/PracticeTargetControls";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  BookOpen,
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Filter,
  Dumbbell,
  GraduationCap,
  Grid2X2,
  HeartPulse,
  Home,
  Languages as LanguagesIcon,
  Leaf,
  MessageCircleHeart,
  Plane,
  Radio,
  Smile,
  ShoppingBag,
  TrainFront,
  Utensils,
  UsersRound,
  History,
  Lightbulb,
  LoaderCircle,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
  Languages,
  Play,
  X,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import { VOCABULARY_THEMES } from "@/lib/vocabulary-themes";
import "./PracticeWorkspace.css";

type Mode = "vocabulary" | "grammar" | "mixed" | "flashcards" | "essentials";
type Topic = {
  id: string;
  title: string;
  level: string;
  description: string;
  categoryTitle: string;
  savedLesson: boolean;
};
type SeriesOption = { id: string; title: string; wordCount: number };
type Answer = {
  verdict?: "correct" | "partial" | "incorrect";
  correctionNote?: string;
  selected: number;
  responseText: string | null;
  correct: boolean;
  revealed: boolean;
} | null;
type Question = InteractiveQuestion & {
  id: string;
  kind: "vocabulary" | "grammar" | "flashcards" | "essentials";
  responseType:
    | "choice"
    | "flashcard"
    | "text"
    | "tiles"
    | "matching"
    | "conversation"
    | "repeat"
    | "listening_gaps";
  questionType?: string;
  questionEnglish?: string;
  title: string;
  topicId?: string;
  topicTitle?: string;
  cefrLevel?: string;
  question: string;
  options: string[];
  optionsEnglish?: string[];
  correctIndex?: number;
  expectedAnswer?: string;
  front?: string;
  back?: string;
  contextSentence?: string | null;
  notes?: string | null;
  partOfSpeech?: string | null;
  explanation?: string;
  answer: Answer;
};
type RevisionSession = {
  id: string;
  kind: Mode;
  status: "in_progress" | "completed" | "abandoned";
  createdAt: string;
  completedAt: string | null;
  questionCount: number;
  score: number;
  durationSeconds: number | null;
  meta: {
    mode?: Mode;
    targetMode?: "time" | "count";
    targetValue?: number;
    topicTitles?: string[];
    wordTitles?: string[];
    vocabCount?: number;
    grammarCount?: number;
    flashcardCount?: number;
    seriesId?: string | null;
  };
  questions: Question[];
};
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
  language: LanguagesIcon,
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
function formatDuration(value: number | null) {
  if (value === null) return "—";
  if (value < 60) return `${value} s`;
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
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
function questionTypeName(type: string) {
  const labels: Record<string, string> = {
    phrase_completion: "Compléter la phrase",
    word_choice: "Choisir le mot juste",
    connector_choice: "Choisir le connecteur",
    sentence_correction: "Corriger la phrase",
    natural_expression: "Expression naturelle",
    form_selection: "Choisir la bonne forme",
    dialogue_response: "Compléter le dialogue",
    collocation_choice: "Association de mots",
    rewrite_transformation: "Reformulation",
    error_identification: "Repérer l’erreur",
    sentence_order: "Ordre des mots",
    register_choice: "Choisir le registre",
    contextual_meaning: "Sens en contexte",
    preposition_choice: "Choisir la préposition",
    pronoun_reference: "Référent du pronom",
    paraphrase_choice: "Choisir la reformulation",
    best_reply: "Meilleure réponse",
    sentence_pair: "Même sens",
    number_recognition: "Reconnaître un nombre",
  };
  return labels[type] || "Question IA";
}
function formatQuestionText(text: string) {
  // Older generated dialogue prompts sometimes put both speakers on one line.
  return text.replace(/\s+(?=[AB]\s*[:：])/g, "\n");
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
  const [view, setView] = useState<
    "setup" | "quiz" | "results" | "history" | "detail" | "activities"
  >(
    initialTab === "history"
      ? "history"
      : initialTab === "revision" ||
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
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerDraft, setAnswerDraft] = useState("");
  const [practiceFormat, setPracticeFormat] = useState("mixed");
  const [practiceFocus, setPracticeFocus] = useState(initialFocus);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [showTranslation, setShowTranslation] = useState(
    () => getLearningPreferences().translationHints,
  );
  const [editAnswer, setEditAnswer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);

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

  const currentQuestion = session?.questions[currentIndex] || null;
  const legacyActive = !!overview?.active?.questions.some(
    (question) =>
      (question.responseType as string) === "recall" ||
      ((!question.responseType || question.responseType === "choice") &&
        question.options.length !== 4),
  );
  const answeredCount =
    session?.questions.filter((question) => question.answer).length || 0;
  const score =
    session?.questions.filter((question) => question.answer?.correct).length ||
    0;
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

  useEffect(() => {
    if (!session || view !== "quiz" || session.status !== "in_progress") return;
    const start = new Date(session.createdAt).getTime();
    const update = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [session, view]);

  useEffect(() => {
    setAnswerDraft(currentQuestion?.answer?.responseText || "");
    setSelectedOption(
      currentQuestion?.answer && currentQuestion.answer.selected >= 0
        ? currentQuestion.answer.selected
        : null,
    );
    setEditAnswer(false);
    setCardFlipped(false);
    setShowTranslation(false);
  }, [currentQuestion?.id, currentQuestion?.answer?.responseText]);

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

  useEffect(() => {
    if (!deleteTarget) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    cancelDeleteRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDeleteTarget(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      previousFocus?.focus();
    };
  }, [deleteTarget]);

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
      setCurrentIndex(0);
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
    const nextUnanswered = sessionToResume.questions.findIndex(
      (question) => !question.answer,
    );
    setCurrentIndex(
      nextUnanswered < 0
        ? Math.max(0, sessionToResume.questions.length - 1)
        : nextUnanswered,
    );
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
      setCurrentIndex(0);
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

  async function refreshSession(sessionId: string) {
    const result = await getJson<{ session: RevisionSession }>(
      `/api/practice?sessionId=${encodeURIComponent(sessionId)}`,
    );
    setSession(result.session);
    return result.session;
  }

  async function submitAnswer(reveal = false, answerOverride?: number) {
    if (!session || !currentQuestion) return;
    if (currentQuestion.answer && !editAnswer && !reveal) return;
    const answer = answerOverride ?? selectedOption;
    if (!reveal && answer === null && !answerDraft.trim()) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/practice", {
        action: "answerRevision",
        sessionId: session.id,
        questionId: currentQuestion.id,
        ...(reveal
          ? { reveal: true }
          : {
              answer: answer ?? undefined,
              responseText: answerDraft || undefined,
            }),
      });
      await refreshSession(session.id);
      setEditAnswer(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La réponse n’a pas pu être enregistrée.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function gradeFlashcard(grade: number) {
    if (
      !session ||
      !currentQuestion ||
      currentQuestion.responseType !== "flashcard" ||
      currentQuestion.answer
    )
      return;
    setBusy(true);
    setError("");
    try {
      await post("/api/practice", {
        action: "answerRevision",
        sessionId: session.id,
        questionId: currentQuestion.id,
        answer: grade,
      });
      await refreshSession(session.id);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La carte n’a pas pu être enregistrée.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function finishSession() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/practice", {
        action: "finishRevision",
        sessionId: session.id,
      });
      const finished = await refreshSession(session.id);
      setOverview((current) =>
        current ? { ...current, active: null } : current,
      );
      await loadOverview();
      await loadHistory(1);
      setHistoryPage(1);
      setView("results");
      setSession(finished);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de terminer la séance.",
      );
    } finally {
      setBusy(false);
    }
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

  async function retryMissed() {
    if (!session) return;
    if (session.kind === "flashcards") return;
    const missed = session.questions.filter(
      (question) => question.answer && !question.answer.correct,
    );
    if (!missed.length) return;
    setMode(session.meta.mode || session.kind);
    setTargetMode("count");
    setTargetValue(missed.length <= 5 ? 5 : missed.length <= 10 ? 10 : 20);
    const result = await post<{ session?: RevisionSession }>("/api/practice", {
      action: "startRevision",
      mode: session.meta.mode || session.kind,
      targetMode: "count",
      targetValue: missed.length <= 5 ? 5 : missed.length <= 10 ? 10 : 20,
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
    setCurrentIndex(0);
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
      <header className="revision-heading">
        <div>
          <span className="revision-eyebrow">VOTRE ATELIER DE PRATIQUE</span>
          <h1>
            Activités <span>& révision</span>
          </h1>
          <p>Un peu de pratique. Des acquis qui restent.</p>
        </div>
        <div className="revision-heading-stats">
          <span>
            <BookOpen size={16} />
            <b>{overview?.savedCount ?? "—"}</b> mots enregistrés
          </span>
          <span>
            <Clock3 size={16} />
            <b>{overview?.dueCount ?? "—"}</b> à revoir
          </span>
        </div>
      </header>

      <nav
        className="revision-tabs practice-destinations"
        aria-label="Activités et révision"
      >
        <button
          type="button"
          aria-label="Activités du jour"
          aria-pressed={view === "activities"}
          className={view === "activities" ? "active" : ""}
          onClick={() => {
            setView("activities");
            setError("");
          }}
        >
          <ClipboardList size={16} /> Activités du jour
        </button>
        <button
          type="button"
          aria-label="Révision"
          aria-pressed={view !== "activities"}
          className={view !== "activities" ? "active" : ""}
          onClick={() => {
            setView(session?.status === "in_progress" ? "quiz" : "setup");
            setError("");
          }}
        >
          <Sparkles size={16} /> Révision
        </button>
      </nav>
      {view !== "activities" && (
        <nav className="revision-tabs" aria-label="Séances de révision">
          <button
            type="button"
            className={view !== "history" && view !== "detail" ? "active" : ""}
            onClick={() => {
              setView(session?.status === "in_progress" ? "quiz" : "setup");
              setError("");
            }}
          >
            <Play size={16} /> Ma séance
          </button>
          <button
            type="button"
            className={view === "history" || view === "detail" ? "active" : ""}
            onClick={() => {
              setView("history");
              setHistoryPage(1);
              setError("");
            }}
          >
            <History size={16} /> Historique{" "}
            <span>{overview?.history.total ?? "—"}</span>
          </button>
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
              <Sparkles size={19} />
            </span>
          </div>

          {overview?.active && (
            <div className="revision-resume-callout">
              <span className="revision-resume-icon">
                <History size={18} />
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
                    : `${overview.active.questions.length} questions · ${overview.active.questions.filter((question) => question.answer).length} déjà traitées · commencée le ${formatDate(overview.active.createdAt)}`}
                </p>
                <small className="revision-resume-discard-note">
                  Fermer la séance l’écarte de l’historique et ne met pas à jour
                  le calendrier de révision.
                </small>
              </div>
              <div className="revision-resume-actions">
                {!legacyActive && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => void resume(overview.active!)}
                  >
                    <Play size={15} /> Reprendre
                  </button>
                )}
                <button
                  type="button"
                  className={`button ${legacyActive ? "primary" : ""}`}
                  disabled={busy}
                  onClick={() => void restart()}
                >
                  <RotateCcw size={15} />{" "}
                  {legacyActive ? "Passer au nouveau format" : "Recommencer"}
                </button>
                <button
                  type="button"
                  className="revision-close-session-button"
                  disabled={busy}
                  onClick={() => void closeActiveSession()}
                >
                  <X size={15} /> Fermer sans historique
                </button>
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
                  <button
                    type="button"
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
                        <Languages size={19} />
                      ) : option.id === "grammar" ? (
                        <GraduationCap size={19} />
                      ) : option.id === "flashcards" ? (
                        <BookOpen size={19} />
                      ) : (
                        <Grid2X2 size={19} />
                      )}
                    </span>{" "}
                    <span>
                      <b>{option.title}</b>
                      <small>{option.description}</small>
                    </span>
                  </button>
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
                  <Search size={17} />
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
                  <button
                    type="button"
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
                    <BookOpen size={15} /> Mots à réviser
                  </button>
                  <button
                    type="button"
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
                    <Sparkles size={15} /> Aléatoire · tous les thèmes
                  </button>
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
                      <button
                        type="button"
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
                      </button>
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
                  <Search size={17} />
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
                    <button
                      key={level}
                      type="button"
                      className={topicLevel === level ? "active" : ""}
                      aria-pressed={topicLevel === level}
                      onClick={() => setTopicLevel(level)}
                    >
                      {level}
                    </button>
                  ))}
                </div>
                <div
                  className="revision-topic-list"
                  role="group"
                  aria-label="Notions de grammaire"
                >
                  {visibleTopics.map((topic) => (
                    <button
                      type="button"
                      key={topic.id}
                      aria-pressed={selectedTopics.includes(topic.id)}
                      className={`revision-topic-option ${selectedTopics.includes(topic.id) ? "selected" : ""}`}
                      onClick={() => toggleTopic(topic.id)}
                    >
                      <span className="revision-topic-check">
                        {selectedTopics.includes(topic.id) && (
                          <Check size={13} />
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
                    </button>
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
                <button
                  type="button"
                  className={targetMode === "time" ? "active" : ""}
                  aria-pressed={targetMode === "time"}
                  onClick={() => {
                    setTargetMode("time");
                    setTargetValue(5);
                    clearManualGeneration();
                  }}
                >
                  Durée
                </button>
                <button
                  type="button"
                  className={targetMode === "count" ? "active" : ""}
                  aria-pressed={targetMode === "count"}
                  onClick={() => {
                    setTargetMode("count");
                    setTargetValue(5);
                    clearManualGeneration();
                  }}
                >
                  {mode === "flashcards" ? "Cartes" : "Questions"}
                </button>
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
                    <button
                      type="button"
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
                    </button>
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
                <Sparkles size={15} /> Générer des questions françaises variées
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
            <button
              type="button"
              className={`button revision-start-button ${mode !== "flashcards" ? "revision-ai-button" : "primary"}`}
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
              {busy ? (
                <LoaderCircle size={17} className="revision-spin" />
              ) : mode !== "flashcards" ? (
                <Sparkles size={17} />
              ) : (
                <BookOpen size={17} />
              )}
              {busy
                ? "Préparation de votre séance…"
                : manualPrompt
                  ? "Valider les questions et commencer"
                  : mode === "flashcards"
                    ? "Commencer les cartes"
                    : "Générer ma révision avec l’IA"}
            </button>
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

      {view === "quiz" && session && currentQuestion && (
        <section className="revision-quiz panel">
          <div className="revision-quiz-top">
            <button
              type="button"
              className="revision-back-button"
              onClick={() => setView("setup")}
            >
              <ArrowLeft size={16} /> Quitter la séance
            </button>
            <div>
              <span>
                <Clock3 size={15} /> {formatDuration(elapsed)}
                {session.meta.targetMode === "time"
                  ? ` / ${session.meta.targetValue} min visées`
                  : " écoulées"}
              </span>
              <span>
                {answeredCount} réponses · {session.questions.length} questions
              </span>
            </div>
          </div>
          <div className="revision-progress">
            <span
              style={{
                width: `${session.questions.length ? (answeredCount / session.questions.length) * 100 : 0}%`,
              }}
            />
          </div>
          <div className="revision-quiz-layout">
            <div className="revision-question-main">
              <div className="revision-question-meta">
                <span className={`revision-kind-pill ${currentQuestion.kind}`}>
                  {currentQuestion.kind === "vocabulary" ||
                  currentQuestion.kind === "flashcards" ? (
                    <BookOpen size={14} />
                  ) : (
                    <Lightbulb size={14} />
                  )}
                  {currentQuestion.kind === "vocabulary"
                    ? "Vocabulaire en contexte"
                    : currentQuestion.kind === "flashcards"
                      ? "Carte mémoire"
                      : currentQuestion.topicTitle || "Grammaire"}
                </span>
                {currentQuestion.cefrLevel && (
                  <span className="revision-level-pill">
                    {currentQuestion.cefrLevel}
                  </span>
                )}
                {currentQuestion.questionType && (
                  <span className="revision-level-pill">
                    {questionTypeName(currentQuestion.questionType)}
                  </span>
                )}
                <span>
                  {currentQuestion.kind === "flashcards"
                    ? `Carte ${currentIndex + 1} sur ${session.questions.length}`
                    : `Question ${currentIndex + 1} sur ${session.questions.length}`}
                </span>
              </div>
              {currentQuestion.responseType === "flashcard" ? (
                <div
                  className={`revision-flashcard ${cardFlipped ? "flipped" : ""}`}
                >
                  <span className="revision-eyebrow">
                    {cardFlipped ? "RÉPONSE" : "RAPPELEZ-VOUS"}
                  </span>
                  <h2 lang="fr">
                    {currentQuestion.front || currentQuestion.question}
                  </h2>
                  {cardFlipped ? (
                    <>
                      <p className="revision-flashcard-back">
                        {currentQuestion.back}
                      </p>
                      {currentQuestion.contextSentence && (
                        <p className="revision-flashcard-context" lang="fr">
                          {currentQuestion.contextSentence}
                        </p>
                      )}
                      {currentQuestion.notes && (
                        <p className="revision-flashcard-notes">
                          {currentQuestion.notes}
                        </p>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => setCardFlipped(true)}
                    >
                      Retourner la carte <ArrowRight size={15} />
                    </button>
                  )}
                  {cardFlipped && (
                    <div className="revision-flashcard-grades">
                      {["À revoir", "Difficile", "Bien", "Facile"].map(
                        (label, grade) => (
                          <button
                            key={label}
                            type="button"
                            className={`revision-flashcard-grade grade-${grade} ${currentQuestion.answer?.selected === grade ? "selected" : ""}`}
                            disabled={busy}
                            onClick={() => void gradeFlashcard(grade)}
                          >
                            <b>{label}</b>
                            <small>{["1", "2", "3", "4"][grade]}</small>
                          </button>
                        ),
                      )}
                    </div>
                  )}
                  {currentQuestion.answer && (
                    <div className="revision-feedback success">
                      <b>
                        Carte évaluée ·{" "}
                        {
                          (
                            [
                              "À revoir",
                              "Difficile",
                              "Bien",
                              "Facile",
                            ] as string[]
                          )[currentQuestion.answer.selected]
                        }
                      </b>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <h2 lang="fr">
                    <InteractiveText
                      text={formatQuestionText(currentQuestion.question)}
                    />
                  </h2>
                  <PracticeAudioButton
                    text={currentQuestion.question}
                    language={currentQuestion.questionLanguage || "fr"}
                    label="Écouter la question"
                  />
                  {currentQuestion.questionEnglish && (
                    <button
                      type="button"
                      className={`revision-translation-toggle ${showTranslation ? "active" : ""}`}
                      aria-pressed={showTranslation}
                      onClick={() => setShowTranslation((value) => !value)}
                    >
                      <Languages size={15} />
                      {showTranslation
                        ? "Masquer la traduction"
                        : "Afficher la traduction"}
                    </button>
                  )}
                  {showTranslation && currentQuestion.questionEnglish && (
                    <p className="revision-question-translation" lang="en">
                      {formatQuestionText(currentQuestion.questionEnglish)}
                    </p>
                  )}
                  {!currentQuestion.questionEnglish && (
                    <p className="revision-translation-unavailable">
                      La traduction n’était pas incluse dans cette ancienne
                      séance. Les nouvelles séances la préparent
                      automatiquement.
                    </p>
                  )}
                  {!currentQuestion.answer && !editAnswer && (
                    <p className="revision-answer-hint">
                      {currentQuestion.responseType &&
                      currentQuestion.responseType !== "choice"
                        ? "Composez votre réponse, puis choisissez Vérifier."
                        : "Choisissez une réponse pour la vérifier immédiatement."}
                      Vous pourrez encore la modifier avant de terminer.
                    </p>
                  )}
                  {currentQuestion.answer && !editAnswer ? (
                    <AnswerFeedback
                      question={currentQuestion}
                      onEdit={() => setEditAnswer(true)}
                    />
                  ) : (
                    <>
                      {currentQuestion.responseType &&
                      currentQuestion.responseType !== "choice" ? (
                        <>
                          <InteractivePracticeAnswer
                            key={currentQuestion.id}
                            question={currentQuestion}
                            value={answerDraft}
                            onChange={setAnswerDraft}
                            disabled={busy}
                          />
                          <button
                            className="button primary"
                            disabled={
                              busy ||
                              !interactiveResponseComplete(
                                currentQuestion,
                                answerDraft,
                              )
                            }
                            onClick={() => void submitAnswer()}
                          >
                            {currentQuestion.responseType === "repeat"
                              ? "Valider la pratique"
                              : "Vérifier ma réponse"}
                          </button>
                        </>
                      ) : (
                        <div
                          className="revision-answer-options"
                          role="radiogroup"
                          aria-label="Choisir une réponse"
                        >
                          {currentQuestion.options.map((option, index) => (
                            <div
                              key={`${currentQuestion.id}-${index}`}
                              className="practice-audio-option"
                            >
                              <button
                                type="button"
                                className={`revision-answer-option ${selectedOption === index ? "selected" : ""}`}
                                aria-pressed={selectedOption === index}
                                onClick={() => {
                                  setSelectedOption(index);
                                  void submitAnswer(false, index);
                                }}
                                disabled={busy}
                              >
                                <span>{String.fromCharCode(65 + index)}</span>
                                <b lang="fr">
                                  <InteractiveText
                                    text={formatQuestionText(option)}
                                  />
                                  {showTranslation &&
                                    currentQuestion.optionsEnglish?.[index] && (
                                      <small
                                        className="revision-option-translation"
                                        lang="en"
                                      >
                                        {formatQuestionText(
                                          currentQuestion.optionsEnglish[index],
                                        )}
                                      </small>
                                    )}
                                </b>
                              </button>
                              <PracticeAudioButton text={option} />
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="revision-answer-actions">
                        {currentQuestion.answer && (
                          <button
                            type="button"
                            className="button"
                            onClick={() => {
                              setEditAnswer(false);
                              setSelectedOption(
                                currentQuestion.answer &&
                                  currentQuestion.answer.selected >= 0
                                  ? currentQuestion.answer.selected
                                  : null,
                              );
                            }}
                          >
                            Annuler
                          </button>
                        )}
                        {!currentQuestion.answer && (
                          <button
                            type="button"
                            className="revision-reveal-button"
                            disabled={busy}
                            onClick={() => void submitAnswer(true)}
                          >
                            Je ne sais pas <ArrowRight size={14} />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                  {currentQuestion.answer && !editAnswer && (
                    <div className="revision-answer-actions">
                      <button
                        type="button"
                        className="button"
                        onClick={() => setEditAnswer(true)}
                      >
                        Modifier ma réponse
                      </button>
                      <span>Votre réponse est enregistrée.</span>
                    </div>
                  )}
                </>
              )}
              <div className="revision-question-navigation">
                <button
                  type="button"
                  className="button"
                  disabled={currentIndex === 0}
                  onClick={() =>
                    setCurrentIndex((index) => Math.max(0, index - 1))
                  }
                >
                  <ArrowLeft size={15} /> Précédente
                </button>
                <div
                  className="revision-question-map"
                  aria-label="Navigation des questions"
                >
                  {session.questions.map((question, index) => (
                    <button
                      type="button"
                      key={question.id}
                      className={`${index === currentIndex ? "current" : ""} ${question.answer ? (question.answer.verdict === "partial" ? "partial" : question.answer.correct ? "correct" : "incorrect") : ""}`}
                      aria-label={`Question ${index + 1}${question.answer ? (question.answer.correct ? ", correcte" : ", à revoir") : ", sans réponse"}`}
                      onClick={() => setCurrentIndex(index)}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="button"
                  disabled={currentIndex >= session.questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((index) =>
                      Math.min(session.questions.length - 1, index + 1),
                    )
                  }
                >
                  Suivante <ArrowRight size={15} />
                </button>
              </div>
              {answeredCount === session.questions.length && (
                <div className="revision-finish-row">
                  <div>
                    <b>Vous avez répondu à toutes les questions.</b>
                    <small>
                      {score} bonne{score > 1 ? "s" : ""} réponse
                      {score > 1 ? "s" : ""} sur {session.questions.length}.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy}
                    onClick={() => void finishSession()}
                  >
                    {busy ? "Enregistrement…" : "Terminer la séance"}
                    <CheckCircle2 size={16} />
                  </button>
                </div>
              )}
            </div>
            <aside className="revision-quiz-aside">
              <span className="revision-eyebrow">VOTRE AVANCEMENT</span>
              <strong>
                {score}
                <small> / {session.questions.length}</small>
              </strong>
              <p>réponses correctes</p>
              <div className="revision-mini-stats">
                <span>
                  Traitées <b>{answeredCount}</b>
                </span>
                <span>
                  Restantes <b>{session.questions.length - answeredCount}</b>
                </span>
              </div>
              <div className="revision-aside-note">
                <Clock3 size={16} />
                <span>
                  Votre cible de temps est indicative. Terminez chaque question
                  à votre rythme.
                </span>
              </div>
            </aside>
          </div>
        </section>
      )}

      {(view === "results" || view === "detail") && session && (
        <SessionReview
          session={session}
          readOnly={view === "detail"}
          busy={busy}
          onBack={() => setView(view === "detail" ? "history" : "setup")}
          onRetry={() =>
            void retryMissed().catch((cause) =>
              setError(
                cause instanceof Error
                  ? cause.message
                  : "Impossible de reprendre les questions manquées.",
              ),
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
              <Search size={17} />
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
                <button
                  type="button"
                  key={item.id}
                  className={historyKind === item.id ? "active" : ""}
                  onClick={() => {
                    setHistoryKind(item.id);
                    setHistoryPage(1);
                  }}
                >
                  <Filter size={13} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          {history?.items.length ? (
            <div className="revision-table-wrap">
              <table className="revision-table">
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        onClick={() => void updateSort("date")}
                      >
                        Date{" "}
                        {historySort === "date"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </button>
                    </th>
                    <th>Contenu</th>
                    <th>
                      <button
                        type="button"
                        onClick={() => void updateSort("score")}
                      >
                        Résultat{" "}
                        {historySort === "score"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        onClick={() => void updateSort("duration")}
                      >
                        Durée{" "}
                        {historySort === "duration"
                          ? historyDirection === "desc"
                            ? "↓"
                            : "↑"
                          : ""}
                      </button>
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
                            <Lightbulb size={14} />
                          ) : (
                            <BookOpen size={14} />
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
                        <button
                          type="button"
                          className="revision-delete-button"
                          aria-label="Supprimer cette révision"
                          disabled={busy}
                          onClick={(event) => {
                            event.stopPropagation();
                            setDeleteTarget(item.id);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="revision-history-empty">
              <History size={22} />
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
                <button
                  type="button"
                  className="button small"
                  disabled={history.page <= 1}
                  onClick={() => void changePage(history.page - 1)}
                >
                  Précédente
                </button>
                <button
                  type="button"
                  className="button small"
                  disabled={history.page >= history.pageCount}
                  onClick={() => void changePage(history.page + 1)}
                >
                  Suivante
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {deleteTarget && (
        <div
          className="revision-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy)
              setDeleteTarget(null);
          }}
        >
          <section
            className="revision-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="revision-delete-title"
            aria-describedby="revision-delete-description"
          >
            <span className="revision-delete-dialog-icon">
              <Trash2 size={18} />
            </span>
            <h2 id="revision-delete-title">Supprimer cette révision ?</h2>
            <p id="revision-delete-description">
              Cette séance et ses réponses seront retirées de l’historique. Les
              dates de révision du vocabulaire ne changeront pas.
            </p>
            <div className="revision-delete-dialog-actions">
              <button
                ref={cancelDeleteRef}
                type="button"
                className="button"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="button revision-confirm-delete"
                disabled={busy}
                onClick={() => void deleteHistoryItem(deleteTarget)}
              >
                {busy ? (
                  <LoaderCircle size={14} className="revision-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                {busy ? "Suppression…" : "Supprimer"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>,
  );
}

function formatSavedResponse(question: Question) {
  const value = question.answer?.responseText || "";
  if (
    !["listening_gaps", "conversation", "matching"].includes(
      question.responseType,
    )
  )
    return value;
  try {
    const rows: unknown = JSON.parse(value);
    if (!Array.isArray(rows)) return value;
    return (
      rows
        .filter((r) => r && typeof r === "object")
        .map((r) =>
          typeof r.answer === "string"
            ? r.answer
            : typeof r.left === "string" && typeof r.right === "string"
              ? `${r.left} → ${r.right}`
              : "",
        )
        .filter(Boolean)
        .join(" · ") || value
    );
  } catch {
    return value;
  }
}
function AnswerFeedback({
  question,
  onEdit,
}: {
  question: Question;
  onEdit?: () => void;
}) {
  const correct = question.answer?.correct;
  return (
    <div
      className={`revision-feedback ${question.answer?.verdict === "partial" ? "partial" : correct ? "success" : "needs-work"}`}
    >
      <div className="revision-feedback-verdict">
        {question.answer?.verdict === "partial" ? (
          <CircleAlert size={20} />
        ) : correct ? (
          <CheckCircle2 size={20} />
        ) : (
          <XCircle size={20} />
        )}
        <b>
          {question.answer?.revealed
            ? "Réponse révélée"
            : question.answer?.verdict === "partial"
              ? "Presque correct · Points accordés"
              : correct
                ? question.responseType === "repeat"
                  ? "Phrase répétée"
                  : "Bonne réponse"
                : "À revoir"}
        </b>
      </div>
      {["repeat", "conversation", "listening_gaps", "matching"].includes(
        question.responseType,
      ) && (
        <InteractivePracticeAnswer
          question={question}
          value={question.answer?.responseText || ""}
          onChange={() => {}}
          disabled
        />
      )}
      {!["repeat", "conversation", "listening_gaps", "matching"].includes(
        question.responseType,
      ) &&
        question.answer?.responseText && (
          <p>
            Votre réponse : <b>{question.answer.responseText}</b>
          </p>
        )}
      <p>
        Réponse attendue :{" "}
        <b>
          {question.expectedAnswer ||
            question.options[question.correctIndex || 0]}
        </b>
      </p>
      {question.expectedAnswer &&
        !["matching", "conversation", "listening_gaps"].includes(
          question.responseType,
        ) && (
          <PracticeAudioButton
            text={question.expectedAnswer}
            label="Écouter la correction"
          />
        )}
      {question.answer?.correctionNote && (
        <p>{question.answer.correctionNote}</p>
      )}
      {question.explanation && (
        <div className="revision-feedback-reason">
          <Lightbulb size={16} />
          <span>
            <b>Pourquoi ?</b>
            <p>{question.explanation}</p>
          </span>
        </div>
      )}
      {onEdit && (
        <button type="button" className="revision-text-button" onClick={onEdit}>
          Modifier ma réponse
        </button>
      )}
    </div>
  );
}

function SessionReview({
  session,
  readOnly,
  busy,
  onBack,
  onRetry,
}: {
  session: RevisionSession;
  readOnly: boolean;
  busy: boolean;
  onBack: () => void;
  onRetry: () => void;
}) {
  const isFlashcards = session.kind === "flashcards";
  const missedCount = session.questions.filter(
    (question) =>
      question.answer &&
      (isFlashcards
        ? question.answer.selected === 0
        : !question.answer.correct),
  ).length;
  const [showAll, setShowAll] = useState(true);
  return (
    <section className="revision-results panel">
      <div className="revision-results-heading">
        <button type="button" className="revision-back-button" onClick={onBack}>
          <ArrowLeft size={16} />{" "}
          {readOnly ? "Retour à l’historique" : "Retour à la séance"}
        </button>
        <span className="revision-eyebrow">
          {readOnly ? "RÉVISION TERMINÉE" : "SÉANCE TERMINÉE"}
        </span>
        <h2>{readOnly ? "Votre révision" : "Bon travail, séance terminée."}</h2>
        <p>
          {formatDate(session.completedAt || session.createdAt)} ·{" "}
          {modeName(session.kind)} ·{" "}
          {session.meta.topicTitles?.join(" · ") ||
            `${session.questionCount} questions`}
        </p>
      </div>
      <div className="revision-result-metrics">
        <article>
          <span>{isFlashcards ? "Cartes évaluées" : "Résultat"}</span>
          <b>
            {isFlashcards ? session.questionCount : session.score}
            <small> / {session.questionCount}</small>
          </b>
          <div className="revision-table-track">
            <span
              style={{
                width: `${session.questionCount ? (isFlashcards ? 100 : (session.score / session.questionCount) * 100) : 0}%`,
              }}
            />
          </div>
        </article>
        <article>
          <span>Durée</span>
          <b>{formatDuration(session.durationSeconds)}</b>
        </article>
        <article>
          <span>{isFlashcards ? "À revoir" : "À reprendre"}</span>
          <b>
            {missedCount}
            <small> {isFlashcards ? "cartes" : "questions"}</small>
          </b>
        </article>
      </div>
      <div className="revision-review-toolbar">
        <div>
          <h3>Réponses et explications</h3>
          <p>Revenez sur chaque notion pour consolider vos acquis.</p>
        </div>
        <button
          type="button"
          className="button small"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Réduire tout" : "Tout afficher"}
        </button>
      </div>
      <div className="revision-review-list">
        {session.questions.map((question, index) => (
          <article
            key={question.id}
            className={`revision-review-item ${question.answer?.correct ? "correct" : "incorrect"}`}
          >
            <div className="revision-review-number">
              {question.answer?.correct ? (
                <Check size={15} />
              ) : (
                <span>{index + 1}</span>
              )}
            </div>
            <div className="revision-review-copy">
              <span className="revision-review-label">
                {question.kind === "grammar" || question.kind === "essentials"
                  ? question.topicTitle ||
                    (question.kind === "essentials"
                      ? "Essentiels"
                      : "Grammaire")
                  : isFlashcards
                    ? "Carte mémoire"
                    : "Vocabulaire en contexte"}{" "}
                ·{" "}
                {isFlashcards ? `Carte ${index + 1}` : `Question ${index + 1}`}
              </span>
              <h4>
                {question.kind === "essentials" ? (
                  <InteractiveText
                    text={formatQuestionText(
                      question.front || question.question,
                    )}
                  />
                ) : (
                  formatQuestionText(question.front || question.question)
                )}
              </h4>
              {showAll && (
                <>
                  {isFlashcards ? (
                    <>
                      <p>
                        Votre rappel :{" "}
                        <b>
                          {
                            (
                              [
                                "À revoir",
                                "Difficile",
                                "Bien",
                                "Facile",
                              ] as string[]
                            )[question.answer?.selected ?? 0]
                          }
                        </b>
                      </p>
                      <p>
                        Réponse :{" "}
                        <b>{question.back || question.expectedAnswer}</b>
                      </p>
                      {question.contextSentence && (
                        <p lang="fr">{question.contextSentence}</p>
                      )}
                    </>
                  ) : (
                    <>
                      {question.answer?.verdict === "partial" && (
                        <p className="revision-partial-note">
                          Presque correct · {question.answer.correctionNote}
                        </p>
                      )}
                      <p className="revision-review-selected">
                        Votre réponse :{" "}
                        <b>
                          {question.answer?.responseText ? (
                            formatSavedResponse(question)
                          ) : question.answer &&
                            question.answer.selected >= 0 ? (
                            question.kind === "essentials" ? (
                              <InteractiveText
                                text={formatQuestionText(
                                  question.options[question.answer.selected],
                                )}
                              />
                            ) : (
                              formatQuestionText(
                                question.options[question.answer.selected],
                              )
                            )
                          ) : (
                            "Réponse révélée"
                          )}
                        </b>
                      </p>
                      <p>
                        Réponse attendue:{" "}
                        <b>
                          {question.kind === "essentials" ? (
                            <InteractiveText
                              text={formatQuestionText(
                                question.expectedAnswer ||
                                  question.options[question.correctIndex || 0],
                              )}
                            />
                          ) : (
                            formatQuestionText(
                              question.expectedAnswer ||
                                question.options[question.correctIndex || 0],
                            )
                          )}
                        </b>
                      </p>
                      {question.explanation && (
                        <small>
                          {question.kind === "essentials" ? (
                            <InteractiveText text={question.explanation} />
                          ) : (
                            question.explanation
                          )}
                        </small>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="revision-results-actions">
        <button type="button" className="button" onClick={onBack}>
          Fermer
        </button>
        {!isFlashcards && missedCount > 0 && (
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={onRetry}
          >
            <RotateCcw size={15} /> Reprendre les {missedCount} questions
            manquées
          </button>
        )}
      </div>
    </section>
  );
}
