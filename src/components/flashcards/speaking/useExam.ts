// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { pressureSchedule, type Line, type Press, type Speaker } from "./model";
import type { Voice } from "./voice";

export type ExamPhase = "ready" | "prep" | "speak" | "checks";
type Spec = { prepSec: number; timeSec: number };

/** The run against the clock: it never stops for her, only for a pause. */
export function useExam(lines: Line[], presses: (Press | undefined)[], voice: Voice, theirs: Speaker, spec: Spec) {
  const [phase, setPhase] = useState<ExamPhase>("ready"), [left, setLeft] = useState(0), [paused, setPaused] = useState(false), [at, setAt] = useState(-1), [real, setReal] = useState(false);
  const [cuts, setCuts] = useState(true), [plan, setPlan] = useState(false), [titles, setTitles] = useState(true), [press, setPress] = useState<number | null>(null);
  const fired = useRef<Set<number>>(new Set()), hers = lines.filter((line) => !line.me), total = phase === "prep" ? spec.prepSec : spec.timeSec, live = (phase === "prep" || phase === "speak") && !paused;
  const due = pressureSchedule(presses, spec.timeSec);

  const speak = () => { setPhase("speak"); setLeft(spec.timeSec); setPaused(false); if (!real) call(0); };
  const start = () => { voice.stop(); fired.current = new Set(); setPress(null); setAt(-1); setPaused(false); if (spec.prepSec) { setPhase("prep"); setLeft(spec.prepSec); } else speak(); };
  const call = (index: number) => { if (!hers[index]) return; setPress(null); setAt(index); void voice.say(`exam-${index}`, hers[index].text, hers[index].by); };
  const finish = () => { voice.stop(); setPress(null); setPhase("checks"); };
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => {
      const next = left - 1, gone = spec.timeSec - next;
      if (next <= 0) return phase === "prep" ? speak() : finish();
      setLeft(next);
      const now = phase === "speak" && cuts && !real ? due.find((one) => gone >= one.at && !fired.current.has(one.index)) : undefined;
      if (now) { fired.current.add(now.index); setPress(now.index); void voice.say("exam-press", presses[now.index]!.french, theirs); }
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clock decides
  }, [live, left, phase]);
  return {
    phase, left, total, paused, live, at, hers, real, cuts, plan, titles, press, cutCount: due.length,
    start, speak, call, finish, reset: () => { voice.stop(); setPhase("ready"); setPress(null); setAt(-1); },
    pause: () => { if (!paused) voice.stop(); setPaused(!paused); }, setReal,
    flipCuts: () => { setCuts(!cuts); setPress(null); }, flipPlan: () => setPlan(!plan), flipTitles: () => setTitles(!titles), dismiss: () => setPress(null),
  };
}
export type Examining = ReturnType<typeof useExam>;
