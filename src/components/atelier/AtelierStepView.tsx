"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import AnswerRow from "@/components/ui/AnswerRow";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextField from "@/components/ui/TextField";
import { ConfirmIcon, ContinueIcon, CorrectIcon, HintIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { moveKey, type AtelierProgress, type PublicMove, type PublicStep } from "@/lib/atelier/engine";
import type { GameBoard } from "@/lib/atelier/games";
import s from "./Atelier.module.css";

export type PlayInput = { key: string; answer?: string; help?: boolean };
const ACCENTS = ["é", "è", "ê", "à", "ç", "ù", "î", "ô"];
const BLANK = /_{2,}/u;

/** The sentence with its gap filled, and what was added in evidence. */
function Filled({ text, result }: { text: string; result: string }) {
  const [before, after = ""] = text.split(BLANK);
  const tail = after.replace(/^\s*\([^)]*\)/u, "");
  if (!BLANK.test(text) || text.match(/_{2,}/gu)!.length > 1 || !result.startsWith(before) || !result.endsWith(tail) || result.length < before.length + tail.length)
    return <French text={result} />;
  return (
    <>
      <French text={before} context={result} />
      <mark className={`${s.added} motion-fade-in`}>
        <French text={result.slice(before.length, result.length - tail.length)} context={result} />
      </mark>
      <French text={tail} context={result} />
    </>
  );
}

/**
 * One turn of a game: what there is to read, then its one or two questions, one after the other.
 * An answer is marked at once, and says why. The first answer counts.
 */
export default function AtelierStepView({
  step,
  progress,
  board = "cards",
  before = [],
  plainWords = false,
  continueLabel = "Continuer",
  onPlay,
  onContinue,
}: {
  step: PublicStep;
  progress: AtelierProgress;
  board?: GameBoard;
  /** The turns already done in this game, for the boards that keep what was built. */
  before?: PublicStep[];
  /** No word help while the question is about the words themselves. */
  plainWords?: boolean;
  continueLabel?: string;
  onPlay: (input: PlayInput) => Promise<void>;
  onContinue: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Opened on an answered turn: nothing moves, nothing takes the focus.
  const [opened] = useState(() => Object.keys(progress.answers).length);
  const moving = Object.keys(progress.answers).length > opened;
  const given = (index: number) => progress.answers[moveKey(step.id, index)];
  const current = step.moves.findIndex((_, index) => !given(index));
  const done = current < 0;
  const next = useRef<HTMLDivElement>(null);
  const send = async (input: PlayInput) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onPlay(input);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!moving) return;
    if (done) next.current?.querySelector("button")?.focus({ preventScroll: true });
    next.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [done, current, moving]);

  const laneBoard = board === "film" || board === "witnesses";
  const shown = step.moves.slice(0, done ? undefined : current + 1);
  return (
    <div className={s.step} data-atelier-step={step.id}>
      <Scene step={step} board={board} before={before} done={done} plainWords={plainWords && !done} />
      {shown.map((move, index) => {
        const key = moveKey(step.id, index);
        const answer = given(index);
        return (
          <section key={key} className={`${s.move} ${moving && index ? "motion-enter" : ""}`} aria-label={`Question ${index + 1}`}>
            <h3 className={s.ask}>
              <French text={move.ask} />
            </h3>
            {laneBoard && index === 0 && move.options ? (
              <Lanes move={move} before={before} step={step} board={board} answer={answer?.answer} disabled={busy} onPick={(value) => void send({ key, answer: value })} />
            ) : move.kind === "choice" ? (
              <Choices list={move.options!} correct={move.correct as number | undefined} picked={answer?.answer} moving={moving} plainWords={plainWords} active={index === current} disabled={busy} label={move.ask} onPick={(value) => void send({ key, answer: String(value) })} />
            ) : move.kind === "multi" ? (
              <Several move={move} answer={answer?.answer} disabled={busy} onSend={(value) => void send({ key, answer: value })} />
            ) : move.kind === "spot" ? (
              <Spot move={move} answer={answer?.answer} disabled={busy} onPick={(value) => void send({ key, answer: String(value) })} />
            ) : (
              <Typed move={move} answer={answer?.answer} right={answer?.right} disabled={busy} onHelp={() => void send({ key, help: true })} onSend={(value) => void send({ key, answer: value })} />
            )}
            {answer && (
              <div className={`${s.feedback} ${moving ? "motion-fade-in" : ""}`} data-right={answer.right} role="status">
                <span className={s.verdict}>
                  {answer.right ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <WrongIcon size={iconSize.md} aria-hidden="true" />}
                  {answer.right ? (answer.helped ? "Juste, avec les choix" : answer.accents ? "Juste, attention aux accents" : "Oui") : "Pas cette fois"}
                  {move.kind === "type" && (!answer.right || answer.accents) && <span className={s.key}>{move.answer}</span>}
                </span>
                {move.why && (
                  <p className={t.body}>
                    <French text={move.why} />
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      {/* A new sentence the turn led to; a filled gap is already shown in its own. */}
      {done && step.result && step.result !== step.text && !BLANK.test(step.text) && !step.audio && board !== "message" && step.moves.every((move) => !move.options?.includes(step.result!)) && (
        <p className={`${s.result} motion-fade-in`}>
          <span className={t.label}>À retenir</span> <French text={step.result} />
        </p>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div ref={next} className={s.next}>
        {done && (
          <ControlButton variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={onContinue}>
            {continueLabel}
          </ControlButton>
        )}
      </div>
    </div>
  );
}

/** What the turn is about, drawn as the game's own board. */
function Scene({ step, board, before, done, plainWords }: { step: PublicStep; board: GameBoard; before: PublicStep[]; done: boolean; plainWords: boolean }) {
  const read = (text: string): ReactNode => (plainWords ? text : <French text={text} />);
  const lines = step.text.split("\n").filter((line) => line.trim());
  const history = before.filter((item) => item.result);
  // The finished sentence is the same one only when the gap was in it.
  const fills = BLANK.test(step.text);
  const sentence = done && fills ? <Filled text={step.text} result={step.result!} /> : read(step.text);
  if (step.audio)
    return (
      <div className={s.card}>
        <PracticeAudioButton text={step.audio} label="Écouter la phrase" large />
        <p className={s.sentence}>{sentence}</p>
      </div>
    );
  if (lines.length === 2 && board !== "message" && !step.label)
    return (
      <div className={s.twins}>
        {lines.map((line, index) => (
          <div key={index} className={s.card}>
            <span className={t.label}>{index ? "Deuxième phrase" : "Première phrase"}</span>
            <p className={s.sentence}>{read(line)}</p>
          </div>
        ))}
      </div>
    );
  if (board === "message") {
    const spot = step.moves[0]?.kind === "spot";
    return history.length || done || !spot ? (
      <div className={s.card}>
        <span className={t.label}>Le message réparé</span>
        <p className={s.message}>
          {history.map((item) => (
            <span key={item.id}>
              <French text={`${item.result} `} />
            </span>
          ))}
          {done ? (
            <mark className={s.added}>
              <French text={step.result!} />
            </mark>
          ) : (
            !spot && sentence
          )}
        </p>
      </div>
    ) : null;
  }
  const talk = board === "locks";
  return (
    <>
      {(board === "case" || talk) && history.length > 0 && (
        <details className={s.notes} open={board === "case"}>
          <summary className={t.label}>{talk ? "Ce que vous avez déjà dit" : "Votre carnet"}</summary>
          <ul>
            {history.map((item) => (
              <li key={item.id}>
                <French text={item.result!} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className={s.card}>
        {step.label && <span className={t.label}>{step.label}</span>}
        {step.text && <p className={s.sentence}>{sentence}</p>}
      </div>
    </>
  );
}

/** The film's lanes, or the two witnesses: each keeps what was placed in it. */
function Lanes({ move, before, step, board, answer, disabled, onPick }: { move: PublicMove; before: PublicStep[]; step: PublicStep; board: GameBoard; answer?: string; disabled: boolean; onPick: (value: string) => void }) {
  const placed = (lane: string) =>
    [...before, ...(answer === undefined ? [] : [step])].filter((item) => {
      const first = item.moves[0];
      return typeof first.correct === "number" && first.options?.[first.correct] === lane;
    });
  return (
    <div className={s.lanes} role="group" aria-label={move.ask}>
      {move.options!.map((lane, index) => {
        const state = answer === undefined ? "idle" : index === move.correct ? "right" : String(index) === answer ? "wrong" : "idle";
        return (
          <SurfaceButton key={lane} className={s.lane} data-state={state} aria-pressed={String(index) === answer} disabled={disabled || answer !== undefined} onClick={() => onPick(String(index))}>
            <span className={s.laneName}>{lane}</span>
            {placed(lane).map((item) => (
              <span key={item.id} className={`${s.plan} ${item.id === step.id ? "motion-settle" : ""}`}>
                {board === "film" && item.result ? item.result : item.text.replace(BLANK, "…")}
              </span>
            ))}
          </SurfaceButton>
        );
      })}
    </div>
  );
}

function Choices({ list, correct, picked, moving, plainWords, active, disabled, label, onPick }: { list: string[]; correct?: number; picked?: string; moving: boolean; plainWords: boolean; active: boolean; disabled: boolean; label: string; onPick: (index: number) => void }) {
  const answered = picked !== undefined;
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (!active || answered || disabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest?.("input, textarea, [contenteditable], [role=dialog]")) return;
      const index = Number(event.key) - 1;
      if (!Number.isInteger(index) || !list[index]) return;
      event.preventDefault();
      pick.current(index);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, answered, disabled, list]);
  return (
    <div className={s.choices} role="radiogroup" aria-label={label}>
      {list.map((option, index) => {
        const mine = String(index) === picked;
        return (
          <AnswerRow
            key={index}
            number={index + 1}
            state={!answered ? "idle" : index === correct ? "right" : mine ? "wrong" : "idle"}
            settle={mine && index === correct}
            checked={mine}
            moving={moving}
            disabled={disabled || answered}
            onClick={(event) => {
              // A word's popup is drawn elsewhere on the page, but its clicks still reach here.
              if (event.currentTarget.contains(event.target as Node)) onPick(index);
            }}
          >
            {plainWords && !answered ? option : <French text={option} inRow />}
          </AnswerRow>
        );
      })}
    </div>
  );
}

function Several({ move, answer, disabled, onSend }: { move: PublicMove; answer?: string; disabled: boolean; onSend: (value: string) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const chosen = answer === undefined ? picked : answer.split(",").map(Number);
  const right = (move.correct as number[] | undefined) || [];
  return (
    <>
      <div className={s.words} role="group" aria-label={move.ask}>
        {move.options!.map((option, index) => {
          const on = chosen.includes(index);
          const state = answer === undefined ? "idle" : right.includes(index) ? "right" : on ? "wrong" : "idle";
          return (
            <SurfaceButton
              key={option}
              className={s.word}
              aria-pressed={on}
              data-state={state}
              disabled={disabled || answer !== undefined}
              onClick={() => setPicked(on ? picked.filter((item) => item !== index) : [...picked, index])}
            >
              {state === "right" && <CorrectIcon size={iconSize.sm} aria-label="À garder" />}
              {state === "wrong" && <WrongIcon size={iconSize.sm} aria-label="À écarter" />}
              {option}
              {state === "right" && !on && <span className={t.meta}>oublié</span>}
            </SurfaceButton>
          );
        })}
      </div>
      {answer === undefined && (
        <div className={s.actions}>
          <ControlButton variant="primary" size="row" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={disabled || !picked.length} onClick={() => onSend([...picked].sort().join(","))}>
            Vérifier
          </ControlButton>
          <span className={t.meta}>Plusieurs réponses sont possibles.</span>
        </div>
      )}
    </>
  );
}

function Spot({ move, answer, disabled, onPick }: { move: PublicMove; answer?: string; disabled: boolean; onPick: (index: number) => void }) {
  return (
    <div className={s.spot} role="group" aria-label={move.ask}>
      {move.parts!.map((part, index) => (
        <SurfaceButton
          key={index}
          className={s.part}
          data-state={answer === undefined ? "idle" : index === move.correct ? "found" : String(index) === answer ? "wrong" : "idle"}
          aria-pressed={String(index) === answer}
          disabled={disabled || answer !== undefined}
          onClick={() => onPick(index)}
        >
          {part.trim()}
        </SurfaceButton>
      ))}
    </div>
  );
}

function Typed({ move, answer, right, disabled, onHelp, onSend }: { move: PublicMove; answer?: string; right?: boolean; disabled: boolean; onHelp: () => void; onSend: (value: string) => void }) {
  const [value, setValue] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const hintId = useId();
  const field = () => form.current?.querySelector("input");
  useEffect(() => {
    if (answer === undefined) form.current?.querySelector("input")?.focus({ preventScroll: true });
    // Only as the question opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (answer !== undefined)
    return (
      <p className={s.typed} data-right={right}>
        <span className={t.label}>Votre réponse</span> {answer}
      </p>
    );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) onSend(value.trim());
  };
  const insert = (letter: string) => {
    const input = field();
    const from = input?.selectionStart ?? value.length;
    const to = input?.selectionEnd ?? from;
    setValue(value.slice(0, from) + letter + value.slice(to));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(from + 1, from + 1);
    });
  };
  return (
    <form ref={form} className={s.form} onSubmit={submit}>
      <TextField label="Votre réponse" value={value} maxLength={120} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} lang="fr" aria-describedby={hintId} onChange={(event) => setValue(event.target.value)} />
      <div className={s.accents} role="group" aria-label="Lettres accentuées">
        {ACCENTS.map((letter) => (
          <SurfaceButton key={letter} className={s.accent} tabIndex={-1} aria-label={`Insérer ${letter}`} onClick={() => insert(letter)}>
            {letter}
          </SurfaceButton>
        ))}
      </div>
      {move.choices && (
        <div className={`${s.words} motion-fade-in`} role="group" aria-label="Choix possibles">
          {move.choices.map((choice) => (
            <SurfaceButton key={choice} className={s.word} data-state="idle" aria-pressed={value === choice} disabled={disabled} onClick={() => setValue(choice)}>
              {choice}
            </SurfaceButton>
          ))}
        </div>
      )}
      <div className={s.actions}>
        <ControlButton type="submit" variant="primary" size="row" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={disabled || !value.trim()}>
          Vérifier
        </ControlButton>
        {!move.choices && (
          <ControlButton variant="quiet" size="row" icon={<HintIcon size={iconSize.md} aria-hidden="true" />} disabled={disabled} onClick={onHelp}>
            Voir les choix
          </ControlButton>
        )}
        <span id={hintId} className={t.meta}>
          {move.choices ? "Votre réponse comptera comme aidée." : "Cherchez d’abord de mémoire."}
        </span>
      </div>
    </form>
  );
}
