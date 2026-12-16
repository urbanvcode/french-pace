// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { QuizAttempt } from "@prisma/client-frenchprep-v4";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  QuizResults,
  QuizShell,
  choiceKeyAnswer,
  type ChoiceAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizQuestionContext,
  type QuizViewChange,
} from "@/components/quiz-system";
import { ErrorMessage, post } from "@/components/ui";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AiIcon, DurationIcon, LoadingIcon, PauseIcon, PlayIcon, QuestionsIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Progress";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { contextTitle, openTutor } from "@/lib/tutor/open";
import { useAIProvider } from "@/lib/use-ai-provider";
import LessonQuizHistory from "./LessonQuizHistory";
import { createLessonQuizAdapter, localStorageFor, type LessonQuizResult } from "./lesson-quiz-adapter";
import {
  formatClock,
  formatElapsedTime,
  lettersFor,
  readLessonDraft,
  writeLessonDraft,
  type LessonQuizDraft,
  type LessonQuizQuestion,
  type PublicQuestion,
} from "./lesson-quiz";
import s from "./QuizPlayer.module.css";

export type { PublicQuestion } from "./lesson-quiz";

interface QuizPlayerProps {
  lessonId: string;
  questions: PublicQuestion[];
  initialAttempts?: QuizAttempt[];
}

type Series = { sessionId: string | null; questions: PublicQuestion[] };
type Phase = QuizViewChange["phase"];

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const raw = await response.text();
  let body: { error?: string } = {};
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    // Not JSON: the status says enough.
  }
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body as T;
}

/** The time beside the quiz. It counts on its own, so a tick redraws only this. */
function LessonQuizClock({ seconds, running, onTick }: { seconds: { current: number }; running: boolean; onTick: () => void }) {
  const [shown, setShown] = useState(seconds.current);
  useEffect(() => {
    setShown(seconds.current);
    if (!running) return;
    const timer = window.setInterval(() => {
      seconds.current += 1;
      setShown(seconds.current);
      onTick();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, seconds, onTick]);
  return (
    <span className={s.clock} role="timer" aria-label={formatElapsedTime(shown)} data-quiz-clock>
      <DurationIcon size={iconSize.sm} aria-hidden="true" />
      {formatClock(shown)}
    </span>
  );
}

/**
 * The questions of a lesson's quiz on the shared quiz shell, and their results. Each answer is
 * checked as it is given, as before, and the attempt is written once, at the end. The page's own
 * questions can be swapped for a new series made by the AI; the one replaced stays in the history.
 */
export default function QuizPlayer({ lessonId, questions, initialAttempts = [] }: QuizPlayerProps) {
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const storage = useMemo(() => localStorageFor(lessonId), [lessonId]);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<LessonQuizDraft | null>(null);
  const [series, setSeries] = useState<Series>({ sessionId: null, questions });
  const [run, setRun] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [phase, setPhase] = useState<Phase>("loading");
  const [history, setHistory] = useState<QuizAttempt[]>(initialAttempts);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const seconds = useRef(0);
  const stoppedNow = useRef(false);

  // What this browser kept is read once the page is here: the server can't see it.
  useEffect(() => {
    const saved = readLessonDraft(storage.read());
    if (saved) {
      setDraft(saved);
      if (saved.sessionId && saved.questions) setSeries({ sessionId: saved.sessionId, questions: saved.questions });
      seconds.current = saved.elapsedSeconds;
      stoppedNow.current = saved.stopped;
      setStopped(saved.stopped);
    }
    setReady(true);
  }, [storage]);

  const handle = useMemo(
    () =>
      ready
        ? createLessonQuizAdapter({
            lessonId,
            sessionId: series.sessionId,
            questions: series.questions,
            draft,
            post,
            get: getJson,
            storage,
            clock: { seconds: () => seconds.current, stopped: () => stoppedNow.current },
            onAttempt: (attempt) => setHistory((previous) => [attempt, ...previous]),
          })
        : null,
    // One attempt, one adapter: `run` changes when it should start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, run],
  );
  const touch = useCallback(() => handle?.touch(), [handle]);
  const onView = useCallback((view: QuizViewChange) => setPhase(view.phase), []);

  /** A clean attempt at the same questions, or at a new series: nothing of the last one is kept. */
  function startFresh(next: Series) {
    seconds.current = 0;
    stoppedNow.current = false;
    setStopped(false);
    storage.write(
      writeLessonDraft({
        answers: {},
        flags: [],
        index: 0,
        sessionId: next.sessionId,
        questions: next.sessionId ? next.questions : undefined,
        elapsedSeconds: 0,
        stopped: false,
      }),
    );
    setDraft(null);
    setSeries(next);
    setPhase("loading");
    setError("");
    setRun((value) => value + 1);
  }

  function pause(on: boolean) {
    stoppedNow.current = on;
    setStopped(on);
    handle?.touch();
  }

  async function restart() {
    const sure = await confirm({
      title: "Recommencer le test ?",
      message: "Vos réponses et le temps écoulé seront effacés.",
      confirmLabel: "Recommencer",
      cancelLabel: "Continuer le test",
      destructive: true,
    });
    if (sure) startFresh(series);
  }

  const over = phase === "finished" || phase === "reviewing";

  async function generate() {
    if (generating) return;
    const answers = lettersFor(series.questions, handle?.snapshot().answers ?? {});
    const answered = Object.keys(answers).length;
    if (!over && answered > 0) {
      const replace = await confirm({
        title: "Créer une nouvelle série ?",
        message: `Votre test en cours (${answered} réponse${answered > 1 ? "s" : ""} sur ${series.questions.length}) sera enregistré dans l’historique avec ses réponses avant de passer aux nouvelles questions.`,
        confirmLabel: "Créer une nouvelle série",
        cancelLabel: "Continuer le test",
      });
      if (!replace) return;
    }
    if (provider === "manual") {
      setError("Choisissez un fournisseur d’IA dans les réglages pour créer une nouvelle série.");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const made = await post<{ sessionId: string; questions: PublicQuestion[] }>("/api/quiz/generate", {
        lessonId,
        provider,
        questionCount: series.questions.length,
      });
      if (!over) {
        const interrupted = await post<{ attempt: QuizAttempt }>("/api/quiz", {
          lessonId,
          answers,
          sessionId: series.sessionId || undefined,
          interrupted: true,
          elapsedSeconds: seconds.current,
          requestId: handle?.requestKey("replace", answers),
        });
        setHistory((previous) => [interrupted.attempt, ...previous]);
      }
      startFresh({ sessionId: made.sessionId, questions: made.questions });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de générer une nouvelle série.");
    } finally {
      setGenerating(false);
    }
  }

  const generateLabel = "Générer de nouvelles questions";
  const noProvider = "Configurez un fournisseur d’IA dans les réglages pour créer une nouvelle série.";
  const active = phase === "active";

  const tools = active && !stopped && (
    <>
      <LessonQuizClock seconds={seconds} running={active && !stopped} onTick={touch} />
      <ControlButton variant="icon" tooltip="Arrêter le test" onClick={() => pause(true)}>
        <PauseIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton
        variant="icon"
        tooltip={provider === "manual" ? noProvider : generateLabel}
        aria-disabled={generating || provider === "manual" || undefined}
        onClick={() => {
          if (provider !== "manual") void generate();
        }}
      >
        {generating ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}
      </ControlButton>
    </>
  );

  const resultActions = (
    <>
      <ControlButton size="row" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => startFresh(series)}>
        Recommencer le test
      </ControlButton>
      <ControlButton
        size="row"
        icon={generating ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} aria-hidden="true" />}
        tooltip={provider === "manual" ? noProvider : generateLabel}
        aria-label={generateLabel}
        aria-disabled={generating || provider === "manual" || undefined}
        onClick={() => {
          if (provider !== "manual") void generate();
        }}
      >
        {generating ? "Génération en cours…" : "Nouvelles questions"}
      </ControlButton>
    </>
  );

  return (
    <>
      <Surface
        as="section"
        material={phase === "finished" ? undefined : "panel"}
        padding={phase === "finished" ? "none" : "roomy"}
        className={`${s.stack} ${phase === "finished" ? s.bare : ""}`}
        aria-label="Testez votre compréhension"
        data-lesson-quiz
      >
        {phase !== "finished" && (
          <header className={s.head}>
            <div className={s.headRow}>
              <RowMark icon={QuestionsIcon} tone="reading" size="lg" />
              <div className={s.headText}>
                <h2 className={t.panelTitle}>Testez votre compréhension</h2>
                <span className={t.meta}>Compréhension TCF / TEF</span>
              </div>
              {tools && (
                <ControlGroup aria-label="Outils du test" className={s.tools}>
                  {tools}
                </ControlGroup>
              )}
            </div>
            {!stopped && (
              <p className={`${t.meta} ${s.lead}`}>
                Choisissez une réponse, puis vérifiez-la : la correction s’affiche tout de suite. Vous pouvez encore changer
                d’avis avant de terminer.
              </p>
            )}
          </header>
        )}
        {!handle ? (
          <Skeleton lines={5} label="Chargement du quiz" />
        ) : (
          <div hidden={stopped}>
            <QuizShell<LessonQuizQuestion, ChoiceAnswer, ChoiceGrade, LessonQuizResult>
              key={run}
              mode="practice-immediate"
              retryable
              adapter={handle.adapter}
              label="Quiz de la leçon"
              skill="reading"
              finishLabel="Terminer le quiz"
              keyboard={!stopped}
              keyAnswer={choiceKeyAnswer}
              onViewChange={onView}
              renderQuestion={(context) => (
                <ChoiceQuestion {...(context as QuizQuestionContext<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade>)} />
              )}
              renderFeedback={({ question, answer, grade }) => (
                <>
                  <ChoiceFeedback grade={grade} answer={answer} />
                  {grade.verdict !== "correct" && answer !== undefined && (
                    <div className={s.tutorRow}>
                      <ControlButton
                        size="comfortable"
                        icon={<AiIcon size={iconSize.md} aria-hidden="true" />}
                        onClick={() =>
                          openTutor({
                            context: {
                              kind: "quiz-question",
                              title: contextTitle("Question", question.prompt.text),
                              text: question.prompt.text,
                              learnerAnswer: `${"ABCD"[answer]} : ${question.options[answer]}`,
                              rightAnswer:
                                grade.correctIndex === undefined
                                  ? undefined
                                  : `${"ABCD"[grade.correctIndex]} : ${question.options[grade.correctIndex]}`,
                            },
                            draft: "Pouvez-vous m’expliquer la nuance dans le passage ?",
                          })
                        }
                      >
                        Demander au tuteur
                      </ControlButton>
                    </div>
                  )}
                </>
              )}
              renderResults={(context) =>
                context.result.results ? (
                  <QuizResults
                    items={context.result.results.review}
                    controls={context}
                    skill="reading"
                    actions={resultActions}
                    analysisAttempt={context.result.attemptId ? { source: "quiz", id: context.result.attemptId } : undefined}
                  />
                ) : (
                  <Surface material="panel" padding="roomy" className={s.fallback} data-results-fallback>
                    <h2 className={t.panelTitle}>Résultats</h2>
                    <p className={t.meta}>
                      {context.result.score === null ? "Cette tentative est enregistrée." : `${context.result.score} sur ${context.result.total} : cette tentative est enregistrée.`}
                    </p>
                    <div className={s.actions}>{resultActions}</div>
                  </Surface>
                )
              }
            />
          </div>
        )}
        {stopped && (
          <div className={`${s.paused} motion-enter`} data-quiz-paused>
            <span className={s.pausedHead}>
              <RowMark icon={PauseIcon} tone="reading" />
              <span className={t.label}>Test arrêté</span>
            </span>
            <h3 className={t.panelTitle}>Votre progression est enregistrée.</h3>
            <p className={t.meta}>
              Vos réponses et le temps écoulé ({formatElapsedTime(seconds.current)}) sont conservés sur cet appareil. Vous
              pouvez reprendre là où vous vous êtes arrêté ou recommencer.
            </p>
            <div className={s.actions}>
              <ControlButton variant="primary" size="row" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => pause(false)}>
                Reprendre le test
              </ControlButton>
              <ControlButton size="row" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void restart()}>
                Recommencer
              </ControlButton>
            </div>
          </div>
        )}
        {provider === "manual" && over && <p className={t.meta}>{noProvider}</p>}
        <ErrorMessage message={error} report="Quiz" />
      </Surface>
      {confirmDialog}
      <LessonQuizHistory history={history} questions={questions} />
    </>
  );
}
