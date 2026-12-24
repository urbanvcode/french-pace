// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { FrenchWords } from "@/components/daily-french/ConversationText";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import AnswerRow from "@/components/ui/AnswerRow";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { BackIcon, ConfirmIcon, ContinueIcon, CorrectIcon, HintIcon, LoopIcon, PhrasesIcon, RecordIcon, RestartIcon, RevealIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { chosenOption, speakingTiles, type SpeakingKeyPhrase } from "@/lib/schedule/speaking-content";
import Lit from "./Lit";
import { asWritten, isReady, kept, lineOf, phrasesOf, placeOf, type Answer, type Moment, type Slot, type Speaker } from "./model";
import { Marks, type Voice } from "./voice";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, sm = { size: iconSize.sm, "aria-hidden": true } as const;
type Step = "choose" | "keep" | "say";
const STEPS: { id: Step; label: string }[] = [{ id: "choose", label: "Choisir" }, { id: "keep", label: "Retenir" }, { id: "say", label: "Dire" }];
const ROUNDS = ["Avec le texte", "Les mots clés", "De mémoire"];

export type TurnProps = { turn: Moment; answer: Answer; index: number; count: number; name: string; mine: Speaker; voice: Voice; onAnswer: (patch: Partial<Answer>) => void; onBack: () => void; onNext: () => void; over: boolean; onAgain: () => void; onRepeat: () => void; /** The choice is being checked. */ pending: boolean; /** The activity is finished: it is read, not changed. */ locked: boolean };

/** Your turn, whatever draws it: where you are in it, what is on the page, what comes next. */
export function useTurn({ turn, answer, index, count, mine, voice, onAnswer, onNext, pending, locked }: Pick<TurnProps, "turn" | "answer" | "index" | "count" | "mine" | "voice" | "onAnswer" | "onNext" | "pending" | "locked">, word?: number | null) {
  const written = asWritten(turn), chosen = chosenOption(turn, answer), ready = isReady(turn, answer), line = lineOf(turn, answer), phrases = phrasesOf(turn);
  const [step, setStep] = useState<Step>(written || ready ? "say" : chosen !== null ? "keep" : "choose"), [round, setRound] = useState(0);
  const [shown, setShown] = useState(Math.max(0, phrases.findIndex((phrase, which) => !kept(phrase, answer.slots[which]))));
  const open = { choose: !written, keep: chosen !== null && phrases.length > 0, say: ready }, go = (next: Step) => { voice.stop(); setStep(next); };
  const last = index + 1 === count, onward = last ? "Passer à la répétition" : "Moment suivant";
  const slot = answer.slots[shown], done = phrases.length > 0 && kept(phrases[shown], slot), more = shown + 1 < phrases.length;
  const setSlot = (patch: Partial<Slot>) => onAnswer({ slots: answer.slots.map((one, which) => (which === shown ? { ...one, ...patch } : one)) as Answer["slots"] });
  const main = step === "choose"
    ? chosen !== null ? <Main icon={phrases.length ? PhrasesIcon : RecordIcon} onClick={() => go(phrases.length ? "keep" : "say")}>{phrases.length ? "Retenir l’expression" : "Le dire"}</Main> : <small role="status">{pending && answer.tried.length ? "Vérification…" : answer.tried.length ? "Essayez une autre façon" : "Choisissez ce que vous diriez"}</small>
    : step === "keep"
      ? done ? <Main icon={more ? PhrasesIcon : RecordIcon} onClick={() => (more ? setShown(shown + 1) : go("say"))}>{more ? "L’expression suivante" : "Le dire"}</Main> : <small>Remettez les mots dans l’ordre</small>
      : answer.said < 3
        ? <><SurfaceButton className={s.skip} onClick={onNext}>{last ? "Terminer" : "Passer"}</SurfaceButton><Main icon={RecordIcon} onClick={() => { voice.stop(); onAnswer({ said: Math.max(answer.said, round + 1) }); setRound(Math.min(2, round + 1)); }}>Je l’ai dit</Main></>
        : <Main icon={ContinueIcon} onClick={onNext}>{onward}</Main>;
  const steps = written ? null : <nav className={s.steps} aria-label="Les étapes de ce moment">{STEPS.map(({ id, label }) => <SurfaceButton key={id} disabled={!open[id]} aria-current={step === id ? "step" : undefined} data-done={(id === "choose" ? chosen !== null : id === "keep" ? ready : answer.said > 0) || undefined} onClick={() => go(id)}><span>{label}</span></SurfaceButton>)}</nav>;
  const work = (
    <>
      {step === "choose" && <ul className={s.ways} data-open={(chosen === null && !answer.tried.length) || undefined} role="radiogroup" aria-label="Comment le dire ?">{turn.options.map((option, position) => <Way key={option.french} option={option} position={position} tried={answer.tried.includes(position)} settled={chosen !== null} own={chosen === position} mine={mine} voice={voice} busy={pending || locked} onChoose={() => onAnswer({ tried: [...answer.tried, position] })} />)}</ul>}
      {step === "keep" && line && <Keep phrase={phrases[shown]} seed={index + shown * 100} slot={slot} own={line.french} ways={turn.options} place={phrases.length > 1 ? `${shown + 1} sur ${phrases.length}` : ""} mine={mine} voice={voice} onSlot={setSlot} />}
      {step === "say" && line && <Say line={line} round={round} onRound={setRound} said={answer.said} phrases={phrases.map((one) => one.french)} tip={tipFor(turn.sayIt, line.french)} word={word} mine={mine} voice={voice} />}
    </>
  );
  return { written, step, ready, line, main, steps, work, key: `${step}-${shown}`, stops: written ? [] : STEPS.map(({ id, label }) => ({ id, label, open: open[id], here: step === id, done: id === "choose" ? chosen !== null : id === "keep" ? ready : answer.said > 0, go: () => go(id) })) };
}

/** Find how to say it, keep its expression, say it. One thing at a time. */
export default function Turn(props: TurnProps) {
  const { turn, index, count, name, onBack, over, onAgain, onRepeat } = props, t = useTurn(props);
  if (over) return (
    <section className={s.turn} data-over="" aria-label="Apprendre, terminé">
      <div className={s.over}><i className="motion-mark"><ConfirmIcon size={iconSize.xl} aria-hidden="true" /></i><h2>Vos {count} répliques sont prêtes</h2><p>La suite : les redire après le modèle.</p></div>
      <footer className={s.foot}><div><SurfaceButton className={s.skip} onClick={onAgain}>Revoir depuis le début</SurfaceButton><Main icon={LoopIcon} onClick={onRepeat}>Répéter</Main></div></footer>
    </section>
  );
  return (
    <section className={s.turn} aria-label={`Moment ${index + 1} sur ${count}`}>
      {t.steps}
      <h2><QuotedText text={turn.intent || `Dites la réplique de ${name}`} />{!t.written && <small lang="en">{turn.cueEnglish}</small>}</h2>
      <div key={t.key} className={`${s.work} motion-fade-in`}>
        {t.work}
      </div>
      <footer className={s.foot}>
        {index > 0 ? <TooltipButton tooltip="Moment précédent" aria-label="Moment précédent" onClick={onBack}><BackIcon {...md} /></TooltipButton> : null}
        <b>{index + 1} / {count}</b>
        <div>{t.main}</div>
      </footer>
    </section>
  );
}

/** A tip about words your own way doesn't have would only confuse. */
const tipFor = (tip: string | undefined, line: string) => ([...(tip ?? "").matchAll(/«\s*(.+?)\s*»/gu)].every((one) => placeOf(line, one[1])) ? tip : undefined);

/** What to do next, at the end of the card's own foot. */
export function Main({ children, icon: Icon, disabled, onClick }: { children: ReactNode; icon: LucideIcon; disabled?: boolean; onClick: () => void }) {
  return <SurfaceButton className={s.main} disabled={disabled} onClick={onClick}>{children}<i><Icon size={iconSize.lg} aria-hidden="true" /></i></SurfaceButton>;
}

const Letter = ({ at, good }: { at: number; good: boolean }) => <i className={s.letter} data-good={good || undefined}>{"ABC"[at]}<em className="motion-mark">{good ? <CorrectIcon {...sm} /> : <WrongIcon {...sm} />}</em></i>;

/**
 * One way to say it. To choose: a tile. Then its verdict changes its whole shape, in its own place:
 * yours grows, the trap is struck out and steps back, the other good way stays, quieter.
 */
function Way({ option, position, tried, settled, own, mine, voice, busy, onChoose }: { option: Moment["options"][number]; position: number; tried: boolean; settled: boolean; own: boolean; mine: Speaker; voice: Voice; busy: boolean; onChoose: () => void }) {
  const [open, setOpen] = useState(false), [whole, setWhole] = useState(false), tools = <Marks id={`way-${position}`} french={option.french} english={option.english} by={mine} voice={voice} open={open} onEnglish={() => setOpen(!open)} />, english = open && <small lang="en" className="motion-unfold">{option.english}</small>;
  // What it is worth arrives from the server, once it is tried.
  if ((!tried && !settled) || option.fits === undefined) return <li data-look="tile"><AnswerRow letter={"ABC"[position]} number={position + 1} state={tried ? "picked" : "idle"} aria-disabled={busy || tried || undefined} onClick={() => { if (!busy && !tried) onChoose(); }}><French text={option.french} inRow />{english}</AnswerRow>{tools}</li>;
  const trap = option.fits === false, text = !own && !whole && option.french.length > 200 ? `${option.french.slice(0, option.french.lastIndexOf(" ", 120))}…` : option.french;
  return (
    <li data-look={trap ? "trap" : own ? "own" : "also"} className={own ? "motion-settle" : trap && tried && !settled ? "motion-sway" : undefined}>
      <Letter at={position} good={!trap} />
      <div>
        <b>{trap ? (tried ? "C’était un piège" : "Le piège") : own ? "Votre façon, bien dit" : "Naturel aussi"}</b>
        <p>{trap ? <del><FrenchWords text={text} context={option.french} /></del> : own && option.parts && option.parts.length > 1 ? option.parts.map((part) => <span key={part.french} className={s.part}><em>{part.role}</em><FrenchWords text={part.french} context={option.french} /></span>) : <FrenchWords text={text} context={option.french} />}{text !== option.french && <SurfaceButton className={s.more} onClick={() => setWhole(true)}>Lire en entier</SurfaceButton>}</p>
        {english}
        {option.note && <small role={tried ? "status" : undefined}><QuotedText text={option.note} /></small>}
      </div>
      {tools}
    </li>
  );
}

/** The sentence around a place in a text. */
function sentenceAt(text: string, from: number) {
  let start = 0;
  for (const one of text.match(/[^.!?…]+(?:[.!?…]+|$)\s*/gu) ?? [text]) { if (from < start + one.length) return one.trim(); start += one.length; }
  return text;
}

/** The expression, missing from a line that uses it, put back from its words on the tray below. */
function Keep({ phrase, seed, slot, own, ways, place, mine, voice, onSlot }: { phrase: SpeakingKeyPhrase; seed: number; slot: Slot; own: string; ways: Moment["options"]; place: string; mine: Speaker; voice: Voice; onSlot: (patch: Partial<Slot>) => void }) {
  const words = [...phrase.tiles, ...phrase.distractors], done = kept(phrase, slot), full = slot.tiles.length >= phrase.tiles.length;
  // Your own way may not use it: then the line that does.
  const line = [own, ...ways.filter((way) => way.fits !== false).map((way) => way.french)].find((text) => placeOf(text, phrase.french)) ?? "", full0 = placeOf(line, phrase.french);
  // In a long part, only the sentence that holds it: the rest would drown it.
  const shown = full0 && line.length > 200 ? sentenceAt(line, full0.from) : line, spot = placeOf(shown, phrase.french);
  const off = slot.tiles.filter((id, at) => words[id] !== phrase.tiles[at]).length;
  const gap = done
    ? <strong className="motion-settle">{spot ? shown.slice(spot.from, spot.to) : phrase.french}</strong>
    : <span className={full ? `${s.gap} motion-sway` : s.gap} key={full ? "full" : "open"}>{phrase.tiles.map((tile, at) => (at < slot.tiles.length ? <SurfaceButton key={at} data-off={(full && words[slot.tiles[at]] !== tile) || undefined} aria-label={`Retirer ${words[slot.tiles[at]]}`} onClick={() => onSlot({ tiles: slot.tiles.filter((_one, which) => which !== at) })}>{words[slot.tiles[at]]}</SurfaceButton> : <u key={at} />))}</span>;
  return (
    <div className={s.sheet} data-good={done || undefined}>
      <header>{done && <em className="motion-mark"><CorrectIcon {...md} /></em>}<b>{done ? (slot.shown ? "À retenir" : "Retrouvée") : "Que manque-t-il ?"}</b>{place && <small>{place}</small>}{line && line !== own && <small>Dans l’autre façon de le dire</small>}</header>
      <div className={s.read}><p className={s.line} data-big="" lang="fr">{spot ? <>{shown.slice(0, spot.from)}{gap}{shown.slice(spot.to)}</> : gap}</p><p className={s.meaning} lang={phrase.english ? "en" : undefined}>{phrase.english || (done ? "" : "L’expression clé de votre réplique")}{done && <Marks id="phrase" french={phrase.french} by={mine} voice={voice} open={false} onEnglish={() => undefined} />}</p></div>
      {!done && (
        <div className={s.tray}>
          <div role="group" aria-label="Mots disponibles">{speakingTiles(phrase, seed).map((tile) => <SurfaceButton key={tile.id} disabled={full || slot.tiles.includes(tile.id)} onClick={() => onSlot({ tiles: [...slot.tiles, tile.id] })}>{tile.text}</SurfaceButton>)}</div>
          <footer><small role="status">{full ? `${off} mot${off > 1 ? "s" : ""} à changer : touchez-${off > 1 ? "les" : "le"}.` : ""}</small>{slot.tiles.length > 0 && <SurfaceButton onClick={() => onSlot({ tiles: [] })}><RestartIcon {...md} />Recommencer</SurfaceButton>}<SurfaceButton onClick={() => onSlot({ shown: true })}><RevealIcon {...md} />Voir l’expression</SurfaceButton></footer>
        </div>
      )}
    </div>
  );
}

/** Your line, said three times: whole, then its key words, then nothing but its length. */
function Say({ line, round, onRound, said, phrases, tip, mine, voice, word }: { word?: number | null; line: Moment["options"][number]; round: number; onRound: (round: number) => void; said: number; phrases: string[]; tip?: string; mine: Speaker; voice: Voice }) {
  const [open, setOpen] = useState(false), parts = line.parts && line.parts.length > 1 ? line.parts : [{ role: "", french: line.french }];
  return (
    <div className={s.sheet}>
      <nav className={s.rounds} aria-label="Trois fois, avec de moins en moins de texte">{ROUNDS.map((label, which) => <SurfaceButton key={label} aria-current={round === which ? "step" : undefined} data-done={said > which || undefined} onClick={() => onRound(which)}><i>{said > which ? <CorrectIcon {...sm} /> : which + 1}</i>{label}</SurfaceButton>)}</nav>
      <div className={s.read}>
        {parts.map((part) => <p key={part.french} className={s.line} lang="fr">{part.role && <small>{part.role}</small>}{round === 0 && word !== undefined && voice.now?.key === "line" && voice.now.loud ? <Spoken text={part.french} phrases={phrases} word={word} /> : round === 0 ? <Lit text={part.french} context={line.french} phrases={phrases} /> : <Veiled text={part.french} phrases={round === 1 ? phrases : []} hints={round === 1} />}</p>)}
        <p className={s.meaning}><Marks id="line" french={line.french} english={line.english} by={mine} voice={voice} open={open} onEnglish={() => setOpen(!open)} />{open && <span lang="en" className="motion-unfold">{line.english}</span>}</p>
      </div>
      <p className={s.tip}><HintIcon {...md} /><span>{tip ? <QuotedText text={tip} /> : "Dites-la comme à une vraie personne."}</span><small>Rien n’est enregistré</small></p>
    </div>
  );
}

/** The words of a line, and which ones stay readable when only its key words do. */
export function wordsOf(text: string, phrases: string[], hints: boolean) {
  const spots = phrases.map((phrase) => placeOf(text, phrase)).filter((one) => one !== null), words = [...text.matchAll(/\S+/gu)].map((word) => ({ word: word[0], from: word.index }));
  return words.map(({ word, from }, index) => ({ word, from, key: spots.some((spot) => from < spot.to && from + word.length > spot.from), seen: hints && (index === 0 || /[.!?]$/u.test(words[index - 1].word) || (!spots.length && word.length > 6) || spots.some((spot) => from < spot.to && from + word.length > spot.from)) }));
}
/** A line being heard: its words light up with the voice. */
export const Spoken = ({ text, phrases, word }: { text: string; phrases: string[]; word: number | null }) => <span data-live="">{wordsOf(text, phrases, true).map((one, at) => <span key={one.from}><span data-key={one.key || undefined} data-lit={word === null || at <= word || undefined}>{one.word}</span> </span>)}</span>;
export function Veiled({ text, phrases, hints }: { text: string; phrases: string[]; hints: boolean }) {
  return wordsOf(text, phrases, hints).map(({ word, from, seen }) => <span key={from}>{seen ? word : <span className={s.veil} aria-hidden="true">{word}</span>} </span>);
}
