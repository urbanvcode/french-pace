"use client";
import { useEffect, useRef, useState } from "react";
import { Clock3, Pause, Play } from "lucide-react";
import s from "./PracticeTimer.module.css";
const activeClocks = new Map<string, () => number>();
export function practiceElapsedSeconds(attemptId: string): number | undefined {
  const clock = activeClocks.get(attemptId);
  if (clock) return Math.floor(clock() / 1000);
  try {
    const saved = JSON.parse(
      localStorage.getItem(`frenchprep:practice-clock:${attemptId}`) || "null",
    );
    if (Number.isFinite(saved?.elapsed) && saved.elapsed >= 0)
      return Math.floor(saved.elapsed / 1000);
  } catch {}
  return undefined;
}

/** Active practice time, independent of the simulation's server deadline. */
export default function PracticeTimer({
  attemptId,
  recommendedSeconds,
}: {
  attemptId: string;
  recommendedSeconds: number;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const manualPause = useRef(false);
  const toggle = useRef<() => void>(() => {});
  useEffect(() => {
    const key = `frenchprep:practice-clock:${attemptId}`;
    let accumulated = 0;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (Number.isFinite(saved?.elapsed) && saved.elapsed >= 0)
        accumulated = saved.elapsed;
      manualPause.current = saved?.paused === true;
    } catch {}
    let runningSince: number | null = null;
    const current = () =>
      accumulated +
      (runningSince === null ? 0 : performance.now() - runningSince);
    activeClocks.set(attemptId, current);
    const persist = () => {
      setElapsed(Math.floor(current() / 1000));
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ elapsed: current(), paused: manualPause.current }),
        );
      } catch {}
    };
    const reconcile = () => {
      if (runningSince !== null) {
        accumulated = current();
        runningSince = null;
      }
      const stopped = manualPause.current || document.hidden;
      if (!stopped) runningSince = performance.now();
      setPaused(stopped);
      persist();
    };
    toggle.current = () => {
      manualPause.current = !manualPause.current;
      reconcile();
    };
    reconcile();
    const interval = window.setInterval(persist, 1000);
    document.addEventListener("visibilitychange", reconcile);
    const leave = () => {
      if (runningSince !== null) {
        accumulated = current();
        runningSince = null;
      }
      persist();
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", reconcile);
    return () => {
      leave();
      activeClocks.delete(attemptId);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", reconcile);
    };
  }, [attemptId]);
  const format = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const overtime = elapsed >= recommendedSeconds;
  return (
    <div className={`${s.timer} ${overtime ? s.overtime : ""}`}>
      <Clock3 size={16} aria-hidden="true" />
      <span role="timer" aria-label="Temps de pratique">
        {format(elapsed)} <small>/ {format(recommendedSeconds)}</small>
      </span>
      <button
        type="button"
        onClick={() => toggle.current()}
        aria-label={
          manualPause.current
            ? "Reprendre le chronomètre"
            : "Mettre le chronomètre en pause"
        }
        title={paused ? "Reprendre le chronomètre" : "Pause"}
      >
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
