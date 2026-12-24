// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import ListeningAvatar from "../ListeningAvatar";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ConcealIcon, ConfirmIcon, CorrectIcon, DialogueIcon, DurationIcon, FreeListenIcon, MuteIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, RecordIcon, RevealIcon, SentenceIcon, SlowIcon, iconSize } from "@/components/ui/icons";
import Lit from "./Lit";
import type { Line } from "./model";
import { LEVELS, type Level, type Repeating } from "./useRepeat";
import { Main, Veiled } from "./Turn";
import { Marks, type Voice } from "./voice";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const, sm = { size: iconSize.sm, "aria-hidden": true } as const;

/** Your line with as much help as you asked for. */
function Text({ line, level, keep, marks, piece }: { line: Line; level: Level; keep: string[]; marks: string[]; piece?: number | null }) {
  if (level === 3) return <em>À vous de la retrouver</em>;
  if (level === 2) return <><em>{line.intent || "À vous"}</em><small lang="en">{line.cue}</small></>;
  if (level === 1) return <Veiled text={line.text} phrases={keep} hints />;
  if (piece === undefined || piece === null || line.chunks.length < 2) return <Lit text={line.text} context={line.text} phrases={[...marks, ...(line.me ? keep : [])]} />;
  return <>{line.chunks.map((text, at) => <span key={at} data-far={piece !== at || undefined}><Lit text={text} context={line.text} phrases={keep} /> </span>)}</>;
}

/** The whole script on the left: it follows the voice, and a line starts from where it is touched. */
export function Script({ r, lines, keepOf, names, voice, marks }: { r: Repeating; lines: Line[]; keepOf: (line: Line) => string[]; names: { me: string; them: string }; voice: Voice; marks: string[] }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = box.current, now = list?.children[r.at] as HTMLElement | undefined;
    if (list && now) list.scrollTo({ top: Math.max(0, now.offsetTop - list.offsetTop - list.clientHeight * 0.35), behavior: "smooth" });
  }, [r.at]);
  return <ol ref={box} className={s.thread} data-script="">{lines.map((line, index) => <Row key={`${line.speakerId}-${line.turn}`} {...{ r, line, index, voice, marks }} keep={keepOf(line)} who={line.me ? names.me : names.them}  />)}</ol>;
}

function Row({ r, line, index, keep, who, voice, marks }: { r: Repeating; line: Line; index: number; keep: string[]; who: string; voice: Voice; marks: string[] }) {
  const [open, setOpen] = useState(false), hidden = line.me && r.level > 0 && !r.seen.includes(index), level: Level = hidden ? r.level : 0;
  return (
    <li data-here={r.at === index || undefined}>
      {/* The name is the way in for a keyboard; the whole line answers a click, its words and tools keep theirs. */}
      <div className={s.said} data-side={line.me ? "me" : "them"} onClick={(event) => { if (!(event.target as Element).closest("button, a, [role=button], [role=dialog], .interactive-word")) r.play(index); }}>
        {!line.me && <span className={s.face}><ListeningAvatar small seed={line.by.seed} gender={line.by.gender} speaking={r.at === index && r.phase === "hear"} /></span>}
        <div>
          <header>
            <SurfaceButton aria-label={`${who} : reprendre ici`} onClick={() => r.play(index)}><b>{who}</b></SurfaceButton>
            <Marks id={`line-${index}`} french={line.text} english={level === 0 || level === 1 ? line.english : undefined} by={line.by} voice={{ ...voice, play: (...all) => { r.pause(); voice.play(...all); } }} open={open} onEnglish={() => setOpen(!open)} />
            {line.me && r.level > 0 && <TooltipButton className={s.quiet} tooltip={hidden ? "Vérifier la réplique" : "La cacher"} aria-label={hidden ? "Vérifier la réplique" : "La cacher"} onClick={() => r.toggle(index)}>{hidden ? <RevealIcon {...md} /> : <ConcealIcon {...md} />}</TooltipButton>}
          </header>
          <p lang="fr"><Text line={line} level={level} keep={keep} marks={marks} /></p>
          {open && <small lang="en" className="motion-unfold">{line.english}</small>}
        </div>
      </div>
    </li>
  );
}

/** The five settings, each named by what it is now. */
export const settingsOf = (set: Repeating["set"]) => [
  { key: "straight", icon: FreeListenIcon, on: "D’un trait", off: "Avec pauses", name: "Écouter sans pause", dead: false },
  { key: "slow", icon: SlowIcon, on: "Lent", off: "Vitesse 1×", name: "Ralentir à 0,75×", dead: false },
  { key: "long", icon: DurationIcon, on: "Pause longue", off: "Pause courte", name: "Plus de temps pour redire", dead: set.straight },
  { key: "whole", icon: SentenceIcon, on: "Réplique entière", off: "Par phrase", name: "Toute la réplique, puis une pause", dead: set.straight },
  { key: "mute", icon: MuteIcon, on: "Sans modèle", off: "Avec modèle", name: "Dire mes répliques sans les entendre", dead: set.straight },
  ] as const;

/** The scene is over: what to try next, one step harder at a time. */
export function endOf(r: Repeating) {
  const won = r.won.includes(r.level), { straight } = r.set, next = straight || !won ? r.level : r.level < 3 ? ((r.level + 1) as Level) : undefined;
  const [title, text] = next === undefined ? ["Vous la dites sans aucun texte", "La scène vous attend."]
    : straight ? ["Maintenant, avec des pauses pour redire ?", "Vous redites chaque réplique après l’avoir entendue."]
      : won ? ["Encore une fois, avec moins d’aide ?", `Vos répliques passent à « ${LEVELS[next].toLocaleLowerCase("fr")} ».`] : ["Il reste des répliques à redire", "Reprenez la scène depuis le début, au même niveau."];
  return { next, title, text, again: () => { if (straight) r.flip("straight"); r.show(next ?? r.level); r.play(0); } };
}

/** What happens now, large: who speaks, or your silence running out, with the settings under it. */
export function Now({ r, lines, keepOf, names, onScene }: { r: Repeating; lines: Line[]; keepOf: (line: Line) => string[]; names: { me: string; them: string }; onScene: () => void }) {
  const line = lines[r.at], level: Level = line.me && !r.seen.includes(r.at) && !r.set.straight ? r.level : 0, saying = r.phase === "say", { set } = r, { next, title, text, again } = endOf(r), some = line.chunks.length > 1 && line.me && !set.whole && !set.straight;
  const state = r.phase === "idle" ? (r.at ? "On reprend ici" : set.straight ? "Écoutez toute la scène" : "Écoutez, puis redites dans le silence")
    : r.phase === "hear" ? (line.me && !set.straight ? "Écoutez votre réplique" : line.me ? names.me : `${names.them} parle`)
      : set.mute ? "À vous, dites-la" : "À vous, redites-la";
  const settings = settingsOf(set);
  return (
    <section className={s.turn} aria-label="Répéter">
      <h2>{r.phase === "end" ? "Toute la scène est passée" : "Écoutez, redites"}</h2>
      <div className={s.work}>
        <div className={s.sheet} data-now="">
          <nav className={s.rounds} data-four="" aria-label="Le texte de vos répliques">{LEVELS.map((label, which) => <SurfaceButton key={label} aria-current={r.level === which ? "true" : undefined} data-done={r.won.includes(which as Level) || undefined} onClick={() => r.show(which as Level)}>{r.won.includes(which as Level) && <i><CorrectIcon {...sm} /></i>}{label}</SurfaceButton>)}</nav>
          {r.phase === "end"
            ? <div className={s.wait2}><i className="motion-mark"><ConfirmIcon size={iconSize.xl} aria-hidden="true" /></i><b>{title}</b><small>{text}</small></div>
            : (
              <div className={s.live} data-side={line.me ? "me" : "them"}>
                {saying
                  ? <SurfaceButton className={s.mic} aria-label="C’est dit, continuer" onClick={r.said}><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle key={`${r.at}-${r.piece}-${r.wait}`} cx="50" cy="50" r="46" pathLength="1" style={{ "--wait": `${r.wait}ms` } as CSSProperties} /></svg><RecordIcon size={iconSize.xl} aria-hidden="true" /></SurfaceButton>
                  : <span className={s.who}><ListeningAvatar small  seed={line.by.seed} gender={line.by.gender} speaking={r.phase === "hear"} /></span>}
                <p role="status"><b>{state}</b>{saying && <small>Touchez le micro quand c’est dit</small>}</p>
                {some && <ul aria-label={r.piece === null ? "La réplique entière" : `Phrase ${r.piece + 1} sur ${line.chunks.length}`}>{line.chunks.map((_, at) => <li key={at} data-on={(r.running && r.piece === at) || undefined}>Phrase {at + 1}</li>)}<li data-on={(r.running && r.piece === null) || undefined}>En entier</li></ul>}
                <p className={s.line} lang="fr"><Text key={r.at} line={line} level={level} keep={keepOf(line)} marks={[]} piece={r.running ? r.piece : null} /></p>
              </div>
            )}
          <div className={s.settings} role="group" aria-label="Les réglages">{settings.map(({ key, icon: Icon, on, off, name, dead }) => <TooltipButton key={key} tooltip={name} aria-label={`${name} : ${set[key] ? on : off}`} aria-pressed={set[key]} disabled={dead} onClick={() => r.flip(key)}><i><Icon {...lg} /></i>{set[key] ? on : off}</TooltipButton>)}</div>
        </div>
      </div>
      <footer className={s.foot}>
        <TooltipButton tooltip="Réplique précédente" aria-label="Réplique précédente" disabled={r.at === 0} onClick={() => r.go(r.at - 1)}><PreviousIcon {...lg} /></TooltipButton>
        <TooltipButton tooltip="Réplique suivante" aria-label="Réplique suivante" disabled={r.at >= lines.length - 1} onClick={() => r.go(r.at + 1)}><NextIcon {...lg} /></TooltipButton>
        <b>{r.at + 1} / {lines.length}</b>
        <div>
          {r.phase === "end" && next === undefined
            ? <Main icon={DialogueIcon} onClick={onScene}>Jouer la scène</Main>
            : <><SurfaceButton className={s.skip} onClick={onScene}>Jouer la scène</SurfaceButton>{r.running ? <Main icon={PauseIcon} onClick={r.pause}>Pause</Main> : r.phase === "end" ? <Main icon={PlayIcon} onClick={again}>Recommencer</Main> : <Main icon={PlayIcon} onClick={() => r.play()}>{r.at ? "Reprendre" : "Écouter"}</Main>}</>}
        </div>
      </footer>
    </section>
  );
}
