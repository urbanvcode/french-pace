// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { WordInSentence, evenWords, gapAsk, type PlayInput } from "./AtelierStepView";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { speakerGender } from "@/components/flashcards/DialogueText";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import { SoundButton, useSound } from "@/components/quiz-system/quiz-sound";
import number from "@/components/quiz-system/StageNumber.module.css";
import { Seats } from "@/components/quiz-system/StageBody";
import AnswerRow from "@/components/ui/AnswerRow";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, ContinueIcon, CorrectIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { moveKey, type AtelierProgress, type PublicMove, type PublicStep } from "@/lib/atelier/engine";
import type { GameBoard } from "@/lib/atelier/games";
import s from "./WorkshopQuestion.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const BLANK = /_{2,}/u;
type Answer = AtelierProgress["answers"][string] | undefined;
const Face = ({ name, cast }: { name: string; cast: string[] }) => <span className={s.face}><ListeningAvatar seed={name} gender={speakerGender(name, Math.max(0, cast.indexOf(name)))} small /></span>;

/** A sentence with its gap: empty, holding the word just picked, or mended. */
function Phrase({ text, fill, move, answer, hero }: { text: string; fill?: string; move?: PublicMove; answer?: Answer; hero?: string }) {
  if (!BLANK.test(text)) return hero ? <WordInSentence sentence={text} word={hero} /> : <French text={text} />;
  const [before, ...rest] = text.split(BLANK), after = rest.join(" … ").replace(answer ? /^\s*\([^)]*\)/u : /^$/u, "");
  const right = move?.kind === "type" ? move.answer : move?.options?.[move.correct as number];
  return (
    <>
      <French text={before} context={text} />
      {answer && right ? (
        <span className={s.mend} data-wrong={!answer.right || undefined}>{!answer.right && <del>{move?.kind === "type" ? answer.answer : move?.options?.[Number(answer.answer)]}</del>}<strong>{right}</strong></span>
      ) : <span className={s.slot} data-full={fill ? "" : undefined}>{fill ?? "\u00a0"}</span>}
      <French text={after} context={text} />
    </>
  );
}

/** What the turn is about, drawn as its game's own board. */
function Board({ step, board, before, cast, fill, gapAt, answers, hero }: { step: PublicStep; board: GameBoard; before: PublicStep[]; cast: string[]; fill?: string; gapAt: number; answers: Answer[]; hero?: string }) {
  const gap = gapAt >= 0 ? step.moves[gapAt] : undefined;
  const text = <Phrase text={step.text} fill={fill} move={gap} answer={gapAt >= 0 ? answers[gapAt] : undefined} hero={hero} />;
  const lines = step.text.split("\n").filter((line) => line.trim());
  const done = before.filter((item) => item.result);
  if (step.audio) return <div className={s.audio}><PracticeAudioButton text={step.audio} label="Écouter la phrase" large /><p>{text}</p></div>;
  if (lines.length === 2 && !step.label) return <div className={s.twins}>{lines.map((line, index) => <p key={index}><i>{index + 1}</i><span><French text={line} /></span></p>)}</div>;
  if (board === "locks") return (
    <ol className={s.talk} data-thread>
      {done.slice(-2).map((item) => [<li key={`${item.id}a`}><Face name={item.label ?? ""} cast={cast} /><p><French text={item.text} /></p></li>, <li key={`${item.id}b`} data-me><p><French text={item.result!} /></p></li>])}
      <li data-now><Face name={step.label ?? ""} cast={cast} /><p><b>{step.label}</b><French text={step.text} /></p><PracticeAudioButton text={step.text} label="Écouter" accessibleLabel={`Écouter ${step.label}`} /></li>
    </ol>
  );
  if (step.label && cast.includes(step.label) && board === "cards") return <ol className={s.talk}><li data-now><Face name={step.label} cast={cast} /><p><b>{step.label}</b>{text}</p><PracticeAudioButton text={step.text} label="Écouter" accessibleLabel={`Écouter ${step.label}`} /></li></ol>;
  return (
    <>
      {step.text && <p className={s.sheet} data-long={step.text.length > 170 || undefined}>{step.label && !(gap && !answers[gapAt]) && board !== "cards" && <b>{step.label}</b>}{text}</p>}
      {board === "case" && done.length > 0 && <div className={s.notebook}><b>Votre carnet</b><ol>{done.map((item) => <li key={item.id}><French text={item.result!} /></li>)}</ol></div>}
    </>
  );
}

/** Repairing a message: the words are touched in the letter itself, and mended there. */
function Letter({ step, before, answers, picked, disabled, onPick }: { step: PublicStep; before: PublicStep[]; answers: Answer[]; picked?: string; disabled: boolean; onPick: (value: string) => void }) {
  const [spot, fix] = step.moves, [found, fixed] = answers;
  return (
    <div className={s.letter}>
      {before.some((item) => item.result) && <p><French text={before.map((item) => item.result).filter(Boolean).join(" ")} /></p>}
      <p data-now>
        {spot.parts!.map((part, index) => {
          const word = part.trim(), at = part.indexOf(word), wrap = (node: ReactNode) => <span key={index}>{part.slice(0, at)}{node}{part.slice(at + word.length)}</span>;
          if (!found) return wrap(<SurfaceButton aria-pressed={picked === String(index)} disabled={disabled} onClick={() => onPick(String(index))}>{word}</SurfaceButton>);
          if (index !== spot.correct) return <span key={index} data-missed={(!found.right && String(index) === found.answer) || undefined}><French text={part} /></span>;
          return wrap(fixed ? <span className={s.mend} data-wrong><del>{word}</del><strong>{fix.answer}</strong></span> : <mark>{word}</mark>);
        })}
      </p>
    </div>
  );
}

/** The film's lanes, or the two witnesses: each keeps what was placed in it. */
function Lanes({ move, step, before, board, answer, picked, disabled, onPick }: { move: PublicMove; step: PublicStep; before: PublicStep[]; board: GameBoard; answer: Answer; picked?: string; disabled: boolean; onPick: (value: string) => void }) {
  const placed = (lane: string) => [...before, ...(answer ? [step] : [])].filter(({ moves: [first] }) => typeof first.correct === "number" && first.options?.[first.correct] === lane);
  return (
    <ul className={s.lanes} data-board={board} aria-label={move.ask}>
      {move.options!.map((lane, index) => (
        <li key={lane}>
          <SurfaceButton aria-pressed={String(index) === (answer?.answer ?? picked)} disabled={disabled || !!answer} data-state={!answer ? undefined : index === move.correct ? "right" : String(index) === answer.answer ? "wrong" : undefined} onClick={() => onPick(String(index))}>
            {board === "witnesses" ? <Face name={lane} cast={move.options!} /> : <i>{index + 1}</i>}
            <b>{lane}</b>
            {answer && index === move.correct && <CorrectIcon {...md} />}{answer && !answer.right && String(index) === answer.answer && <WrongIcon {...md} />}
            {placed(lane).map((item) => <span key={item.id} data-new={item.id === step.id || undefined}><French text={item.result ?? item.text.replace(BLANK, "…")} /></span>)}
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}

/** Several to keep: the answer goes as soon as the number asked for is chosen. */
function Several({ move, answer, disabled, onSend }: { move: PublicMove; answer: Answer; disabled: boolean; onSend: (value: string) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const chosen = answer ? answer.answer.split(",").map(Number) : picked, right = (move.correct as number[] | undefined) ?? [];
  const toggle = (index: number) => {
    const next = picked.includes(index) ? picked.filter((one) => one !== index) : [...picked, index];
    setPicked(next);
    if (move.count && next.length === move.count) onSend([...next].sort().join(","));
  };
  return (
    <div className={s.several} role="group" aria-label={move.ask}>
      {move.options!.map((option, index) => {
        const on = chosen.includes(index), state = !answer ? undefined : right.includes(index) ? "right" : on ? "wrong" : "rest";
        return <SurfaceButton key={option} aria-pressed={on} data-state={state} disabled={disabled || !!answer} onClick={() => toggle(index)}><i>{state === "right" ? <CorrectIcon {...md} /> : state === "wrong" ? <WrongIcon {...md} /> : on ? <ConfirmIcon {...md} /> : null}</i><span><French text={option} inRow={!answer} />{state === "right" && !on && <small>Oublié</small>}</span></SurfaceButton>;
      })}
      {!answer && <p>{move.count ? `Choisissez-en ${move.count} · ${picked.length} sur ${move.count}` : "Plusieurs réponses sont possibles."}{!move.count && <ControlButton variant="primary" size="row" icon={<ConfirmIcon {...md} />} disabled={!picked.length} onClick={() => onSend([...picked].sort().join(","))}>Valider</ControlButton>}</p>}
    </div>
  );
}

/** One question of a turn: its answers while it is open, then every answer in its own place. */
function Move({ step, move, index, board, before, answer, picked, disabled, last, full, onPick }: { step: PublicStep; move: PublicMove; index: number; board: GameBoard; before: PublicStep[]; answer: Answer; picked?: string; disabled: boolean; /** The question just answered, or a correction: shown whole. */ last: boolean; full: boolean; onPick: (value: string) => void }) {
  const sound = useSound();
  const list = move.options ?? move.choices ?? [], shown = move.kind === "type" ? evenWords(list) : list;
  const mine = (option: number) => (move.kind === "type" ? list[option] === answer?.answer : String(option) === answer?.answer);
  const right = (option: number) => (move.kind === "type" ? list[option] === move.answer : option === move.correct);
  useEffect(() => {
    if (answer || disabled || move.kind === "multi" || move.kind === "spot") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest?.("input, textarea, [role=dialog]")) return;
      const at = Number(event.key) - 1;
      if (Number.isInteger(at) && list[at]) onPick(move.kind === "type" ? list[at] : String(at));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const lanes = (board === "film" || board === "witnesses") && index === 0 && !!move.options;
  if (move.kind === "spot") return answer ? <Why right={answer.right} text={move.why} /> : null;
  if (lanes) return <><Lanes move={move} step={step} before={before} board={board} answer={answer} picked={picked} disabled={disabled} onPick={onPick} />{answer && last && <Why right={answer.right} text={move.why} own={move.wrong?.[Number(answer.answer)]} />}</>;
  if (move.kind === "multi") return <><Several move={move} answer={answer} disabled={disabled} onSend={onPick} />{answer && <Why right={answer.right} text={move.why} />}</>;
  if (answer) {
    // A question already right makes room for the next one: only its answer stays.
    const kept = list.flatMap((text, at) => (full || (last && list.length <= 4) || (last && (mine(at) || right(at))) || (!last && (mine(at) || right(at))) ? [{ text: shown[at], yours: mine(at), correct: right(at), reason: right(at) ? null : mine(at) ? (move.wrong?.[at] ?? null) : null }] : []));
    if (!last && answer.right) return <p className={s.kept}><CorrectIcon {...md} /><span><French text={move.kind === "type" ? (move.answer ?? "") : list[move.correct as number]} /></span></p>;
    return <><Seats body={{ kind: "choice", options: kept } as never} sound={sound} empty="Sans réponse" /><Why right={answer.right} text={move.why} /></>;
  }
  const short = move.kind === "type" || list.every((one) => one.length < 26);
  return (
    <div className={s.answers} data-short={short || undefined} role="radiogroup" aria-label={move.ask}>
      {list.map((option, at) => (
        <div key={at} className="motion-enter" style={{ ["--motion-order" as string]: at }}>
          <AnswerRow letter={"ABCDEFGHIJ"[at]} plain number={at + 1} state={picked === (move.kind === "type" ? option : String(at)) ? "picked" : "idle"} checked={picked === (move.kind === "type" ? option : String(at))} disabled={disabled} onClick={(event) => event.currentTarget.contains(event.target as Node) && onPick(move.kind === "type" ? option : String(at))}><French text={shown[at]} inRow /></AnswerRow>
          <SoundButton sound={sound} id={`${move.ask}-${at}`} text={shown[at]} name={`la réponse ${"ABCDEFGHIJ"[at]}`} />
        </div>
      ))}
    </div>
  );
}
const Why = ({ right, text, own }: { right: boolean; text?: string; own?: string }) => (
  <div className={s.why} role="status"><b data-right={right}>{right ? <CorrectIcon {...md} /> : <WrongIcon {...md} />}{right ? "Juste" : "À revoir"}</b>{text && <p><French text={text} /></p>}{own && !right && <p><French text={own} /></p>}</div>
);

/** One turn of the workshop: its board and what is asked on the left, the answers on the right. */
export default function Question({ step, at, round, progress, board = "cards", cast, before = [], hero, brief, full = false, action = "Continuer", onPlay, onContinue }: {
  step: PublicStep; at: number; round: string; progress: AtelierProgress; board?: GameBoard; cast: string[]; before?: PublicStep[]; hero?: string; brief?: ReactNode;
  /** A correction: every question shown whole, and nothing to continue to. */
  full?: boolean; action?: string; onPlay: (input: PlayInput) => Promise<void>; onContinue?: () => void;
}) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const next = useRef<HTMLDivElement>(null);
  const answers = step.moves.map((_, index) => progress.answers[moveKey(step.id, index)]);
  const order = step.order ?? step.moves.map((_, index) => index), current = order.find((index) => !answers[index]) ?? -1, done = current < 0;
  const asked = current >= 0 ? current : order[order.length - 1], open = order.slice(0, done ? undefined : order.indexOf(current) + 1);
  const last = done ? order[order.length - 1] : order[order.indexOf(current) - 1];
  const gapAt = BLANK.test(step.text) ? step.moves.findIndex((move) => move.kind === "type" || (move.kind === "choice" && !/pourquoi|quoi la phrase|où va|qui parle/iu.test(move.ask))) : -1;
  const pick = (index: number, value: string) => {
    const key = moveKey(step.id, index);
    if (answers[index] || picked[key]) return;
    setPicked((all) => ({ ...all, [key]: value }));
    setError("");
    // The word is seen in its place for an instant before it is marked. One that can't be saved is given back.
    window.setTimeout(() => void onPlay({ key, answer: value }).catch((cause: Error) => {
      setPicked((all) => Object.fromEntries(Object.entries(all).filter(([one]) => one !== key)));
      setError(cause.message);
    }), 220);
  };
  const gapPick = gapAt >= 0 ? picked[moveKey(step.id, gapAt)] : undefined, gapMove = gapAt >= 0 ? step.moves[gapAt] : undefined;
  const repair = board === "message" && step.moves[0].kind === "spot";
  const ask = hero && /^que veut dire/iu.test(step.moves[asked].ask) ? "Ici, ce mot veut dire…" : gapAsk(step.moves[asked].ask);
  const title = typeof ask === "string" ? ask : ask.ask, rule = typeof ask === "string" ? undefined : ask.rule;
  useEffect(() => { if (done && !full && Object.keys(picked).length) next.current?.querySelector("button")?.focus({ preventScroll: true }); }, [done, full, picked]);
  return (
    <div className={s.split} data-board={board} data-atelier-step={step.id}>
      <div className={s.ask}>
        <p className={number.number}><strong>{at + 1}</strong><span>{round}</span></p>
        {brief}
        {hero && <h2 className={s.hero} style={{ ["--longest" as string]: Math.max(...hero.split(/[\s-]+/u).map((part) => part.length)) }}><French text={hero} /><PracticeAudioButton text={hero} label="Écouter" accessibleLabel={`Écouter ${hero}`} /></h2>}
        {!hero && <h2 key={title} className="motion-fade-in">{BLANK.test(title) ? <Phrase text={title} fill={picked[moveKey(step.id, asked)]} move={step.moves[asked]} answer={answers[asked]} /> : <French text={repair && !answers[0] ? "Touchez les mots qui ne vont pas." : repair && !answers[1] ? "Remplacer par…" : title} />}</h2>}
        {rule && !done && <small>{rule}</small>}
        {repair ? <Letter step={step} before={before} answers={answers} picked={picked[moveKey(step.id, 0)]} disabled={!!answers[0]} onPick={(value) => pick(0, value)} />
          : <Board step={step} board={board} before={before} cast={cast} gapAt={gapAt} answers={answers} hero={hero} fill={gapPick === undefined ? undefined : gapMove?.kind === "type" ? gapPick : gapMove?.options?.[Number(gapPick)]} />}
      </div>
      <div className={s.work}>
        {hero && <h3><French text={title} /></h3>}
        {open.map((index) => <Move key={index} step={step} move={step.moves[index]} index={index} board={board} before={before} answer={answers[index]} picked={picked[moveKey(step.id, index)]} disabled={!!picked[moveKey(step.id, index)] && !answers[index]} last={index === last} full={full} onPick={(value) => pick(index, value)} />)}
        {done && step.result && step.result !== step.text && !BLANK.test(step.text) && board !== "message" && !step.moves.some((move) => move.options?.includes(step.result!)) && <p className={s.made}><French text={step.result} /></p>}
        {error && <p className={s.error} role="alert">{error}</p>}
        {done && onContinue && <div ref={next} className={s.next}><ControlButton variant="primary" size="row" className={s.main} icon={<ContinueIcon {...md} />} onClick={onContinue}>{action}</ControlButton></div>}
      </div>
    </div>
  );
}
