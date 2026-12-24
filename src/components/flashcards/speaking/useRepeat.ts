// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { countWords, type Line } from "./model";
import type { Voice } from "./voice";

export type Level = 0 | 1 | 2 | 3;
export const LEVELS = ["Tout le texte", "Mots clés", "L’idée", "Rien"];
type Options = { long: boolean; whole: boolean; mute: boolean; straight: boolean };
/** The script runs by itself: a line is heard, then a silence as long as it took is yours. */
export function useRepeat(lines: Line[], voice: Voice, speed: number, onSpeed: (speed: number) => void) {
  const [at, setAt] = useState(0), [phase, setPhase] = useState<"idle" | "hear" | "say" | "end">("idle"), [piece, setPiece] = useState<number | null>(null), [wait, setWait] = useState(0);
  const [own, setSet] = useState<Options>({ long: false, whole: false, mute: false, straight: false }), [level, setLevel] = useState<Level>(0), [seen, setSeen] = useState<number[]>([]), [won, setWon] = useState<Level[]>([]);
  // The speed is the audio's own: the sound popup changes it too.
  const set = { ...own, slow: speed < 1 };
  const run = useRef(0), release = useRef<(() => void) | null>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), live = useRef({ set, level }), told = useRef<Record<number, Set<string>>>({});
  useEffect(() => { live.current = { set, level }; });
  const halt = () => { run.current++; clearTimeout(timer.current); release.current?.(); release.current = null; voice.stop(); };
  useEffect(() => () => { run.current++; clearTimeout(timer.current); }, []);
  const silence = (ms: number) => new Promise<void>((resolve) => { setWait(ms); setPhase("say"); release.current = resolve; timer.current = setTimeout(resolve, ms); });

  async function play(from: number) {
    halt();
    const mine = run.current;
    // A setting changed by the same press is in place first.
    await new Promise((resolve) => setTimeout(resolve));
    if (mine !== run.current) return;
    for (let index = from; index < lines.length; index++) {
      const line = lines[index], options = live.current.set;
      setAt(index);
      setPiece(null);
      const turn = line.me && !options.straight, parts = turn && !options.whole && line.chunks.length > 1 ? [...line.chunks.map((text, part) => ({ text, part: part as number | null })), { text: line.text, part: null }] : [{ text: line.text, part: null }];
      for (const { text, part } of parts) {
        const now = live.current.set, gap = now.long ? 2.2 : 1.4;
        setPiece(part);
        let ms = 0;
        if (!(turn && now.mute)) {
          setPhase("hear");
          ms = await voice.say(`repeat-${index}`, line.text, line.by, part ?? undefined);
          if (mine !== run.current) return;
        }
        if (!turn) continue;
        await silence(now.mute ? Math.max(2500, countWords(text) * 450 * gap) : Math.max(1200, ms * gap));
        if (mine !== run.current) return;
      }
      // A level is won once every line of yours was said at it, in one go or several.
      if (turn) (told.current[live.current.level] ??= new Set()).add(`${line.speakerId}-${line.turn}`);
    }
    setPiece(null);
    setAt(0);
    setPhase("end");
    const { level: now } = live.current;
    if (lines.every((line) => !line.me || told.current[now]?.has(`${line.speakerId}-${line.turn}`))) setWon((all) => [...new Set([...all, now])]);
  }
  const running = phase === "hear" || phase === "say";
  const pause = () => { halt(); setPhase("idle"); setPiece(null); };
  return {
    at, phase, piece, wait, set, level, seen, won, running, play: (from = at) => void play(from), pause,
    /** Said before the silence is over: no need to wait. */
    said: () => { clearTimeout(timer.current); release.current?.(); release.current = null; },
    go: (index: number) => { if (running) void play(index); else { setAt(index); setPhase("idle"); } },
    flip: (key: keyof Options | "slow") => { if (key === "slow") return onSpeed(speed < 1 ? 1 : 0.75); setSet((all) => ({ ...all, [key]: !all[key] })); if (key === "straight" || key === "whole" || key === "mute") pause(); },
    show: (next: Level) => { setLevel(next); setSeen([]); if (phase === "end") setPhase("idle"); },
    /** The other role is another script: its lines start from the first. */
    reset: () => { pause(); setAt(0); setSeen([]); setWon([]); told.current = {}; },
    toggle: (index: number) => setSeen((all) => (all.includes(index) ? all.filter((one) => one !== index) : [...all, index])),
  };
}
export type Repeating = ReturnType<typeof useRepeat>;
