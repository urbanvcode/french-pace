// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import TooltipButton from "@/components/ui/TooltipButton";
import { CorrectIcon, NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import type { Speaker } from "./model";
import p from "./Prompter.module.css";

const lg = { size: iconSize.lg, "aria-hidden": true } as const;
export type Stop = { key: string; long: number; me: boolean; past: boolean; here: boolean; tip: string; dead?: boolean; onGo: () => void };

/** The foot of the prompter: the scene as one fine line with the speaker's face on it, then the way through it. */
export default function Player({ stops, face, left, leftName, keys, where, right, rightName }: { stops: Stop[]; face?: { by: Speaker; loud: boolean }; left: ReactNode; leftName: string; keys: { back?: () => void; next?: () => void; backName: string; nextName: string; play: ReactNode; playName: string; /** Nothing to hear yet. */ dead?: boolean; onPlay: () => void }; where: string; right: ReactNode; rightName: string }) {
  return (
    <footer className={p.player}>
      <div className={p.track} role="group" aria-label="Aller dans la scène">
        {stops.map(({ key, long, me, past, here, tip, dead, onGo }) => (
          <TooltipButton key={key} tooltip={tip} aria-label={tip} aria-current={here ? "true" : undefined} data-me={me || undefined} data-past={past || undefined} disabled={dead} style={{ flexGrow: long }} onClick={onGo}>
            <i />{here && face && <span className="motion-mark"><ListeningAvatar small seed={face.by.seed} gender={face.by.gender} speaking={face.loud} /></span>}
          </TooltipButton>
        ))}
      </div>
      <div className={p.knobs} role="group" aria-label={leftName}>{left}</div>
      <div className={p.keys}>
        <TooltipButton tooltip={keys.backName} aria-label={keys.backName} disabled={!keys.back} onClick={() => keys.back?.()}><PreviousIcon {...lg} /></TooltipButton>
        <TooltipButton className={p.play} tooltip={keys.playName} aria-label={keys.playName} disabled={keys.dead} onClick={keys.onPlay}>{keys.play}</TooltipButton>
        <TooltipButton tooltip={keys.nextName} aria-label={keys.nextName} disabled={!keys.next} onClick={() => keys.next?.()}><NextIcon {...lg} /></TooltipButton>
        <small>{where}</small>
      </div>
      <div className={p.knobs} data-end="" role="group" aria-label={rightName}>{right}</div>
    </footer>
  );
}

/** The same round button as the help column: a mark, its name, and a tick once it is won. */
export function Knob({ icon, name, tip = name, on, step = false, won = false, disabled, onClick }: { icon: ReactNode; name: string; tip?: string; on: boolean; /** One of several: the ring says where you are. */ step?: boolean; won?: boolean; disabled?: boolean; onClick: () => void }) {
  return <TooltipButton className={p.knob} tooltip={tip} aria-label={tip === name ? name : `${tip} : ${name}`} aria-current={step && on ? "true" : undefined} aria-pressed={step ? undefined : on} disabled={disabled} onClick={onClick}><i>{icon}{won && <em className="motion-mark"><CorrectIcon size={iconSize.xs} aria-hidden="true" /></em>}</i>{name}</TooltipButton>;
}

/** How much of the text is left, drawn: every line, some words, one idea, nothing. */
export function TextGlyph({ level }: { level: number }) {
  const lines = [[[3, 21], [3, 21], [3, 15]], [[3, 9], [13, 21], [3, 7]], [[3, 13]], []][level];
  return <svg viewBox="0 0 24 24" width={iconSize.lg} height={iconSize.lg} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">{[6, 12, 18].map((y) => <path key={y} d={`M3 ${y}h${y === 18 ? 12 : 18}`} opacity={level === 0 ? 0 : 0.28} strokeDasharray={level === 3 ? "0.1 4.4" : undefined} />)}{lines.map(([from, to], at) => <path key={at} d={`M${from} ${[6, 12, 18][at]}H${to}`} />)}</svg>;
}
