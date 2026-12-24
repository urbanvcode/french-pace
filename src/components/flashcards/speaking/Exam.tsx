// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import ListeningAvatar from "../ListeningAvatar";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, CloseIcon, ConcealIcon, ConfirmIcon, ContinueIcon, LessonIcon, CopyIcon, CorrectIcon, HintIcon, InterruptIcon, ListenIcon, MissionIcon, PauseIcon, PlayIcon, ProfileIcon, RecordIcon, RestartIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import { subscribeKaraokeState } from "@/lib/audioSettings";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import { Verse } from "./Learn";
import Plan from "./Plan";
import Player, { Knob } from "./Player";
import { Main } from "./Turn";
import { countWords as count, partnerCard, pressureWords, type Line, type Press, type Speaker } from "./model";
import Shell, { type ShellProps } from "./Shell";
import type { Examining } from "./useExam";
import type { Voice } from "./voice";
import x from "./Exam.module.css";
import scene from "./Scene.module.css";
import p from "./Prompter.module.css";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const, xl = { size: iconSize.xl, "aria-hidden": true } as const;
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
type Props = ShellProps & { e: Examining; lines: Line[]; presses: (Press | undefined)[]; mine: Speaker; theirs: Speaker; voice: Voice; marks: string[]; exercise: PublicSpeakingExercise; checks: boolean[]; onCheck: (index: number) => void; busy: boolean; locked: boolean; /** Moments « Apprendre » still has to prepare before the activity can end. */ missing: number; onLearn: () => void; onFinish: () => void };

/** The real thing: a time to prepare, a time to speak that nothing stops, then your own look back. */
export default function Exam({ e, lines, presses, mine, theirs, voice, marks, door, onDoor, help, role, exercise, checks, onCheck, busy, locked, missing, onLearn, onFinish }: Props) {
  const [word, setWord] = useState<number | null>(null), [copied, setCopied] = useState(false), spec = speakingTaskSpec(exercise.task), alone = !exercise.partner, partner = exercise.partner ?? { name: "L’examinateur" }, line = e.hers[Math.max(0, e.at)], { phase } = e, press = e.press !== null ? presses[e.press] : undefined, more = e.at < e.hers.length - 1;
  // Alone, the time itself shows where the speech should be by now.
  const pace = Math.min(exercise.turns.length - 1, Math.floor(((spec.timeSec - e.left) / spec.timeSec) * exercise.turns.length)), planned = e.plan !== alone;
  useEffect(() => subscribeKaraokeState((progress) => setWord(progress ? progress.wordIndex : null)), []);
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => setCopied(false));
  const clock = (
    <div className={x.clock} role="timer" aria-label={`${phase === "prep" ? "Préparation" : "Parole"} : ${minutes(e.left)}`} data-low={(phase === "speak" && e.left <= 20) || undefined}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" /><circle cx="50" cy="50" r="47" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - e.left / e.total} /></svg>
      <b>{minutes(e.left)}</b><small>{e.paused ? "En pause" : phase === "prep" ? "pour préparer" : "pour parler"}</small>
    </div>
  );
  const cut = press && <div className={`${scene.press} motion-settle`} role="status"><Verse side="them" who={<><InterruptIcon {...md} />{partner.name}, {pressureWords[press.kind ?? "question"].sender}</>} by={theirs} id="exam-press" french={press.french} english={press.english} {...{ voice, word, marks }} /><small><QuotedText text={pressureWords[press.kind ?? "question"].hint} />{press.recoveryFrench && <> Puis reprenez : <b lang="fr">{press.recoveryFrench}</b></>}</small></div>;
  const idea = (index: number) => exercise.turns[index];
  return (
    <Shell label="Simuler" alone={alone} moments {...{ door, onDoor, help, role }}>
      <div key={phase} className={`${p.stage} ${x.stage} motion-fade-in`} data-phase={phase}>
        {phase === "ready" && (
          <>
            <header><h2>Comme à l’examen</h2><p>{spec.examLabel}, {spec.label.replace(" · ", " : ")}</p></header>
            <ol className={x.course}>{[...(spec.prepSec ? [[minutes(spec.prepSec), "Préparer", "Relisez vos idées, sans écrire de phrases"]] : []), [minutes(spec.timeSec), "Parler", "Sans votre texte, le temps ne s’arrête pas"], [String(exercise.checklist.length), "Faire le point", "Ce que vous avez réussi, pour vous seul"]].map(([value, name, text]) => <li key={name}><strong>{value}</strong><b>{name}</b><small>{text}</small></li>)}</ol>
            <div className={s.cast} role="radiogroup" aria-label="Avec qui ?">
              <SurfaceButton role="radio" aria-checked={!e.real} onClick={() => e.setReal(false)}><ListeningAvatar small seed={(alone ? mine : theirs).seed} gender={(alone ? mine : theirs).gender} /><b>{alone ? "Seul, face au temps" : `Avec ${partner.name}`}{!e.real && <CorrectIcon {...md} />}</b><small>{alone ? (e.cuts && e.cutCount ? `L’examinateur vous coupera ${e.cutCount} fois, sans prévenir.` : "Personne ne vous interrompt.") : `L’app dit ses répliques${e.cuts && e.cutCount ? `, et elle interviendra ${e.cutCount} fois sans prévenir` : ""}.`}</small></SurfaceButton>
              <SurfaceButton role="radio" aria-checked={e.real} onClick={() => e.setReal(true)}><i><ProfileIcon {...xl} /></i><b>Avec une vraie personne{e.real && <CorrectIcon {...md} />}</b><small>Le mieux : elle {alone ? "vous écoute" : `joue ${partner.name}`} avec une fiche, l’app garde le temps.</small></SurfaceButton>
            </div>
            {e.real && <SurfaceButton className={s.act} onClick={() => copy(partnerCard(exercise, spec, lines))}>{copied ? <ConfirmIcon {...md} /> : <CopyIcon {...md} />}{copied ? "Fiche copiée, envoyez-la-lui" : "Copier sa fiche"}</SurfaceButton>}
          </>
        )}
        {phase === "prep" && <div className={x.two} data-prep=""><div className={x.mid}>{clock}</div><div><h2>Relisez vos idées</h2><ol className={x.plan}>{exercise.turns.map((turn) => <li key={turn.intent}><b><QuotedText text={turn.intent} /></b><small lang="en">{turn.cueEnglish}</small></li>)}</ol></div></div>}
        {phase === "speak" && (
          <div className={x.two}>
            {e.real
              ? <div className={x.mid}><i className={x.person}><ProfileIcon {...xl} /></i><h2>{alone ? "Quelqu’un vous écoute" : `${partner.name} est devant vous`}</h2><p>Parlez-lui. Ne regardez plus l’écran.</p></div>
              : (
                <div className={scene.them}>
                  <div className={x.her} data-back={(!alone && !!press) || undefined}>{alone ? (planned ? <Plan at={pace} hint="Au rythme conseillé" parts={exercise.turns.map((one, index) => ({ intent: one.intent, done: index < pace }))} /> : <div className={x.mid}><h2>Sans filet</h2><p>Retrouvez votre plan en parlant.</p></div>) : <Verse side="them" who={partner.name} face by={theirs} id={`exam-${Math.max(0, e.at)}`} french={line.text} english={line.english} {...{ voice, word, marks }} hide={!e.titles} speaking={voice.now?.key === "exam-press" && voice.now.loud} />}</div>
                  {!alone && cut}
                </div>
              )}
            <div className={x.mid}>{clock}{alone && cut ? <div className={x.under}>{cut}</div> : <><h2>{e.paused ? "On reprend quand vous voulez" : "Parlez"}</h2>{!alone && e.plan && !e.real && line ? <p className={x.hint}><b><QuotedText text={idea(line.turn).intent} /></b><span lang="en">{idea(line.turn).cueEnglish}</span></p> : <p>{e.real ? "L’app garde seulement le temps." : alone ? "Le temps continue, même si on vous coupe." : more ? "Quand vous avez répondu, donnez-lui la parole." : "C’est sa dernière réplique : concluez."}</p>}</>}</div>
          </div>
        )}
        {phase === "checks" && (
          <>
            <header><h2>Qu’avez-vous réussi ?</h2><p>Pour vous seul : votre voix n’est ni enregistrée ni notée.</p></header>
            <ul className={x.checks}>{exercise.checklist.map((item, index) => <li key={item}><SurfaceButton aria-pressed={checks[index]} disabled={locked} onClick={() => onCheck(index)}><i>{checks[index] && <ConfirmIcon {...lg} className="motion-mark" />}</i><span><QuotedText text={item} /></span></SurfaceButton></li>)}</ul>
          </>
        )}
      </div>
      <Player
        stops={lines.map((one) => { const which = e.hers.indexOf(one); return { key: `${one.speakerId}-${one.turn}`, long: count(one.text), me: one.me, past: phase === "checks" || (phase === "speak" && (one.me ? one.turn < (alone ? pace : line.turn) : which <= e.at)), here: phase === "speak" && !e.real && one.turn === (alone ? pace : line.turn) && (voice.now?.key.startsWith("exam") && !alone ? !one.me : one.me), tip: one.me ? one.intent : partner.name, dead: phase !== "speak" || one.me || e.real, onGo: () => e.call(which) }; })}
        face={{ by: voice.now?.key.startsWith("exam") ? theirs : mine, loud: !!voice.now?.loud }}
        leftName="Les réglages"
        left={phase === "checks" ? <Knob icon={<RestartIcon {...lg} />} name="Refaire" tip="Refaire la simulation" on={false} onClick={e.reset} /> : <>
          <Knob icon={<InterruptIcon {...lg} />} name={e.cuts ? "Avec imprévus" : "Sans imprévus"} tip={`${partner.name} intervient sans prévenir`} on={e.cuts} disabled={e.real || !e.cutCount} onClick={e.flipCuts} />
          {!alone && <Knob icon={e.titles ? <RevealIcon {...lg} /> : <ConcealIcon {...lg} />} name={e.titles ? "Avec le texte" : "À l’oreille"} tip={`Voir ce que dit ${partner.name}`} on={!e.titles} disabled={e.real} onClick={e.flipTitles} />}
          <Knob icon={<MissionIcon {...lg} />} name={planned ? "Avec mon plan" : "Sans plan"} tip={alone ? "Voir votre plan en parlant" : "Voir l’idée du moment"} on={planned} disabled={e.real} onClick={e.flipPlan} />
          <Knob icon={<RestartIcon {...lg} />} name="Remettre à zéro" on={false} disabled={phase === "ready"} onClick={e.reset} />
        </>}
        keys={phase === "speak" && !e.real && !alone
          ? { backName: "Sa réplique précédente", nextName: "Sa réplique suivante", back: e.at > 0 ? () => e.call(e.at - 1) : undefined, next: more ? () => e.call(e.at + 1) : undefined, playName: e.paused ? "Reprendre" : "Pause", play: e.paused ? <PlayIcon {...xl} /> : <PauseIcon {...xl} />, onPlay: e.pause }
          : { backName: "Réplique précédente", nextName: "Réplique suivante", playName: phase === "prep" || phase === "speak" ? (e.paused ? "Reprendre" : "Pause") : phase === "ready" ? "Commencer" : "Refaire la simulation", play: (phase === "prep" || phase === "speak") && !e.paused ? <PauseIcon {...xl} /> : phase === "checks" ? <RestartIcon {...xl} /> : <PlayIcon {...xl} />, onPlay: phase === "prep" || phase === "speak" ? e.pause : phase === "ready" ? e.start : e.reset }}
        where={phase === "ready" ? minutes(spec.prepSec + spec.timeSec) : phase === "prep" ? "Préparation" : phase === "speak" ? (e.real || alone ? "Parole" : `Réplique ${Math.max(0, e.at) + 1} sur ${e.hers.length}`) : "Votre bilan"}
        rightName="La suite"
        right={phase === "ready" ? <Main icon={PlayIcon} onClick={e.start}>{spec.prepSec ? "Commencer la préparation" : "Commencer"}</Main>
          : phase === "prep" ? <Main icon={RecordIcon} onClick={e.speak}>Je suis prêt</Main>
            : phase === "speak" ? (e.real || alone || !more ? <Main icon={ConfirmIcon} onClick={e.finish}>J’ai terminé</Main> : <><SurfaceButton className={s.skip} onClick={e.finish}>J’ai terminé</SurfaceButton><Main icon={ListenIcon} onClick={() => e.call(e.at + 1)}>À elle de parler</Main></>)
              : locked ? <small>Activité terminée</small> : missing ? <><small>{missing === 1 ? "Une réplique reste" : `${missing} répliques restent`} à préparer avant de terminer</small><Main icon={LessonIcon} onClick={onLearn}>Apprendre</Main></> : <Main icon={ContinueIcon} disabled={busy} onClick={onFinish}>{busy ? "Validation…" : "Terminer l’activité"}</Main>}
      />
      <span className={p.sr} role="status">{phase === "speak" && e.left <= 30 && e.left > 27 ? "Encore trente secondes" : ""}</span>
    </Shell>
  );
}
