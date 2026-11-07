// The exam session state machine: one step per request, with no database and no clock of its own.
//
// `step` holds the order every exam follows: stored practice time, the learner's action, the clock,
// the overall deadline, then closing. A track says what each of those means for its kind of exam.
// `listeningWritingSpeaking` has phases; `reading` is one long sitting.
import type { Config, Unit } from "@/lib/competency-exam";
import type { ExamConfig, ExamUnit } from "@/lib/reading-exam";
import { gradeExam, markListening } from "./marking";
import type {
  AttemptMeta,
  AttemptState,
  ExamAnswers,
  SessionClock,
} from "./state";

export type SessionAction =
  | "start"
  | "sync"
  | "save"
  | "advance"
  | "navigate"
  | "listen"
  | "audio-ended"
  | "interrupt"
  | "finish"
  | "correct";

export type StepOutcome = {
  /** The attempt has to be written back. */
  changed: boolean;
  /** This step closed the attempt. */
  finish: boolean;
};

type Track<State, Input extends { action: SessionAction }> = {
  clock(state: State): SessionClock;
  isExpired(state: State, now: number): boolean;
  /** Runs on every step of an open attempt, even an expired one. */
  beforeAction?(state: State, input: Input, outcome: StepOutcome): void;
  /** The learner's action, on an open attempt with time left. */
  act(state: State, input: Input, now: number, outcome: StepOutcome): void;
  /** Phase time running out. */
  tick?(state: State, now: number, outcome: StepOutcome): void;
  /** Sets the marks on an attempt being closed. */
  close(state: State): void;
};

/** A start or a sync reads an attempt; whatever else the request carries is ignored. */
const readsOnly = (action: SessionAction) =>
  action === "start" || action === "sync";

function step<State, Input extends { action: SessionAction }>(
  track: Track<State, Input>,
  state: State,
  input: Input,
  now: number,
): StepOutcome {
  const outcome: StepOutcome = { changed: false, finish: false };
  const expired = track.isExpired(state, now);
  track.beforeAction?.(state, input, outcome);
  if (!expired && !readsOnly(input.action)) {
    track.act(state, input, now, outcome);
    outcome.changed = true;
  }
  if (!outcome.finish) track.tick?.(state, now, outcome);
  if (expired) {
    outcome.finish = true;
    outcome.changed = true;
  }
  if (outcome.finish) {
    const clock = track.clock(state);
    clock.completedDurationSeconds =
      clock.mode === "practice" && clock.activePracticeSeconds !== undefined
        ? clock.activePracticeSeconds
        : Math.floor(
            (Math.min(now, clock.deadlineAt ?? now) - clock.startedAt) / 1000,
          );
    track.close(state);
  }
  return outcome;
}

// ----- listening, writing, speaking -----

export type CompetencyInput = {
  action: SessionAction;
  draft?: string;
  answers?: Record<string, number>;
  flags?: string[];
  index?: number;
  target?: number;
  activePracticeSeconds?: number;
};

export function phaseFor(
  c: Config,
  u: Unit,
  mode: AttemptState["mode"],
  now: number,
) {
  const phase: AttemptState["phase"] =
    c.skill === "writing"
      ? "writing"
      : c.skill === "speaking"
        ? u.plan.prep
          ? "prep"
          : "speaking"
        : "ready";
  const seconds =
    phase === "prep"
      ? u.plan.prep
      : phase === "speaking"
        ? u.plan.seconds
        : phase === "writing"
          ? u.plan.seconds
          : 0;
  return {
    phase,
    phaseDeadline:
      mode === "simulation" && seconds ? now + seconds * 1000 : null,
  };
}

/** How far past its measured end an audio can be confirmed before the attempt counts as interrupted. */
const AUDIO_LATE_MS = 10_000;
/** How long before its measured end an audio may report that it ended. */
const AUDIO_EARLY_MS = 1500;

function nextUnit(
  c: Config,
  units: Unit[],
  state: AttemptState,
  now: number,
  outcome: StepOutcome,
) {
  if (state.index === units.length - 1) {
    outcome.finish = true;
    return;
  }
  state.index++;
  Object.assign(state, phaseFor(c, units[state.index], state.mode, now));
  if (c.skill === "listening") {
    const next = units[state.index];
    state.phase = next.plan.preview ? "preview" : "audio";
    state.phaseDeadline =
      now + (next.plan.preview || next.audio!.duration) * 1000;
    if (state.phase === "audio") state.consumed.push(next.id);
  }
}

function competencyTrack(
  c: Config,
  units: Unit[],
  u: Unit,
): Track<AttemptState, CompetencyInput> {
  return {
    clock: (state) => state,
    isExpired: (state, now) =>
      state.deadlineAt !== null && now >= state.deadlineAt,
    beforeAction(state, input, outcome) {
      if (state.mode === "practice" && input.activePracticeSeconds !== undefined) {
        state.activePracticeSeconds = input.activePracticeSeconds;
        outcome.changed = true;
      }
    },
    act(state, b, now, outcome) {
      if (b.index !== undefined && b.index !== state.index)
        throw new Error(
          "Cette tâche a changé. Reprenez la session enregistrée.",
        );
      // An expired task is closed using the last accepted draft/answers.
      const phaseExpired =
        state.phaseDeadline !== null && now >= state.phaseDeadline;
      if (!phaseExpired) {
        if (b.draft !== undefined && c.skill === "writing")
          state.drafts[u.id] = b.draft;
        if (b.answers) {
          const allowed = new Set(u.questions.map((q) => q.id));
          if (Object.keys(b.answers).some((id) => !allowed.has(id)))
            throw new Error("Réponse hors de la tâche active.");
          state.answers = { ...state.answers, ...b.answers };
        }
        if (b.flags) {
          const ids = new Set(
            units.flatMap((unit) => unit.questions.map((q) => q.id)),
          );
          if (b.flags.some((id) => !ids.has(id)))
            throw new Error("Signalement invalide.");
          state.flags = b.flags;
        }
      }
      if (b.action === "interrupt") {
        state.interrupted = true;
        outcome.finish = true;
      }
      if (b.action === "finish") outcome.finish = true;
      if (
        b.action === "listen" &&
        c.skill === "listening" &&
        state.phase === "ready"
      ) {
        if (state.mode === "simulation" && state.consumed.includes(u.id))
          throw new Error("Cet audio a déjà été joué.");
        state.phase = u.plan.preview ? "preview" : "audio";
        state.phaseDeadline =
          now + (u.plan.preview || u.audio!.duration) * 1000;
        if (state.phase === "audio") state.consumed.push(u.id);
      }
      if (b.action === "audio-ended" && state.phase === "audio") {
        // Measured asset duration determines the earliest valid end.
        if (state.phaseDeadline && now < state.phaseDeadline - AUDIO_EARLY_MS)
          throw new Error("L'audio n'est pas encore terminé.");
        if (state.phaseDeadline && now > state.phaseDeadline + AUDIO_LATE_MS) {
          state.interrupted = true;
          outcome.finish = true;
        }
        state.phase = "response";
        state.phaseDeadline =
          state.mode === "simulation" ? now + u.plan.response * 1000 : null;
      }
      if (b.action === "advance") {
        if (state.phase === "prep") {
          state.phase = "speaking";
          state.phaseDeadline =
            state.mode === "simulation" ? now + u.plan.seconds * 1000 : null;
        } else if (c.skill === "listening" && state.phase !== "response")
          throw new Error("Écoutez l'audio avant de continuer.");
        else nextUnit(c, units, state, now, outcome);
      }
      if (b.action === "navigate") {
        if (
          c.skill !== "writing" ||
          c.exam !== "tcf" ||
          b.target === undefined ||
          b.target >= units.length
        )
          throw new Error("Navigation indisponible pour cette épreuve.");
        state.index = b.target;
        Object.assign(state, phaseFor(c, units[state.index], state.mode, now));
      }
    },
    tick(state, now, outcome) {
      if (state.phaseDeadline === null || now < state.phaseDeadline) return;
      if (state.phase === "preview") {
        state.phase = "audio";
        state.phaseDeadline = now + u.audio!.duration * 1000;
        state.consumed.push(u.id);
      } else if (state.phase === "prep") {
        state.phase = "speaking";
        state.phaseDeadline = now + u.plan.seconds * 1000;
      } else if (state.phase === "audio") {
        // Playback confirmation is required. A lost page/device cannot silently
        // become a successful once-only playback after the measured end.
        if (now > state.phaseDeadline + AUDIO_LATE_MS) {
          state.interrupted = true;
          outcome.finish = true;
        }
      } else if (
        state.phase === "response" ||
        state.phase === "speaking" ||
        state.phase === "writing"
      )
        nextUnit(c, units, state, now, outcome);
      outcome.changed = true;
    },
    close(state) {
      state.phase = "finished";
      state.phaseDeadline = null;
      if (c.skill === "listening")
        state.result = markListening(c, units, state);
    },
  };
}

/** One request against an open listening, writing or speaking attempt. Changes `state` in place. */
export function stepCompetency(
  c: Config,
  units: Unit[],
  state: AttemptState,
  input: CompetencyInput,
  now: number,
): StepOutcome {
  return step(
    competencyTrack(c, units, units[state.index]),
    state,
    input,
    now,
  );
}

// ----- reading -----

export type ReadingInput = {
  action: SessionAction;
  answers?: ExamAnswers;
  flags?: string[];
  index?: number;
  activePracticeSeconds?: number;
};

export type ReadingSession = { meta: AttemptMeta; answers: ExamAnswers };

export function isExpired(meta: AttemptMeta, now = Date.now()) {
  return (
    meta.mode === "simulation" &&
    meta.deadlineAt !== null &&
    now >= meta.deadlineAt
  );
}

function readingTrack(
  config: ExamConfig,
  units: ExamUnit[],
): Track<ReadingSession, ReadingInput> {
  const questionIds = units.flatMap((u) => u.questions.map((q) => q.id));
  const ids = new Set(questionIds);
  return {
    clock: (session) => session.meta,
    isExpired: (session, now) => isExpired(session.meta, now),
    act(session, b, _now, outcome) {
      if (b.answers && Object.keys(b.answers).some((id) => !ids.has(id)))
        throw new Error("Une réponse ne correspond pas à cette série.");
      if (b.flags?.some((id) => !ids.has(id)))
        throw new Error("Question signalée invalide.");
      session.answers = b.answers ?? session.answers;
      const { meta } = session;
      meta.flags = b.flags ?? meta.flags;
      meta.index = Math.min(b.index ?? meta.index, questionIds.length - 1);
      if (meta.mode === "practice" && b.activePracticeSeconds !== undefined)
        meta.activePracticeSeconds = b.activePracticeSeconds;
      if (b.action === "finish") outcome.finish = true;
    },
    close(session) {
      session.meta.result = gradeExam(
        units,
        session.answers,
        config.exam,
        config.scope === "full",
      );
    },
  };
}

/** One request against an open reading attempt. Changes `session` in place. */
export function stepReading(
  config: ExamConfig,
  units: ExamUnit[],
  session: ReadingSession,
  input: ReadingInput,
  now: number,
): StepOutcome {
  return step(readingTrack(config, units), session, input, now);
}
