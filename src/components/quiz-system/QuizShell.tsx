// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { Confirmation } from "@/components/ui/Dialog";
import {
  BackIcon,
  CloseIcon,
  ConfirmIcon,
  ContinueIcon,
  CorrectIcon,
  FinishIcon,
  FlagIcon,
  LoadingIcon,
  PartialIcon,
  QuestionsIcon,
  RefreshIcon,
  RestartIcon,
  WarningIcon,
  WrongIcon,
} from "@/components/ui/icons";
import Popover from "@/components/ui/Popover";
import { Skeleton } from "@/components/ui/Progress";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { quizKeyIntent } from "./quiz-keyboard";
import {
  createQuizSession,
  type QuizGradeBase,
  type QuizMode,
  type QuizPhase,
  type QuizQuestionBase,
  type QuizSession,
  type QuizSessionConfig,
  type QuizVerdict,
} from "./quiz-session";
import { QuizLookContext, QuizNumberContext, type QuizLook } from "./quiz-look";
import s from "./QuizShell.module.css";

export type QuizQuestionContext<Q, A, G> = {
  question: Q;
  /** 1-based, for a renderer that names the question. */
  number: number;
  answer: A | undefined;
  setAnswer: (answer: A) => void;
  /** Answers can't change now: graded, being graded, or the attempt is over. */
  locked: boolean;
  /** Show the correction. Never true in `exam` or `practice-batch` before the end. */
  revealed: boolean;
  /** Null until `revealed`. */
  grade: G | null;
};

export type QuizResultsContext<Q, A, G, R> = {
  result: R;
  questions: Q[];
  answers: Record<string, A>;
  grades: Record<string, G>;
  /** Opens the questions to read, at this question if it is named. */
  startReview: (questionId?: string) => void;
  /** Kept while the learner reads the questions, so the results reopen as they left them. */
  resultsView: string | null;
  setResultsView: (view: string) => void;
};

export type QuizCheckAction = { label: string; icon?: ReactNode; ready?: boolean; onPress?: () => void };

/** Where the learner is, for what a screen draws around the quiz, such as a passage. */
export type QuizViewChange = { phase: QuizPhase; index: number };

export type QuizShellProps<Q, A, G, R> = QuizSessionConfig<Q, A, G, R> & {
  /** Names the quiz for screen readers. */
  label: string;
  /** Shows the competence once, at the top. */
  skill?: SkillId;
  renderQuestion: (context: QuizQuestionContext<Q, A, G>) => ReactNode;
  /** The correction under a question, once revealed. */
  renderFeedback?: (context: QuizQuestionContext<Q, A, G> & { grade: G }) => ReactNode;
  renderResults: (context: QuizResultsContext<Q, A, G, R>) => ReactNode;
  /** What pressing a number means here. Leave it out for formats where numbers mean nothing. */
  keyAnswer?: (question: Q, number: number, answer: A | undefined) => A | undefined;
  /** In a quiz of mixed formats, whether numbers mean anything for this question. */
  numbersApply?: (question: Q) => boolean;
  /** More round utilities for the capsule, such as a hint, and anything like a timer. */
  tools?: ReactNode;
  onExit?: () => void;
  exitLabel?: string;
  /** Turns the keyboard shortcuts off; the buttons still work with Tab and Enter. */
  keyboard?: boolean;
  /** What one item is called in the count, when it isn't a question. */
  itemName?: string;
  /** Words on the button that ends the attempt, when the default doesn't fit. */
  finishLabel?: string;
  /**
   * What the main button does in place of "Vérifier" on this question, such as turning a card over.
   * With no `onPress` it still checks. `ready: false` keeps it neutral until there is something to check.
   */
  checkAction?: (context: QuizQuestionContext<Q, A, G>) => QuizCheckAction | null;
  onViewChange?: (view: QuizViewChange) => void;
  /** False where nothing is kept between answers (a screen that saves each answer when it is checked), so the header doesn't say « Enregistré ». */
  saveStatus?: boolean;
  /**
   * A round « Terminer l’épreuve » in the capsule, for an exam the learner may end before its last
   * question (13.7). It opens the same dialog as the main button.
   */
  finishTool?: boolean;
  /** Something the screen draws above the question, inside the attempt, such as a listening stage. */
  stage?: ReactNode;
  /** False when `renderQuestion` draws the card itself (an exam's sheet): the shell stays flat, never a card in a card. */
  frame?: boolean;
  /**
   * The quiz is part of a card its screen draws (a listening, under its player): no frame, and its
   * progress is a path of numbers to go through, up to ten of them.
   */
  inCard?: boolean;
  /** "deck": each question a card on a deck, answers as plain rows. "stage": the activities' wide card. */
  look?: QuizLook;
};

const verdictBadge: Record<QuizVerdict, { tone: "correct" | "partial" | "incorrect"; icon: ReactNode; word: string }> = {
  correct: { tone: "correct", icon: <CorrectIcon />, word: "juste" },
  partial: { tone: "partial", icon: <PartialIcon />, word: "en partie juste" },
  incorrect: { tone: "incorrect", icon: <WrongIcon />, word: "fausse" },
};

const defaultFinishLabel: Record<Exclude<QuizMode, "review">, string> = {
  "practice-immediate": "Terminer",
  "practice-batch": "Corriger",
  exam: "Terminer l’épreuve",
};

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/**
 * One quiz around any question format: the count and progress, moving between questions, focus,
 * keys, saving and the four modes. It draws no question and no results of its own, and it never
 * grades: `renderQuestion`, `renderResults` and the adapter belong to the caller.
 * Give it a new `key` for a new attempt.
 */
/** The materials that already make a card: a quiz on one of them is not framed again. */
const CARD_MATERIALS = ".material-panel, .material-surface, .material-frost, .material-liquid, .material-dialog, .material-popover";

export default function QuizShell<Q extends QuizQuestionBase, A, G extends QuizGradeBase, R>(
  props: QuizShellProps<Q, A, G, R>,
) {
  const [session] = useState(() => createQuizSession<Q, A, G, R>(props));
  useEffect(() => {
    session.updateConfig(props);
  });
  useEffect(() => {
    void session.load();
  }, [session]);
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getInitialState);
  const { onViewChange } = props;
  useEffect(() => {
    onViewChange?.({ phase: state.phase, index: state.index });
  }, [onViewChange, state.phase, state.index]);

  const root = useRef<HTMLElement>(null);
  // The whole quiz is one glass card, unless it already sits on one (an exam's panel, a dialog, a
  // word card): then it stays flat, so there is never a card in a card.
  const [onCard, setOnCard] = useState(false);
  useLayoutEffect(() => {
    setOnCard(!!root.current?.parentElement?.closest(CARD_MATERIALS));
  }, []);
  const questionBox = useRef<HTMLDivElement>(null);
  const feedbackBox = useRef<HTMLDivElement>(null);
  const resultsBox = useRef<HTMLDivElement>(null);
  const finishButton = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [waitingEnter, setWaitingEnter] = useState(false);
  const [resultsView, setResultsView] = useState<string | null>(null);

  const { mode, keyboard = true } = props;
  const question = state.questions[state.index];
  const total = state.questions.length;
  const view = question ? session.view(question.id) : null;
  const action = session.primaryAction();
  const reviewing = state.phase === "reviewing";
  const unanswered = state.questions.filter((item) => !session.hasAnswer(item)).length;

  /** Ends the attempt, through the dialog in an exam. The session itself ignores a double press. */
  const askToFinish = () => {
    if (state.phase !== "active") return;
    if (mode === "exam") setConfirming(true);
    else void session.finish();
  };

  const contextOf = (current: Q, currentView: NonNullable<typeof view>): QuizQuestionContext<Q, A, G> => ({
    question: current,
    number: state.index + 1,
    answer: state.answers[current.id],
    setAnswer: (answer) => session.answer(current.id, answer),
    locked: currentView.locked,
    revealed: currentView.revealed,
    grade: currentView.grade,
  });
  const checkAction = action === "check" && question && view ? (props.checkAction?.(contextOf(question, view)) ?? null) : null;

  const runPrimary = (fromKey: boolean) => {
    if (action === "check") return checkAction?.onPress ? checkAction.onPress() : void session.check();
    if (action === "next") return session.moveTo(state.index + 1);
    if (action === "exit") {
      if (state.result !== null) session.closeReview();
      else props.onExit?.();
      return;
    }
    if (action === "finish") {
      // Enter is easily pressed by accident, and correcting can't be undone: in batch mode the key
      // goes to the button first, and a second Enter presses it. The exam has its dialog instead.
      if (fromKey && mode === "practice-batch") {
        finishButton.current?.focus();
        setWaitingEnter(true);
        return;
      }
      askToFinish();
    }
  };

  /* ---- Focus ---- */
  const shownIndex = useRef<number | null>(null);
  const wasGrading = useRef<string | null>(null);
  const shownPhase = useRef(state.phase);
  useLayoutEffect(() => {
    // A new question: focus moves to it, so a screen reader reads it and the page scrolls to it.
    // Not on first opening, which leaves the focus where the page put it.
    if (state.phase === "active" || state.phase === "reviewing") {
      if (shownIndex.current !== null && shownIndex.current !== state.index) questionBox.current?.focus();
      shownIndex.current = state.index;
    }
    // The answers just locked, which would drop the focus from a pressed row: hand it to the correction.
    if (question && wasGrading.current === question.id && view?.grade)
      (feedbackBox.current ?? questionBox.current)?.focus();
    wasGrading.current = state.grading;
    if (state.phase === "finished" && shownPhase.current === "finishing") resultsBox.current?.focus();
    if (state.phase === "reviewing" && shownPhase.current === "finished") questionBox.current?.focus();
    // Back from reading a question: to that question in the results, if they show it.
    if (state.phase === "finished" && shownPhase.current === "reviewing") {
      const row = question
        ? resultsBox.current?.querySelector<HTMLElement>(`[data-quiz-result-question="${CSS.escape(question.id)}"]`)
        : null;
      (row ?? resultsBox.current)?.focus();
    }
    shownPhase.current = state.phase;
  });

  /* ---- Keys ---- */
  const live = useRef({ session, props, question, action, runPrimary, keyboard });
  useEffect(() => {
    live.current = { session, props, question, action, runPrimary, keyboard };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const now = live.current;
      if (!now.keyboard) return;
      const current = now.session.getState();
      if (current.phase !== "active" && current.phase !== "reviewing") return;
      const intent = quizKeyIntent(
        event,
        (target) => Boolean(root.current?.contains(target as Node)),
        (layer) => Boolean(root.current && (layer as Node).contains(root.current)),
      );
      if (!intent) return;
      if (intent.kind === "move") {
        event.preventDefault();
        now.session.moveTo(current.index + intent.by);
      } else if (intent.kind === "primary") {
        event.preventDefault();
        now.runPrimary(true);
      } else if (now.question && now.props.keyAnswer) {
        const value = now.props.keyAnswer(now.question, intent.number, current.answers[now.question.id]);
        if (value !== undefined) {
          event.preventDefault();
          now.session.answer(now.question.id, value);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* ---- A save that failed: leaving now would lose the answer ---- */
  const atRisk = state.save === "failed";
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const rootProps = {
    ref: root,
    className: props.look === "stage" ? `${s.shell} ${s.stage}` : props.inCard ? `${s.shell} ${s.inCard}` : props.look === "deck" ? `${s.shell} ${s.framed} ${s.deck}` : onCard || props.frame === false ? s.shell : `${s.shell} ${s.framed} material-panel`,
    "aria-label": props.label,
    "data-quiz-mode": mode,
    "data-quiz-phase": state.phase,
    "data-quiz-save": state.save,
    "data-quiz-look": props.look ?? "framed",
  };

  if (state.phase === "loading")
    return (
      <section {...rootProps} aria-busy="true">
        <Skeleton lines={5} label="Chargement du quiz" />
      </section>
    );
  if (state.phase === "load-failed")
    return (
      <section {...rootProps}>
        <Message
          role="alert"
          action={
            <ControlButton size="comfortable" icon={<RefreshIcon size={16} />} onClick={() => void session.retryLoad()}>
              Réessayer
            </ControlButton>
          }
        >
          Ce quiz n’a pas pu s’ouvrir. Vos réponses déjà enregistrées ne sont pas perdues.
        </Message>
      </section>
    );
  if (state.phase === "empty")
    return (
      <section {...rootProps}>
        <Message role="status">Ce quiz ne contient encore aucune question.</Message>
      </section>
    );
  // The results bring their own panels (score, answers, next attempt): framing them as well would
  // make a card in a card, so a finished quiz is flat like one already on a card.
  if (state.phase === "finished")
    return (
      <section {...rootProps} className={s.shell}>
        <div ref={resultsBox} tabIndex={-1} className={`${s.focusTarget} motion-enter`} data-quiz-results>
          <QuizLookContext.Provider value={props.look ?? "framed"}>
          {props.renderResults({
            result: state.result as R,
            questions: state.questions,
            answers: state.answers,
            grades: state.grades,
            startReview: session.startReview,
            resultsView,
            setResultsView,
          })}
          </QuizLookContext.Provider>
        </div>
      </section>
    );
  if (!question || !view) return null;

  const context = contextOf(question, view);
  const doneCount = session.doneCount();
  const meterValue = reviewing ? state.index + 1 : doneCount;
  const busy = state.phase === "finishing" || state.grading === question.id || state.advancing;
  const oneWay = session.forwardOnly();
  const checkReady = action !== "check" || (checkAction ? checkAction.ready !== false : session.hasAnswer(question));
  const finishWord = mode === "review" ? "" : (props.finishLabel ?? defaultFinishLabel[mode]);
  const canExit = state.result !== null || Boolean(props.onExit);
  const primaryLabel =
    action === "check"
      ? (checkAction?.label ?? "Vérifier")
      : action === "finish"
        ? finishWord
        : action === "exit"
          ? state.result !== null
            ? "Retour aux résultats"
            : (props.exitLabel ?? "Fermer")
          : "Suivant";
  const primaryIcon = busy ? (
    <LoadingIcon size={16} className="motion-turn" />
  ) : checkAction?.icon ? (
    checkAction.icon
  ) : action === "next" ? (
    <ContinueIcon size={16} />
  ) : action === "exit" ? (
    state.result !== null ? <BackIcon size={16} /> : <CloseIcon size={16} />
  ) : (
    <ConfirmIcon size={16} />
  );
  const flagged = state.flags.includes(question.id);
  const keyHint = !keyboard
    ? ""
    : reviewing
      ? "Flèches pour changer de question"
      : oneWay
        ? props.keyAnswer && (props.numbersApply?.(question) ?? true)
          ? "Touches 1 à 4, puis Entrée"
          : "Entrée pour continuer"
      : props.keyAnswer && (props.numbersApply?.(question) ?? true)
        ? "Touches 1 à 4, puis Entrée"
        : "Flèches pour changer de question";

  const stage = props.look === "stage";
  const path = !oneWay && (stage ? total <= 20 : !!props.inCard && total <= 10);
  return (
    <section {...rootProps}>
      {!props.solo && (
      <header className={s.head} data-path={path || undefined}>
        {path && <QuestionPath session={session} reviewing={reviewing} />}
        {props.skill && !path && !stage && <SkillMark skill={props.skill} />}
        <div className={path ? "sr-only" : s.count}>
          <div className={s.countRow}>
            <span className={s.countText}>
              {props.skill && <span className={s.skillName}>{skills[props.skill].label}</span>}
              <span data-quiz-count>
                {props.itemName ?? "Question"} {state.index + 1} sur {total}
              </span>
            </span>
            {!reviewing && props.saveStatus !== false && <SaveStatus state={state.save} />}
          </div>
          <span
            className={s.meter}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={meterValue}
            aria-label={reviewing ? `Question ${meterValue} sur ${total}` : `${plural(meterValue, "question")} faite${meterValue > 1 ? "s" : ""} sur ${total}`}
          >
            <span className={s.meterFill} style={{ transform: `scaleX(${meterValue / total})` }} />
          </span>
        </div>
        <ControlGroup aria-label="Outils du quiz" className={s.tools}>
          {props.tools}
          {!reviewing && mode !== "review" && (
            <ControlButton
              variant="icon"
              tooltip={flagged ? "Retirer le repère" : "Marquer pour y revenir"}
              aria-pressed={flagged}
              onClick={() => session.toggleFlag(question.id)}
            >
              <FlagIcon size={16} />
            </ControlButton>
          )}
          {props.finishTool && state.phase === "active" && mode === "exam" && (
            <ControlButton variant="icon" tooltip={finishWord} onClick={askToFinish} data-quiz-finish-tool>
              <FinishIcon size={16} />
            </ControlButton>
          )}
          {!oneWay && !path && (
          <Popover
            label="Toutes les questions"
            className={s.questionsPanel}
            trigger={(triggerProps) => (
              <ControlButton variant="icon" tooltip="Toutes les questions" {...triggerProps}>
                <QuestionsIcon size={16} />
              </ControlButton>
            )}
          >
            {(close) => (
              <QuestionGrid
                session={session}
                reviewing={reviewing}
                onPick={(index) => {
                  close();
                  session.moveTo(index);
                }}
              />
            )}
          </Popover>
          )}
          {reviewing && state.result !== null && (
            <ControlButton variant="icon" tooltip="Retour aux résultats" onClick={session.closeReview} data-quiz-back-to-results>
              <BackIcon size={16} />
            </ControlButton>
          )}
          {props.onExit && (
            <ControlButton variant="icon" tooltip={props.exitLabel ?? "Quitter"} onClick={props.onExit}>
              <CloseIcon size={16} />
            </ControlButton>
          )}
        </ControlGroup>
      </header>
      )}

      {state.save === "failed" && (
        <Message
          role="alert"
          data-quiz-alert="save"
          action={
            <ControlButton size="comfortable" icon={<RefreshIcon size={16} />} onClick={() => void session.retrySave()}>
              Réessayer
            </ControlButton>
          }
        >
          Votre réponse n’a pas été enregistrée. Elle reste ici, mais gardez cette page ouverte tant qu’elle n’est pas
          enregistrée.
        </Message>
      )}
      {state.save === "conflict" && (
        <Message
          role="alert"
          data-quiz-alert="conflict"
          action={
            <ControlButton size="comfortable" icon={<RefreshIcon size={16} />} onClick={() => window.location.reload()}>
              Recharger
            </ControlButton>
          }
        >
          Ces réponses ont changé dans un autre onglet. Rechargez la page pour continuer avec la dernière version.
        </Message>
      )}
      {state.gradeFailed === question.id && (
        <Message
          role="alert"
          data-quiz-alert="grade"
          action={
            <ControlButton size="comfortable" icon={<RefreshIcon size={16} />} onClick={() => void session.check()}>
              Réessayer
            </ControlButton>
          }
        >
          La vérification n’a pas abouti. Votre réponse est gardée.
        </Message>
      )}
      {state.finishFailed && state.save !== "failed" && state.save !== "conflict" && (
        <Message
          role="alert"
          data-quiz-alert="finish"
          action={
            <ControlButton size="comfortable" icon={<RefreshIcon size={16} />} onClick={() => void session.finish()}>
              Réessayer
            </ControlButton>
          }
        >
          La correction n’a pas abouti. Toutes vos réponses sont gardées.
        </Message>
      )}

      {props.stage}

      <div
        key={question.id}
        ref={questionBox}
        tabIndex={-1}
        role="group"
        aria-label={`Question ${state.index + 1} sur ${total}`}
        data-quiz-question={question.id}
        className={`${s.question} ${s.focusTarget} ${state.direction > 0 ? "motion-step-forward" : state.direction < 0 ? "motion-step-back" : ""}`}
      >
        <QuizLookContext.Provider value={props.look ?? "framed"}>
          <QuizNumberContext.Provider value={state.index + 1}>{props.renderQuestion(context)}</QuizNumberContext.Provider>
        </QuizLookContext.Provider>
        {view.revealed && view.grade && props.renderFeedback && (
          <div ref={feedbackBox} tabIndex={-1} className={`${s.focusTarget} motion-enter`} data-quiz-feedback>
            {props.renderFeedback({ ...context, grade: view.grade })}
          </div>
        )}
      </div>

      <footer className={s.foot}>
        {!props.solo && (
        <ControlGroup aria-label="Changer de question">
          <ControlButton
            variant="icon"
            tooltip="Question précédente"
            disabled={state.index === 0 || oneWay}
            onClick={() => session.moveTo(state.index - 1)}
          >
            <BackIcon size={16} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Question suivante"
            disabled={state.index === total - 1}
            onClick={() => session.moveTo(state.index + 1)}
          >
            <ContinueIcon size={16} />
          </ControlButton>
        </ControlGroup>
        )}
        <span className={s.note}>
          <span role="status" data-quiz-note>
            {state.notice?.kind === "no-answer"
              ? "Choisissez d’abord une réponse."
              : state.notice?.kind === "incomplete"
                ? `Il reste ${plural(state.notice.missing, "question")} à faire.`
                : waitingEnter && action === "finish"
                  ? "Appuyez encore sur Entrée pour corriger."
                  : ""}
          </span>
          {!state.notice && !(waitingEnter && action === "finish") && (path ? !reviewing && <SaveStatus state={state.save} seen /> : <span className={s.keyHint}>{keyHint}</span>)}
        </span>
        {session.mayRetry(question) && view.grade && !reviewing && (
          <ControlButton size="row" icon={<RestartIcon size={16} />} onClick={() => session.tryAgain(question.id)}>
            Réessayer
          </ControlButton>
        )}
        {(action !== "exit" || canExit) && action !== "none" && (
          <ControlButton
            ref={finishButton}
            variant={checkReady ? "primary" : "secondary"}
            size="row"
            className={stage ? s.main : undefined}
            icon={primaryIcon}
            aria-busy={busy || undefined}
            aria-disabled={!checkReady || busy || undefined}
            data-quiz-primary={action}
            onBlur={() => setWaitingEnter(false)}
            onClick={() => runPrimary(false)}
          >
            {primaryLabel}
          </ControlButton>
        )}
      </footer>

      <Confirmation
        open={confirming}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void session.finish();
        }}
        title="Terminer l’épreuve ?"
        description={
          unanswered
            ? `Il reste ${plural(unanswered, "question")} sans réponse. Vous ne pourrez plus changer vos réponses.`
            : "Vous ne pourrez plus changer vos réponses."
        }
        cancelLabel="Continuer l’épreuve"
        confirmLabel="Terminer l’épreuve"
      />
    </section>
  );
}

function SaveStatus({ state, seen = false }: { state: string; /** The same words again, for the eye only. */ seen?: boolean }) {
  const content =
    state === "saving" ? (
      <>
        <LoadingIcon size={12} className="motion-turn" /> Enregistrement…
      </>
    ) : state === "saved" ? (
      <>
        <CorrectIcon size={12} /> Enregistré
      </>
    ) : state === "failed" || state === "conflict" ? (
      <>
        <WarningIcon size={12} /> Non enregistré
      </>
    ) : null;
  return (
    <span className={s.save} {...(seen ? { "aria-hidden": true } : { role: "status", "data-quiz-save-status": true })}>
      {content}
    </span>
  );
}

function Message({
  role,
  action,
  children,
  ...rest
}: {
  role: "alert" | "status";
  action?: ReactNode;
  children: ReactNode;
  "data-quiz-alert"?: string;
}) {
  return (
    <div {...rest} role={role} className={`${s.message} motion-fade-in`}>
      {role === "alert" && <WarningIcon size={16} className={s.messageIcon} />}
      <span className={s.messageText}>{children}</span>
      {action}
    </div>
  );
}

/** The way through the questions: a number each, answered ones in the screen's colour, a ring that travels to the open one. */
function QuestionPath<Q extends QuizQuestionBase, A, G extends QuizGradeBase, R>({ session, reviewing }: { session: QuizSession<Q, A, G, R>; reviewing: boolean }) {
  const state = session.getState();
  return (
    <div className={s.path} style={{ "--steps": state.questions.length, "--open": state.index } as CSSProperties}>
      <span className={s.pathRing} aria-hidden="true" />
      <ol aria-label="Toutes les questions" data-quiz-path>
        {state.questions.map((item, index) => {
          const verdict = session.view(item.id).grade?.verdict;
          const badge = verdict ? verdictBadge[verdict] : null;
          const done = session.isDone(item);
          const flagged = state.flags.includes(item.id);
          const status = badge ? `réponse ${badge.word}` : reviewing || done ? "faite" : "à faire";
          return (
            <li key={item.id}>
              <SurfaceButton
                className={s.stop}
                data-current={index === state.index || undefined}
                data-done={done || undefined}
                data-verdict={badge?.tone}
                aria-current={index === state.index ? "true" : undefined}
                aria-label={`Question ${index + 1}, ${status}${flagged ? ", marquée" : ""}`}
                onClick={() => session.moveTo(index)}
              >
                {badge ? badge.icon : index + 1}
                {flagged && <FlagIcon size={10} className={s.gridFlag} />}
              </SurfaceButton>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function QuestionGrid<Q extends QuizQuestionBase, A, G extends QuizGradeBase, R>({
  session,
  reviewing,
  onPick,
}: {
  session: QuizSession<Q, A, G, R>;
  reviewing: boolean;
  onPick: (index: number) => void;
}) {
  const state = session.getState();
  return (
    <div className={s.grid} data-quiz-grid>
      {state.questions.map((item, index) => {
        const verdict = session.view(item.id).grade?.verdict;
        const done = session.isDone(item);
        const flagged = state.flags.includes(item.id);
        const badge = verdict ? verdictBadge[verdict] : null;
        const status = badge ? `réponse ${badge.word}` : reviewing || done ? "faite" : "à faire";
        return (
          <SurfaceButton
            key={item.id}
            className={s.gridButton}
            data-current={index === state.index || undefined}
            data-done={done || undefined}
            aria-current={index === state.index ? "true" : undefined}
            aria-label={`Question ${index + 1}, ${status}${flagged ? ", marquée" : ""}`}
            onClick={() => onPick(index)}
          >
            {badge ? (
              <Badge tone={badge.tone} icon={badge.icon}>
                {index + 1}
              </Badge>
            ) : (
              index + 1
            )}
            {flagged && <FlagIcon size={10} className={s.gridFlag} />}
          </SurfaceButton>
        );
      })}
    </div>
  );
}
