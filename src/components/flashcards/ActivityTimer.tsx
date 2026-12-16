// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { DurationIcon, PauseIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import s from "./ActivityTimer.module.css";

export default function ActivityTimer({
  attemptId,
  completed,
}: {
  attemptId: string;
  completed: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const elapsedRef = useRef(0);
  const started = useRef<number | null>(null);
  const storageKey = `frenchprep:activity-timer:${attemptId}`;

  useEffect(() => {
    let restored = 0;
    let hasSaved = false;
    try {
      const saved = localStorage.getItem(storageKey);
      const value = Number(saved);
      hasSaved = saved !== null;
      if (Number.isFinite(value) && value >= 0) restored = value;
    } catch {}
    elapsedRef.current = restored;
    setElapsed(restored);
    // A return visit starts paused, so time away is never counted.
    setRunning(!hasSaved && !completed);
  }, [storageKey]); // Completion is handled separately below.

  useEffect(() => {
    if (completed) setRunning(false);
  }, [completed]);

  useEffect(() => {
    const save = () => {
      try {
        localStorage.setItem(storageKey, String(elapsedRef.current));
      } catch {}
    };
    if (!running || completed) return;
    started.current = performance.now();
    const base = elapsedRef.current;
    const tick = () => {
      elapsedRef.current = base + performance.now() - started.current!;
      setElapsed(elapsedRef.current);
      save();
    };
    const interval = window.setInterval(tick, 1000);
    const leave = () => {
      tick();
      setRunning(false);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      tick();
      window.clearInterval(interval);
      window.removeEventListener("pagehide", leave);
    };
  }, [running, completed, storageKey]);

  const seconds = Math.floor(elapsed / 1000);
  const display = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <ControlGroup className={s.timer} aria-label="Chronomètre de l’activité">
      <DurationIcon size={iconSize.md} aria-hidden="true" />
      <div className={s.reading}>
        <span className={s.caption}>
          {completed ? "Temps passé" : running ? "Temps écoulé" : "En pause"}
        </span>
        <span className={s.time} role="timer" aria-label="Temps écoulé">
          {display}
        </span>
      </div>
      {!completed && (
        <ControlButton
          variant="icon"
          tooltip={running ? "Mettre le chronomètre en pause" : "Reprendre le chronomètre"}
          aria-label={running ? "Mettre le chronomètre en pause" : "Reprendre le chronomètre"}
          onClick={() => setRunning((value) => !value)}
        >
          {running ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
        </ControlButton>
      )}
    </ControlGroup>
  );
}
