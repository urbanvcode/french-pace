// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import {
  activityIsAnswered,
  activityKeyAnswer,
  type ActivityQuizQuestion,
} from "@/components/flashcards/activity-quiz";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  FormatFeedbackView,
  FormatQuestionView,
  QuizResults,
  QuizShell,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type QuizAdapter,
  type QuizQuestionContext,
} from "@/components/quiz-system";
import { Sentence } from "@/components/quiz-system/ChoiceQuestion";
import { SoundButton, SoundError, useSound } from "@/components/quiz-system/quiz-sound";
import type { ReviewItem } from "@/components/quiz-system/results";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon, LoadingIcon, PlayIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Progress";
import { practiceIsTypedOnly } from "@/lib/interactive-practice";
import { ErrorMessage, post } from "./ui";
import QuizDiagnosis from "./QuizDiagnosis";
import {
  attemptCountOf,
  currentOf,
  firstTryCount,
  gradeFromFeedback,
  practiceReviewItems,
  readLocalPractice,
  responseFor,
  snapshotFromRestored,
  toPracticeQuestions,
  withNewerLocalDraft,
  type Feedback,
  type LocalPractice,
  type PracticeCursor,
  type PracticeGrade,
  type PracticeQuizAnswer,
  type PracticeResponse,
  type PracticeRestored,
  type PracticeSession,
  type PublicQuestion,
} from "./practice-quiz";
import s from "./PracticeRunner.module.css";

export type { Feedback, PublicQuestion } from "./practice-quiz";

export type PracticeRunnerAdapter = {
  serverOwned?: boolean;
  labSession?: boolean;
  saveProgress?: (sessionId: string, cursor: PracticeCursor) => Promise<unknown>;
  diagnosisContext?: { studioLessonId: string; format: string };
  storageKey: string;
  start: () => Promise<PracticeSession>;
  answer: (input: { sessionId: string; questionId: string; answer?: number; responseText?: string; attempt?: number }) => Promise<Feedback>;
};

/** For the old answer screens still using typed fields. Nothing is typed in this quiz. */
export type PracticeWritingAssistance = {
  key: string;
  focusOnly?: boolean;
  context?: import("@/lib/writing/activity-context").WritingActivityContext;
};

type Kind = "vocabulary" | "grammar";
type Result = { items: ReviewItem[]; firstTry: number; complete: boolean };
type Adapter = QuizAdapter<ActivityQuizQuestion, PracticeQuizAnswer, PracticeGrade, Result>;
/** One session to open: what it holds, and whether the server may know more than this browser does. */
type Opened = { session: PracticeSession; local: LocalPractice | null; refresh: boolean };

const emptyRestored: PracticeRestored = {
  recorded: {},
  attempts: {},
  index: 0,
  responseText: "",
  choice: null,
  feedback: null,
  finished: false,
};

function storageRead(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageWrite(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Practice still works without storage. */
  }
}

function createAdapter({
  opened,
  parallelOptions,
  storageKey,
  live,
}: {
  opened: Opened;
  parallelOptions: boolean;
  storageKey: string;
  live: RefObject<{ adapter?: PracticeRunnerAdapter; onFinished: () => void }>;
}) {
  const session = { ...opened.session };
  const id = session.id;
  let questions = toPracticeQuestions(session.questions, { parallelOptions });
  let restored = session.restored ?? emptyRestored;
  let recorded = restored.recorded;
  let attempts = restored.attempts;
  let finished = restored.finished;

  const resultNow = (): Result => ({
    items: practiceReviewItems(session.questions, recorded),
    firstTry: firstTryCount(recorded),
    // What the route calls completed: every click question answered. Old typed ones wait for nothing.
    complete: Object.keys(recorded).length > 0 && session.questions.every((question) => recorded[question.id] || practiceIsTypedOnly(question)),
  });

  type Snapshot = Parameters<Adapter["save"]>[0];
  const remember = (snapshot: Snapshot) => {
    const current = currentOf(questions, snapshot);
    storageWrite(storageKey, {
      savedAt: Date.now(),
      session: { id, questions: session.questions },
      ...current,
      recorded,
      attempts,
      finished,
      drafts: Object.fromEntries(Object.entries(snapshot.answers).filter(([questionId]) => !recorded[questionId])),
      flags: snapshot.flags,
    });
    return current;
  };
  const cursor = (snapshot: Snapshot, current: ReturnType<typeof currentOf>): PracticeCursor => ({
    index: snapshot.index,
    responseText: current.responseText,
    choice: current.choice,
    finished,
    draft: !current.feedback,
    attemptCount: attemptCountOf(recorded),
  });

  const adapter: Adapter = {
    async load() {
      // A session this browser kept: the server's answers win, and the record still opens without it.
      if (opened.refresh && !live.current.adapter) {
        const fresh = await fetch(`/api/practice?quizSessionId=${encodeURIComponent(id)}`)
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null);
        if (fresh?.id === id) {
          if (Array.isArray(fresh.questions)) {
            session.questions = fresh.questions;
            questions = toPracticeQuestions(session.questions, { parallelOptions });
          }
          if (fresh.recorded) {
            const onScreen = session.questions[restored.index]?.id;
            recorded = fresh.recorded;
            restored = {
              ...restored,
              recorded,
              feedback: restored.feedback ? (fresh.recorded[onScreen]?.feedback ?? restored.feedback) : null,
            };
          }
        }
      }
      return {
        questions,
        saved: snapshotFromRestored(questions, restored, { drafts: opened.local?.drafts, flags: opened.local?.flags }),
        finished: finished ? { result: resultNow() } : null,
      };
    },
    async save(snapshot) {
      const current = remember(snapshot);
      await live.current.adapter?.saveProgress?.(id, cursor(snapshot, current));
    },
    async grade({ questionId, answer, attempt }) {
      const question = questions.find((item) => item.id === questionId)!;
      // `attempt` names this try, so the same answer sent twice is one try on the server.
      const input = { sessionId: id, questionId, ...responseFor(question, answer), attempt };
      const owner = live.current.adapter;
      const feedback = owner
        ? await owner.answer(input)
        : await post<Feedback>("/api/practice", { action: "answer", ...input });
      const previous = attempts[questionId] ?? (recorded[questionId] ? [recorded[questionId]] : []);
      feedback.attemptNumber = feedback.attemptNumber || previous.length + 1;
      feedback.firstAttemptCorrect =
        feedback.firstAttemptCorrect ?? previous[0]?.feedback.firstAttemptCorrect ?? previous[0]?.feedback.correct ?? feedback.correct;
      const response: PracticeResponse = { choice: input.answer ?? -1, responseText: input.responseText ?? "", feedback };
      attempts = { ...attempts, [questionId]: [...previous, response] };
      recorded = { ...recorded, [questionId]: response };
      return gradeFromFeedback(question, feedback);
    },
    async finish(snapshot) {
      finished = true;
      const current = remember(snapshot);
      // This browser has it: a failed sync can't take the results away from the learner.
      await live.current.adapter?.saveProgress?.(id, cursor(snapshot, current))?.catch(() => {});
      live.current.onFinished();
      return { result: resultNow() };
    },
  };
  return adapter;
}

/**
 * A practice session on the shared quiz shell, with the shared results. It starts sessions, keeps
 * them in this browser and reopens them; the routes, or an adapter, do all the grading.
 */
export default function PracticeRunner({
  kind,
  reference,
  exerciseSetId,
  label = "Commencer le quiz",
  autoStart = false,
  adapter,
}: {
  kind: Kind;
  reference?: string;
  exerciseSetId?: string;
  label?: string;
  autoStart?: boolean;
  adapter?: PracticeRunnerAdapter;
}) {
  const router = useRouter();
  const storageKey = adapter?.storageKey || `frenchprep.quiz.v1:${kind}:${reference || ""}:${exerciseSetId || ""}`;
  const [opened, setOpened] = useState<Opened | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const startedAutomatically = useRef(false);

  async function start() {
    setBusy(true);
    setError("");
    try {
      const data: PracticeSession = adapter
        ? await adapter.start()
        : await post("/api/practice", { action: "start", kind, reference, exerciseSetId });
      const local = readLocalPractice(storageRead(storageKey));
      setOpened({
        session: adapter?.serverOwned ? withNewerLocalDraft(data, local) : data,
        local: local?.session.id === data.id ? local : null,
        refresh: false,
      });
      setAttempt((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de démarrer le quiz.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setOpened(null);
    const local = adapter?.serverOwned ? null : readLocalPractice(storageRead(storageKey));
    if (local) {
      const { session, ...restored } = local;
      setOpened({ session: { ...session, restored }, local, refresh: true });
    }
    setLoadedKey(storageKey);
    // A new key is a new quiz; the adapter's identity changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (autoStart && loadedKey === storageKey && !opened && !startedAutomatically.current) {
      startedAutomatically.current = true;
      void start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, loadedKey, storageKey, opened]);

  const waiting = !opened && (loadedKey !== storageKey || (autoStart && !error));
  return (
    <div className={`practice-runner ${s.runner}`} data-kind={kind}>
      <ErrorMessage message={error} report="Practice" />
      {opened ? (
        <PracticeQuiz
          key={`${opened.session.id}:${attempt}`}
          kind={kind}
          opened={opened}
          storageKey={storageKey}
          adapter={adapter}
          replaying={busy}
          onReplay={() => void start()}
          onFinished={() => {
            if (!adapter) router.refresh();
          }}
        />
      ) : waiting ? (
        <Skeleton lines={5} label="Chargement du quiz" />
      ) : (
        <div>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <PlayIcon size={iconSize.md} />}
            aria-busy={busy || undefined}
            disabled={busy}
            onClick={() => void start()}
          >
            {busy ? "Préparation…" : label}
          </ControlButton>
        </div>
      )}
    </div>
  );
}

function PracticeQuiz({
  kind,
  opened,
  storageKey,
  adapter,
  replaying,
  onReplay,
  onFinished,
}: {
  kind: Kind;
  opened: Opened;
  storageKey: string;
  adapter?: PracticeRunnerAdapter;
  replaying: boolean;
  onReplay: () => void;
  onFinished: () => void;
}) {
  const live = useRef({ adapter, onFinished });
  useEffect(() => {
    live.current = { adapter, onFinished };
  });
  const id = opened.session.id;
  const quizAdapter = useMemo(() => {
    return createAdapter({ opened, parallelOptions: kind === "grammar", storageKey, live });
    // One session, one adapter: the `key` above changes when it should start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <QuizShell<ActivityQuizQuestion, PracticeQuizAnswer, PracticeGrade, Result>
      mode="practice-immediate"
      adapter={quizAdapter}
      retryable
      // As it has always been here: a pick is graded at once. The other formats wait for « Vérifier ».
      checkOnAnswer={(question) => question.kind === "choice"}
      readOnly={(question) => question.kind === "legacyTyped"}
      label="Votre quiz"
      skill={kind}
      isAnswered={activityIsAnswered}
      keyAnswer={activityKeyAnswer}
      numbersApply={(question) => question.kind === "choice"}
      renderQuestion={(context) =>
        context.question.kind === "choice" ? (
          <ChoiceQuestion {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, number, ChoiceGrade>)} />
        ) : (
          <FormatQuestionView {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)} />
        )
      }
      renderFeedback={({ question, answer, grade }) => (
        <div className={s.feedback}>
          {question.kind === "choice" ? (
            <ChoiceFeedback grade={grade as ChoiceGrade} answer={answer as number | undefined} />
          ) : (
            <FormatFeedbackView question={question} answer={answer as FormatAnswer | undefined} grade={grade as FormatGrade} />
          )}
          <Correction
            feedback={grade.feedback}
            answer={question.kind === "choice" || answer === undefined ? undefined : responseFor(question, answer as PracticeQuizAnswer).responseText}
            shown={question.kind === "choice" ? question.options[grade.feedback.correctIndex] : grade.feedback.expectedAnswer}
          />
          {kind === "grammar" && (
            <QuizDiagnosis
              sessionId={id}
              questionId={question.id}
              attemptId={grade.feedback.attemptId}
              questionRevision={grade.feedback.questionRevision}
              choice={question.kind === "choice" ? ((answer as number | undefined) ?? null) : null}
              responseText={question.kind === "choice" || answer === undefined ? "" : responseFor(question, answer as PracticeQuizAnswer).responseText || ""}
              studio={adapter?.diagnosisContext}
              labSession={adapter?.labSession}
            />
          )}
        </div>
      )}
      renderResults={(context) => (
        <QuizResults
          items={context.result.items}
          controls={context}
          // Only the old route's sessions have a page of answers, and only once fully answered.
          analysisAttempt={!adapter && context.result.complete ? { source: "practice", id } : undefined}
          actions={
            <>
              <ControlButton
                size="row"
                icon={replaying ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <RestartIcon size={iconSize.md} />}
                aria-busy={replaying || undefined}
                disabled={replaying}
                onClick={onReplay}
                data-practice-replay
              >
                Rejouer ce quiz
              </ControlButton>
              <Badge tone="neutral" icon={<CorrectIcon size={iconSize.sm} aria-hidden="true" />} data-practice-first-try>
                <strong>{context.result.firstTry}</strong> au premier essai
              </Badge>
            </>
          }
        />
      )}
    />
  );
}

/** What a correction adds to the shared feedback: the mistake in the answer, the right sentence, a note. */
function Correction({ feedback, answer, shown }: { feedback: Feedback; answer: string | undefined; shown: string | undefined }) {
  const sound = useSound();
  const whole = feedback.correctedSentence?.trim();
  // The right answer is already on screen when it is that same sentence.
  const sentence = whole && whole !== shown?.trim() ? whole : undefined;
  const mistake = feedback.mistakeText && answer?.includes(feedback.mistakeText) ? feedback.mistakeText : null;
  if (!sentence && !mistake && !feedback.correctionNote) return null;
  return (
    <div className={s.correction} data-practice-correction>
      {mistake && (
        <div className={s.correctionLine}>
          <span className={s.correctionLabel}>Votre réponse · Partie à corriger</span>
          <p lang="fr" className={s.correctionText}>
            <Sentence text={answer!} errorSpan={mistake} context={answer!} />
          </p>
        </div>
      )}
      {sentence && (
        <div className={s.correctionLine} data-practice-corrected>
          <span className={s.correctionLabel}>Phrase correcte</span>
          <div className={s.correctionRow}>
            <p lang="fr" className={s.correctionText}>
              <Sentence text={sentence} context={sentence} />
            </p>
            <SoundButton sound={sound} id="corrected" text={sentence} name="la phrase correcte" />
          </div>
          <SoundError sound={sound} className={s.correctionLabel} />
        </div>
      )}
      {feedback.correctionNote && (
        <p lang="fr" className={s.correctionNote}>
          {feedback.correctionNote}
        </p>
      )}
    </div>
  );
}
