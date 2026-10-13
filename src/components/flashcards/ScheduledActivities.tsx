"use client";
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
import ActivityResourcePreview from "./ActivityResourcePreview";
import TooltipButton from "@/components/ui/TooltipButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { skillColorFor } from "@/lib/skill-appearance";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Check,
  CopyPlus,
  History,
  Languages,
  LoaderCircle,
  Plus,
  Sparkles,
  SpellCheck,
  Lightbulb,
  RotateCcw,
  Send,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import WritingEditor from "@/components/writing/WritingEditor";
import InteractivePracticeAnswer from "@/components/InteractivePracticeAnswer";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { activityNeedsRecall } from "@/lib/schedule/activity-launch";
import {
  formatMinutes,
  localDate,
  type Activity,
} from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import StageLabel from "@/components/schedule/StageLabel";
import type {
  activityAttemptView,
  activityHistory,
  activityResources,
} from "@/lib/server/scheduled-activities";
import type { InteractiveQuestion } from "@/lib/interactive-practice";
import s from "./ScheduledActivities.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type Task = {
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
async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Impossible de charger les activités.");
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
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [resourcePicker, setResourcePicker] = useState(false);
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
    [readingIndex, setReadingIndex] = useState(0);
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
  const currentActivity = detail?.task?.activity || attempt?.activity;
  useEffect(() => {
    if (
      initialReport &&
      attempt?.status === "completed" &&
      (attempt.exercise?.format === "interactive" || attempt.exercise?.format === "reading")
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
  const registerWritingSave = useCallback((save: (() => Promise<void>) | null) => {
    writingSave.current = save;
  }, []);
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
    setReadingIndex(
      value?.exercise?.format === "reading" && value.feedback
        ? value.exercise.questions.length
        : 0,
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
      (attemptRef.current.exercise?.format !== "interactive" && attemptRef.current.exercise?.format !== "reading")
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
          const value = initialAttemptId
            ? (
                await get<{ attempt: Attempt }>(
                  `${endpoint}?attempt=${encodeURIComponent(initialAttemptId)}`,
                )
              ).attempt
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
  async function generateAttempt(fresh = false, manualResponse?: string) {
    if (inFlight.current || !ready || !detail?.task) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await persist();
      await writingSave.current?.();
      if (fresh || !requestId.current) requestId.current = crypto.randomUUID();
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
        const destination = new URL(result.resource.href, window.location.origin);
        const returnParams = new URLSearchParams({
          tab: "activities",
          schedule: scheduleId,
          activity: activityId,
        });
        if (attemptRef.current?.id) returnParams.set("attempt", attemptRef.current.id);
        if (initialReport) returnParams.set("report", "1");
        destination.searchParams.set("returnTo", `/flashcards?${returnParams.toString()}`);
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
  if (loading)
    return (
      <p role="status">
        <LoaderCircle size={18} className="spin" /> Chargement des activités…
      </p>
    );
  if (!activityId || !scheduleId)
    return (
      <>
        <ErrorMessage message={error} />
        <ActivityCollection
          tasks={tasks}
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
  const brief = (
    <ActivityBrief
      activity={a}
      instructions={
        exercise?.instructions || a.guidance || a.objective || a.title
      }
      suggestedWords={
        exercise?.format === "writing" ? exercise.suggestedWords : undefined
      }
      helpVisible={helpVisible}
      hints={exercise?.hints}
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
            }
          : null
      }
      onHelp={() => void revealHelp()}
      onResource={() => {
        if (resources?.selected) void openResource(resources.selected.id);
        else if (resources?.candidates.length) setResourcePicker(true);
        else if (resources) router.push(resources.createHref);
      }}
    />
  );
  return (
    <section
      className={s.studio}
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
          <ArrowLeft size={18} />
        </TooltipButton>
        <span>Votre atelier de pratique</span>
      </div>
      <ErrorMessage message={error} />
      <header className={s.heading}>
        <div>
          <div className={s.meta}>
            {a.skill === "grammar" ? (
              <SpellCheck size={22} />
            ) : a.skill === "reading" ? (
              <BookOpenText size={22} />
            ) : (
              <Languages size={22} />
            )}{" "}
            {a.skill === "grammar" ? "Grammaire" : a.skill === "reading" ? "Lecture" : "Vocabulaire"} ·{" "}
            {a.cefrLevel} · {formatMinutes(a.minutes)}
          </div>
          <h2>
            <InteractiveText
              text={exercise?.title || studentActivityCopy(a).heading}
            />
          </h2>
          <StageLabel stage={a.learningStage} />
        </div>
        <div className={s.headerActions}>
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
              <History size={20} />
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
                      <Plus size={18} />
                    </TooltipButton>
                  )}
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
                        <span className={s.historyMenuTitle}>{item.title}</span>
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
                        <Trash2 size={15} />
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
                onClick={() => void generateAttempt(!!attempt?.exercise)}
              >
                <Sparkles size={21} />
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
                  <RotateCcw size={19} />
                ) : (
                  <Check size={20} />
                )}
              </TooltipButton>
            )}
            {saveStatus && <span role="status">{saveStatus}</span>}
          </div>
        </div>
      </header>
      {confirmDialog}

      {!attempt?.writingPrompt && <div className={s.card}>{brief}</div>}
      {!detail?.task && (
        <p className={s.card}>
          Cette mission a été retirée du programme. Vos pratiques restent
          consultables.
        </p>
      )}
      {busy && (
        <p role="status">
          <LoaderCircle size={17} className="spin" /> Préparation ou correction
          en cours…
        </p>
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
      {resourcePicker && resources && (
        <div className={s.card}>
          <h3>Choisir le support de cette notion</h3>
          {resources.candidates.map((resource) => (
            <div className={s.resourceRow} key={resource.id}>
              <span>{resource.title}</span>
              <TooltipButton
                className={s.icon}
                tooltip="Ouvrir ce support"
                aria-label={`Ouvrir : ${resource.title}`}
                onClick={() => void openResource(resource.id)}
              >
                <BookOpen size={18} />
              </TooltipButton>
            </div>
          ))}
        </div>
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
          assistanceHidden={!helpVisible}
          activityBrief={brief}
          prompts={[attempt.writingPrompt]}
          initialId={attempt.writingPrompt.id}
          initialEvaluation={initialReport}
          history={attempt.submissions}
          total={attempt.submissions.length}
          onEvaluated={() => {
            void refreshHistory();
          }}
          onRegisterSave={registerWritingSave}
        />
      )}
      {exercise?.format === "reading" && (
        <div className={s.card}>
          <span className={s.eyebrow}>VOS TEXTES · LISEZ AVANT DE RÉPONDRE</span>
          <div className={s.readingPassages}>
            {exercise.passages.map((passage, index) => (
              <article className={s.readingPassage} key={index}>
                <span className={s.eyebrow}>TEXTE {index === 0 ? "A" : "B"}</span>
                <h3>{passage.title}</h3>
                {passage.text.split(/\n\s*\n/).map((paragraph, i) => (
                  <p key={i}><InteractiveText text={paragraph} /></p>
                ))}
              </article>
            ))}
          </div>
        </div>
      )}
      {(exercise?.format === "interactive" || exercise?.format === "reading") && (
        <div className={`${s.card} ${exercise.format === "reading" ? `${s.readingQuiz} lesson-quiz revision-quiz` : ""}`}>
          {exercise.format === "reading" ? (
            <div className={s.quizHeader}>
              <div>
                <span className={s.eyebrow}>COMPRÉHENSION DES TEXTES</span>
                <h3>{feedback && readingIndex === exercise.questions.length ? "Votre bilan" : `Question ${readingIndex + 1} sur ${exercise.questions.length}`}</h3>
              </div>
              <span className={s.quizCount}>
                {Object.values(responses).filter((value) => value.trim()).length} / {exercise.questions.length} réponses
              </span>
            </div>
          ) : (
            <span className={s.eyebrow}>{exercise.questions.length} QUESTIONS · VOTRE PRATIQUE</span>
          )}
          {exercise.format === "reading" && (
            <div className="lesson-quiz-progress" role="progressbar" aria-label="Progression dans le quiz" aria-valuemin={0} aria-valuemax={exercise.questions.length} aria-valuenow={Math.min(readingIndex + 1, exercise.questions.length)}>
              <span style={{ width: `${Math.min(((readingIndex + 1) / exercise.questions.length) * 100, 100)}%` }} />
            </div>
          )}
          <div className={exercise.format === "reading" ? "revision-quiz-layout" : undefined}>
          <div>
          {exercise.questions.map((question, i) => {
            if (exercise.format === "reading" && readingIndex !== i) return null;
            const result = feedback?.answers.find(
              (f) => f.questionId === question.id,
            );
            return (
              <article
                className={`${s.question} ${exercise.format === "reading" ? `${s.quizQuestion} revision-question-main` : ""}`}
                key={`${attempt!.id}:${question.id}`}
              >
                {exercise.format === "reading" && (
                  <div className="revision-question-meta">
                    <span className="revision-kind-pill"><BookOpen size={14} /> Lecture</span>
                    <span>Question {i + 1} sur {exercise.questions.length}</span>
                  </div>
                )}
                {exercise.format === "reading" ? <h2><InteractiveText text={question.question} /></h2> : <h4>
                  {i + 1}. <InteractiveText text={question.question} />
                </h4>}
                {question.responseType === "choice" ? (
                  <div
                    className={exercise.format === "reading" ? "revision-answer-options" : s.choices}
                    role="group"
                    aria-label={`Réponse ${i + 1}`}
                  >
                    {question.options.map((option, index) => (
                      <button
                        type="button"
                        className={exercise.format === "reading" ? [
                          "revision-answer-option",
                          responses[question.id] === option ? "selected" : "",
                          result && result.correction.trim() === option.trim() ? "correct" : "",
                          result && responses[question.id] === option && result.verdict === "incorrect" ? "wrong" : "",
                        ].filter(Boolean).join(" ") : "button"}
                        key={index}
                        disabled={exercise.format !== "reading" && (busy || !!feedback)}
                        aria-disabled={exercise.format !== "reading" ? busy || !!feedback : undefined}
                        aria-pressed={responses[question.id] === option}
                        onClickCapture={(event) => {
                          if (exercise.format === "reading" && !busy && !feedback &&
                            event.target instanceof Element && event.target.closest(".interactive-word")) {
                            changeAnswer(question.id, option);
                          }
                        }}
                        onClick={() => {
                          if (!busy && !feedback) changeAnswer(question.id, option);
                        }}
                      >
                        {exercise.format === "reading" && <span>{String.fromCharCode(65 + index)}</span>}
                        <b className={exercise.format === "reading" ? s.quizChoiceText : undefined}>
                          {exercise.format === "reading" ? <InteractiveText text={option} contextText={`${question.question} ${option}`} /> : option}
                          {exercise.format === "reading" && result && (
                            result.correction.trim() === option.trim()
                              ? <small>Bonne réponse</small>
                              : responses[question.id] === option
                                ? <small>Votre choix</small>
                                : null
                          )}
                        </b>
                        {exercise.format === "reading" && !result && responses[question.id] === option && <Check size={17} aria-hidden="true" />}
                      </button>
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
                {result && exercise.format === "reading" ? (
                  <div className={s.quizFeedback} role="status">
                    <div className={s.quizFeedbackHeader}>
                      <span className={result.verdict === "correct" ? s.quizVerdictCorrect : s.quizVerdictReview}>
                        {result.verdict === "correct" ? "Bonne réponse" : result.verdict === "partial" ? "À préciser" : "À revoir"}
                      </span>
                      <span>Question {i + 1} / {exercise.questions.length}</span>
                    </div>
                    {result.verdict !== "correct" && (
                      <div className={s.quizAnswerPair}>
                        <div><small>VOTRE RÉPONSE</small><strong>{responses[question.id]}</strong></div>
                        <div><small>RÉPONSE ATTENDUE</small><strong>{result.correction}</strong></div>
                      </div>
                    )}
                    <div className={s.quizReason}>
                      <strong>Pourquoi ?</strong>
                      <p>{result.explanation}</p>
                    </div>
                    {!!result.alternatives.length && (
                      <details className={s.quizAlternatives}>
                        <summary>Autres réponses possibles</summary>
                        <ul>{result.alternatives.map((alternative, index) => <li key={index}>{alternative}</li>)}</ul>
                      </details>
                    )}
                  </div>
                ) : result && (
                  <div className={s.feedback}>
                    <b>
                      {result.verdict === "correct"
                        ? "Correct"
                        : result.verdict === "partial"
                          ? "À préciser"
                          : "À corriger"}
                    </b>
                    <p>Votre réponse : {responses[question.id]}</p>
                    <p>
                      <b>Correction :</b> {result.correction}
                    </p>
                    <p>{result.explanation}</p>
                    {!!result.alternatives.length && (
                      <p>
                        Autres formulations : {result.alternatives.join(" · ")}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {exercise.format === "reading" && (
            <div className="revision-question-navigation">
              <button type="button" className="button" disabled={readingIndex === 0} onClick={() => setReadingIndex(Math.max(0, readingIndex - 1))}>
                <ArrowLeft size={17} /> Précédente
              </button>
              <div className="revision-question-map" aria-label="Navigation des questions">
                {exercise.questions.map((question, index) => (
                  <button
                    type="button"
                    key={question.id}
                    className={`${index === readingIndex ? "current" : ""} ${feedback?.answers.find((answer) => answer.questionId === question.id)?.verdict || (responses[question.id]?.trim() ? "attempted" : "unattempted")}`}
                    aria-label={`Question ${index + 1}${responses[question.id]?.trim() ? ", répondue" : ""}`}
                    aria-current={index === readingIndex ? "step" : undefined}
                    onClick={() => setReadingIndex(index)}
                  >{index + 1}</button>
                ))}
              </div>
              {readingIndex < exercise.questions.length - 1 ? (
                <button type="button" className={`${s.quizNext} button`} onClick={() => setReadingIndex(readingIndex + 1)}>
                  Suivante <ArrowLeft size={17} className={s.arrowRight} />
                </button>
              ) : feedback && readingIndex < exercise.questions.length ? (
                <button type="button" className={`${s.quizNext} button`} onClick={() => setReadingIndex(exercise.questions.length)}>
                  Voir le bilan <ArrowLeft size={17} className={s.arrowRight} />
                </button>
              ) : feedback ? (
                <button type="button" className="button" onClick={() => setReadingIndex(0)}>Revoir les questions</button>
              ) : (
                <TooltipButton
                  className="button primary"
                  tooltip="Terminer le quiz et voir la correction"
                  aria-label="Terminer le quiz et voir la correction"
                  disabled={busy || !ready || exercise.questions.some((question) => !responses[question.id]?.trim())}
                  onClick={() => void evaluate()}
                >Corriger mon quiz</TooltipButton>
              )}
            </div>
          )}
          {feedback && (exercise.format !== "reading" || readingIndex === exercise.questions.length) ? (
            <div className={s.feedback} ref={feedbackRef}>
              {exercise.format === "reading" ? (
                <>
                  <h4>Votre bilan de lecture</h4>
                  <p><strong>{feedback.answers.filter((answer) => answer.verdict === "correct").length} / {exercise.questions.length}</strong> réponses correctes. Revenez aux questions pour voir les indices dans les textes.</p>
                  <p><strong>Pour progresser :</strong> {feedback.nextStep}</p>
                </>
              ) : (
                <>
                  <h4>Votre bilan</h4>
                  <p>{feedback.summary}</p>
                  <p>{feedback.nextStep}</p>
                </>
              )}
            </div>
          ) : !feedback && exercise.format !== "reading" ? (
            <TooltipButton
              className={`${s.icon} ${s.primaryIcon}`}
              tooltip="Corriger et expliquer avec l’IA"
              aria-label="Corriger et expliquer avec l’IA"
              disabled={
                busy ||
                !ready ||
                exercise.questions.some((q) => !responses[q.id]?.trim())
              }
              onClick={() => void evaluate()}
            >
              <WandSparkles size={20} />
            </TooltipButton>
          ) : null}
          </div>
          {exercise.format === "reading" && (
            <aside className="revision-quiz-aside">
              <span className="revision-eyebrow">VOTRE AVANCEMENT</span>
              <strong>{Object.values(responses).filter((value) => value.trim()).length}<small> / {exercise.questions.length}</small></strong>
              <p>questions répondues</p>
              <div className="revision-mini-stats">
                <span>Traitées <b>{Object.values(responses).filter((value) => value.trim()).length}</b></span>
                <span>Restantes <b>{exercise.questions.length - Object.values(responses).filter((value) => value.trim()).length}</b></span>
              </div>
              <div className="revision-aside-note"><BookOpen size={16} /><span>Relisez les deux textes pour vérifier chaque choix.</span></div>
            </aside>
          )}
          </div>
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
          "Copie locale indisponible — enregistrement serveur en cours.",
        );
      }
    setManual("");
  }
}
