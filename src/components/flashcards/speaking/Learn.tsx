// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ListeningAvatar from "../ListeningAvatar";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AskQuizIcon, CloseIcon, ConfirmIcon, ListenIcon, LoopIcon, PhrasesIcon, RecordIcon, StopIcon, iconSize } from "@/components/ui/icons";
import { subscribeKaraokeState } from "@/lib/audioSettings";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import Lit from "./Lit";
import Plan from "./Plan";
import Player, { Knob, type Stop } from "./Player";
import Shell, { type ShellProps } from "./Shell";
import { Main, Spoken, Veiled, useTurn, type TurnProps } from "./Turn";
import { countWords as count, isReady, lineOf, phrasesOf, type Answer, type Moment, type Speaker } from "./model";
import { Marks, type Voice } from "./voice";
import p from "./Prompter.module.css";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const, xl = { size: iconSize.xl, "aria-hidden": true } as const;
const SIGN = { choose: AskQuizIcon, keep: PhrasesIcon, say: RecordIcon };
type Props = ShellProps & Omit<TurnProps, "turn" | "answer" | "index" | "count"> & { turns: Moment[]; answers: Answer[]; at: number; far: number; onGo: (index: number) => void; them: string; me: string; theirs: Speaker; closing: { french: string; english: string } | null; marks: string[]; exercise: PublicSpeakingExercise };

/** Learning, inside the scene: her line, then yours, which you find, rebuild and say in its own place. */
export default function Learn(props: Props) {
  const { turns, answers, at, far, onGo, voice, them, me, mine, theirs, closing, marks, door, onDoor, help, role, exercise, over, onAgain, onRepeat } = props;
  const box = useRef<HTMLOListElement>(null), [word, setWord] = useState<number | null>(null), [slot, setSlot] = useState<HTMLElement | null>(null), alone = !exercise.partner, last = at === turns.length - 1;
  useEffect(() => subscribeKaraokeState((progress) => setWord(progress ? progress.wordIndex : null)), []);
  useEffect(() => {
    const list = box.current, now = list?.children[at] as HTMLElement | undefined;
    if (list && now) list.scrollTo({ top: now.offsetTop, behavior: "smooth" });
  }, [at, door, over]);
  const stops: Stop[] = turns.flatMap((turn, index) => {
    const seen = index <= far, done = seen && isReady(turn, answers[index]), shared = { dead: !seen, onGo: () => onGo(index) };
    return [
      ...(turn.partnerFrench ? [{ ...shared, key: `${index}-them`, long: count(turn.partnerFrench), me: false, past: seen, here: false, tip: them }] : []),
      { ...shared, key: `${index}-me`, long: count((lineOf(turn, answers[index]) ?? turn.options[0]).french), me: true, past: done, here: index === at && !over, tip: turn.intent || me },
    ];
  });
  return (
    <Shell label="Apprendre" alone={alone} moments styled {...{ door, onDoor, help, role }}>
      <div className={p.stage}>
        {over
          ? <div className={p.end}><i className="motion-mark"><ConfirmIcon {...xl} /></i><h2>Vos {turns.length} {alone ? "parties" : "répliques"} sont prêtes</h2><p>{alone ? "La suite : les redire d’un seul souffle." : "La suite : les redire au rythme de la scène."}</p><div><SurfaceButton className={s.skip} onClick={onAgain}>Revoir depuis le début</SurfaceButton><Main icon={LoopIcon} onClick={onRepeat}>Répéter</Main></div></div>
          : (
            <ol ref={box} className={p.lyrics}>
              {turns.map((turn, index) => {
                const now = index === at, own = index <= far && isReady(turn, answers[index]) ? lineOf(turn, answers[index]) : undefined;
                if (index > far) return null;
                return (
                  <li key={index} data-here={now || undefined} data-moment="" data-done={(!now && index > at) || undefined} onClick={now ? undefined : (event) => { if (!(event.target as Element).closest("button, a, [role=button], [role=dialog], .interactive-word")) onGo(index); }}>
                    {alone && now && <div className={p.verse} data-side="them"><Plan at={at} onGo={onGo} parts={turns.map((one, which) => ({ intent: one.intent, done: which <= far && isReady(one, answers[which]), steps: lineOf(one, answers[which])?.parts?.map((part) => part.role), dead: which > far }))} /></div>}
                    {turn.partnerFrench && <Verse side="them" who={them} face by={theirs} id={`them-${index}`} french={turn.partnerFrench} english={turn.partnerEnglish} {...{ voice, word, marks }} next={now && index + 1 < turns.length ? turns[index + 1].intent : ""} />}
                    {now ? <Mine key={`mine-${me}-${index}`} {...props} turn={turn} answer={answers[index]} index={index} count={turns.length} word={word} slot={slot} stops={stops} />
                      : own ? <Verse side="me" who={me} by={mine} id={`me-${index}`} french={own.french} english={own.english} marks={[...marks, ...phrasesOf(turn).map((one) => one.french)]} {...{ voice, word }} />
                        : <div className={p.verse} data-side="me"><SurfaceButton className={s.resume} onClick={() => onGo(index)}>Reprendre ici</SurfaceButton></div>}
                  </li>
                );
              })}
              {closing && last && isReady(turns[at], answers[at]) && <li data-moment=""><Verse side="them" who={`${them}, pour finir`} face by={theirs} id="closing" french={closing.french} english={closing.english} {...{ voice, word, marks }} /></li>}
            </ol>
          )}
      </div>
      <div className={p.slot} ref={setSlot}>{over && <Player stops={stops} leftName="" left={null} rightName="" right={null} where="Terminé" keys={{ backName: "Dernier moment", nextName: "Moment suivant", back: () => onGo(turns.length - 1), playName: "Répéter", play: <LoopIcon {...xl} />, onPlay: onRepeat }} />}</div>
    </Shell>
  );
}

/** One line of the scene, with its speaker, its sound and its English. */
export function Verse({ side, who, face = false, by, id, french, english, voice, word, marks, next, hide = false, speaking = false }: { next?: string; /** Heard only: its words stay lines. */ hide?: boolean; /** Speaking, though another line than this one. */ speaking?: boolean; side: "them" | "me"; who: ReactNode; /** Shows who speaks. */ face?: boolean; by: Speaker; id: string; french: string; english?: string; voice: Voice; word: number | null; marks: string[] }) {
  const [open, setOpen] = useState(false), on = voice.now?.key === id && voice.now.loud;
  return (
    <div className={p.verse} data-side={side}>
      <header>{face && <ListeningAvatar small seed={by.seed} gender={by.gender} speaking={on || speaking} />}<b>{who}</b><Marks id={id} french={french} english={hide ? undefined : english} by={by} voice={voice} open={open} onEnglish={() => setOpen(!open)} /></header>
      <p lang="fr">{hide ? <Veiled text={french} phrases={[]} hints={false} /> : on ? <Spoken text={french} phrases={side === "me" ? marks : []} word={word} /> : <Lit text={french} context={french} phrases={marks} />}</p>
      {open && <small lang="en" className="motion-unfold">{english}</small>}
      {next && <small className={p.after}>Ensuite<b>{next}</b></small>}
    </div>
  );
}

/** Your line, being made. Its steps show at the head of the stage and what comes next at its foot. */
function Mine({ turn, index, count: all, name, me, onBack, onGo, far, over, word, slot, stops, ...rest }: Props & { turn: Moment; answer: Answer; index: number; count: number; word: number | null; slot: HTMLElement | null; stops: Stop[] }) {
  const t = useTurn({ turn, index, count: all, ...rest }, word), { voice, theirs, mine } = rest, place = useRef<HTMLDivElement>(null);
  const saying = t.step === "say" && !!t.line, heard = saying ? { id: "line", text: t.line!.french, by: mine } : { id: `them-${index}`, text: turn.partnerFrench ?? t.line?.french ?? "", by: turn.partnerFrench ? theirs : mine }, on = voice.now?.key === heard.id;
  // A verdict or a new step can need more room than the page shows: the next thing to press stays in sight.
  useEffect(() => {
    const block = place.current, list = block?.closest("ol");
    if (!block || !list) return;
    // From the top of the moment when it fits, else down to its end.
    const row = block.closest<HTMLElement>("li[data-here]")!, end = block.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop + 48;
    list.scrollTo({ top: Math.max(row.offsetTop, end - list.clientHeight), behavior: "smooth" });
  }, [t.key, rest.answer.tried.length]);
  return (
    <div ref={place} className={`${p.verse} ${s.place}`} data-side="me">
      {rest.exercise.partner && <header><ListeningAvatar small seed={mine.seed} gender={mine.gender} speaking={voice.now?.key === "line" && voice.now.loud} /><b>{me}</b></header>}
      <h2><QuotedText text={turn.intent || `Dites la réplique de ${name}`} />{!t.written && <small lang="en">{turn.cueEnglish}</small>}</h2>
      <div key={t.key} className="motion-fade-in">{t.work}</div>
      {slot && !over && createPortal(
        <Player
          stops={stops}
          face={{ by: mine, loud: voice.now?.key === "line" && voice.now.loud }}
          leftName="Les étapes de ce moment"
          left={t.stops.map((one) => { const Icon = SIGN[one.id]; return <Knob key={one.id} step icon={<Icon {...lg} />} name={one.label} on={one.here} won={one.done} disabled={!one.open} onClick={one.go} />; })}
          keys={{ backName: "Moment précédent", nextName: "Moment suivant", back: index > 0 ? onBack : undefined, next: index < all - 1 && (index < far || t.ready) ? () => onGo(index + 1) : undefined, playName: on ? "Arrêter" : saying ? "Écouter ma réplique" : "Écouter la réplique", play: on ? <StopIcon {...xl} /> : <ListenIcon {...xl} />, dead: !heard.text, onPlay: () => (on ? voice.stop() : voice.play(heard.id, heard.text, heard.by)) }}
          where={`${turn.partnerFrench || rest.exercise.partner ? "Moment" : "Partie"} ${index + 1} sur ${all}`}
          rightName="La suite"
          right={t.main}
        />, slot)}
    </div>
  );
}
