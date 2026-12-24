// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, CopyIcon, HintIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import { subscribeKaraokeState } from "@/lib/audioSettings";
import type { PublicSpeakingExercise, SpeakingKeyPhrase } from "@/lib/schedule/speaking-content";
import { Lines } from "./Help";
import { Verse } from "./Learn";
import { countWords, phrasesOf, type Line, type Speaker } from "./model";
import Player from "./Player";
import Shell, { type ShellProps } from "./Shell";
import { Main } from "./Turn";
import type { Voice } from "./voice";
import x from "./Exam.module.css";
import p from "./Prompter.module.css";
import s from "./Speaking.module.css";

export type Feedback = { firstTry?: number; rebuilt?: number; spoken?: number; summary?: string; nextStep?: string; selfChecks?: boolean[] };

/** What this activity leaves you: what you did, what to keep, and the text that is now yours. */
export default function Report({ exercise, feedback, review, lines, mine, theirs, voice, marks, onScene, ...shell }: ShellProps & { exercise: PublicSpeakingExercise; feedback: Feedback; /** Expressions not rebuilt from memory, with the line they come from. */ review: { phrase: SpeakingKeyPhrase; sentence: string }[]; lines: Line[]; mine: Speaker; theirs: Speaker; voice: Voice; marks: string[]; onScene: () => void }) {
  const [word, setWord] = useState<number | null>(null), [copied, setCopied] = useState(false), all = exercise.turns.length, phrases = exercise.turns.flatMap(phrasesOf).length, alone = !exercise.partner, checked = feedback.selfChecks?.filter(Boolean).length ?? 0;
  useEffect(() => subscribeKaraokeState((progress) => setWord(progress ? progress.wordIndex : null)), []);
  const stats = [[feedback.firstTry ?? 0, all, "moments trouvés du premier coup"], [feedback.rebuilt ?? 0, phrases, "expressions reconstruites de mémoire"], [feedback.spoken ?? 0, all, "répliques dites à voix haute"], [checked, exercise.checklist.length, "réussites cochées"]] as const;
  const copy = () => void navigator.clipboard?.writeText(lines.map((line) => `${line.me ? "Vous" : exercise.partner?.name} : ${line.text}`).join("\n")).then(() => setCopied(true)).catch(() => setCopied(false));
  return (
    <Shell label="Bilan" alone={alone} moments {...shell}>
      <div className={`${p.stage} ${x.stage} motion-fade-in`} data-phase="done">
        <div className={x.report}>
          <div>
            <h2>Votre activité est finie</h2>
            <ul className={x.stats}>{stats.map(([value, of, name]) => <li key={name}><strong>{value}<small>/{of}</small></strong><span>{name}</span></li>)}</ul>
            {feedback.summary && <p className={x.next}><span><QuotedText text={feedback.summary} /></span></p>}
            {feedback.nextStep && <p className={x.next}><HintIcon size={iconSize.lg} aria-hidden="true" /><span><QuotedText text={feedback.nextStep} /></span></p>}
            {review.length > 0 && <section aria-label="Expressions à revoir"><h3>À revoir</h3><p>Elles n’ont pas été reconstruites de mémoire. Dans votre vocabulaire, vous les retrouverez en Révision.</p><Lines lines={review.map(({ phrase }) => ({ french: phrase.french, english: phrase.english ?? "", use: "" }))} mine={mine} voice={voice} group="review" add={(french) => review.find(({ phrase }) => phrase.french === french)?.sentence || french} /></section>}
          </div>
          <div>
            <header><h3>{alone ? "Votre texte" : "Votre scène"}</h3><SurfaceButton className={s.act} onClick={copy}>{copied ? <ConfirmIcon size={iconSize.md} aria-hidden="true" /> : <CopyIcon size={iconSize.md} aria-hidden="true" />}{copied ? "Copié" : "Copier"}</SurfaceButton></header>
            <div className={x.script}>{lines.map((line) => <Verse key={`${line.speakerId}-${line.turn}`} side={line.me ? "me" : "them"} who={line.me ? line.intent || "Vous" : exercise.partner!.name} face={!line.me} by={line.me ? mine : theirs} id={`report-${line.speakerId}-${line.turn}`} french={line.text} english={line.english} marks={[...marks, ...(line.me ? phrasesOf(exercise.turns[line.turn]).map((one) => one.french) : [])]} {...{ voice, word }} />)}</div>
          </div>
        </div>
      </div>
      <Player
        stops={lines.map((line) => ({ key: `${line.speakerId}-${line.turn}`, long: countWords(line.text), me: line.me, past: true, here: false, tip: line.me ? line.intent : exercise.partner?.name ?? "", onGo: () => voice.play(`report-${line.speakerId}-${line.turn}`, line.text, line.by) }))}
        leftName="" left={null} rightName="La suite"
        keys={{ backName: "Réplique précédente", nextName: "Réplique suivante", playName: alone ? "Le redire sans texte" : "Rejouer la scène", play: <PlayIcon size={iconSize.xl} aria-hidden="true" />, onPlay: onScene }}
        where="Terminé"
        right={<Main icon={PlayIcon} onClick={onScene}>{alone ? "Le redire sans texte" : "Rejouer la scène"}</Main>}
      />
    </Shell>
  );
}
