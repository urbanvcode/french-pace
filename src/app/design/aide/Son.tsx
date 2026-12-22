// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { iconSize } from "@/components/ui/icons";
import { SoundIcon } from "@/components/ui/SoundIcon";
import r from "./rangee.module.css";

export type Sound = "off" | "playing" | "paused" | "recording";
export const LONG = 42;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** The sample's own player: a clock that runs, and no sound at all. */
export function useSound(sound: Sound) {
  const [time, setTime] = useState(9);
  const [speed, setSpeed] = useState(1);
  const running = sound === "playing" || sound === "recording";
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setTime((now) => (now >= LONG ? 0 : now + 0.25 * speed)), 250);
    return () => window.clearInterval(tick);
  }, [running, speed]);
  return { time, setTime, speed, setSpeed };
}
export type Player = ReturnType<typeof useSound>;

/** The sound's own mark: bars that move while it plays, a microphone while you speak. */
export function SoundMark({ sound }: { sound: Sound }) {
  if (sound === "recording") return <SoundIcon shape="mic" size={iconSize.lg} />;
  return (
    <span className={r.bars} data-still={sound === "paused" || undefined} aria-hidden="true">
      <i className="motion-level" />
      <i className="motion-level" />
      <i className="motion-level" />
      <i className="motion-level" />
    </span>
  );
}
