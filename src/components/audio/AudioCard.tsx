// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { BackIcon, ConfirmIcon, DeleteIcon, FreeListenIcon, LoadingIcon, LocalEngineIcon, MoreIcon, PremiumVoiceIcon, ProfileIcon, RefreshIcon, SourceAudioIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import s from "./AudioCard.module.css";

/**
 * The audio card (the user picked « A · Pas à pas », 24 Dec 2026): one thing at a time. Who speaks, what is
 * heard now and the versions kept; then three stops, the voice, the cost, the sound. Listening activities,
 * lessons and the news draw theirs from these pieces.
 */
const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
export const audioCard = s;

const VOICES = {
  elevenlabs: { name: "Voix premium", text: "Jouée comme une scène", paid: true, icon: PremiumVoiceIcon },
  "local-natural": { name: "Locale, naturelle", text: "Expressive, faite sur votre ordinateur", paid: false, icon: LocalEngineIcon },
  "local-design": { name: "Locale, voix décrites", text: "Un timbre imaginé pour chacun", paid: false, icon: ProfileIcon },
  standard: { name: "Français standard", text: "Claire et simple, vite prête", paid: false, icon: FreeListenIcon },
  original: { name: "Audio d’origine", text: "", paid: false, icon: SourceAudioIcon },
  legacy: { name: "Audio existant", text: "", paid: false, icon: SourceAudioIcon },
} as const;
export type AudioVoiceId = keyof typeof VOICES;
export const audioVoice = (id: string) => VOICES[id as AudioVoiceId] ?? VOICES.legacy;

/** The way back, and where you are of the three stops. */
export function AudioPath({ at, onBack }: { at: 0 | 1 | 2; onBack: () => void }) {
  return (
    <header className={s.way}>
      <TooltipButton className={s.quiet} tooltip="Retour" aria-label="Retour au studio audio" onClick={onBack}><BackIcon {...md} /></TooltipButton>
      <ol aria-label="Étapes">
        {["La voix", "Le coût", "L’audio"].map((label, index) => <li key={label} data-done={index < at || undefined} aria-current={index === at ? "step" : undefined}><i>{index < at && <ConfirmIcon size={iconSize.xs} aria-hidden="true" />}</i>{label}</li>)}
      </ol>
    </header>
  );
}

export type AudioPerson = { id: string; name: string; gender: "female" | "male"; seed: string; voice: string; /** Its round listen button. */ sample?: ReactNode; speaking?: boolean };
/** Who speaks. With `onChange`, the voice's name is what a press changes. */
export function AudioCast({ people, onChange }: { people: AudioPerson[]; onChange?: (id: string) => void }) {
  return (
    <ul className={s.cast} aria-label="Qui parle">
      {people.map((one) => (
        <li key={one.id}>
          <span className={s.face}><ListeningAvatar seed={one.seed} gender={one.gender} small speaking={one.speaking} />{one.sample}</span>
          <b>{one.name}</b>
          {onChange ? <SurfaceButton className={s.voice} aria-label={`Changer la voix de ${one.name} : ${one.voice}`} onClick={() => onChange(one.id)}><span>{one.voice}</span><RefreshIcon size={iconSize.sm} aria-hidden="true" /></SurfaceButton> : <small>{one.voice}</small>}
        </li>
      ))}
    </ul>
  );
}

export function AudioVoices<T extends AudioVoiceId>({ ids, value, onPick }: { ids: readonly T[]; value: T; onPick: (id: T) => void }) {
  return (
    <ul className={s.rows} role="radiogroup" aria-label="Moteur audio">
      {ids.map((id) => {
        const { name, text, paid, icon: Icon } = VOICES[id], on = value === id;
        return <li key={id} data-on={on || undefined}><SurfaceButton role="radio" aria-checked={on} onClick={() => onPick(id)}><i>{on ? <ConfirmIcon {...lg} /> : <Icon {...lg} />}</i><span><b>{name}</b><small>{text}</small></span><em data-paid={paid || undefined}>{paid ? "Crédits" : "Gratuite"}</em></SurfaceButton></li>;
      })}
    </ul>
  );
}

export type AudioRow = {
  id: string;
  voice: string;
  /** Said instead of the voice's kind, such as a news reader's own name. */
  name?: string;
  state: "heard" | "ready" | "draft" | "working" | "stopped";
  /** After its state: its date, its credits. */
  about?: string;
  /** From 0 to 100, while it is made. */
  share?: number;
  error?: string;
  report?: ReactNode;
  /** What a press does, and how it says it; none while it is made. */
  act?: { label: string; name: string; run: () => void };
  onDelete?: () => void;
};
const SAID = { heard: "En écoute", ready: "Prête", draft: "Préparée, sans audio", working: "En création", stopped: "Interrompue" };
const FIRST = 4;
/** The versions kept, one thin row each. A press listens, shows the cost or goes on. */
export function AudioVersions({ rows, disabled }: { rows: AudioRow[]; disabled?: boolean }) {
  const [all, setAll] = useState(false), shown = all || rows.length <= FIRST + 1 ? rows : rows.slice(0, FIRST);
  return (
    <ul className={s.rows} aria-label="Vos versions">
      {shown.map((one) => {
        const kind = audioVoice(one.voice), Icon = kind.icon, name = one.name ?? kind.name, on = one.state === "heard";
        const body = <><i>{one.state === "working" ? <LoadingIcon {...md} className="motion-turn" /> : one.state === "stopped" ? <WarningIcon {...md} /> : on ? <SoundBars /> : <Icon {...md} />}</i><span><b>{name}</b><small>{[SAID[one.state] + (one.state === "working" && one.share ? ` · ${one.share}\u00a0%` : ""), one.about?.replace(/(\d) (crédits?)/g, "$1\u00a0$2")].filter(Boolean).join(" · ")}</small></span></>;
        return (
          <li key={one.id} data-on={on || undefined} data-state={one.state}>
            {one.act ? <SurfaceButton aria-label={one.act.name} aria-pressed={one.state === "heard" || one.state === "ready" ? on : undefined} disabled={disabled} onClick={one.act.run}>{body}{!on && <em>{one.act.label}</em>}</SurfaceButton> : <div>{body}</div>}
            {one.onDelete && <TooltipButton className={s.quiet} tooltip="Supprimer" aria-label={`Supprimer : ${name}${one.about ? `, ${one.about}` : ""}`} disabled={disabled} onClick={one.onDelete}><DeleteIcon {...md} /></TooltipButton>}
            {one.error && <p>{one.error}{one.report}</p>}
            {one.state === "working" && <progress max={100} value={one.share || undefined} aria-label={one.share ? `Enregistré à ${one.share} %` : "L’audio se prépare"} />}
          </li>
        );
      })}
      {shown.length < rows.length && <li><SurfaceButton onClick={() => setAll(true)}><i><MoreIcon {...md} /></i><span>Voir les {rows.length - shown.length} autres</span></SurfaceButton></li>}
    </ul>
  );
}

/** What it costs, large, and what it takes from the account. */
export function AudioCost({ credits, remaining, paid }: { credits: number; remaining?: number; paid: boolean }) {
  const short = paid && typeof remaining === "number" && remaining < credits;
  return (
    <div className={s.cost} data-short={short || undefined}>
      <p><strong>{paid ? `≈ ${credits.toLocaleString("fr-FR")}` : "0"}</strong><span>crédit{paid && credits !== 1 ? "s" : ""}<small>{!paid ? "Rien n’est débité." : typeof remaining !== "number" ? "Utilisés sur votre compte voix premium." : short ? `Votre compte en a ${remaining.toLocaleString("fr-FR")} : ce n’est pas assez.` : `Il vous en restera environ ${(remaining - credits).toLocaleString("fr-FR")}.`}</small></span></p>
      {paid && typeof remaining === "number" && remaining > 0 && <i aria-hidden="true"><u style={{ width: `${Math.min(100, (credits / remaining) * 100)}%` }} /></i>}
    </div>
  );
}

/** Being thought out, before there is a cost to show. */
export const AudioWait = ({ children }: { children: ReactNode }) => <div className={s.wait}><span aria-hidden="true"><SoundBars /></span><i aria-hidden="true"><u /></i><small>{children}</small></div>;
/** Something went wrong: the reason, then what is safe. */
export const AudioTrouble = ({ children, tools }: { children: ReactNode; tools?: ReactNode }) => <div className={s.trouble} role="alert"><i><WarningIcon {...lg} /></i><p>{children}</p>{tools}</div>;
