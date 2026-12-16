// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { playSound } from "@/lib/sound-effects";
/**
 * The quiz shell's state, with no React and no screen in it, so every rule here runs in a unit test.
 *
 * Who decides what:
 *  - The caller's adapter loads, saves, grades and finishes. The shell never grades: it holds the
 *    verdict the adapter returns, and it knows nothing about answer keys.
 *  - `exam` and `practice-batch` never hold a grade before the end, even one the adapter restored.
 *    `practice-immediate` holds one as soon as the adapter grades that question. `review` only reads.
 *  - One save runs at a time and the latest answers always win; a failed save keeps the answers.
 *  - A second press while a grade or a finish is running does nothing.
 */

export type QuizMode = "practice-immediate" | "practice-batch" | "exam" | "review";
export type QuizVerdict = "correct" | "partial" | "incorrect";
export type QuizGradeBase = { verdict: QuizVerdict };
export type QuizQuestionBase = { id: string };

/** What is saved and restored. Answers can be any plain JSON value the renderer understands. */
export type QuizSnapshot<A, G> = {
  answers: Record<string, A>;
  /** Only ever filled in `practice-immediate` and after the end. */
  grades: Record<string, G>;
  /** Earlier tries at a question, for screens that allow another try. */
  attempts: Record<string, number>;
  flags: string[];
  index: number;
};

export type QuizFinished<G, R> = { result: R; grades?: Record<string, G> };

export type QuizLoaded<Q, A, G, R> = {
  questions: Q[];
  saved?: Partial<QuizSnapshot<A, G>> | null;
  /** The attempt is already over: open on its results instead of its questions. */
  finished?: QuizFinished<G, R> | null;
};

export type QuizGradeInput<A> = {
  questionId: string;
  answer: A;
  /** How many earlier tries this question had. With `questionId`, it names this try. */
  attempt: number;
};

export type QuizAdapter<Q, A, G, R> = {
  load: () => Promise<QuizLoaded<Q, A, G, R>>;
  /** Saves all progress. Throw to say it failed; throw QuizConflictError if a retry can't help. */
  save: (snapshot: QuizSnapshot<A, G>) => Promise<unknown>;
  /** One question through the app's single grading path, usually on the server. */
  grade: (input: QuizGradeInput<A>) => Promise<G>;
  /** Ends the attempt. Any grades of the whole attempt come back here. */
  finish: (snapshot: QuizSnapshot<A, G>) => Promise<QuizFinished<G, R>>;
};

/** Each mode asks only for what it calls: `exam` can't be handed a way to grade one question. */
export type QuizSessionConfig<Q, A, G, R> = {
  /** Treat this answer as complete. By default any answer but null, undefined or "" is. */
  isAnswered?: (question: Q, answer: A | undefined) => boolean;
  /** Offer another try at a graded question (`practice-immediate` only), or only at some of them. */
  retryable?: boolean | ((question: Q) => boolean);
  /** Grade as soon as this answer is given, with no separate check (`practice-immediate` only). */
  checkOnAnswer?: (question: Q, answer: A) => boolean;
  /**
   * One question on its own, such as a word's practice inside its card: it is checked, it can be
   * tried again, and that is all. There is nothing to finish, so no result is ever built.
   */
  solo?: boolean;
  /**
   * In `practice-immediate`, a question that can only be read: an old typed one. It has no check and
   * no second try, and it can't hold up the end. One already graded still shows its correction.
   */
  readOnly?: (question: Q) => boolean;
  /**
   * A paced exam, such as listening (13.7): `hold` stops answering and moving while the screen's own
   * step runs (an audio heard once), `forwardOnly` allows only the next question while the attempt is
   * open, and `beforeNext` runs the screen's step to go on, such as the server's advance; it resolves
   * false to stay. Reading a finished attempt moves freely.
   */
  pace?: { hold?: boolean; forwardOnly?: boolean; beforeNext?: (index: number) => Promise<boolean> };
} & (
  | { mode: "review"; adapter: Pick<QuizAdapter<Q, A, G, R>, "load"> }
  | { mode: "practice-immediate"; adapter: QuizAdapter<Q, A, G, R> }
  | { mode: "practice-batch" | "exam"; adapter: Omit<QuizAdapter<Q, A, G, R>, "grade"> }
);

/** Thrown by `adapter.save` when another tab or device changed the attempt: retrying can't help. */
export class QuizConflictError extends Error {
  constructor(message = "Quiz attempt changed elsewhere") {
    super(message);
    this.name = "QuizConflictError";
  }
}

export type QuizPhase =
  | "loading"
  | "load-failed"
  | "empty"
  | "active"
  | "finishing"
  | "finished"
  /** Reading a finished attempt, or `review` mode from the start. */
  | "reviewing";

export type QuizSaveState = "idle" | "saving" | "saved" | "failed" | "conflict";
export type QuizNotice = { kind: "no-answer" } | { kind: "incomplete"; missing: number } | null;

export type QuizState<Q, A, G, R> = {
  phase: QuizPhase;
  questions: Q[];
  answers: Record<string, A>;
  grades: Record<string, G>;
  attempts: Record<string, number>;
  flags: string[];
  index: number;
  /** Which way the last move went, for the step animation. */
  direction: -1 | 0 | 1;
  save: QuizSaveState;
  /** The question being graded right now. */
  grading: string | null;
  /** The question whose grading failed; its answer is still held. */
  gradeFailed: string | null;
  finishFailed: boolean;
  /** A paced move waiting for the screen's step (`pace.beforeNext`). */
  advancing: boolean;
  notice: QuizNotice;
  result: R | null;
};

export type QuizPrimaryAction = "check" | "next" | "finish" | "exit" | "none";

const initialState = <Q, A, G, R>(): QuizState<Q, A, G, R> => ({
  phase: "loading",
  questions: [],
  answers: {},
  grades: {},
  attempts: {},
  flags: [],
  index: 0,
  direction: 0,
  save: "idle",
  grading: null,
  gradeFailed: null,
  finishFailed: false,
  advancing: false,
  notice: null,
  result: null,
});

const keepKnown = <T>(record: Record<string, T> | undefined, ids: Set<string>) =>
  Object.fromEntries(Object.entries(record ?? {}).filter(([id]) => ids.has(id)));

export type QuizSession<Q extends QuizQuestionBase, A, G extends QuizGradeBase, R> = ReturnType<
  typeof createQuizSession<Q, A, G, R>
>;

export function createQuizSession<Q extends QuizQuestionBase, A, G extends QuizGradeBase, R>(
  initialConfig: QuizSessionConfig<Q, A, G, R>,
) {
  let config = initialConfig;
  const firstState: QuizState<Q, A, G, R> = initialState();
  let state = firstState;
  const listeners = new Set<() => void>();

  // Everything a double press or a race could slip past is decided here, synchronously, not in
  // rendered state.
  let loading: Promise<void> | null = null;
  let draining: Promise<void> | null = null;
  let saveRunning = false;
  let dirty = false;
  let finishing = false;
  let gradeRunning = false;
  let advancing = false;

  const set = (patch: Partial<QuizState<Q, A, G, R>>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const mode = () => config.mode;
  const isAnswered = (question: Q, answer: A | undefined) =>
    config.isAnswered
      ? config.isAnswered(question, answer)
      : answer !== undefined && answer !== null && answer !== ("" as never);
  const current = () => state.questions[state.index] as Q | undefined;
  const isReadOnly = (question: Q) => mode() === "practice-immediate" && Boolean(config.readOnly?.(question));

  /** A question counts as done once answered, or in `practice-immediate` once graded or if it can only be read. */
  const isDone = (question: Q) =>
    mode() === "practice-immediate"
      ? Boolean(state.grades[question.id]) || isReadOnly(question)
      : isAnswered(question, state.answers[question.id]);
  const missing = () => state.questions.filter((question) => !isDone(question));

  const snapshot = (): QuizSnapshot<A, G> => ({
    answers: state.answers,
    grades: state.grades,
    attempts: state.attempts,
    flags: state.flags,
    index: state.index,
  });

  /* ---- Saving: one at a time, the latest answers win ---- */
  const saveAdapter = () => (config.mode === "review" ? null : config.adapter);

  const drain = () => {
    if (saveRunning) return draining ?? Promise.resolve();
    const adapter = saveAdapter();
    if (!adapter) return Promise.resolve();
    saveRunning = true;
    draining = (async () => {
      try {
        while (dirty) {
          dirty = false;
          set({ save: "saving" });
          try {
            await adapter.save(snapshot());
            if (!dirty) set({ save: "saved" });
          } catch (error) {
            dirty = !(error instanceof QuizConflictError);
            set({ save: dirty ? "failed" : "conflict" });
            return;
          }
        }
      } finally {
        // Here and not after the promise: a change arriving right now must start a new save.
        saveRunning = false;
      }
    })();
    return draining;
  };

  const requestSave = () => {
    if (mode() === "review" || state.save === "conflict") return;
    dirty = true;
    void drain();
  };

  /* ---- Loading ---- */
  async function runLoad() {
    set({ phase: "loading" });
    try {
      const { questions, saved, finished } = await config.adapter.load();
      if (!questions.length) {
        set({ phase: "empty", questions: [] });
        return;
      }
      const ids = new Set(questions.map((question) => question.id));
      const index = saved?.index;
      // Grades only come back where they may be shown: `exam` and `practice-batch` hold none until
      // the end, whatever a saved snapshot says.
      const mayHoldGrades = finished || mode() === "practice-immediate" || mode() === "review";
      const grades = mayHoldGrades
        ? keepKnown({ ...(saved?.grades ?? {}), ...(finished?.grades ?? {}) }, ids)
        : {};
      set({
        questions,
        answers: keepKnown(saved?.answers, ids),
        grades,
        attempts: keepKnown(saved?.attempts, ids),
        flags: (saved?.flags ?? []).filter((id) => ids.has(id)),
        index:
          Number.isInteger(index) && (index as number) >= 0
            ? Math.min(index as number, questions.length - 1)
            : 0,
        phase: finished ? "finished" : mode() === "review" ? "reviewing" : "active",
        result: finished?.result ?? null,
      });
    } catch {
      set({ phase: "load-failed" });
    }
  }

  /** Runs once; calling it again while it runs or after it worked does nothing (React's double effects). */
  function load() {
    if (!loading) loading = runLoad();
    return loading;
  }

  function retryLoad() {
    if (state.phase !== "load-failed") return Promise.resolve();
    loading = runLoad();
    return loading;
  }

  /* ---- Answering ---- */
  const held = () => state.phase === "active" && Boolean(config.pace?.hold);
  const canEdit = (questionId: string) =>
    state.phase === "active" &&
    !held() &&
    mode() !== "review" &&
    state.grading !== questionId &&
    !state.grades[questionId];

  function answer(questionId: string, value: A) {
    if (!canEdit(questionId)) return;
    // Pressing the same answer twice records nothing new.
    if (JSON.stringify(state.answers[questionId]) === JSON.stringify(value)) return;
    set({
      answers: { ...state.answers, [questionId]: value },
      notice: null,
      gradeFailed: state.gradeFailed === questionId ? null : state.gradeFailed,
    });
    requestSave();
    const question = current();
    if (question?.id === questionId && config.checkOnAnswer?.(question, value)) void check();
  }

  function toggleFlag(questionId: string) {
    if (state.phase !== "active") return;
    set({
      flags: state.flags.includes(questionId)
        ? state.flags.filter((id) => id !== questionId)
        : [...state.flags, questionId],
    });
    requestSave();
  }

  /* ---- Moving ---- */
  const go = (index: number) => {
    set({ index, direction: index > state.index ? 1 : -1, notice: null });
    requestSave();
  };

  function moveTo(index: number) {
    if (state.phase !== "active" && state.phase !== "reviewing") return;
    if (index < 0 || index >= state.questions.length || index === state.index) return;
    const pace = state.phase === "active" ? config.pace : undefined;
    if (!pace) return go(index);
    if (pace.hold || advancing) return;
    if (pace.forwardOnly && index !== state.index + 1) return;
    if (!pace.beforeNext) return go(index);
    advancing = true;
    set({ advancing: true, notice: null });
    void pace
      .beforeNext(index)
      .then((ok) => {
        if (ok && state.phase === "active") go(index);
      })
      .catch(() => {})
      .finally(() => {
        advancing = false;
        set({ advancing: false });
      });
  }

  /* ---- Grading one question (`practice-immediate`) ---- */
  async function check() {
    if (config.mode !== "practice-immediate") return;
    const question = current();
    if (!question || state.phase !== "active" || state.grades[question.id] || gradeRunning || isReadOnly(question)) return;
    const value = state.answers[question.id];
    if (!isAnswered(question, value)) {
      set({ notice: { kind: "no-answer" } });
      return;
    }
    gradeRunning = true;
    set({ grading: question.id, gradeFailed: null, notice: null });
    try {
      const grade = await config.adapter.grade({
        questionId: question.id,
        answer: value as A,
        attempt: state.attempts[question.id] ?? 0,
      });
      set({ grades: { ...state.grades, [question.id]: grade }, grading: null });
      if (grade.verdict !== "partial") playSound(grade.verdict === "correct" ? "right" : "wrong");
      requestSave();
    } catch {
      set({ grading: null, gradeFailed: question.id });
    } finally {
      gradeRunning = false;
    }
  }

  const mayRetry = (question: Q) =>
    config.mode === "practice-immediate" &&
    !isReadOnly(question) &&
    (typeof config.retryable === "function" ? config.retryable(question) : Boolean(config.retryable));

  /** Clears a graded question for another try, on screens that offer one. */
  function tryAgain(questionId: string) {
    const question = state.questions.find((item) => item.id === questionId);
    if (!question || !mayRetry(question) || state.phase !== "active" || !state.grades[questionId]) return;
    const grades = { ...state.grades };
    const answers = { ...state.answers };
    delete grades[questionId];
    delete answers[questionId];
    set({
      grades,
      answers,
      attempts: { ...state.attempts, [questionId]: (state.attempts[questionId] ?? 0) + 1 },
    });
    requestSave();
  }

  /* ---- Finishing ---- */
  /** Whether the attempt can end now; if not, goes to the first open question and says why. */
  function readyToFinish() {
    const open = missing();
    if (mode() === "exam" || !open.length) return true;
    const first = state.questions.indexOf(open[0]);
    if (first !== state.index) moveTo(first);
    set({ notice: { kind: "incomplete", missing: open.length } });
    return false;
  }

  async function finish() {
    if (config.mode === "review" || state.phase !== "active" || finishing) return;
    if (!readyToFinish()) return;
    finishing = true;
    const adapter = config.adapter;
    set({ phase: "finishing", finishFailed: false, notice: null });
    try {
      // The last answers must be safe first: some finish routes read what was saved. A save that
      // failed earlier gets one more try here.
      await draining;
      if (dirty && state.save !== "conflict") await drain();
      if (state.save === "failed" || state.save === "conflict") {
        set({ phase: "active", finishFailed: true });
        return;
      }
      const finished = await adapter.finish(snapshot());
      set({
        phase: "finished",
        result: finished.result,
        grades: finished.grades ?? state.grades,
      });
      playSound("activity-done");
    } catch {
      set({ phase: "active", finishFailed: true });
    } finally {
      finishing = false;
    }
  }

  /** Opens a finished attempt's questions to read. Only here do batch and exam answers show. */
  function startReview(questionId?: string) {
    if (state.phase !== "finished") return;
    const at = state.questions.findIndex((question) => question.id === questionId);
    set({ phase: "reviewing", index: Math.max(at, 0), direction: 0 });
  }

  /** Back from reading a finished attempt to its results. */
  function closeReview() {
    if (state.phase === "reviewing" && state.result !== null) set({ phase: "finished" });
  }

  function retrySave() {
    if (state.save !== "failed") return Promise.resolve();
    dirty = true;
    return drain();
  }

  return {
    getState: () => state,
    /** The same object every time, as React requires of a server snapshot. */
    getInitialState: () => firstState,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** A caller's new closures replace the old ones; the attempt itself carries on. */
    updateConfig(next: QuizSessionConfig<Q, A, G, R>) {
      config = next;
    },
    load,
    retryLoad,
    answer,
    toggleFlag,
    moveTo,
    check,
    tryAgain,
    finish,
    startReview,
    closeReview,
    retrySave,
    /** What the question's renderer may show now. */
    view(questionId: string) {
      const reviewing = state.phase === "reviewing" || state.phase === "finished";
      const revealed =
        reviewing ||
        (mode() === "practice-immediate" && Boolean(state.grades[questionId]));
      return {
        grade: revealed ? (state.grades[questionId] ?? null) : null,
        revealed,
        locked: !canEdit(questionId),
      };
    },
    doneCount: () => state.questions.length - missing().length,
    /** Moving is one way only now: a paced exam's open attempt. */
    forwardOnly: () => state.phase === "active" && Boolean(config.pace?.forwardOnly),
    isDone,
    mayRetry,
    hasAnswer: (question: Q) => isAnswered(question, state.answers[question.id]),
    /** The main button and the Enter key do the same thing: this is that thing. */
    primaryAction(): QuizPrimaryAction {
      const question = current();
      if (!question) return "none";
      const last = state.index === state.questions.length - 1;
      if (state.phase === "reviewing") return last ? "exit" : "next";
      if (state.phase === "finishing") return "finish";
      if (state.phase !== "active") return "none";
      if (held()) return "none";
      if (mode() === "practice-immediate" && !state.grades[question.id] && !isReadOnly(question)) return "check";
      if (config.solo) return "none";
      return last || !missing().length ? "finish" : "next";
    },
  };
}
