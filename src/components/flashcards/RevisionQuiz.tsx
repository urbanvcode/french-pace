// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  FormatFeedbackView,
  FormatQuestionView,
  QuizResults,
  QuizShell,
  summarize,
  type ChoiceAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type QuizAdapter,
  type QuizQuestionContext,
  type QuizResultsContext,
  type QuizSnapshot,
} from "@/components/quiz-system";
import { post } from "@/components/ui";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { BackIcon, DurationIcon, RestartIcon, RevealIcon, TurnOverIcon, iconSize } from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import FlashcardQuestion from "./FlashcardQuestion";
import {
  answerBody,
  answerOfRow,
  firstOpenIndex,
  formatDuration,
  gradesAtOnce,
  isRevealed,
  missedCount,
  readRevisionView,
  recallLabels,
  revisionIsAnswered,
  revisionKeyAnswer,
  revisionViewKey,
  toRevisionQuizQuestion,
  turnedOver,
  type FlashcardQuizQuestion,
  type RevisionQuizAnswer,
  type RevisionQuizGrade,
  type RevisionQuizQuestion,
  type RevisionSession,
} from "./revision-quiz";
import s from "./RevisionQuiz.module.css";

type Adapter = QuizAdapter<RevisionQuizQuestion, RevisionQuizAnswer, RevisionQuizGrade, RevisionSession>;
type Context = QuizQuestionContext<RevisionQuizQuestion, RevisionQuizAnswer, RevisionQuizGrade>;

const skills: Partial<Record<RevisionSession["kind"], SkillId>> = {
  vocabulary: "vocabulary",
  flashcards: "vocabulary",
  essentials: "vocabulary",
  grammar: "grammar",
};

const read = (store: () => Storage, key: string) => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};
const write = (store: () => Storage, key: string, value: string) => {
  try {
    store().setItem(key, value);
  } catch {
    /* This browser keeps nothing: the answers already checked are on the server anyway. */
  }
};
const local = () => localStorage;
const tab = () => sessionStorage;

async function fetchSession(id: string) {
  const response = await fetch(`/api/practice?sessionId=${encodeURIComponent(id)}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Impossible de charger la révision.");
  return body.session as RevisionSession;
}

function createAdapter(sessionId: string, live: RefObject<{ onFinished: (session: RevisionSession) => void }>): Adapter {
  const viewKey = revisionViewKey(sessionId);
  let questions: RevisionQuizQuestion[] = [];
  return {
    async load() {
      const session = await fetchSession(sessionId);
      questions = session.questions.map(toRevisionQuizQuestion);
      const answers: Record<string, RevisionQuizAnswer> = {};
      const grades: Record<string, RevisionQuizGrade> = {};
      session.questions.forEach((question, index) => {
        if (!question.answer) return;
        const answer = answerOfRow(questions[index], question.answer);
        if (answer !== undefined) answers[question.id] = answer;
        if (question.answer.grade) grades[question.id] = question.answer.grade;
      });
      if (session.status === "completed")
        return {
          questions,
          saved: { answers, grades },
          finished: { result: session, grades: session.results?.grades ?? grades },
        };
      const kept = readRevisionView(read(local, viewKey), session.questions);
      return {
        questions,
        saved: { answers: { ...kept.answers, ...answers }, grades, flags: kept.flags, index: firstOpenIndex(session.questions) },
      };
    },
    // The answer is the save, once it is checked. What isn't checked yet stays in this browser.
    async save(snapshot: QuizSnapshot<RevisionQuizAnswer, RevisionQuizGrade>) {
      const open = Object.fromEntries(Object.entries(snapshot.answers).filter(([id]) => !snapshot.grades[id]));
      write(local, viewKey, JSON.stringify({ flags: snapshot.flags, answers: open }));
    },
    async grade({ questionId, answer, attempt }) {
      const question = questions.find((item) => item.id === questionId);
      if (!question) throw new Error("Cette question n’appartient pas à cette révision.");
      const reply = await post<{ grade: RevisionQuizGrade }>("/api/practice", {
        action: "answerRevision",
        sessionId,
        questionId,
        attempt,
        ...answerBody(question, answer),
      });
      return reply.grade;
    },
    async finish() {
      await post("/api/practice", { action: "finishRevision", sessionId });
      const finished = await fetchSession(sessionId);
      try {
        localStorage.removeItem(viewKey);
      } catch {}
      live.current.onFinished(finished);
      return { result: finished, grades: finished.results?.grades };
    },
  };
}

function Clock({ session }: { session: RevisionSession }) {
  const start = new Date(session.createdAt).getTime();
  const [elapsed, setElapsed] = useState(() => Math.max(0, Math.floor((Date.now() - start) / 1000)));
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  const target = session.meta.targetMode === "time" ? session.meta.targetValue : null;
  return (
    <span className={s.clock} data-revision-clock aria-label={`Temps écoulé : ${formatDuration(elapsed)}${target ? `, ${target} minutes visées` : ""}`} role="timer">
      <DurationIcon size={iconSize.sm} aria-hidden="true" />
      {formatDuration(elapsed)}
      {target ? ` / ${target} min` : ""}
    </span>
  );
}

function CardFeedback({ answer }: { answer: unknown }) {
  return <Badge tone="neutral">Carte évaluée · {recallLabels[answer as number]}</Badge>;
}

function Results({
  context,
  meta,
  backLabel,
  onBack,
  onRetry,
  busy,
  analysis,
}: {
  context: QuizResultsContext<RevisionQuizQuestion, RevisionQuizAnswer, RevisionQuizGrade, RevisionSession>;
  meta: string;
  backLabel: string;
  onBack: () => void;
  onRetry: (missed: number) => void;
  busy: boolean;
  analysis: boolean;
}) {
  const session = context.result;
  const items = session.results?.review ?? [];
  const missed = missedCount(session, context.questions);
  const flashcards = session.kind === "flashcards";
  const summary = summarize(items);
  const keptKey = `frenchprep:revision-results:${session.id}`;
  // The analysis page is another page: coming back rebuilds this one, so it is told where it was.
  useEffect(() => {
    const id = read(tab, `${keptKey}:question`);
    if (!id) return;
    write(tab, `${keptKey}:question`, "");
    const row = document.querySelector<HTMLElement>(`[data-quiz-result-question="${CSS.escape(id)}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, [keptKey]);
  const remember = (event: MouseEvent<HTMLDivElement>) => {
    const action = (event.target as Element).closest<HTMLElement>("[data-results-question-analyse]");
    if (action) write(tab, `${keptKey}:question`, action.dataset.resultsQuestionAnalyse ?? "");
  };
  return (
    <div onClickCapture={remember}>
      <div className={s.resultsHead} data-revision-results-head>
        <ControlButton size="row" icon={<BackIcon size={iconSize.md} aria-hidden="true" />} onClick={onBack}>
          {backLabel}
        </ControlButton>
        <p className={s.resultsMeta}>
          {meta} · Durée : {formatDuration(session.durationSeconds)}
        </p>
      </div>
      <QuizResults
        items={items}
        controls={{
          ...context,
          resultsView: context.resultsView ?? read(tab, keptKey),
          setResultsView: (view) => {
            write(tab, keptKey, view);
            context.setResultsView(view);
          },
        }}
        wording={
          flashcards
            ? {
                caption: summary.right > 1 ? "cartes bien rappelées" : "carte bien rappelée",
                open: "Revoir les cartes",
                headline:
                  summary.toReview === 0
                    ? "Toutes vos cartes sont bien rappelées."
                    : `${summary.toReview} ${summary.toReview > 1 ? "cartes" : "carte"} à revoir.`,
              }
            : undefined
        }
        actions={
          missed > 0 && (
            <ControlButton
              size="row"
              disabled={busy}
              icon={<RestartIcon size={iconSize.md} aria-hidden="true" />}
              onClick={() => onRetry(missed)}
              data-revision-retry
            >
              Reprendre {missed > 1 ? `les ${missed} questions manquées` : "la question manquée"}
            </ControlButton>
          )
        }
        analysisAttempt={analysis && !flashcards ? { source: "practice", id: session.id } : undefined}
      />
    </div>
  );
}

/**
 * A revision session's questions on the shared quiz shell, and its results. The shell asks the
 * server for everything, so leaving and coming back always shows what is stored. Give it a new
 * `key` for each session.
 */
export default function RevisionQuiz({
  session,
  meta,
  backLabel,
  busy,
  analysis = true,
  onExit,
  onBack,
  onFinished,
  onRetry,
}: {
  /** What is known of the session around the quiz; its questions come from the server. */
  session: RevisionSession;
  meta: string;
  backLabel: string;
  busy: boolean;
  analysis?: boolean;
  onExit: () => void;
  onBack: () => void;
  onFinished: (session: RevisionSession) => void;
  onRetry: (missed: number) => void;
}) {
  const live = useRef({ onFinished });
  useEffect(() => {
    live.current = { onFinished };
  });
  // One session, one adapter: the shell's `key` changes when it should start over.
  const adapter = useMemo(() => createAdapter(session.id, live), [session.id]);
  const flashcards = session.kind === "flashcards";
  const running = session.status === "in_progress";

  const renderQuestion = (context: Context) => {
    const { question, answer, setAnswer, locked, revealed, grade } = context;
    if (question.kind === "flashcard")
      return (
        <FlashcardQuestion
          question={question as FlashcardQuizQuestion}
          answer={answer}
          setAnswer={setAnswer}
          locked={locked}
          revealed={revealed}
        />
      );
    const shown = isRevealed(answer) ? undefined : answer;
    return (
      <>
        {question.kind === "choice" ? (
          <ChoiceQuestion
            {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade>)}
            answer={shown as ChoiceAnswer | undefined}
          />
        ) : (
          <FormatQuestionView
            {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)}
            answer={shown as FormatAnswer | undefined}
          />
        )}
        {!locked && !revealed && !grade && question.kind !== "legacyTyped" && (
          <div className={s.reveal}>
            <ControlButton
              size="comfortable"
              icon={<RevealIcon size={iconSize.md} aria-hidden="true" />}
              onClick={() => setAnswer({ revealed: true })}
              data-revision-reveal
            >
              Je ne sais pas
            </ControlButton>
          </div>
        )}
      </>
    );
  };

  return (
    <div className={s.quiz} data-revision-quiz={session.id}>
      <QuizShell<RevisionQuizQuestion, RevisionQuizAnswer, RevisionQuizGrade, RevisionSession>
        mode="practice-immediate"
        adapter={adapter}
        label={flashcards ? "Vos cartes mémoire" : "Votre révision"}
        skill={skills[session.kind]}
        // A rating stands, and trying an old typed question again would lose what was typed.
        retryable={(question) => question.kind !== "flashcard" && question.kind !== "legacyTyped"}
        itemName={flashcards ? "Carte" : undefined}
        finishLabel="Terminer la séance"
        isAnswered={revisionIsAnswered}
        checkOnAnswer={gradesAtOnce}
        keyAnswer={revisionKeyAnswer}
        numbersApply={(question) => question.kind === "choice"}
        checkAction={({ question, answer, setAnswer }) => {
          if (question.kind === "legacyTyped") return { label: "Voir la réponse", icon: <RevealIcon size={iconSize.md} aria-hidden="true" /> };
          if (question.kind !== "flashcard") return null;
          return answer === turnedOver
            ? { label: "Notez votre rappel", ready: false }
            : { label: "Retourner la carte", icon: <TurnOverIcon size={iconSize.md} aria-hidden="true" />, onPress: () => setAnswer(turnedOver) };
        }}
        tools={running ? <Clock session={session} /> : undefined}
        onExit={running ? onExit : undefined}
        exitLabel="Quitter la séance"
        renderQuestion={renderQuestion}
        renderFeedback={({ question, answer, grade }) =>
          question.kind === "flashcard" ? (
            <CardFeedback answer={answer} />
          ) : question.kind === "choice" ? (
            <ChoiceFeedback grade={grade as ChoiceGrade} answer={isRevealed(answer) ? undefined : (answer as number | undefined)} />
          ) : (
            <FormatFeedbackView
              question={question}
              answer={isRevealed(answer) ? undefined : (answer as FormatAnswer | undefined)}
              grade={grade as FormatGrade}
            />
          )
        }
        renderResults={(context) => (
          <Results context={context} meta={meta} backLabel={backLabel} onBack={onBack} onRetry={onRetry} busy={busy} analysis={analysis} />
        )}
      />
    </div>
  );
}
