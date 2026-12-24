// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AskQuizIcon, CloseIcon, ConcealIcon, ConfirmIcon, ContinueIcon, DurationIcon, InterruptIcon, LoopIcon, PauseIcon, PlayIcon, RecordIcon, RestartIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import { subscribeKaraokeState } from "@/lib/audioSettings";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { Verse } from "./Learn";
import Plan from "./Plan";
import Player, { Knob } from "./Player";
import Shell, { type ShellProps } from "./Shell";
import { Main } from "./Turn";
import { countWords as count, pressureWords, type Line, type Speaker } from "./model";
import type { Playing } from "./useScene";
import type { Voice } from "./voice";
import x from "./Scene.module.css";
import p from "./Prompter.module.css";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const, xl = { size: iconSize.xl, "aria-hidden": true } as const;
type Props = ShellProps & { g: Playing; lines: Line[]; keepOf: (line: Line) => string[]; names: { me: string; them: string }; mine: Speaker; theirs: Speaker; voice: Voice; marks: string[]; exercise: PublicSpeakingExercise; onExam: () => void };

/** The scene, played without your text: two people, and whoever's turn it is stands out. */
export default function Scene({ g, lines, keepOf, names, mine, theirs, voice, marks, door, onDoor, help, role, exercise, onExam }: Props) {
  const box = useRef<HTMLOListElement>(null), [word, setWord] = useState<number | null>(null), alone = !exercise.partner, turns = Math.max(...lines.filter((line) => line.me).map((line) => line.turn)) + 1, again = Object.entries(g.felt).filter(([, how]) => how === "again").map(([index]) => Number(index));
  const pair = (index: number) => ({ hers: lines.find((line) => line.turn === index && !line.me), own: lines.find((line) => line.turn === index && line.me)! });
  const hear: Voice = { ...voice, play: (...all) => { if (g.counting || g.phase === "listen") g.pause(); voice.play(...all); } };
  useEffect(() => subscribeKaraokeState((progress) => setWord(progress ? progress.wordIndex : null)), []);
  useEffect(() => {
    const list = box.current, now = list?.querySelector<HTMLElement>("[data-here]");
    if (list && now) list.scrollTo({ top: now.offsetTop + Math.max(0, now.offsetHeight - list.clientHeight), behavior: "smooth" });
  }, [g.at, g.phase, door]);
  const { phase } = g, playing = phase !== "ready" && phase !== "end", hers = phase === "listen" || g.talking;
  return (
    <Shell label={alone ? "Dire sans texte" : "Jouer la scène"} alone={alone} moments {...{ door, onDoor, help, role }}>
      <div className={p.stage}>
        {phase === "ready" && (
          <div className={`${p.end} ${x.curtain} motion-fade-in`}>
            <div>{!alone && <ListeningAvatar small seed={theirs.seed} gender={theirs.gender} />}<ListeningAvatar small seed={mine.seed} gender={mine.gender} /></div>
            <h2>{alone ? "Dites-le sans votre texte" : "Jouez la scène de mémoire"}</h2>
            <p>{alone ? "Votre plan reste là. Pour chaque partie, parlez à voix haute, puis comparez. On peut vous couper la parole." : `${names.them} vous parle. Vous voyez seulement ce que vous voulez dire : répondez à voix haute, puis comparez.`}</p>
          </div>
        )}
        {phase === "end" && (
          <div className={`${p.end} motion-fade-in`}>
            <i className="motion-mark"><ConfirmIcon {...xl} /></i><h2>{alone ? "Vous l’avez dit sans texte" : "La scène est jouée"}</h2>
            <p>{again.length ? `${again.length} réplique${again.length > 1 ? "s" : ""} à rejouer, quand vous voulez.` : "Prochaine étape : la même chose, au rythme de l’examen."}</p>
            {again.length > 0 && <ul className={x.again}>{again.map((index) => <li key={index}><SurfaceButton onClick={() => g.begin(index)}><RestartIcon {...md} />{pair(index).own.intent || `Réplique ${index + 1}`}</SurfaceButton></li>)}</ul>}
          </div>
        )}
        {playing && (
          <ol ref={box} className={p.lyrics}>
            {Array.from({ length: g.at + 1 }, (_, index) => {
              const { hers: line, own } = pair(index), now = index === g.at;
              return (
                <li key={index} data-here={now || undefined} data-moment="" data-turn={now ? (phase === "compare" || phase === "followDone" || (alone && !hers) ? "both" : hers ? "them" : "me") : undefined} className={now ? x.now : undefined} onClick={now ? undefined : (event) => { if (!(event.target as Element).closest("button, a, [role=button], [role=dialog], .interactive-word")) g.begin(index); }}>
                  {(line || (alone && now)) && (
                    <div className={x.them} data-side="them">
                      {!line ? <div><Plan at={index} onGo={g.begin} parts={exercise.turns.map((one, which) => ({ intent: one.intent, done: which < g.at, dead: which > g.far }))} /></div> : <Verse side="them" who={names.them} face by={theirs} id={`them-${index}`} french={line.text} english={line.english} voice={now ? hear : voice} {...{ word, marks }} hide={now && !g.titles && phase !== "compare" && phase !== "followDone"} speaking={now && g.talking} />}
                      {now && g.press && ["cut", "resume", "follow", "followDone"].includes(phase) && <div className={`${x.press} motion-settle`}><Verse side="them" who={<><InterruptIcon {...md} />{names.them}, {pressureWords[g.press.kind ?? "question"].sender}</>} by={theirs} id={`press-${index}`} french={g.press.french} english={g.press.english} voice={hear} {...{ word, marks }} /></div>}
                    </div>
                  )}
                  {now ? <Mine {...{ g, own, names, mine, word, marks }} voice={hear} keep={keepOf(own)} />
                    : <Verse side="me" who={names.me} by={mine} id={`me-${index}`} french={own.text} english={own.english} marks={[...marks, ...keepOf(own)]} {...{ voice, word }} />}
                </li>
              );
            })}
            {g.last && g.closing && ((phase === "compare" && !g.after) || phase === "followDone") && <li data-moment="" className={x.closing}><Verse side="them" who={`${names.them}, pour finir`} face by={theirs} id="closing" french={g.closing.text} english={g.closing.english} {...{ voice, word, marks }} /></li>}
          </ol>
        )}
      </div>
      <Player
        stops={lines.filter((line) => line.turn < turns).map((line) => ({ key: `${line.speakerId}-${line.turn}`, long: count(line.text), me: line.me, past: phase === "end" || (phase !== "ready" && (line.turn < g.at || (line.turn === g.at && !line.me && !hers))), here: playing && line.turn === g.at && (hers && !alone ? !line.me : line.me), tip: line.me ? line.intent || names.me : names.them, onGo: () => g.begin(line.turn) }))}
        face={{ by: hers ? theirs : mine, loud: !!voice.now?.loud }}
        leftName="Les réglages"
        left={<>
          {!alone && <Knob icon={g.titles ? <RevealIcon {...lg} /> : <ConcealIcon {...lg} />} name={g.titles ? "Avec le texte" : "À l’oreille"} tip={`Voir ce que dit ${names.them}`} on={!g.titles} onClick={g.flipTitles} />}
          <Knob icon={<DurationIcon {...lg} />} name={g.long ? "Plus de temps" : "Temps normal"} tip="Le temps pour répondre" on={g.long} onClick={g.flipLong} />
          <Knob icon={<RestartIcon {...lg} />} name="Rejouer" tip="Rejouer ce moment" on={false} disabled={!playing} onClick={() => g.begin()} />
        </>}
        keys={{ backName: "Moment précédent", nextName: "Moment suivant", back: playing && g.at > 0 ? () => g.begin(g.at - 1) : undefined, next: playing && g.at < turns - 1 ? () => g.begin(g.at + 1) : undefined, playName: phase === "ready" ? "Commencer" : phase === "end" ? "Rejouer la scène" : g.running ? "Pause" : g.paused ? "Reprendre" : "Rejouer ce moment", play: g.running ? <PauseIcon {...xl} /> : phase === "compare" || phase === "followDone" ? <RestartIcon {...xl} /> : <PlayIcon {...xl} />, onPlay: () => (phase === "ready" || phase === "end" ? g.begin(0) : g.running || g.paused ? g.pause() : g.begin()) }}
        where={phase === "ready" ? "De mémoire" : phase === "end" ? "Terminé" : `${alone ? "Partie" : "Moment"} ${g.at + 1} sur ${turns}`}
        rightName="La suite"
        right={next()}
      />
      <span className={p.sr} role="status">{hers ? `${names.them} parle` : playing && g.counting ? "À vous" : ""}</span>
    </Shell>
  );
  function next(): ReactNode {
    if (phase === "ready") return <Main icon={PlayIcon} onClick={() => g.begin(0)}>Commencer</Main>;
    if (phase === "end") return <Main icon={ContinueIcon} onClick={onExam}>Simuler l’examen</Main>;
    if (phase === "listen") return <small>Écoutez</small>;
    if (phase === "cut") return <Main icon={ContinueIcon} onClick={g.resume}>J’ai répondu, je reprends</Main>;
    if (phase === "follow") return <Main icon={RevealIcon} onClick={g.reveal}>Voir une réponse</Main>;
    if (phase === "speak" || phase === "resume") return <Main icon={RevealIcon} onClick={g.compare}>C’est dit, comparer</Main>;
    if (phase === "compare" && g.after) return <Main icon={InterruptIcon} onClick={g.ask}>{names.them} {pressureWords[g.after.kind ?? "question"].action}</Main>;
    return g.last ? <Main icon={ConfirmIcon} onClick={g.end}>{alone ? "Terminer" : "Terminer la scène"}</Main> : <Main icon={ContinueIcon} onClick={() => g.begin(g.at + 1)}>{alone ? "Partie suivante" : "Moment suivant"}</Main>;
  }
}

/** Your side: the clock and what you want to say; then your line, to compare. */
function Mine({ g, own, names, mine, word, marks, voice, keep }: { g: Playing; own: Line; names: { me: string }; mine: Speaker; word: number | null; marks: string[]; voice: Voice; keep: string[] }) {
  const { phase, press } = g, words = press && pressureWords[press.kind ?? "question"], lit = [...marks, ...keep];
  const heading = phase === "cut" || phase === "follow" ? words!.title : own.intent || "Dites votre réplique";
  if (phase === "compare" || phase === "followDone") return (
    <div className={x.mine} data-side="me">
      {phase === "compare" && g.cutDone && press && <div className={x.also}><Verse side="me" who="Une réponse à l’interruption" by={mine} id={`reply-${g.at}`} french={press.answerFrench} english={press.answerEnglish} {...{ voice, word, marks }} /></div>}
      {phase === "followDone" && press
        ? <Verse side="me" who="Une réponse possible" face by={mine} id={`reply-${g.at}`} french={press.answerFrench} english={press.answerEnglish} {...{ voice, word, marks }} />
        : <Verse side="me" who={own.intent ? `Votre réplique · ${own.intent}` : "Votre réplique"} face by={mine} id={`me-${g.at}`} french={own.text} english={own.english} marks={lit} {...{ voice, word }} />}
      {phase === "compare" && <div className={x.felt} role="radiogroup" aria-label="Et la vôtre ?"><b>Et la vôtre ?</b>{([["had", "Je l’avais", ConfirmIcon], ["again", "À rejouer", LoopIcon]] as const).map(([how, label, Icon]) => <SurfaceButton key={how} role="radio" aria-checked={g.felt[g.at] === how} onClick={() => g.feel(how)}><Icon {...md} />{label}</SurfaceButton>)}</div>}
    </div>
  );
  const waiting = phase === "listen" || g.talking, act = phase === "cut" ? g.resume : phase === "follow" ? g.reveal : g.compare;
  return (
    <div className={x.mine} data-side="me">
      <SurfaceButton className={x.clock} data-low={(!waiting && g.left <= 5) || undefined} disabled={waiting} aria-label={waiting ? "Votre tour arrive" : `${g.left} secondes. C’est dit, continuer`} onClick={act}>
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="46" pathLength="1" strokeDasharray="1" strokeDashoffset={waiting ? 0 : 1 - g.left / g.total} /></svg>
        <RecordIcon {...xl} />{!waiting && <b>{g.left}</b>}
      </SurfaceButton>
      <header><b>{names.me}</b>{g.paused && <small>En pause</small>}</header>
      <h2>{phase === "resume" ? <>{press!.recoveryFrench}</> : <QuotedText text={heading} />}</h2>
      {phase === "cut" || phase === "follow" ? <p><QuotedText text={words!.hint} /></p> : <p lang="en">{own.cue}</p>}
      {phase === "resume" && <small><AskQuizIcon {...md} />Reprenez votre idée avec cette phrase.</small>}
      {phase === "cut" && <small><PauseIcon {...md} />Votre réplique attend : vous la reprendrez ensuite.</small>}
    </div>
  );
}
