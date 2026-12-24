// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ListeningAvatar from "../ListeningAvatar";
import TooltipButton from "@/components/ui/TooltipButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Lit from "./Lit";
import { isReady, lineOf, phrasesOf, type Answer, type Moment, type Speaker } from "./model";
import { Marks, type Voice } from "./voice";
import s from "./Speaking.module.css";

type Props = { turns: Moment[]; answers: Answer[]; at: number; /** The furthest moment opened so far. */ far: number; /** The line on the right is over: it takes its place here. */ over: boolean; onGo: (index: number) => void; voice: Voice; name: string; me: string; mine: Speaker; theirs: Speaker; closing: { french: string; english: string } | null; marks: string[] };

/** The whole conversation, both sides: what was said, the line to answer now, and what is still to come. */
export default function Talk({ turns, answers, at, far, over, onGo, voice, name, me, mine, theirs, closing, marks }: Props) {
  const box = useRef<HTMLOListElement>(null), here = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const list = box.current, now = here.current;
    if (list && now) list.scrollTo({ top: Math.max(0, now.offsetTop - list.offsetTop - list.clientHeight * 0.28), behavior: "smooth" });
  }, [at, over]);
  return (
      <ol ref={box} className={s.thread}>
        {turns.map((turn, index) => {
          const now = index === at, ready = isReady(turn, answers[index]), line = ready && (!now || over) ? lineOf(turn, answers[index]) : undefined;
          if (index > far) return <li key={index} data-later=""><i /><span>{turn.intent || `Votre réplique ${index + 1}`}</span></li>;
          return (
            <li key={index} ref={now ? here : undefined} data-now={now || undefined}>
              {turn.partnerFrench && <Said side="them" who={name} face={<ListeningAvatar small seed={theirs.seed} gender={theirs.gender} speaking={voice.now?.key === `them-${index}` && voice.now.loud} />} id={`them-${index}`} french={turn.partnerFrench} english={turn.partnerEnglish} by={theirs} voice={voice} marks={marks} />}
              {line ? <Said side="me" who={me} id={`me-${index}`} french={line.french} english={line.english} by={mine} voice={voice} marks={[...marks, ...phrasesOf(turn).map((one) => one.french)]} onGo={now ? undefined : () => onGo(index)} />
                : now ? <div className={s.wait} data-side="me"><b>À vous</b><span aria-hidden="true"><i /><i /><i /></span></div>
                  : <SurfaceButton className={s.resume} onClick={() => onGo(index)}>Reprendre ici</SurfaceButton>}
            </li>
          );
        })}
        {closing && <li><Said side="them" who={`${name}, pour finir`} face={<ListeningAvatar small seed={theirs.seed} gender={theirs.gender} speaking={voice.now?.key === "closing"} />} id="closing" french={closing.french} english={closing.english} by={theirs} voice={voice} marks={marks} /></li>}
      </ol>
  );
}

function Said({ side, who, face, id, french, english, by, voice, marks, onGo }: { side: "them" | "me"; who: string; face?: React.ReactNode; id: string; french: string; english?: string; by: Speaker; voice: Voice; marks: string[]; onGo?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={side === "me" ? `${s.said} motion-enter` : s.said} data-side={side}>
      {face && <TooltipButton className={s.face} tooltip="Écouter" aria-label={`Écouter ${who}`} onClick={() => (voice.now?.key === id ? voice.stop() : voice.play(id, french, by))}>{face}</TooltipButton>}
      <div>
        <header>{onGo ? <SurfaceButton aria-label="Revoir ce moment" onClick={onGo}><b>{who}</b></SurfaceButton> : <b>{who}</b>}<Marks id={id} french={french} english={english} by={by} voice={voice} open={open} onEnglish={() => setOpen(!open)} /></header>
        <p lang="fr"><Lit text={french} context={french} phrases={marks} /></p>
        {open && <small lang="en" className="motion-unfold">{english}</small>}
      </div>
    </div>
  );
}
