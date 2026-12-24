// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { announceStreakCheck } from "@/lib/streak/announce";
import ControlButton from "@/components/ui/ControlButton";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import ActivityCollection from "./ActivityCollection";
import { useSavedActivities } from "./useSavedActivities";
import ActivityBrief from "./ActivityBrief";
import StoryPassage from "./StoryPassage";
import ActivityTimer from "./ActivityTimer";
import ActivitySupport from "./ActivitySupport";
import ActivityGrammarReference from "./ActivityGrammarReference";
import ActivityVocabularySeries from "./ActivityVocabularySeries";
import ActivityPreparationProgress from "./ActivityPreparationProgress";
import ActivityProcessingProgress from "./ActivityProcessingProgress";
import { preparationTitles, type ActivityPreparation } from "@/lib/activity-preparation";
import Trouble from "@/components/ui/Trouble";
import { shareOf } from "@/components/ui/TuckedPills";
import { tuck, untuckWork } from "@/lib/tucked";
import { PROBLEM_TONES, problemOf } from "@/lib/problem";
import AtelierPlayer from "@/components/atelier/AtelierPlayer";
import SpeakingActivityPlayer from "./SpeakingActivityPlayer";
import ActivityListeningPlayer from "./ActivityListeningPlayer";
import ListeningProof from "./ListeningProof";
import ListeningDesk from "./ListeningDesk";
import { ActivitySeriesMaker } from "@/components/vocabulary/words/SeriesMaker";
import { vocabularyDraftFor } from "@/lib/schedule/vocabulary-draft";
import { leaveAt, takeReturn } from "@/lib/quiz/correction-return";
import { normalizeWord } from "@/lib/vocabulary";
import ActivitySetPlayer from "./ActivitySetPlayer";
import ScriptWriterNotice from "./ScriptWriterNotice";
import ReadingDesk, { ReadingProof, textOfItem } from "./ReadingDesk";
import type { ReviewItem } from "@/components/quiz-system/results";
import { readingPassageTitle } from "@/lib/schedule/reading-passage-title";
import TooltipButton from "@/components/ui/TooltipButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { skillColorFor, skills as skillAppearance, type SkillId } from "@/lib/skill-appearance";
import ActivityQuiz from "./ActivityQuiz";
import { activityDraftKey } from "./activity-quiz";
import type { QuizViewChange } from "@/components/quiz-system";
import { AiIcon, BackIcon, LoadingIcon, MinimizeIcon, RestartIcon, RevealIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { ErrorMessage, post } from "@/components/ui";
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
import { GRAMMAR_SECTION_LABELS } from "@/lib/schedule/grammar-sections";
import type {
  activityAttemptView,
  activityHistory,
  activityResources,
} from "@/lib/server/scheduled-activities";
import s from "./ScheduledActivities.module.css";
import t from "@/components/ui/Type.module.css";
import Surface from "@/components/ui/Surface";
import Dialog from "@/components/ui/Dialog";
import ActivityShellHead from "./ActivityShellHead";
import PageHero from "./PageHero";
import ActivityHistory from "./ActivityHistory";
import aidStyles from "@/components/writing/WritingAssistance.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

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
  saved = false,
  head,
  onSkill,
}: {
  scheduleId?: string;
  activityId?: string;
  initialAttemptId?: string;
  initialReport?: boolean;
  /** The list shows « Activités enregistrées » instead of the plan's activities. */
  saved?: boolean;
  /** The page's switch and « Créer », for the list's first card; an open activity has its own. */
  head?: ReactNode;
  /** The open activity's competence (none on the list), so the page's wash takes its colour. */
  onSkill?: (skill: SkillId | undefined) => void;
}) {
  const { provider, ready } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  // Opened from « Activités enregistrées »: the way back leads there.
  const fromSaved = useSearchParams().get("from") === "saved";
  const savedList = useSavedActivities();
  const [savePending, setSavePending] = useState(false);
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
  /** The series or lesson open over the exercise. Kept while it closes, so it can leave. */
  const [support, setSupport] = useState<{ id: string; title: string; href: string; open: boolean } | null>(null);
  const [help, setHelp] = useState(false);
  const [saveStatus, setSaveStatus] = useState(""),
    // The corrected questions, and the one whose correction is open: a reading lights its proof.
    [reviewed, setReviewed] = useState<ReviewItem[]>([]),
    [openQuestion, setOpenQuestion] = useState<string | null>(null),
    [back, setBack] = useState<ReturnType<typeof takeReturn>>(null),
    [quizView, setQuizView] = useState<QuizViewChange>({ phase: "loading", index: 0 }),
    // A new number starts the quiz again from the attempt; a correction made in the quiz keeps it.
    [quizStart, setQuizStart] = useState(0),
    [documentHidden, setDocumentHidden] = useState(false);
  const attemptRef = useRef<Attempt | null>(null),
    writingSave = useRef<(() => Promise<void>) | null>(null),
    studioRef = useRef<HTMLElement | null>(null),
    quizFlush = useRef<(() => Promise<void>) | null>(null),
    inFlight = useRef(false),
    autoStarted = useRef(false),
    requestId = useRef("");
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);
  const currentActivity = detail?.task?.activity || attempt?.activity;
  const openSkill = activityId && currentActivity?.skill && currentActivity.skill in skillAppearance ? (currentActivity.skill as SkillId) : undefined;
  useEffect(() => {
    onSkill?.(openSkill);
  }, [openSkill, onSkill]);
  useEffect(() => () => onSkill?.(undefined), [onSkill]);
  /** An older reading saved no proofs: an explanation's own quote lights the text in their place. */
  const lightClue = useCallback((id: string, quote: string) => setReviewed((review) => (review.some((item) => item.id === id && !item.evidence?.length) ? review.map((item) => (item.id === id ? ({ ...item, evidence: [{ documentId: "", blockId: null, quote }] } as unknown as ReviewItem) : item)) : review)), []);
  const quizFormat =
    attempt?.exercise?.format === "interactive" || attempt?.exercise?.format === "reading" || attempt?.exercise?.format === "listening";
  const resultsOpen = !!attempt?.feedback && quizFormat && quizView.phase === "finished";
  useEffect(() => {
    if (initialReport && resultsOpen)
      requestAnimationFrame(() => studioRef.current?.querySelector("[data-quiz-results]")?.scrollIntoView({ block: "start" }));
  }, [initialReport, attempt?.id, resultsOpen]);
  // Back from « Analyser mes réponses »: the same correction, where it was, with no trip to the top.
  useEffect(() => {
    if (resultsOpen && attempt?.id) leaveAt(attempt.id, openQuestion);
  }, [attempt?.id, openQuestion, resultsOpen]);
  useEffect(() => {
    if (!back) return;
    let frame = 0, tries = 0;
    const land = () => {
      const card = studioRef.current?.querySelector("[data-quiz-results]");
      if (card) card.scrollIntoView({ block: "center", behavior: "instant" });
      else if (tries++ < 180) frame = requestAnimationFrame(land);
    };
    frame = requestAnimationFrame(land);
    return () => cancelAnimationFrame(frame);
  }, [back]);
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
    setOpenQuestion(null);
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
          const returned = value ? takeReturn(value.id) : null;
          install(value);
          if (returned) {
            setBack(returned);
            setOpenQuestion(returned.open);
          }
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
  // The preparation in progress: started here, or found under way on opening the page.
  const reopened = !!attempt && !busy && ["generating", "pending"].includes(attempt.status);
  const followed = reopened ? attempt.requestId : busy && loadingTitle === "Préparation de votre activité" ? (preparationRequest ?? "") : "";
  useEffect(() => {
    if (!followed) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const result = await fetch(`${endpoint}?progress=${encodeURIComponent(followed)}`, { cache: "no-store", signal: controller.signal });
        if (result.ok) {
          const value = await result.json();
          if (!controller.signal.aborted && value.preparation) setJobPreparation(value.preparation);
        }
      } catch {}
      if (!controller.signal.aborted) timer = setTimeout(poll, 1500);
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [followed]);
  // Opened again while it is still being made, or left meanwhile: the row at the foot keeps following it.
  const workHref = `/flashcards?${new URLSearchParams({ tab: "activities", schedule: scheduleId ?? "", activity: activityId ?? "" })}`;
  const workTone = skillAppearance[(currentActivity?.skill ?? "reading") as SkillId]?.colour;
  const leaving = useRef<(() => void) | null>(null);
  useEffect(() => {
    leaving.current = followed ? () => tuck({ id: `work-${followed}`, title: preparationTitles[jobPreparation.stage], state: "working", startedAt: jobPreparation.startedAt, share: shareOf(jobPreparation.stage), tone: workTone, skill: currentActivity?.skill as SkillId | undefined, preparation: jobPreparation, job: { requestId: followed, href: workHref }, open: undefined }) : null;
    if (reopened) leaving.current?.();
  }, [followed, reopened, jobPreparation, workTone, workHref, currentActivity?.skill]);
  useEffect(() => () => leaving.current?.(), []);
  const settled = attempt && !busy && !["generating", "pending"].includes(attempt.status) ? attempt.requestId : "";
  useEffect(() => {
    if (settled) untuckWork(settled);
  }, [settled]);
  async function generateAttempt(fresh = false) {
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
      const result = await post<{ attempt: Attempt }>(endpoint, {
        action: "generate",
        scheduleId,
        activityId,
        requestId: requestId.current,
        provider,
      });
      if (recall && help) {
        await post(endpoint, { action: "help", attemptId: result.attempt.id });
        result.attempt.helpUsed = true;
      }
      install(result.attempt);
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
    // Only an activity with nothing open starts itself: a practice already on screen is never
    // replaced (and remounted, closing any word menu) when the AI provider finishes loading.
    const shouldStart =
      !attempt &&
      !detail.history.length &&
      detail.task.activity.learningStage !== "discovery";
    if (shouldStart) {
      autoStarted.current = true;
      void generateAttempt();
    }
    // Generation starts once per activity; user actions handle retries and new practices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, loading, detail]);
  /** The quiz's way to correct. A failure comes back to it, and it keeps every answer. */
  async function correctAttempt(): Promise<Attempt> {
    if (inFlight.current || !attempt) throw new Error("Une autre action est en cours.");
    inFlight.current = true;
    setLoadingTitle("Correction de vos réponses");
    setBusy(true);
    setError("");
    try {
      // The connection as it is now: a Correct pressed as the page opens mustn't go out on a stale one.
      const connection = await readyAIProvider();
      const result = await post<{ attempt: Attempt }>(endpoint, {
        action: "evaluate",
        attemptId: attempt.id,
        provider: connection.provider,
      });
      if (!result.attempt.feedback) {
        // Being corrected elsewhere: the wait for it brings the attempt back, and the quiz starts again from it.
        install(result.attempt);
        throw new Error("Correction en cours.");
      }
      // The quiz is already on its way to these results, so it carries on rather than starting again.
      attemptRef.current = result.attempt;
      setAttempt(result.attempt);
      setSaveStatus("");
      void refreshHistory().catch((cause) => setError((cause as Error).message));
      return result.attempt;
    } catch (cause) {
      setError((cause as Error).message);
      throw cause;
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
  /** Opens the word series or the lesson at once, over the exercise, which keeps its place and its
   * answers. The choice is only remembered for next time, so nothing waits for it. */
  function openResource(resourceId: string) {
    const resource = detail?.resources?.candidates.find((item) => item.id === resourceId);
    // A series made here a moment ago isn't in the list yet; its window reads it by its id.
    if (!resource && currentActivity?.skill !== "vocabulary") return;
    setSupport({ id: resourceId, title: resource?.title ?? "Votre nouvelle série", href: resource?.href ?? "", open: true });
    void post(endpoint, { action: "resource", scheduleId, activityId, resourceId }).catch((cause) => setError((cause as Error).message));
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
      announceStreakCheck();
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
        "L’exercice, son brouillon et ses corrections seront supprimés de l’historique. Vos erreurs déjà notées restent dans « Mes erreurs ». La validation du programme reste inchangée.",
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
      <>
        {!activityId && <PageHero top={head} title="Vos activités" />}
        <p role="status">
          <LoadingIcon size={18} className="spin" /> Chargement des activités…
        </p>
      </>
    );
  if (!activityId || !scheduleId)
    return (
      <>
        <ErrorMessage message={error} />
        <ActivityCollection
          saved={saved}
          head={head}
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
            announceStreakCheck();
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
  const making = loadingTitle === "Préparation de votre activité";
  // A practice set that quotes the day's dialogue shows it as its own document card.
  const embedded =
    exercise?.format === "interactive"
      ? instructionsWithDocument(exercise.instructions)
      : null;
  const dayDocument = embedded && embedded.turns.length >= 2 ? embedded : null;
  const quizNode = (
    quizFormat && attempt && exercise && "questions" in exercise && (attempt.status === "evaluating" ? (
        <div className={s.card} role="status">
          <ActivityProcessingProgress skill={currentActivity?.skill as SkillId | undefined} correction />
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
          proofFor={
            exercise.format === "listening" ? (evidence) => <ListeningProof evidence={evidence} />
              : exercise.format === "reading" ? (evidence) => <ReadingProof evidence={evidence} passages={exercise.passages} />
                : undefined
          }
          textFor={exercise.format === "reading" ? (item) => textOfItem(item, exercise.passages) : undefined}
          onClue={exercise.format === "reading" ? lightClue : undefined}
          open={openQuestion}
          onOpen={setOpenQuestion}
          onReviewed={setReviewed}
        />
      ))
  );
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
      vocabularySeries={a.skill === "vocabulary" && resources ? <ActivityVocabularySeries series={resources.candidates} selectedId={resources.selected?.id} context={vocabularyDraftFor(a).theme} busy={busy} onOpen={(id) => openResource(id)} onCreate={() => setCreateSeries(true)} /> : undefined}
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
        <ActivityGrammarReference key={a.id} lessons={resources.candidates} selectedId={resources.selected?.id} busy={busy} onOpen={(id) => openResource(id)} />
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
      data-validated={a.checked || undefined}
      aria-label="Mission planifiée"
      style={{ "--skill": skillColorFor(a.skill) } as CSSProperties}
    >
      <ErrorMessage message={error} report="Activities: mission" />
      {(a.skill === "listening" || a.skill === "speaking") && <ScriptWriterNotice skill={a.skill} />}
      <div className={s.activityIntro}>
        <ActivityShellHead
          activity={a}
          // A listening shows its own title on its card: here, what was planned.
          title={(exercise?.format !== "listening" && exercise?.title) || studentActivityCopy(a).heading}
          briefId={`activity-brief-${a.id}`}
          briefOpen={expandedBriefId === a.id}
          foldable={!attempt?.writingPrompt && !showQuizResults && !(exercise?.format === "atelier" && attempt?.status !== "completed")}
          onBrief={() => setExpandedBriefId(expandedBriefId === a.id ? null : a.id)}
          onBack={() => router.push(fromSaved ? "/flashcards?tab=saved" : "/flashcards?tab=activities")}
          save={
            attempt
              ? {
                  saved: savedList.ids.has(attempt.id),
                  pending: savePending,
                  onToggle: () => {
                    setSavePending(true);
                    void savedList
                      .toggle(attempt.id, !savedList.ids.has(attempt.id))
                      .catch((cause) => setError((cause as Error).message))
                      .finally(() => setSavePending(false));
                  },
                }
              : undefined
          }
          timer={
            attempt ? (
              <ActivityTimer
                key={attempt.id}
                attemptId={attempt.id}
                completed={attempt.status === "completed" || attempt.status === "failed"}
              />
            ) : null
          }
          history={
            <ActivityHistory
              history={detail?.history || []}
              current={attempt?.id}
              skill={a.skill in skillAppearance ? (a.skill as SkillId) : undefined}
              onLook={() => void Promise.resolve(persist()).then(refreshHistory).catch(() => {})}
              canCreate={!!detail?.task}
              busy={busy}
              ready={ready}
              onOpen={(id) => void openAttempt(id)}
              onRepeat={(id) => void repeatExercise(id)}
              onDelete={(id) => void deleteAttempt(id)}
              onNew={() => void generateAttempt(true)}
              onStartOver={() => void restartActivity()}
            />
          }
          canPractise={!!detail?.task}
          practiceLabel={attempt?.exercise ? "Nouvelle pratique" : attempt ? "Reprendre la préparation" : "Pratiquer"}
          onPractise={() => void generateAttempt(!!attempt?.exercise || !!attempt?.unreadable)}
          onRepeat={detail?.task && attempt?.exercise ? () => void repeatExercise(attempt.id) : undefined}
          checked={!!detail?.task?.activity.checked}
          answered={attempt?.status === "completed"}
          onValidate={detail?.task ? () => void validate() : undefined}
          busy={busy}
          ready={ready}
          saveStatus={saveStatus}
          brief={brief}
        />
      </div>
      {attempt?.status === "failed" && !attempt.exercise && !busy && (
        <Surface material="panel" padding="none" className={s.notice} role="alert" data-preparation-failed>
          <WarningIcon size={iconSize.lg} aria-hidden="true" className={s.noticeIcon} />
          <div className={s.noticeText}>
            <h3 className={t.panelTitle}>La préparation n’a pas abouti</h3>
            <p className={t.meta}>
              {isQualityRejection(attempt.error || "")
                ? "Le contrôle qualité a écarté les versions proposées. Rien n’est perdu : relancez la préparation pour obtenir une nouvelle version."
                : "Rien n’est perdu : relancez la préparation pour obtenir votre activité."}
            </p>
          </div>
          <ReportFailureButton size="row" where="Activities: preparation" error={attempt.error} />
          <ControlButton
            variant="primary"
            size="row"
            icon={<RestartIcon size={iconSize.md} />}
            disabled={busy || !ready}
            onClick={() => void generateAttempt(true)}
          >
            Réessayer
          </ControlButton>
        </Surface>
      )}
      {attempt && ["generating", "pending"].includes(attempt.status) && !busy && (
        <Surface material="panel" padding="none" className={s.notice} role="status" data-preparing>
          <ActivityPreparationProgress preparation={jobPreparation} skill={currentActivity?.skill as SkillId | undefined} />
        </Surface>
      )}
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
      {/* Leaves at once, without the exit fade: the page behind must take focus back (a quiz's results). */}
      {(busy || !!(loadingTitle && error)) && (
      <Dialog
        open
        title={loadingTitle || "Enregistrement en cours"}
        label={loadingTitle || "Enregistrement en cours"}
        size="large"
        tone={busy ? skillAppearance[(currentActivity?.skill ?? "reading") as SkillId].colour : PROBLEM_TONES[problemOf(error).mood]}
        dismissible={!busy}
        closeButton={!busy}
        minimize={{
          title: busy ? (making ? preparationTitles[jobPreparation.stage] : loadingTitle || "Enregistrement en cours") : problemOf(error).title,
          state: busy ? "working" : "failed",
          share: making ? shareOf(jobPreparation.stage) : undefined,
          startedAt: making ? jobPreparation.startedAt : undefined,
          skill: currentActivity?.skill as SkillId | undefined,
          // Its page left, the preparation goes on: the row at the foot follows it, and leads back.
          job: busy && making && preparationRequest ? { requestId: preparationRequest, href: workHref } : undefined,
        }}
        onClose={() => {
          if (!busy) (setLoadingTitle(""), setError(""));
        }}
      >
        {busy ? (
          making ? (
            <ActivityPreparationProgress preparation={jobPreparation} skill={currentActivity?.skill as SkillId | undefined} />
          ) : (
            <ActivityProcessingProgress key={loadingTitle} skill={currentActivity?.skill as SkillId | undefined} correction={loadingTitle === "Correction de vos réponses"} />
          )
        ) : (
          <Trouble
            message={error}
            during={making ? "making" : loadingTitle === "Correction de vos réponses" ? "correcting" : "saving"}
            where={isQualityRejection(error) ? "Activities: quality check" : "Activities: preparation or marking"}
            onRetry={making ? () => void generateAttempt() : undefined}
            onClose={() => (setLoadingTitle(""), setError(""))}
          />
        )}
      </Dialog>
      )}
      {createSeries && a.skill === "vocabulary" && (
        <ActivitySeriesMaker theme={vocabularyDraftFor(a).theme} instructions={a.guidance || a.objective || a.title} required={[...new Map((a.focusItems || []).map((word) => [normalizeWord(word), word])).values()]} onClose={() => setCreateSeries(false)} onCreated={async (id) => { await refreshHistory(); setCreateSeries(false); openResource(id); }} />
      )}
      {support && <ActivitySupport key={support.id} skill={a.skill} support={support} onClose={() => setSupport({ ...support, open: false })} />}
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
      {exercise?.format === "atelier" && attempt && (
        <AtelierPlayer
          key={attempt.id}
          attempt={attempt}
          onFinished={(next) => {
            install(next);
            void refreshHistory().catch((cause) => setError((cause as Error).message));
          }}
          onNew={detail?.task && ready && !busy ? () => void generateAttempt(true) : undefined}
          reference={
            resources && (a.skill === "grammar" || a.skill === "vocabulary")
              ? {
                  kind: a.skill === "grammar" ? "lesson" : "series",
                  title: (resources.selected || resources.candidates[0])?.title,
                  onOpen: () => {
                    const pick = resources.selected || resources.candidates[0];
                    if (pick) openResource(pick.id);
                    else router.push(resources.createHref);
                  },
                }
              : undefined
          }
        />
      )}
      {exercise?.format === "speaking" && attempt && <SpeakingActivityPlayer key={attempt.id} attempt={attempt} exercise={exercise} onUpdate={install} />}
      {exercise?.format === "listening" && attempt && !attempt.doneTexts && (
        <ListeningDesk results={showQuizResults} questions={quizNode} player={
        <ActivityListeningPlayer key={attempt.id} storyKey={`${attempt.scheduleId}:${attempt.activityId}`} objectives={a.listeningObjectives} presentation={a.listeningPresentation} attemptId={attempt.id} exercise={exercise} level={a.cefrLevel} completed={!!feedback} onReveal={async () => {
          await post(endpoint, { action: "help", attemptId: attempt.id });
          setHelp(true);
        }} />
        } />
      )}
      {exercise?.format === "listening" && attempt && !feedback && exercise.questions.some(q => q.responseType !== "choice" && !q.task) && (
        <div className={s.card}>
          <p>Préférez des réponses par clic : QCM, remise en ordre et classement. Remplacez les anciennes questions à rédiger par des QCM sur le même dialogue.</p>
          <ControlButton size="comfortable" icon={<AiIcon size={16} aria-hidden="true" />} disabled={busy || !ready} onClick={async () => {
            setBusy(true); setError("");
            try {
              await persist();
              await post("/api/scheduled-activities/audio/versions", { action: "choice-questions", attemptId: attempt.id, aiProvider: provider });
              const result = await get<{ attempt: Attempt }>(`${endpoint}?attempt=${encodeURIComponent(attempt.id)}`);
              install(result.attempt);
            } catch (cause) { setError(cause instanceof Error ? cause.message : "Conversion impossible."); }
            finally { setBusy(false); }
          }}>Passer les questions à rédiger en QCM</ControlButton>
        </div>
      )}
      {(exercise?.format === "reading" || exercise?.format === "listening") && attempt?.doneTexts && (
        <ActivitySetPlayer
          key={attempt.id}
          back={back}
          attempt={attempt}
          provider={provider}
          flush={quizFlush}
          onAttempt={(next) => {
            attemptRef.current = next;
            setAttempt(next);
          }}
          onFinished={(next) => {
            attemptRef.current = next;
            setAttempt(next);
            void refreshHistory().catch((cause) => setError((cause as Error).message));
          }}
          onNotice={setSaveStatus}
          onNew={detail?.task && ready && !busy ? () => void generateAttempt(true) : undefined}
        />
      )}
      {exercise?.format === "reading" && !attempt?.doneTexts && (
        // The quiz keeps its place when the results open: moving it remounts it, and closes them.
        <ReadingDesk key={attempt?.id} passages={exercise.passages} review={showQuizResults ? reviewed : []} open={openQuestion} onOpen={setOpenQuestion}>
          {quizNode}
        </ReadingDesk>
      )}
      {dayDocument && !showQuizResults && (
        <div className={s.card}>
          <div className={s.passageHeader}>
            <span className={t.label}>Document du jour · lisez avant de répondre</span>
            <div className={s.passageActions}>
              <PracticeAudioButton
                text={dayDocument.turns.map((t) => t.text).join("\n")}
                label="Écouter le document"
                accessibleLabel="Écouter le document du jour"
                buttonClassName={aidStyles.aidTool}
              />
              <ControlButton
                variant="quiet"
                size="row"
                icon={documentHidden ? <RevealIcon size={iconSize.md} /> : <MinimizeIcon size={iconSize.md} />}
                aria-expanded={!documentHidden}
                onClick={() => setDocumentHidden((hidden) => !hidden)}
              >
                {documentHidden ? "Afficher le document" : "Masquer le document"}
              </ControlButton>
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
      {exercise?.format !== "listening" && exercise?.format !== "reading" && quizNode}
    </section>
  );
}
