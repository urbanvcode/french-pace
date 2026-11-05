"use client";

import ControlButton from "@/components/ui/ControlButton";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Link from "next/link";
import ActivityCollection from "./ActivityCollection";
import ActivityBrief from "./ActivityBrief";
import StoryPassage from "./StoryPassage";
import ActivityTimer from "./ActivityTimer";
import ActivityResourcePreview from "./ActivityResourcePreview";
import ActivityGrammarReference from "./ActivityGrammarReference";
import ActivityVocabularySeries from "./ActivityVocabularySeries";
import ActivityPreparationProgress from "./ActivityPreparationProgress";
import ActivityProcessingProgress from "./ActivityProcessingProgress";
import type { ActivityPreparation } from "@/lib/activity-preparation";
import SpeakingActivityPlayer from "./SpeakingActivityPlayer";
import ActivityListeningPlayer from "./ActivityListeningPlayer";
import ListeningTaskAnswer from "./ListeningTaskAnswer";
import { listeningAnswerComplete, listeningResponseText } from "@/lib/listening-tasks";
import QuizQuestionText from "./QuizQuestionText";
import GrammarQuestionPrompt from "./GrammarQuestionPrompt";
import { quizOptionLines } from "@/lib/quiz-question-text";
import VocabularyQuestionPrompt from "./VocabularyQuestionPrompt";
import QuizResults from "./QuizResults";
import QuizOptionText from "./QuizOptionText";
import DailyWords from "@/components/vocabulary/DailyWords";
import { vocabularyDraftFor } from "@/lib/schedule/vocabulary-draft";
import { normalizeWord } from "@/lib/vocabulary";
import ReadingPassageTranslation from "./ReadingPassageTranslation";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import TooltipButton from "@/components/ui/TooltipButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { skillColorFor, skills as skillAppearance, type SkillId } from "@/lib/skill-appearance";
import { skillIcons } from "@/components/ui/skill-icons";
import { AddIcon, AiIcon, BackIcon, ContinueIcon, CorrectIcon, DeleteIcon, HintIcon, HistoryIcon, LoadingIcon, RestartIcon } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  CopyPlus,
  Languages,
  ListRestart,
  SpellCheck,
  Send,
  XCircle,
  Headphones,
  PenLine,
  Mic,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import WritingEditor from "@/components/writing/WritingEditor";
import InteractivePracticeAnswer from "@/components/InteractivePracticeAnswer";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { activityNeedsRecall } from "@/lib/schedule/activity-launch";
import {
  formatMinutes,
  localDate,
  type Activity,
} from "@/lib/schedule/planner";
import {
  instructionsWithDocument,
  studentActivityCopy,
} from "@/lib/schedule/student-copy";
import DialogueText from "./DialogueText";

/** Generation stopped by the editorial/mission review rather than a technical fault. */
function isQualityRejection(message: string) {
  return /n’a pas pu être validée|editorialQuality|missionFit|answerSupport|factualSupport/u.test(
    message,
  );
}
import StageLabel from "@/components/schedule/StageLabel";
import { GRAMMAR_SECTION_LABELS } from "@/lib/schedule/grammar-sections";
import type {
  activityAttemptView,
  activityHistory,
  activityResources,
} from "@/lib/server/scheduled-activities";
import {
  assessWrittenAnswer,
  parseConversationAnswer,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import s from "./ScheduledActivities.module.css";
import aidStyles from "@/components/writing/WritingAssistance.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type Task = {
  custom?: boolean;
  scheduleId: string;
  scheduleTitle?: string;
  dateKey: string;
  activity: Activity;
  resumeAttemptId?: string | null;
};
type Detail = {
  task: Task | null;
  resources: Awaited<ReturnType<typeof activityResources>> | null;
  history: Awaited<ReturnType<typeof activityHistory>>;
  attempt: Attempt | null;
};
const endpoint = "/api/scheduled-activities";
class MissingError extends Error {}
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) {
    const message = data.error || "Impossible de charger les activités.";
    throw response.status === 404 ? new MissingError(message) : new Error(message);
  }
  return data;
}

export default function ScheduledActivities({
  scheduleId = "",
  activityId = "",
  initialAttemptId = "",
  initialReport = false,
}: {
  scheduleId?: string;
  activityId?: string;
  initialAttemptId?: string;
  initialReport?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]),
    [detail, setDetail] = useState<Detail | null>(null),
    [attempt, setAttempt] = useState<Attempt | null>(null);
  const [loadingTitle, setLoadingTitle] = useState("");
  const [preparationRequest, setPreparationRequest] = useState<string | null>(null);
  const [jobPreparation, setJobPreparation] = useState<ActivityPreparation>({ stage: "queued", startedAt: Date.now() });
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [createSeries, setCreateSeries] = useState(false);
  const [resourcePreview, setResourcePreview] = useState<{
    href: string;
    title: string;
  } | null>(null);
  const [help, setHelp] = useState(false),
    [manual, setManual] = useState(""),
    [response, setResponse] = useState(""),
    [manualAction, setManualAction] = useState<"generate" | "evaluate">(
      "generate",
    );
  const [responses, setResponses] = useState<Record<string, string>>({}),
    [saveStatus, setSaveStatus] = useState(""),
    [historyOpen, setHistoryOpen] = useState(false),
    [readingIndex, setReadingIndex] = useState(0),
    [documentHidden, setDocumentHidden] = useState(false);
  const attemptRef = useRef<Attempt | null>(null),
    writingSave = useRef<(() => Promise<void>) | null>(null),
    historyMenuRef = useRef<HTMLDivElement | null>(null),
    feedbackRef = useRef<HTMLDivElement | null>(null),
    responsesRef = useRef<Record<string, string>>({}),
    revision = useRef(0),
    saved = useRef("{}"),
    queue = useRef<Promise<unknown>>(Promise.resolve()),
    blocked = useRef(false),
    inFlight = useRef(false),
    autoStarted = useRef(false),
    requestId = useRef("");
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);
  const currentActivity = detail?.task?.activity || attempt?.activity;
  useEffect(() => {
    if (
      initialReport &&
      attempt?.status === "completed" &&
      (attempt.exercise?.format === "interactive" ||
        attempt.exercise?.format === "reading" || attempt.exercise?.format === "listening")
    ) {
      requestAnimationFrame(() =>
        feedbackRef.current?.scrollIntoView({ block: "start" }),
      );
    }
  }, [initialReport, attempt?.id, attempt?.status, attempt?.exercise?.format]);
  useEffect(() => {
    if (!historyOpen) return;
    const dismiss = (event: MouseEvent) => {
      if (!historyMenuRef.current?.contains(event.target as Node))
        setHistoryOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHistoryOpen(false);
    };
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [historyOpen]);
  const recall = currentActivity ? activityNeedsRecall(currentActivity) : false;
  const helpVisible = !recall || help || !!attempt?.helpUsed;
  const registerWritingSave = useCallback(
    (save: (() => Promise<void>) | null) => {
      writingSave.current = save;
    },
    [],
  );
  const install = useCallback((value: Attempt | null) => {
    attemptRef.current = value;
    setAttempt(value);
    responsesRef.current = value?.responses || {};
    setResponses(responsesRef.current);
    revision.current = value?.revision || 0;
    saved.current = JSON.stringify(responsesRef.current);
    blocked.current = false;
    setHelp(!!value?.helpUsed);
    setSaveStatus("");
    let restoredIndex = 0;
    try {
      const view = JSON.parse(
        localStorage.getItem(`frenchprep:activity-view:${value?.id}`) || "null",
      );
      if (Number.isInteger(view?.readingIndex) && view.readingIndex >= 0)
        restoredIndex = Math.min(
          view.readingIndex,
          Math.max(
            0,
            (value?.exercise?.format === "reading" ||
            value?.exercise?.format === "interactive" || value?.exercise?.format === "listening"
              ? value.exercise.questions.length
              : 1) - 1,
          ),
        );
    } catch {}
    setReadingIndex(
      (value?.exercise?.format === "reading" ||
        value?.exercise?.format === "interactive" || value?.exercise?.format === "listening") &&
        value.feedback
        ? value.exercise.questions.length
        : restoredIndex,
    );
  }, []);
  const refreshHistory = useCallback(async () => {
    const fresh = await get<Detail>(
      `${endpoint}?${new URLSearchParams({ schedule: scheduleId, activity: activityId })}`,
    );
    setDetail(fresh);
  }, [scheduleId, activityId]);
  const persist = useCallback(() => {
    const id = attemptRef.current?.id;
    if (
      !id ||
      attemptRef.current?.status !== "in_progress" ||
      (attemptRef.current.exercise?.format !== "interactive" &&
        attemptRef.current.exercise?.format !== "reading" && attemptRef.current.exercise?.format !== "listening")
    )
      return Promise.resolve();
    const job = queue.current
      .catch(() => {})
      .then(async () => {
        if (blocked.current)
          throw new Error(
            "Rechargez la pratique pour résoudre le conflit d’enregistrement.",
          );
        const value = { ...responsesRef.current },
          json = JSON.stringify(value);
        if (saved.current === json) return;
        setSaveStatus("Enregistrement…");
        try {
          const result = await post<{ revision: number }>(endpoint, {
            action: "save",
            attemptId: id,
            responses: value,
            revision: revision.current,
          });
          revision.current = result.revision;
          saved.current = json;
          setSaveStatus("Enregistré");
          if (JSON.stringify(responsesRef.current) === json)
            localStorage.removeItem(`frenchprep:activity-draft:${id}`);
        } catch (cause) {
          blocked.current = true;
          setSaveStatus(
            "Enregistrement interrompu — votre copie locale est conservée.",
          );
          throw cause;
        }
      });
    queue.current = job;
    return job;
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (activityId && scheduleId) {
          const result = await get<Detail>(
            `${endpoint}?${new URLSearchParams({ schedule: scheduleId, activity: activityId })}`,
          );
          if (!active) return;
          setDetail(result);
          // A link may name a version deleted from the history since; open
          // the activity's current version instead of failing.
          const value = initialAttemptId
            ? await get<{ attempt: Attempt }>(
                `${endpoint}?attempt=${encodeURIComponent(initialAttemptId)}`,
              ).then(
                (found) => found.attempt,
                (cause) => {
                  if (cause instanceof MissingError) return result.attempt;
                  throw cause;
                },
              )
            : result.attempt;
          if (!active) return;
          if (
            value &&
            (value.scheduleId !== scheduleId || value.activityId !== activityId)
          )
            throw new Error("Cette pratique appartient à une autre activité.");
          install(value);
          if (value) {
            requestId.current = value.requestId;
            const backup = localStorage.getItem(
              `frenchprep:activity-draft:${value.id}`,
            );
            if (backup && value.status === "in_progress") {
              responsesRef.current = JSON.parse(backup);
              setResponses(responsesRef.current);
              setSaveStatus(
                "Copie locale récupérée — enregistrez vos réponses.",
              );
            }
          }
        } else {
          const result = await get<{ tasks: Task[] }>(endpoint);
          if (active) setTasks(result.tasks);
        }
      } catch (cause) {
        if (active) setError((cause as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      void persist().catch(() => {});
    };
  }, [activityId, scheduleId, initialAttemptId, install, persist]);
  useEffect(() => {
    if (JSON.stringify(responses) === saved.current) return;
    const timer = setTimeout(() => {
      void persist().catch((cause) => setError(cause.message));
    }, 700);
    return () => clearTimeout(timer);
  }, [responses, persist]);
  useEffect(() => {
    const flush = () => {
      void persist().catch(() => {});
    };
    const visibility = () => {
      if (document.hidden) flush();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [persist]);
  useEffect(() => {
    if (!attempt || !["generating", "evaluating"].includes(attempt.status))
      return;
    let active = true;
    const timer = setInterval(() => {
      void get<{ attempt: Attempt }>(
        `${endpoint}?attempt=${encodeURIComponent(attempt.id)}`,
      )
        .then((result) => {
          if (!active) return;
          if (!["generating", "evaluating"].includes(result.attempt.status)) {
            install(result.attempt);
            void refreshHistory().catch((cause) => setError(cause.message));
          }
        })
        .catch((cause) => {
          if (active) setError(cause.message);
        });
    }, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [attempt?.id, attempt?.status, install, refreshHistory]);
  useEffect(() => {
    if (!busy || loadingTitle !== "Préparation de votre activité" || !preparationRequest) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await fetch(`${endpoint}?progress=${encodeURIComponent(preparationRequest)}`, { cache: "no-store", signal: controller.signal });
        if (result.ok) {
          const value = await result.json();
          if (!controller.signal.aborted && value.preparation) setJobPreparation(value.preparation);
        }
      } catch {}
      if (!controller.signal.aborted) timer = setTimeout(poll, 1500);
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [busy, loadingTitle, preparationRequest]);
  async function generateAttempt(fresh = false, manualResponse?: string) {
    if (inFlight.current || !ready || !detail?.task) return;
    inFlight.current = true;
    setLoadingTitle("Préparation de votre activité");
    setPreparationRequest(null);
    setJobPreparation({ stage: "queued", startedAt: Date.now() });
    setBusy(true);
    setError("");
    try {
      await persist();
      await writingSave.current?.();
      if (fresh || !requestId.current) requestId.current = crypto.randomUUID();
      setPreparationRequest(requestId.current);
      const result = await post<{ attempt: Attempt; prompt?: string }>(
        endpoint,
        {
          action: "generate",
          scheduleId,
          activityId,
          requestId: requestId.current,
          provider,
          response: manualResponse || undefined,
        },
      );
      if (recall && help) {
        await post(endpoint, { action: "help", attemptId: result.attempt.id });
        result.attempt.helpUsed = true;
      }
      install(result.attempt);
      setResponse("");
      setManual(result.prompt || "");
      setManualAction("generate");
      await refreshHistory();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function repeatExercise(sourceId: string) {
    if (inFlight.current || !ready || !detail?.task) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await persist();
      await writingSave.current?.();
      const newRequestId = crypto.randomUUID();
      const result = await post<{ attempt: Attempt }>(endpoint, {
        action: "repeat",
        sourceId,
        requestId: newRequestId,
      });
      requestId.current = newRequestId;
      install(result.attempt);
      setHistoryOpen(false);
      await refreshHistory();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (
      !ready ||
      loading ||
      !detail?.task ||
      autoStarted.current ||
      initialAttemptId
    )
      return;
    const shouldStart =
      !detail.history.length &&
      detail.task.activity.learningStage !== "discovery";
    if (shouldStart) {
      autoStarted.current = true;
      void generateAttempt();
    }
    // Generation starts once per activity; user actions handle retries and new practices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, loading, detail]);
  async function evaluate(manualResponse?: string) {
    if (inFlight.current || !attempt) return;
    inFlight.current = true;
    setLoadingTitle("Correction de vos réponses");
    setBusy(true);
    setError("");
    try {
      await persist();
      const result = await post<{ attempt: Attempt; prompt?: string }>(
        endpoint,
        {
          action: "evaluate",
          attemptId: attempt.id,
          provider,
          response: manualResponse || undefined,
        },
      );
      install(result.attempt);
      setManual(result.prompt || "");
      setManualAction("evaluate");
      setResponse("");
      await refreshHistory();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function revealHelp() {
    try {
      if (attempt)
        await post(endpoint, { action: "help", attemptId: attempt.id });
      setHelp(true);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  async function openResource(resourceId: string) {
    setBusy(true);
    try {
      await persist();
      await writingSave.current?.();
      const result = await post<{ resource: { href: string; title: string } }>(
        endpoint,
        {
          action: "resource",
          scheduleId,
          activityId,
          resourceId,
        },
      );
      if (currentActivity?.skill === "vocabulary") {
        const destination = new URL(
          result.resource.href,
          window.location.origin,
        );
        const returnParams = new URLSearchParams({
          tab: "activities",
          schedule: scheduleId,
          activity: activityId,
        });
        if (attemptRef.current?.id)
          returnParams.set("attempt", attemptRef.current.id);
        if (initialReport) returnParams.set("report", "1");
        destination.searchParams.set(
          "returnTo",
          `/flashcards?${returnParams.toString()}`,
        );
        router.push(`${destination.pathname}${destination.search}`);
      } else {
        setResourcePreview(result.resource);
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function validate() {
    if (!detail?.task) return;
    setBusy(true);
    setError("");
    try {
      await persist();
      const res = await fetch(`/api/schedule/${scheduleId}/day`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dateKey: detail.task.dateKey,
          activityId,
          checked: !detail.task.activity.checked,
          today: localDate(),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      await refreshHistory();
      router.refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function openAttempt(id: string) {
    setBusy(true);
    setError("");
    try {
      await persist();
      await writingSave.current?.();
      install(
        (await get<{ attempt: Attempt }>(`${endpoint}?attempt=${id}`)).attempt,
      );
      setManual("");
      setHistoryOpen(false);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteAttempt(id: string) {
    const accepted = await confirm({
      title: "Supprimer cette pratique ?",
      message:
        "L’exercice, son brouillon et ses corrections seront supprimés de l’historique. La validation du programme reste inchangée.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!accepted) return;
    setBusy(true);
    setError("");
    try {
      await persist();
      const deleted = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: id, scheduleId, activityId }),
      });
      const data = await deleted.json();
      if (!deleted.ok) throw new Error(data.error || "Suppression impossible.");
      localStorage.removeItem(`frenchprep:activity-draft:${id}`);
      const fresh = await get<Detail>(
        `${endpoint}?${new URLSearchParams({ schedule: scheduleId, activity: activityId })}`,
      );
      setDetail(fresh);
      if (attemptRef.current?.id === id) {
        install(fresh.attempt);
        requestId.current = fresh.attempt?.requestId || "";
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restartActivity() {
    const accepted = await confirm({
      title: "Recommencer cette activité à zéro ?",
      message:
        "Toutes les pratiques de cette activité seront supprimées : exercices, réponses, corrections et versions préparées à l’avance. Une nouvelle première version sera ensuite créée, sans s’appuyer sur les anciennes. La validation du programme reste inchangée.",
      confirmLabel: "Recommencer à zéro",
      destructive: true,
    });
    if (!accepted || inFlight.current) return;
    setBusy(true);
    setError("");
    try {
      await persist();
      const reset = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true, scheduleId, activityId }),
      });
      const data = await reset.json();
      if (!reset.ok) throw new Error(data.error || "Impossible de recommencer cette activité.");
      for (const id of data.deleted as string[])
        localStorage.removeItem(`frenchprep:activity-draft:${id}`);
      writingSave.current = null;
      install(null);
      requestId.current = "";
      await refreshHistory();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
      return;
    }
    setBusy(false);
    await generateAttempt(true);
  }
  if (loading)
    return (
      <p role="status">
        <LoadingIcon size={18} className="spin" /> Chargement des activités…
      </p>
    );
  if (!activityId || !scheduleId)
    return (
      <>
        <ErrorMessage message={error} />
        <ActivityCollection
          tasks={tasks}
          onDelete={async (task) => {
            const response = await fetch("/api/scheduled-activities/on-demand", {
              method: "DELETE", headers: { "content-type": "application/json" },
              body: JSON.stringify({ scheduleId: task.scheduleId, activityId: task.activity.id }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Suppression impossible.");
            setTasks((await get<{ tasks: Task[] }>(endpoint)).tasks);
            router.refresh();
          }}
          onToggle={async (task) => {
            const response = await fetch(
              `/api/schedule/${task.scheduleId}/day`,
              {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  dateKey: task.dateKey,
                  activityId: task.activity.id,
                  checked: !task.activity.checked,
                  today: localDate(),
                }),
              },
            );
            const result = await response.json();
            if (!response.ok)
              throw new Error(
                result.error || "Impossible de mettre à jour l’activité.",
              );
            setTasks((await get<{ tasks: Task[] }>(endpoint)).tasks);
            router.refresh();
          }}
        />
      </>
    );
  const a = currentActivity;
  if (!a)
    return (
      <section>
        <ErrorMessage
          message={error || "Cette activité n’est plus disponible."}
        />
        <Link href="/flashcards?tab=activities">Toutes les activités</Link>
      </section>
    );
  const resources = detail?.resources;
  const exercise = attempt?.exercise;
  // Parts of a grammar activity, in order, for the « Partie n » label.
  const sections =
    exercise && exercise.format !== "writing" && exercise.format !== "speaking"
      ? [...new Set(exercise.questions.flatMap((question) => (question.section ? [question.section] : [])))]
      : [];
  const feedback = attempt?.feedback as {
    summary: string;
    nextStep: string;
    answers: {
      questionId: string;
      verdict: string;
      correction: string;
      explanation: string;
      alternatives: string[];
    }[];
  } | null;
  const showQuizResults = !!feedback && (exercise?.format === "interactive" || exercise?.format === "reading" || exercise?.format === "listening") && readingIndex === exercise.questions.length;
  // A practice set that quotes the day's dialogue shows it as its own document card.
  const embedded =
    exercise?.format === "interactive"
      ? instructionsWithDocument(exercise.instructions)
      : null;
  const dayDocument = embedded && embedded.turns.length >= 2 ? embedded : null;
  const brief = (
    <ActivityBrief
      activity={a}
      instructions={
        dayDocument
          ? dayDocument.task.join("\n")
          : exercise?.instructions || a.guidance || a.objective || a.title
      }
      suggestedWords={
        exercise?.format === "writing" ? exercise.suggestedWords : undefined
      }
      helpVisible={helpVisible}
      hints={exercise && "hints" in exercise ? exercise.hints : undefined}
      vocabularySeries={a.skill === "vocabulary" && resources ? <ActivityVocabularySeries series={resources.candidates} selectedId={resources.selected?.id} context={vocabularyDraftFor(a).theme} busy={busy} onOpen={(id) => void openResource(id)} onCreate={() => setCreateSeries(true)} /> : undefined}
      resource={
        resources
          ? {
              title:
                resources.selected?.title ||
                (resources.candidates.length
                  ? "Choisir un support"
                  : studentActivityCopy(a).context ||
                    studentActivityCopy(a).heading),
              exists: !!resources.selected || !!resources.candidates.length,
              choose: resources.candidates.length > 1,
            }
          : null
      }
      onHelp={() => void revealHelp()}
      grammarReference={a.skill === "grammar" && resources?.candidates.length ? (
        <ActivityGrammarReference key={a.id} lessons={resources.candidates} selectedId={resources.selected?.id} busy={busy} onOpen={(id) => void openResource(id)} />
      ) : undefined}
      onResource={() => {
        if (resources) router.push(resources.createHref);
      }}
    />
  );
  return (
    <section
      className={s.studio}
      data-skill={a.skill}
      aria-label="Mission planifiée"
      style={{ "--skill": skillColorFor(a.skill), "--green": skillColorFor(a.skill), "--green-strong": "color-mix(in srgb, var(--skill) 40%, var(--action-deep))", "--soft": "color-mix(in srgb, var(--skill) 8%, var(--paper))", "--soft-strong": "color-mix(in srgb, var(--skill) 15%, var(--paper))" } as CSSProperties}
    >
      <div className={s.back}>
        <TooltipButton
          className={s.icon}
          tooltip="Toutes les activités"
          aria-label="Toutes les activités"
          onClick={() => router.push("/flashcards?tab=activities")}
        >
          <BackIcon size={18} />
        </TooltipButton>
        <span>Votre atelier de pratique</span>
      </div>
      <ErrorMessage message={error} />
      <div className={s.activityIntro}>
        <header
          className={`${s.heading} ${!attempt?.writingPrompt && !showQuizResults ? s.collapsibleHeading : ""}`}
          onClick={(event) => {
            if (attempt?.writingPrompt || showQuizResults) return;
            const target = event.target as HTMLElement;
            if (target.closest("button, a, input, select, textarea, [role=button], [data-header-actions]")) return;
            setExpandedBriefId(expandedBriefId === a.id ? null : a.id);
          }}
        >
          {!attempt?.writingPrompt && !showQuizResults && (
            <button
              type="button"
              className={s.briefSurfaceToggle}
              aria-label="Consigne et objectifs"
              aria-expanded={expandedBriefId === a.id}
              aria-controls={`activity-brief-${a.id}`}
              onClick={() => setExpandedBriefId(expandedBriefId === a.id ? null : a.id)}
            />
          )}
          <div>
            <div className={s.meta}>
              {a.skill === "grammar" ? (
                <SpellCheck size={22} />
              ) : a.skill === "speaking" ? (<Mic size={22} />) : a.skill === "listening" ? (<Headphones size={22} />) : a.skill === "reading" ? (
                <BookOpenText size={22} />
              ) : a.skill === "writing" ? (
                <PenLine size={22} />
              ) : (
                <Languages size={22} />
              )}{" "}
              {a.skill === "grammar"
                ? "Grammaire"
                : a.skill === "speaking" ? "Expression orale" : a.skill === "listening" ? "Écoute" : a.skill === "reading"
                  ? "Lecture"
                  : a.skill === "writing"
                    ? "Écriture"
                    : "Vocabulaire"}{" "}
              · {a.cefrLevel} · {formatMinutes(a.minutes)}
              {!attempt?.writingPrompt && !showQuizResults && (
                <ChevronDown aria-hidden="true" size={16} className={expandedBriefId === a.id ? s.briefChevronOpen : undefined} />
              )}
            </div>
            <h2>
              <InteractiveText
                text={exercise?.title || studentActivityCopy(a).heading}
              />
            </h2>
            <span className={s.stageBadge}>
              <StageLabel stage={a.learningStage} />
            </span>
          </div>
          <div className={s.headerActions} data-header-actions>
            {attempt && (
              <ActivityTimer
                key={attempt.id}
                attemptId={attempt.id}
                completed={attempt.status === "completed"}
              />
            )}
            <div className={s.historyAnchor} ref={historyMenuRef}>
              <TooltipButton
                className={s.icon}
                tooltip={`Historique (${detail?.history.length || 0})`}
                aria-label={`Historique (${detail?.history.length || 0})`}
                aria-expanded={historyOpen}
                aria-controls="activity-history-menu"
                disabled={busy}
                onClick={() => setHistoryOpen(!historyOpen)}
              >
                <HistoryIcon size={20} />
              </TooltipButton>
              {historyOpen && (
                <div
                  className={s.historyMenu}
                  id="activity-history-menu"
                  role="region"
                  aria-label="Historique de cette activité"
                >
                  <div className={s.historyMenuHeader}>
                    <div>
                      <strong>Vos pratiques</strong>
                      <small>
                        {detail?.history.length || 0} essai
                        {detail?.history.length === 1 ? "" : "s"}
                      </small>
                    </div>
                    <span className={s.historyMenuActions}>
                    {detail?.task && (
                      <TooltipButton
                        className={s.icon}
                        tooltip="Nouvelle pratique"
                        aria-label="Nouvelle pratique"
                        disabled={busy || !ready}
                        onClick={() => {
                          setHistoryOpen(false);
                          void generateAttempt(true);
                        }}
                      >
                        <AddIcon size={18} />
                      </TooltipButton>
                    )}
                    {detail?.task && !!detail.history.length && (
                      <TooltipButton
                        className={s.icon}
                        tooltip="Recommencer à zéro"
                        aria-label="Recommencer à zéro"
                        disabled={busy || !ready}
                        onClick={() => {
                          setHistoryOpen(false);
                          void restartActivity();
                        }}
                      >
                        <ListRestart size={18} />
                      </TooltipButton>
                    )}
                    </span>
                  </div>
                  <div className={s.historyMenuList}>
                    {!detail?.history.length && (
                      <p className={s.historyEmpty}>
                        Votre première pratique apparaîtra ici.
                      </p>
                    )}
                    {detail?.history.map((item) => (
                      <div className={s.historyMenuRow} key={item.id}>
                        <button
                          type="button"
                          className={s.historyOpen}
                          disabled={busy}
                          onClick={() => void openAttempt(item.id)}
                        >
                          <span className={s.historyMenuTitle}>
                            {item.title}
                          </span>
                          <span className={s.historyMenuMeta}>
                            {new Date(item.createdAt).toLocaleString("fr-FR")} ·{" "}
                            {item.status === "completed"
                              ? "Corrigée"
                              : item.status === "failed"
                                ? "À réessayer"
                                : "À reprendre"}
                            {item.helpUsed ? " · Avec aide" : ""}
                          </span>
                        </button>
                        {item.format && (
                          <TooltipButton
                            className={s.historyRepeat}
                            tooltip="Refaire ce même exercice"
                            aria-label={`Refaire ce même exercice : ${item.title}`}
                            disabled={busy || !ready}
                            onClick={() => void repeatExercise(item.id)}
                          >
                            <CopyPlus size={16} />
                          </TooltipButton>
                        )}
                        <TooltipButton
                          className={s.historyDelete}
                          tooltip="Supprimer cette pratique"
                          aria-label={`Supprimer cette pratique : ${item.title}`}
                          disabled={
                            busy ||
                            ["generating", "evaluating"].includes(item.status)
                          }
                          onClick={() => void deleteAttempt(item.id)}
                        >
                          <DeleteIcon size={15} />
                        </TooltipButton>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className={s.actions}>
              {detail?.task && attempt?.exercise && (
                <TooltipButton
                  className={s.icon}
                  tooltip="Refaire ce même exercice en gardant ma réponse"
                  aria-label="Refaire ce même exercice en gardant ma réponse"
                  disabled={busy || !ready}
                  onClick={() => void repeatExercise(attempt.id)}
                >
                  <CopyPlus size={20} />
                </TooltipButton>
              )}
              {detail?.task && (
                <TooltipButton
                  className={s.icon}
                  tooltip={
                    attempt?.exercise
                      ? "Nouvelle pratique"
                      : attempt
                        ? "Reprendre la préparation"
                        : "Pratiquer"
                  }
                  aria-label={
                    attempt?.exercise
                      ? "Nouvelle pratique"
                      : attempt
                        ? "Reprendre la préparation"
                        : "Pratiquer"
                  }
                  disabled={busy || !ready}
                  onClick={() => void generateAttempt(!!attempt?.exercise || !!attempt?.unreadable)}
                >
                  <AiIcon size={21} />
                </TooltipButton>
              )}
              {detail?.task && (
                <TooltipButton
                  className={s.icon}
                  tooltip={
                    detail.task.activity.checked
                      ? "Annuler la validation"
                      : "Valider l’activité"
                  }
                  aria-label={
                    detail.task.activity.checked
                      ? "Annuler la validation"
                      : "Valider l’activité"
                  }
                  aria-pressed={!!detail.task.activity.checked}
                  disabled={busy}
                  onClick={() => void validate()}
                >
                  {detail.task.activity.checked ? (
                    <RestartIcon size={19} />
                  ) : (
                    <CorrectIcon size={20} />
                  )}
                </TooltipButton>
              )}
              {saveStatus && <span role="status">{saveStatus}</span>}
            </div>
          </div>
        </header>
        {!attempt?.writingPrompt && !showQuizResults && (
          <div id={`activity-brief-${a.id}`} className={s.introBrief} hidden={expandedBriefId !== a.id}>
            {brief}
          </div>
        )}
      </div>
      {attempt?.unreadable && (
        <div className={s.card} role="status">
          <p>Cette activité ne peut plus être ouverte. Recréez-la pour continuer.</p>
          <ControlButton variant="primary" disabled={busy || !ready} onClick={() => void generateAttempt(true)}>
            <AiIcon size={18} /> Recréer
          </ControlButton>
        </div>
      )}
      {confirmDialog}

      {!detail?.task && (
        <p className={s.card}>
          Cette mission a été retirée du programme. Vos pratiques restent
          consultables.
        </p>
      )}
      {(busy || (loadingTitle && error)) && (
        <PlannerDialog
          title={
            busy
              ? loadingTitle || "Enregistrement en cours"
              : "La demande n’a pas abouti"
          }
          onClose={() => {
            if (!busy) setLoadingTitle("");
          }}
        >
          <div className={s.loadingPopup}>
            {busy && loadingTitle === "Préparation de votre activité" ? (
              <ActivityPreparationProgress preparation={jobPreparation} listening={currentActivity?.skill === "listening"} />
            ) : busy ? (
              <ActivityProcessingProgress key={loadingTitle} correction={loadingTitle === "Correction de vos réponses"} />
            ) : (
              <>
                {isQualityRejection(error) ? (
                  // Learners see what happened and what to do; reviewer notes stay folded away.
                  <div className={s.preparationFailed} role="alert">
                    <strong>Cette activité n’est pas encore prête</strong>
                    <p>
                      Le contrôle qualité a écarté les versions proposées parce
                      qu’elles ne respectaient pas nos critères (une seule bonne
                      réponse, consignes cohérentes). Rien n’est perdu : revenez
                      à l’activité et relancez la préparation pour obtenir une
                      nouvelle version.
                    </p>
                    <details>
                      <summary>Détails techniques</summary>
                      <p>{error}</p>
                    </details>
                  </div>
                ) : (
                  <ErrorMessage message={error} />
                )}
                <button
                  type="button"
                  className="button"
                  onClick={() => setLoadingTitle("")}
                >
                  Revenir à l’activité
                </button>
              </>
            )}
          </div>
        </PlannerDialog>
      )}
      {manual && (
        <div className={s.card}>
          <ManualExchange
            prompt={manual}
            response={response}
            setResponse={setResponse}
          />
          <TooltipButton
            className={`${s.icon} ${s.primaryIcon}`}
            tooltip="Utiliser la réponse IA"
            aria-label="Utiliser la réponse IA"
            disabled={busy || !response.trim()}
            onClick={() =>
              void (manualAction === "generate"
                ? generateAttempt(false, response)
                : evaluate(response))
            }
          >
            <Send size={20} />
          </TooltipButton>
        </div>
      )}
      {createSeries && a.skill === "vocabulary" && (
        <PlannerDialog wide title="Créer une série pour cette activité" onClose={() => setCreateSeries(false)}>
          <DailyWords series={[]} themeCounts={{}} activityDraft={{ theme: vocabularyDraftFor(a).theme, instructions: a.guidance || a.objective || a.title, words: [...new Map((a.focusItems || []).map((word) => [normalizeWord(word), word])).values()] }} onCreated={async (id) => { await refreshHistory(); setCreateSeries(false); await openResource(id); }} />
        </PlannerDialog>
      )}
      {resourcePreview && (
        <ActivityResourcePreview
          href={resourcePreview.href}
          title={resourcePreview.title}
          skill={a.skill === "vocabulary" ? "vocabulary" : "grammar"}
          onClose={() => setResourcePreview(null)}
        />
      )}
      {attempt?.writingPrompt && (
        <WritingEditor
          key={attempt.id}
          embedded
          // An écrit task shows its own consigne, documents and writing help.
          examTask={a.skill === "writing"}
          documents={exercise?.format === "writing" ? exercise.documents : undefined}
          assistanceHidden={a.skill !== "writing" && !helpVisible}
          activityBrief={a.skill === "writing" ? undefined : brief}
          suggestionContext={{ title: a.title, instructions: [a.guidance, a.objective].filter(Boolean).join("\n"), focusItems: a.focusItems }}
          prompts={[attempt.writingPrompt]}
          initialId={attempt.writingPrompt.id}
          initialEvaluation={initialReport}
          history={attempt.submissions}
          total={attempt.submissions.length}
          onEvaluated={() => {
            setAttempt((value) =>
              value ? { ...value, status: "completed" } : value,
            );
            void refreshHistory();
          }}
          onRegisterSave={registerWritingSave}
        />
      )}
      {exercise?.format === "speaking" && attempt && <SpeakingActivityPlayer key={attempt.id} attempt={attempt} exercise={exercise} onUpdate={install} />}
      {exercise?.format === "listening" && attempt && (
        <ActivityListeningPlayer key={attempt.id} storyKey={`${attempt.scheduleId}:${attempt.activityId}`} objectives={a.listeningObjectives} presentation={a.listeningPresentation} attemptId={attempt.id} exercise={exercise} level={a.cefrLevel} completed={!!feedback} onReveal={async () => {
          await post(endpoint, { action: "help", attemptId: attempt.id });
          setHelp(true);
        }} />
      )}
      {exercise?.format === "listening" && attempt && !feedback && exercise.questions.some(q => q.responseType !== "choice" && !q.task) && (
        <div className={s.card}>
          <p>Préférez des réponses par clic : QCM, remise en ordre et classement. Remplacez les anciennes questions à rédiger par des QCM sur le même dialogue.</p>
          <button type="button" disabled={busy || !ready} onClick={async () => {
            setBusy(true); setError("");
            try {
              await persist();
              await post("/api/scheduled-activities/audio/versions", { action: "choice-questions", attemptId: attempt.id, aiProvider: provider });
              const result = await get<{ attempt: Attempt }>(`${endpoint}?attempt=${encodeURIComponent(attempt.id)}`);
              install(result.attempt);
            } catch (cause) { setError(cause instanceof Error ? cause.message : "Conversion impossible."); }
            finally { setBusy(false); }
          }}>Passer les questions à rédiger en QCM</button>
        </div>
      )}
      {exercise?.format === "reading" && !showQuizResults && (
        <div className={s.card}>
          <span className={s.eyebrow}>
            VOS TEXTES · LISEZ AVANT DE RÉPONDRE
          </span>
          <div className={s.readingPassages} style={exercise.passages.length === 1 ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}>
            {exercise.passages.map((passage, index) => (
              <article className={s.readingPassage} key={index}>
                <div className={s.passageHeader}>
                  <span className={s.eyebrow}>
                    TEXTE {index === 0 ? "A" : "B"}
                  </span>
                  <div className={s.passageActions}>
                  <PracticeAudioButton text={passage.text} label="Écouter le texte" accessibleLabel={`Écouter le texte ${index === 0 ? "A" : "B"}`} buttonClassName={aidStyles.aidTool} />
                  <ReadingPassageTranslation
                    text={passage.text}
                    english={passage.englishTranslation}
                  />
                  </div>
                </div>
                <h3>
                  <InteractiveText
                    text={passage.title}
                    contextText={passage.text}
                  />
                </h3>
                {(() => {
                  // A dialogue reads as a conversation between personas, not prose.
                  const { turns } = instructionsWithDocument(passage.text);
                  return turns.length >= 2 ? (
                    <DialogueText turns={turns} seed={`${passage.title}:${index}`} />
                  ) : (
                    passage.text.split(/\n\s*\n/).map((paragraph, i) => (
                      <p key={i}>
                        <InteractiveText
                          text={paragraph}
                          contextText={passage.text}
                        />
                      </p>
                    ))
                  );
                })()}
              </article>
            ))}
          </div>
        </div>
      )}
      {dayDocument && !showQuizResults && (
        <div className={s.card}>
          <div className={s.passageHeader}>
            <span className={s.eyebrow}>
              DOCUMENT DU JOUR · LISEZ AVANT DE RÉPONDRE
            </span>
            <div className={s.passageActions}>
              <PracticeAudioButton
                text={dayDocument.turns.map((t) => t.text).join("\n")}
                label="Écouter le document"
                accessibleLabel="Écouter le document du jour"
                buttonClassName={aidStyles.aidTool}
              />
              <button
                type="button"
                className={s.documentToggle}
                aria-expanded={!documentHidden}
                onClick={() => setDocumentHidden((hidden) => !hidden)}
              >
                {documentHidden ? "Afficher le document" : "Masquer le document"}
              </button>
            </div>
          </div>
          <article className={s.readingPassage}>
            {documentHidden ? (
              <p className={s.documentHidden}>
                Document masqué : répondez de mémoire.
              </p>
            ) : (
              <DialogueText turns={dayDocument.turns} seed={a.id} />
            )}
          </article>
        </div>
      )}
      {exercise?.format === "interactive" && exercise.story && !showQuizResults &&
        // In a grammar activity in parts, the story belongs to its own part only.
        (!exercise.questions[readingIndex]?.section || exercise.questions[readingIndex].section === GRAMMAR_SECTION_LABELS.story) && (
        // The questions are about the story, so it sits beside them rather
        // than inside the folded brief.
        <StoryPassage
          story={exercise.story}
          words={a.brief?.targets.words || a.focusItems || []}
        />
      )}
      {(exercise?.format === "interactive" ||
        exercise?.format === "reading" || exercise?.format === "listening") && (
        <div className={`${s.card} ${s.readingQuiz} lesson-quiz revision-quiz`}>
          {showQuizResults && feedback ? <div ref={feedbackRef}><QuizResults questions={exercise.questions} feedback={feedback} onReview={moveReading} /></div> : <>
          <div className={s.quizHeader}>
            <div>
              <span className={s.eyebrow}>
                {exercise.format === "listening" ? "COMPRÉHENSION ORALE" : exercise.format === "reading"
                  ? "COMPRÉHENSION DES TEXTES"
                  : "VOTRE PRATIQUE"}
              </span>
              <h3>
                {feedback && readingIndex === exercise.questions.length
                  ? "Votre bilan"
                  : `Question ${readingIndex + 1} sur ${exercise.questions.length}`}
              </h3>
            </div>
            <span className={s.quizCount}>
              {exercise.questions.filter((q) => listeningAnswerComplete(q, responses[q.id])).length}{" "}
              / {exercise.questions.length} réponses
            </span>
          </div>
          <div
            className="lesson-quiz-progress"
            role="progressbar"
            aria-label="Progression dans le quiz"
            aria-valuemin={0}
            aria-valuemax={exercise.questions.length}
            aria-valuenow={Math.min(
              readingIndex + 1,
              exercise.questions.length,
            )}
          >
            <span
              style={{
                width: `${Math.min(((readingIndex + 1) / exercise.questions.length) * 100, 100)}%`,
              }}
            />
          </div>
          <div className="revision-quiz-layout">
            <div>
              {exercise.questions.map((question, i) => {
                if (readingIndex !== i) return null;
                const result = feedback?.answers.find(
                  (f) => f.questionId === question.id,
                );
                return (
                  <article
                    className={`${s.question} ${s.quizQuestion} revision-question-main`}
                    key={`${attempt!.id}:${question.id}`}
                  >
                    <div className="revision-question-meta">
                      <span className="revision-kind-pill">
                        {(() => {
                          // The pill names the competence the question trains: the exercise
                          // format first, then the activity's own skill (it was grammar for all).
                          const id: SkillId =
                            exercise.format === "listening" || exercise.format === "reading"
                              ? exercise.format
                              : a.skill in skillAppearance ? (a.skill as SkillId) : "vocabulary";
                          const PillIcon = skillIcons[id];
                          return (
                            <>
                              <PillIcon size={14} /> {skillAppearance[id].shortLabel}
                            </>
                          );
                        })()}
                      </span>
                      {question.section && (
                        <span className={s.sectionPill}>
                          Partie {sections.indexOf(question.section) + 1} · {question.section}
                        </span>
                      )}
                      <span>
                        Question {i + 1} sur {exercise.questions.length}
                      </span>
                      <PracticeAudioButton
                        key={`${question.id}:audio`}
                        text={question.question.replace(/_{2,}/g, "…")}
                        label="Écouter la question"
                        accessibleLabel={`Écouter la question ${i + 1}`}
                      />
                    </div>
                    {a.skill === "grammar" ? <GrammarQuestionPrompt question={question} /> : a.skill === "vocabulary" ? <VocabularyQuestionPrompt question={question} /> : (
                      <h2 className={s.quizPrompt}>
                        <QuizQuestionText text={question.question} />
                      </h2>
                    )}
                    {question.responseType === "choice" && question.audioText && (
                      <div className={s.listenPrompt}>
                        <PracticeAudioButton text={question.audioText} label="Écouter la phrase" />
                        <span>Écouter la phrase</span>
                      </div>
                    )}
                    {question.task ? <ListeningTaskAnswer task={question.task} value={responses[question.id] || ""} onChange={value => changeAnswer(question.id, value)} disabled={busy || !!feedback} /> : question.responseType === "choice" ? (
                      <div
                        className={`revision-answer-options ${a.skill === "grammar" ? s.grammarOptions : ""} ${a.skill === "vocabulary" && question.options.every((option) => option.length < 60) ? s.vocabularyOptions : ""}`}
                        role="group"
                        aria-label={`Réponse ${i + 1}`}
                      >
                        {question.options.map((option, index) => (
                          <div className={s.quizOptionRow} key={index}>
                            <button
                              type="button"
                              key={index}
                              className={[
                                "revision-answer-option",
                                responses[question.id] === option
                                  ? "selected"
                                  : "",
                                result &&
                                result.correction.trim() === option.trim()
                                  ? "correct"
                                  : "",
                                result &&
                                responses[question.id] === option &&
                                result.verdict === "incorrect"
                                  ? "wrong"
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                              aria-pressed={responses[question.id] === option}
                              onClickCapture={(event) => {
                                if (
                                  !busy &&
                                  !feedback &&
                                  event.target instanceof Element &&
                                  event.target.closest(".interactive-word")
                                )
                                  changeAnswer(question.id, option);
                              }}
                              onClick={() => {
                                if (!busy && !feedback)
                                  changeAnswer(question.id, option);
                              }}
                            >
                              <span>{String.fromCharCode(65 + index)}</span>
                              <b className={s.quizChoiceText}>
                                {(a.skill === "grammar" ? quizOptionLines(option) : [option]).map((line, lineIndex) => (
                                  <span key={lineIndex}>
                                    <QuizOptionText text={line} context={`${question.question} ${option}`} />
                                  </span>
                                ))}
                              </b>
                              {result &&
                                  (result.correction.trim() ===
                                  option.trim() ? (
                                    <CheckCircle2 className={s.quizStatusIcon} size={20} role="img" aria-label="Bonne réponse"><title>Bonne réponse</title></CheckCircle2>
                                  ) : responses[question.id] === option ? (
                                    <XCircle className={s.quizStatusIcon} size={20} role="img" aria-label="Votre choix"><title>Votre choix</title></XCircle>
                                  ) : null)}
                              {!result && responses[question.id] === option && (
                                <CorrectIcon size={17} aria-hidden="true" />
                              )}
                            </button>
                            {/* Hearing each option would answer a listen-and-choose question. */}
                            {!question.audioText && (
                              <PracticeAudioButton
                                text={option}
                                label="Écouter la réponse"
                                accessibleLabel={`Écouter la réponse ${String.fromCharCode(65 + index)}`}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <InteractivePracticeAnswer
                        question={question as InteractiveQuestion}
                        value={responses[question.id] || ""}
                        onChange={(value) => changeAnswer(question.id, value)}
                        disabled={busy || !!feedback}
                      />
                    )}
                    {result && (
                      <div className={s.quizFeedback} role="status">
                        <div className={s.quizFeedbackHeader}>
                          <span
                            className={
                              result.verdict === "correct"
                                ? s.quizVerdictCorrect
                                : s.quizVerdictReview
                            }
                          >
                            {result.verdict === "correct"
                              ? "Bonne réponse"
                              : result.verdict === "partial"
                                ? "À préciser"
                                : "À revoir"}
                          </span>
                          <span>
                            Question {i + 1} / {exercise.questions.length}
                          </span>
                        </div>
                        {result.verdict !== "correct" && ["listening_gaps", "conversation"].includes(question.responseType || "") ? (
                          <div className={s.gapReview} aria-label="Correction des réponses">
                            <div className={s.gapReviewHeading}>
                              <span>LACUNE</span>
                              <span>VOTRE RÉPONSE</span>
                              <span>RÉPONSE ATTENDUE</span>
                            </div>
                            {(question.responseType === "listening_gaps"
                              ? (question.blanks || []).map((blank) => ({
                                  id: blank.id,
                                  expected: blank.expectedAnswer || "",
                                  acceptedAnswers: blank.acceptedAnswers,
                                }))
                              : (question.gaps || []).map((gap) => ({
                                  id: gap.id,
                                  expected: gap.options[gap.correctIndex ?? 0] || "",
                                  acceptedAnswers: [],
                                }))
                            ).map((gap, blankIndex) => {
                              const submitted = parseConversationAnswer(responses[question.id] || "").find((item) => item.id === gap.id)?.answer || "";
                              const expected = gap.expected;
                              const assessment = assessWrittenAnswer(submitted, expected, gap.acceptedAnswers);
                              const isCorrect = assessment.verdict === "correct";
                              return (
                                <div className={`${s.gapReviewRow} ${isCorrect ? s.gapReviewCorrect : s.gapReviewIncorrect}`} key={gap.id}>
                                  <span className={s.gapReviewNumber}>
                                    {isCorrect ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
                                    <span>{blankIndex + 1}</span>
                                  </span>
                                  <strong className={s.gapReviewAnswer}>{submitted || "Aucune réponse"}</strong>
                                  <strong className={s.gapReviewAnswer}>{expected || "—"}</strong>
                                </div>
                              );
                            })}
                          </div>
                        ) : result.verdict !== "correct" && (
                          <div className={s.quizAnswerPair}>
                            <div>
                              <small>VOTRE RÉPONSE</small>
                              <strong>
                                <InteractiveText
                                  text={listeningResponseText(question, responses[question.id] || "")}
                                />
                              </strong>
                            </div>
                            <div>
                              <small>RÉPONSE ATTENDUE</small>
                              <strong>
                                <InteractiveText text={result.correction} />
                              </strong>
                            </div>
                          </div>
                        )}
                        <div className={s.quizReason}>
                          <strong>Pourquoi ?</strong>
                          <p>
                            <QuizOptionText text={result.explanation} context={question.question + " " + result.explanation} />
                          </p>
                        </div>
                        {!!result.alternatives.length && (
                          <details className={s.quizAlternatives}>
                            <summary>Autres réponses possibles</summary>
                            <ul>
                              {result.alternatives.map((alternative, index) => (
                                <li key={index}>
                                  <InteractiveText text={alternative} />
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
              <div className="revision-question-navigation">
                <button
                  type="button"
                  className="button"
                  disabled={readingIndex === 0}
                  onClick={() => moveReading(Math.max(0, readingIndex - 1))}
                >
                  <BackIcon size={17} /> Précédente
                </button>
                <div
                  className="revision-question-map"
                  aria-label="Navigation des questions"
                >
                  {exercise.questions.map((question, index) => (
                    <button
                      type="button"
                      key={question.id}
                      className={`${index === readingIndex ? "current" : ""} ${feedback?.answers.find((answer) => answer.questionId === question.id)?.verdict || (listeningAnswerComplete(question, responses[question.id]) ? "attempted" : "unattempted")}`}
                      aria-label={`Question ${index + 1}${listeningAnswerComplete(question, responses[question.id]) ? ", répondue" : ""}`}
                      aria-current={index === readingIndex ? "step" : undefined}
                      onClick={() => moveReading(index)}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
                {readingIndex < exercise.questions.length - 1 ? (
                  <button
                    type="button"
                    className={`${s.quizNext} button`}
                    onClick={() => moveReading(readingIndex + 1)}
                  >
                    Suivante <ContinueIcon size={17} />
                  </button>
                ) : feedback && readingIndex < exercise.questions.length ? (
                  <button
                    type="button"
                    className={`${s.quizNext} button`}
                    onClick={() => moveReading(exercise.questions.length)}
                  >
                    Voir le bilan{" "}
                    <ContinueIcon size={17} />
                  </button>
                ) : feedback ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => moveReading(0)}
                  >
                    Revoir les questions
                  </button>
                ) : (
                  <TooltipButton
                    className="button primary"
                    tooltip="Terminer le quiz et voir la correction"
                    aria-label="Terminer le quiz et voir la correction"
                    disabled={
                      busy ||
                      !ready ||
                      exercise.questions.some(
                        (question) => !listeningAnswerComplete(question, responses[question.id]),
                      )
                    }
                    onClick={() => void evaluate()}
                  >
                    Corriger mon quiz
                  </TooltipButton>
                )}
              </div>

            </div>
            <aside className="revision-quiz-aside">
              <span className="revision-eyebrow">VOTRE AVANCEMENT</span>
              <strong>
                {
                  exercise.questions.filter((q) => listeningAnswerComplete(q, responses[q.id]))
                    .length
                }
                <small> / {exercise.questions.length}</small>
              </strong>
              <p>questions répondues</p>
              <div className="revision-mini-stats">
                <span>
                  Traitées{" "}
                  <b>
                    {
                      exercise.questions.filter((q) => listeningAnswerComplete(q, responses[q.id]))
                        .length
                    }
                  </b>
                </span>
                <span>
                  Restantes{" "}
                  <b>
                    {
                      exercise.questions.filter((q) => !listeningAnswerComplete(q, responses[q.id]))
                        .length
                    }
                  </b>
                </span>
              </div>
              <div className="revision-aside-note">
                <BookOpen size={16} />
                <span>
                  {exercise.format === "listening" ? "Réécoutez le document pour vérifier vos réponses. La transcription est disponible comme aide." : exercise.format === "reading"
                    ? (exercise.passages.length === 1 ? "Relisez le texte pour vérifier chaque choix." : "Relisez les deux textes pour vérifier chaque choix.")
                    : "Avancez à votre rythme et revenez aux questions avant de corriger le quiz."}
                </span>
              </div>
            </aside>
          </div>
          </>}
        </div>
      )}
    </section>
  );
  function changeAnswer(id: string, value: string) {
    const next = { ...responsesRef.current, [id]: value };
    responsesRef.current = next;
    setResponses(next);
    if (attempt)
      try {
        localStorage.setItem(
          `frenchprep:activity-draft:${attempt.id}`,
          JSON.stringify(next),
        );
      } catch {
        setSaveStatus(
          "Copie locale indisponible — enregistrement en cours.",
        );
      }
    setManual("");
  }
  function moveReading(index: number) {
    setReadingIndex(index);
    if (attempt)
      try {
        localStorage.setItem(
          `frenchprep:activity-view:${attempt.id}`,
          JSON.stringify({ readingIndex: index }),
        );
      } catch {}
  }
}
