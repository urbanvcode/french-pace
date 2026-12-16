// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";
// The one exam timer (13.3), for both modes. The server owns time; this only shows it.
// - Practice: active time against the recommended time, with pause. The page being hidden or closed
//   pauses it, and coming back resumes it, unless the learner paused it themselves.
// - Simulation: time left before the server's deadline. No pause: the server refuses one.
// Shown time is worked out from the server's state and clock on every tick, never counted up, so a
// hidden or throttled tab can't lose or gain time, and each reply corrects the drift.
import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import TimerCapsule from "@/components/ui/TimerCapsule";
import {
  iconSize,
  PauseIcon,
  PlayIcon,
} from "@/components/ui/icons";
import {
  isPaused,
  practiceElapsedMs,
  type LegacyClock,
  type PauseReason,
  type PracticeTimer as ServerTimer,
} from "@/lib/exams/practice-timer";

const LEGACY_KEY = (attemptId: string) => `frenchprep:practice-clock:${attemptId}`;

/**
 * The old browser clock for an attempt, if this browser still has one. Sent with each request until
 * the server has its own timer for the attempt; the server reads it only once.
 */
export function legacyPracticeClock(
  attemptId: string | undefined,
): LegacyClock | undefined {
  if (!attemptId) return undefined;
  try {
    const saved = JSON.parse(localStorage.getItem(LEGACY_KEY(attemptId)) || "null");
    if (Number.isFinite(saved?.elapsed) && saved.elapsed >= 0)
      return { elapsedMs: Math.floor(saved.elapsed), paused: saved.paused === true };
  } catch {}
  return undefined;
}

function forgetLegacyClock(attemptId: string) {
  try {
    localStorage.removeItem(LEGACY_KEY(attemptId));
  } catch {}
}

/** The marks a quiet warning is given at, in seconds left (or left before the recommended time). */
const MARKS = [300, 60];

const copy = {
  fr: {
    practice: "Temps de pratique",
    simulation: "Temps restant",
    of: "sur",
    pause: "Mettre le chronomètre en pause",
    resume: "Reprendre le chronomètre",
    paused: "En pause",
    noLimit: "Sans limite",
    over: "Temps conseillé dépassé",
    left: (minutes: number) =>
      minutes === 1 ? "Plus qu’une minute" : `Plus que ${minutes} minutes`,
    leftToAdvice: (minutes: number) =>
      minutes === 1
        ? "Une minute avant le temps conseillé"
        : `${minutes} minutes avant le temps conseillé`,
    reached: "Temps conseillé atteint",
    up: "Temps écoulé",
  },
  en: {
    practice: "Practice time",
    simulation: "Time left",
    of: "of",
    pause: "Pause the timer",
    resume: "Resume the timer",
    paused: "Paused",
    noLimit: "No time limit",
    over: "Past the recommended time",
    left: (minutes: number) =>
      minutes === 1 ? "One minute left" : `${minutes} minutes left`,
    leftToAdvice: (minutes: number) =>
      minutes === 1
        ? "One minute to the recommended time"
        : `${minutes} minutes to the recommended time`,
    reached: "Recommended time reached",
    up: "Time is up",
  },
};
type Copy = (typeof copy)["fr"];

/** The page's language, from `<html lang>`: French unless it says English. */
function useCopy(): Copy {
  const [lang, setLang] = useState<"fr" | "en">("fr");
  useEffect(() => {
    if (document.documentElement.lang.toLowerCase().startsWith("en")) setLang("en");
  }, []);
  return copy[lang];
}

export const formatClock = (seconds: number) => {
  const n = Math.max(0, seconds);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

type Shared = {
  /** `serverNow - Date.now()` from the last reply: the server's clock as seen from here. */
  serverOffset: number;
};
type PracticeProps = Shared & {
  mode: "practice";
  attemptId: string;
  /** Absent only on an attempt stored before 13.3, until its first reply gives it one. */
  timer: ServerTimer | undefined;
  recommendedSeconds: number;
  onPause(reason: PauseReason): Promise<unknown>;
  onResume(reason: PauseReason): Promise<unknown>;
};
type SimulationProps = Shared & {
  mode: "simulation";
  deadlineAt: number | null | undefined;
  /** What the time counts down: the whole test, a preparation, a task. Defaults to « Temps restant ». */
  label?: string;
  /** The whole span the deadline ends, when known, so marks after a reload still apply. */
  totalSeconds?: number;
};

/** Ticks once a second and on coming back to the page; returns the server's time now. */
function useServerNow(serverOffset: number) {
  const [now, setNow] = useState(() => Date.now() + serverOffset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + serverOffset);
    tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [serverOffset]);
  return now;
}

/** A polite announcement when `mark` changes to a new non-empty value, never every second. */
/** The exam's last-minute sound, once, when the time left first drops to a minute. */
function useLastMinute(left: number, total: number) {
  const passed = total > 60 && left <= 60 && left > 0;
  const was = useRef(passed);
  useEffect(() => {
    if (passed && !was.current) playSound("exam-minute");
    was.current = passed;
  }, [passed]);
}

function useAnnouncement(mark: string) {
  const [said, setSaid] = useState("");
  const last = useRef(mark);
  useEffect(() => {
    if (mark === last.current) return;
    last.current = mark;
    if (mark) setSaid(mark);
  }, [mark]);
  return said;
}

/** Which mark the remaining seconds have passed: "" before the first, else the smallest passed. */
function passedMark(left: number, total: number, say: (minutes: number) => string) {
  const passed = MARKS.filter((mark) => mark < total && left <= mark);
  return passed.length ? say(passed[passed.length - 1] / 60) : "";
}

export default function PracticeTimer(props: PracticeProps | SimulationProps) {
  return props.mode === "practice" ? (
    <PracticeClock {...props} />
  ) : (
    <SimulationClock {...props} />
  );
}

function PracticeClock({
  attemptId,
  timer,
  recommendedSeconds,
  serverOffset,
  onPause,
  onResume,
}: PracticeProps) {
  const t = useCopy();
  const now = useServerNow(serverOffset);
  const [pending, setPending] = useState(false);
  const callbacks = useRef({ onPause, onResume });
  callbacks.current = { onPause, onResume };
  const paused = timer ? isPaused(timer) : false;
  const hiddenPause = timer?.pauseReason === "hidden";

  // The server has its own count now, so the old browser copy is no longer needed or read.
  useEffect(() => {
    if (timer) forgetLegacyClock(attemptId);
  }, [attemptId, Boolean(timer)]);

  // An attempt with no timer yet, or one the page's last visit left paused as it was hidden or
  // reloaded: ask the server to run it again. A learner's own pause stays.
  useEffect(() => {
    if (document.hidden) return;
    if (!timer || hiddenPause)
      void callbacks.current.onResume("hidden").catch(() => {});
  }, [attemptId, Boolean(timer), hiddenPause]);

  // Hidden or closed: pause. Back: resume, which the server ignores if the pause was the learner's.
  useEffect(() => {
    const changed = () =>
      void (document.hidden
        ? callbacks.current.onPause("hidden")
        : callbacks.current.onResume("hidden")
      ).catch(() => {});
    const leaving = () => void callbacks.current.onPause("hidden").catch(() => {});
    document.addEventListener("visibilitychange", changed);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", changed);
      window.removeEventListener("pagehide", leaving);
    };
  }, [attemptId]);

  const elapsed = timer ? Math.floor(practiceElapsedMs(timer, now) / 1000) : 0;
  const left = recommendedSeconds - elapsed;
  useLastMinute(left, recommendedSeconds);
  const over = left <= 0;
  const mark = over
    ? t.reached
    : passedMark(left, recommendedSeconds, t.leftToAdvice);
  const announced = useAnnouncement(mark);
  const manualPause = paused && !hiddenPause;
  const label = manualPause ? t.resume : t.pause;
  async function toggle() {
    setPending(true);
    try {
      await (manualPause ? onResume("manual") : onPause("manual"));
    } catch {
    } finally {
      setPending(false);
    }
  }
  return (
    <TimerCapsule
      data-exam-timer="practice"
      timerLabel={t.practice}
      tone={over ? "over" : mark ? "soon" : "calm"}
      paused={paused}
      figures={formatClock(elapsed)}
      detail={
        paused
          ? t.paused
          : over
            ? t.over
            : `${t.of} ${formatClock(recommendedSeconds)}`
      }
      action={
        <ControlButton
          variant="icon"
          tooltip={label}
          disabled={pending || !timer}
          onClick={() => void toggle()}
        >
          {manualPause ? (
            <PlayIcon size={iconSize.md} aria-hidden="true" />
          ) : (
            <PauseIcon size={iconSize.md} aria-hidden="true" />
          )}
        </ControlButton>
      }
    >
      <span className="visually-hidden-text" aria-live="polite">
        {announced}
      </span>
    </TimerCapsule>
  );
}

function SimulationClock({
  deadlineAt,
  label,
  totalSeconds,
  serverOffset,
}: SimulationProps) {
  const t = useCopy();
  const now = useServerNow(serverOffset);
  // The span a deadline counts down, read the first time it is seen, so marks fit short phases.
  const span = useRef<{ deadline: number; total: number } | null>(null);
  if (deadlineAt && span.current?.deadline !== deadlineAt)
    span.current = {
      deadline: deadlineAt,
      total: totalSeconds ?? Math.max(0, Math.ceil((deadlineAt - now) / 1000)),
    };
  const left = deadlineAt ? Math.max(0, Math.ceil((deadlineAt - now) / 1000)) : null;
  const mark =
    left === null
      ? ""
      : left === 0
        ? t.up
        : passedMark(left, span.current?.total ?? 0, t.left);
  useLastMinute(left ?? 0, span.current?.total ?? 0);
  const announced = useAnnouncement(mark);
  return (
    <TimerCapsule
      data-exam-timer="simulation"
      timerLabel={label ?? t.simulation}
      tone={left === 0 ? "over" : mark ? "soon" : "calm"}
      figures={left === null ? t.noLimit : formatClock(left)}
      detail={label ?? t.simulation}
    >
      <span className="visually-hidden-text" aria-live="polite">
        {announced}
      </span>
    </TimerCapsule>
  );
}
