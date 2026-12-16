// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import s from "./StreakCount.module.css";

/** The streak's milestones: each one is celebrated, and the flame changes tier at 7, 30 and 100. */
export const MILESTONES = [3, 7, 14, 30, 50, 100];

/** The turn takes this long; after it, only the new number stays, whatever the animations did. */
const TURN_MS = 700;

/**
 * A count that turns over when it changes: the old number leaves upward as the new one arrives from
 * below. After the turn only the new number stays, even when the page's animations were paused (a tab
 * in the background) or shortened (reduced motion).
 */
export default function StreakCount({ value, className = "" }: { value: number; className?: string }) {
  const previous = useRef(value);
  const [shown, setShown] = useState({ from: value, to: value, turn: 0, settled: true });
  useEffect(() => {
    if (previous.current === value) return;
    setShown((current) => ({ from: previous.current, to: value, turn: current.turn + 1, settled: false }));
    previous.current = value;
    const timer = setTimeout(() => setShown((current) => ({ ...current, settled: true })), TURN_MS);
    return () => clearTimeout(timer);
  }, [value]);
  const turning = shown.turn > 0 && !shown.settled;
  return (
    <span className={`${s.count} ${className}`}>
      {turning && (
        <span key={`out-${shown.turn}`} className={`${s.digit} motion-count-out`} aria-hidden="true">
          {shown.from}
        </span>
      )}
      <span key={`in-${shown.turn}-${shown.settled}`} className={`${s.digit} ${turning ? "motion-count-in" : ""}`}>
        {shown.to}
      </span>
    </span>
  );
}
