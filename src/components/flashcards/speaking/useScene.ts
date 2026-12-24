// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { answerSeconds, type Line, type Press, type Speaker } from "./model";
import type { Voice } from "./voice";

/** `cut`: she interrupts halfway through your line; `resume`: back to it, on what was left of the clock. */
export type Phase = "ready" | "listen" | "speak" | "cut" | "resume" | "compare" | "follow" | "followDone" | "end";
/** How you found your own answer, once compared. Yours alone, never a mark. */
export type Felt = "had" | "again";

/** The scene from memory: she speaks, you answer against a clock, then you compare. */
export function useScene(lines: Line[], presses: (Press | undefined)[], voice: Voice, theirs: Speaker) {
  const count = presses.length, [at, setAt] = useState(0), [phase, setPhase] = useState<Phase>("ready"), [left, setLeft] = useState(0), [total, setTotal] = useState(1), [talking, setTalking] = useState(false), [paused, setPaused] = useState(false), [cutDone, setCutDone] = useState(false);
  const [long, setLong] = useState(false), [titles, setTitles] = useState(true), [felt, setFelt] = useState<Record<number, Felt>>({}), [far, setFar] = useState(0);
  const run = useRef(0), kept = useRef({ left: 0, total: 1 });
  const them = lines.find((line) => line.turn === at && !line.me), mine = lines.find((line) => line.turn === at && line.me), closing = lines.find((line) => line.turn === count), press = presses[at];
  const cuts = press?.kind === "interrupt" && !!press.recoveryFrench, after = press && !cuts ? press : undefined, last = at === count - 1;
  const seconds = (text = "") => Math.round(answerSeconds(text) * (long ? 1.6 : 1));
  const clock = (text?: string) => { const time = seconds(text); setTotal(time); setLeft(time); };
  useEffect(() => () => { run.current++; }, []);

  async function begin(index: number) {
    const mark = ++run.current, hers = lines.find((line) => line.turn === index && !line.me);
    voice.stop();
    setAt(index);
    setFar((one) => Math.max(one, index));
    setPaused(false);
    setCutDone(false);
    setTalking(false);
    clock(lines.find((line) => line.turn === index && line.me)?.text);
    if (hers) {
      setPhase("listen");
      await voice.say(`them-${index}`, hers.text, hers.by);
      if (mark !== run.current) return;
    }
    setPhase("speak");
  }
  /** Something unplanned from her: the clock waits until she has finished. */
  async function pressIn(next: "cut" | "follow") {
    const mark = ++run.current;
    kept.current = { left, total };
    clock(press!.answerFrench);
    setTalking(true);
    setPhase(next);
    await voice.say(`press-${at}`, press!.french, theirs);
    if (mark === run.current) setTalking(false);
  }
  const resume = () => { run.current++; voice.stop(); setTalking(false); setCutDone(true); setLeft(kept.current.left); setTotal(kept.current.total); setPhase("resume"); };
  async function compare() {
    const mark = ++run.current;
    setPhase("compare");
    if (mine) await voice.say(`me-${at}`, mine.text, mine.by);
    if (mark === run.current && last && !after && closing) await voice.say("closing", closing.text, closing.by);
  }
  async function reveal() {
    const mark = ++run.current;
    setTalking(false);
    setPhase("followDone");
    if (mine) await voice.say(`reply-${at}`, press!.answerFrench, mine.by);
    if (mark === run.current && last && closing) await voice.say("closing", closing.text, closing.by);
  }
  const counting = (phase === "speak" || phase === "resume" || ((phase === "cut" || phase === "follow") && !talking)) && !paused;
  useEffect(() => {
    if (!counting) return;
    const timer = setTimeout(() => {
      if (phase === "speak" && cuts && !cutDone && left - 1 <= Math.round(total / 2)) void pressIn("cut");
      else if (left > 1) setLeft(left - 1);
      else if (phase === "cut") resume();
      else if (phase === "follow") void reveal();
      else void compare();
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the phase and the clock decide what happens
  }, [counting, phase, left]);

  const leave = () => { run.current++; voice.stop(); setTalking(false); };
  return {
    at, far, phase, left, total, talking, paused, them, mine, closing, press, after, cutDone, last, long, titles, felt, counting,
    running: (phase === "listen" || counting || talking) && !paused,
    begin: (index = at) => void begin(index), resume, compare: () => void compare(), ask: () => void pressIn("follow"), reveal: () => void reveal(),
    /** A pause stops her too; her line then starts again. */
    pause: () => { if (!paused) { setPaused(true); if (phase === "listen" || talking) leave(); return; } setPaused(false); if (phase === "listen") void begin(at); },
    stop: () => { leave(); setPhase("ready"); }, end: () => { leave(); setPhase("end"); },
    flipLong: () => setLong(!long), flipTitles: () => setTitles(!titles), feel: (how: Felt) => setFelt({ ...felt, [at]: how }),
  };
}
export type Playing = ReturnType<typeof useScene>;
