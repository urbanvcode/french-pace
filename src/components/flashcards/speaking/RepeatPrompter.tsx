// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { CloseIcon, ConcealIcon, ConfirmIcon, PauseIcon, PlayIcon, RecordIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import { subscribeKaraokeState } from "@/lib/audioSettings";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import Lit from "./Lit";
import Player, { Knob, TextGlyph } from "./Player";
import { endOf, settingsOf } from "./RepeatDuo";
import Shell, { type ShellProps } from "./Shell";
import { Main, wordsOf } from "./Turn";
import { countWords as count, type Line, type Speaker } from "./model";
import { LEVELS, type Level, type Repeating } from "./useRepeat";
import { Marks, type Voice } from "./voice";
import s from "./Prompter.module.css";
import o from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const, xl = { size: iconSize.xl, "aria-hidden": true } as const;
type Props = ShellProps & { r: Repeating; lines: Line[]; keepOf: (line: Line) => string[]; names: { me: string; them: string }; voice: Voice; marks: string[]; alone: boolean; onScene: () => void };

/** The scene as a prompter: large lines that climb by themselves, words that light up as they are said, and yours that fill at your own pace. */
export default function RepeatPrompter({ r, lines, keepOf, names, voice, marks, door, onDoor, help, role, alone, onScene }: Props) {
  const box = useRef<HTMLOListElement>(null), [word, setWord] = useState<number | null>(null), end = endOf(r), line = lines[r.at];
  useEffect(() => subscribeKaraokeState((progress) => setWord(progress ? progress.wordIndex : null)), []);
  useEffect(() => {
    const list = box.current, now = list?.children[r.at] as HTMLElement | undefined;
    if (list && now) list.scrollTo({ top: now.offsetTop - (list.clientHeight - now.offsetHeight) / 2, behavior: "smooth" });
  }, [r.at, r.phase, r.level, door]);
  return (
    <Shell label="Répéter" alone={alone} styled {...{ door, onDoor, help, role }}>
      <div className={s.stage}>
        {r.phase === "end"
          ? <div className={s.end}><i className="motion-mark"><ConfirmIcon {...xl} /></i><h2>{end.title}</h2><p>{end.text}</p><div><SurfaceButton className={o.skip} onClick={onScene}>Jouer la scène</SurfaceButton>{end.next !== undefined && <Main icon={PlayIcon} onClick={end.again}>Recommencer</Main>}</div></div>
          : <ol ref={box} className={s.lyrics}>{lines.map((one, index) => <Verse key={`${one.speakerId}-${one.turn}`} {...{ r, index, word, voice, marks }} line={one} keep={keepOf(one)} who={one.me ? (alone ? one.intent : names.me) : names.them} />)}</ol>}
      </div>
      <Player
        stops={lines.map((one, index) => ({ key: `${one.speakerId}-${one.turn}`, long: count(one.text), me: one.me, past: index < r.at || r.phase === "end", here: r.at === index && r.phase !== "end", tip: `${one.me ? names.me : names.them}${one.me && one.intent ? ` · ${one.intent}` : ""}`, onGo: () => r.go(index) }))}
        face={{ by: line.by, loud: r.phase === "hear" }}
        leftName="Le texte de vos répliques"
        left={LEVELS.map((label, which) => <Knob key={label} step icon={<TextGlyph level={which} />} name={label} tip={["Vos répliques en entier", "Seulement leurs mots clés", "Seulement ce que vous voulez dire", "Sans aucun texte"][which]} on={r.level === which} won={r.won.includes(which as Level)} onClick={() => r.show(which as Level)} />)}
        keys={{ backName: "Réplique précédente", nextName: "Réplique suivante", back: r.at > 0 ? () => r.go(r.at - 1) : undefined, next: r.at < lines.length - 1 ? () => r.go(r.at + 1) : undefined, playName: r.running ? "Pause" : r.at ? "Reprendre" : "Écouter et redire", play: r.running ? <PauseIcon {...xl} /> : <PlayIcon {...xl} />, onPlay: () => (r.running ? r.pause() : r.phase === "end" ? end.again() : r.play()) }}
        where={r.phase === "end" ? "Terminé" : `${r.at + 1} sur ${lines.length}`}
        rightName="Les réglages"
        right={settingsOf(r.set).map(({ key, icon: Icon, on, off, name, dead }) => <Knob key={key} icon={<Icon {...lg} />} name={r.set[key] ? on : off} tip={name} on={r.set[key]} disabled={dead} onClick={() => r.flip(key)} />)}
      />
      <span className={s.sr} role="status">{r.phase === "say" ? "À vous" : r.phase === "hear" ? `${line.me ? names.me : names.them} parle` : ""}</span>
    </Shell>
  );
}

function Verse({ r, line, index, word, keep, who, voice, marks }: { r: Repeating; line: Line; index: number; word: number | null; keep: string[]; who: string; voice: Voice; marks: string[] }) {
  const [open, setOpen] = useState(false), here = r.at === index, hidden = line.me && r.level > 0 && !r.seen.includes(index) && !r.set.straight, level: Level = hidden ? r.level : 0;
  const hearing = here && r.phase === "hear", saying = here && r.phase === "say", live = hearing || saying;
  // The sentence being said, when a line is taken one at a time.
  const before = r.piece ? line.chunks.slice(0, r.piece).reduce((sum, text) => sum + count(text), 0) : 0, long = r.piece === null ? count(line.text) : count(line.chunks[r.piece] ?? line.text);
  return (
    <li data-here={here || undefined} data-side={line.me ? "me" : "them"} onClick={(event) => { if (!(event.target as Element).closest("button, a, [role=button], [role=dialog], .interactive-word")) r.play(index); }}>
      <header>
        {!line.me && <ListeningAvatar small seed={line.by.seed} gender={line.by.gender} speaking={hearing} />}
        <SurfaceButton aria-label={`${who} : reprendre ici`} onClick={() => r.play(index)}>{who}</SurfaceButton>
        <Marks id={`verse-${index}`} french={line.text} english={level < 2 ? line.english : undefined} by={line.by} voice={{ ...voice, play: (...all) => { r.pause(); voice.play(...all); } }} open={open} onEnglish={() => setOpen(!open)} />
        {line.me && r.level > 0 && <TooltipButton className={o.quiet} tooltip={hidden ? "Vérifier la réplique" : "La cacher"} aria-label={hidden ? "Vérifier la réplique" : "La cacher"} onClick={() => r.toggle(index)}>{hidden ? <RevealIcon {...md} /> : <ConcealIcon {...md} />}</TooltipButton>}
      </header>
      {level >= 2
        ? <p key={saying ? `say-${r.wait}` : "rest"} data-idea="" data-say={saying || undefined} style={{ "--wait": `${r.wait}ms` } as CSSProperties}>{level === 2 ? line.intent || "À vous" : "À vous de la retrouver"}{level === 2 && <small lang="en">{line.cue}</small>}</p>
        : live || level === 1
          ? <p key={saying ? `say-${r.piece}-${r.wait}` : "hear"} lang="fr" data-live={live || undefined}>{wordsOf(line.text, keep, true).map(({ word: text, from, seen, key }, at) => { const inside = at >= before && at < before + long, lit = hearing && inside && (word === null || at - before <= word); return <span key={from}><span data-key={(line.me && key) || undefined} data-veil={(level === 1 && !seen) || undefined} data-lit={lit || undefined} data-say={(saying && inside) || undefined} style={saying && inside ? ({ "--at": `${Math.round(((at - before) / long) * r.wait * 0.92)}ms` } as CSSProperties) : undefined}>{text}</span> </span>; })}</p>
          : <p lang="fr"><Lit text={line.text} context={line.text} phrases={[...marks, ...(line.me ? keep : [])]} /></p>}
      {open && <small lang="en" className="motion-unfold">{line.english}</small>}
      {saying && <SurfaceButton className={s.said} onClick={r.said}><i><RecordIcon {...lg} /></i>{r.set.mute ? "À vous, dites-la" : "À vous, redites-la"}<b>C’est dit</b></SurfaceButton>}
    </li>
  );
}
