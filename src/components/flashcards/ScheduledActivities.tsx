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
import DailyWords from "@/components/vocabulary/DailyWords";
import { vocabularyDraftFor } from "@/lib/schedule/vocabulary-draft";
import { normalizeWord } from "@/lib/vocabulary";
import ReadingPassageTranslation from "./ReadingPassageTranslation";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import TooltipButton from "@/components/ui/TooltipButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { skillColorFor, skills as skillAppearance, type SkillId } from "@/lib/skill-appearance";
import ActivityQuiz from "./ActivityQuiz";
import { activityDraftKey } from "./activity-quiz";
import type { QuizViewChange } from "@/components/quiz-system";
import { AddIcon, AiIcon, BackIcon, CloseIcon, CorrectIcon, DeleteIcon, HistoryIcon, LoadingIcon, RestartIcon } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import {
  BookOpenText,
  ChevronDown,
  CopyPlus,
  Languages,
  ListRestart,
  SpellCheck,
  Send,
  Headphones,
  PenLine,
  Mic,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import WritingEditor from "@/components/writing/WritingEditor";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { readyAIProvider, useAIProvider } from "@/lib/use-ai-provider";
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
  const [saveStatus, setSaveStatus] = useState(""),
    [historyOpen, setHistoryOpen] = useState(false),
    [quizView, setQuizView] = useState<QuizViewChange>({ phase: "loading", index: 0 }),
    // A new number starts the quiz again from the attempt; a correction made in the quiz keeps it.
    [quizStart, setQuizStart] = useState(0),
    [documentHidden, setDocumentHidden] = useState(false);
  const attemptRef = useRef<Attempt | null>(null),
    writingSave = useRef<(() => Promise<void>) | null>(null),
    historyMenuRef = useRef<HTMLDivElement | null>(null),
    studioRef = useRef<HTMLElement | null>(null),
    quizFlush = useRef<(() => Promise<void>) | null>(null),
    pendingCorrection = useRef<{ resolve: (value: Attempt) => void; reject: (cause: Error) => void } | null>(null),
    inFlight = useRef(false),
    autoStarted = useRef(false),
    requestId = useRef("");
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);
  const currentActivity = detail?.task?.activity || attempt?.activity;
  const quizFormat =
    attempt?.exercise?.format === "interactive" || attempt?.exercise?.format === "reading" || attempt?.exercise?.format === "listening";
  const resultsOpen = !!attempt?.feedback && quizFormat && quizView.phase === "finished";
  useEffect(() => {
    if (initialReport && resultsOpen)
      requestAnimationFrame(() => studioRef.current?.querySelector("[data-quiz-results]")?.scrollIntoView({ block: "start" }));
  }, [initialReport, attempt?.id, resultsOpen]);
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
    setHelp(!!value?.helpUsed);
    setSaveStatus("");
    setQuizStart((count) => count + 1);
  }, []);
  const refreshHistory = useCallback(async () => {
    const fresh = await get<Detail>(
      `${endpoint}?${new URLSearchParams({ schedule: scheduleId, activity: activityId })}`,
    );
    setDetail(fresh);
  }, [scheduleId, activityId]);
  /** Waits for the quiz's answers to be safe before anything leaves this attempt. */
  const persist = useCallback(() => quizFlush.current?.() ?? Promise.resolve(), []);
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
          if (value) requestId.current = value.requestId;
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
  /** The quiz's way to correct: it waits for this, through a manual AI reply if the provider needs one. */
  function correctAttempt() {
    return new Promise<Attempt>((resolve, reject) => {
      pendingCorrection.current = { resolve, reject };
      void evaluate();
    });
  }
  function settleCorrection(settle: (pending: NonNullable<typeof pendingCorrection.current>) => void) {
    const pending = pendingCorrection.current;
    pendingCorrection.current = null;
    if (pending) settle(pending);
  }
  async function evaluate(manualResponse?: string) {
    if (inFlight.current || !attempt) {
      settleCorrection((pending) => pending.reject(new Error("Une autre action est en cours.")));
      return;
    }
    inFlight.current = true;
    setLoadingTitle("Correction de vos réponses");
    setBusy(true);
    setError("");
    try {
      // The connection as it is now: a Correct pressed as the page opens mustn't go out on a stale one.
      const connection = await readyAIProvider();
      const result = await post<{ attempt: Attempt; prompt?: string }>(
        endpoint,
        {
          action: "evaluate",
          attemptId: attempt.id,
          provider: connection.provider,
          response: manualResponse || undefined,
        },
      );
      setManual(result.prompt || "");
      setManualAction("evaluate");
      setResponse("");
      if (!result.prompt) {
        if (result.attempt.feedback) {
          // The quiz is already on its way to these results.
          attemptRef.current = result.attempt;
          setAttempt(result.attempt);
          setSaveStatus("");
          settleCorrection((pending) => pending.resolve(result.attempt));
        } else {
          // Corrected elsewhere and still running: the wait below brings the attempt back.
          settleCorrection((pending) => pending.reject(new Error("Correction en cours.")));
          install(result.attempt);
        }
        await refreshHistory();
      }
    } catch (cause) {
      setError((cause as Error).message);
      settleCorrection((pending) => pending.reject(cause as Error));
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
      localStorage.removeItem(activityDraftKey(id));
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
        localStorage.removeItem(activityDraftKey(id));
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
  const feedback = attempt?.feedback ?? null;
  const showQuizResults = resultsOpen;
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
      ref={studioRef}
      className={s.studio}
      data-skill={a.skill}
      aria-label="Mission planifiée"
      style={{ "--skill": skillColorFor(a.skill) } as CSSProperties}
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
          {manualAction === "evaluate" && (
            <TooltipButton
              className={s.icon}
              tooltip="Annuler la correction"
              aria-label="Annuler la correction"
              disabled={busy}
              onClick={() => {
                setManual("");
                settleCorrection((pending) => pending.reject(new Error("Correction annulée.")));
              }}
            >
              <CloseIcon size={20} />
            </TooltipButton>
          )}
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
        (!exercise.questions[quizView.index]?.section || exercise.questions[quizView.index].section === GRAMMAR_SECTION_LABELS.story) && (
        // The questions are about the story, so it sits beside them rather
        // than inside the folded brief.
        <StoryPassage
          story={exercise.story}
          words={a.brief?.targets.words || a.focusItems || []}
        />
      )}
      {quizFormat && attempt && exercise && "questions" in exercise && (attempt.status === "evaluating" ? (
        <div className={s.card} role="status">
          <ActivityProcessingProgress correction />
        </div>
      ) : (
        <ActivityQuiz
          key={`${attempt.id}:${quizStart}`}
          attempt={attempt}
          skill={exercise.format === "listening" || exercise.format === "reading" ? exercise.format : a.skill in skillAppearance ? (a.skill as SkillId) : "vocabulary"}
          parallelOptions={a.skill === "grammar"}
          analysis={attempt.status === "completed"}
          flush={quizFlush}
          onCorrect={correctAttempt}
          onNotice={setSaveStatus}
          onView={setQuizView}
        />
      ))}
    </section>
  );
}
