// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { playSound } from "@/lib/sound-effects";
import { useEffect, useRef, useState, type ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import AnswerRow from "@/components/ui/AnswerRow";
import ControlButton from "@/components/ui/ControlButton";
import { Brief, Face, Fold, Line, Reply, Thread } from "./CardParts";
import RepairCard, { isRepair } from "./RepairCard";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, ContinueIcon, ConversationIcon, CorrectIcon, HintIcon, NoteIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { moveKey, type AtelierProgress, type PublicMove, type PublicStep } from "@/lib/atelier/engine";
import type { GameBoard } from "@/lib/atelier/games";
import s from "./Atelier.module.css";
import { findWord } from "@/lib/atelier/find-word";

export { findWord };

export type PlayInput = { key: string; answer?: string; help?: boolean };
const BLANK = /_{2,}/u;


/** The sentence with the word it is about softly tinted. Every word keeps its hover. */
export function WordInSentence({ sentence, word }: { sentence: string; word?: string }) {
  const span = word ? findWord(sentence, word) : null;
  if (!span) return <French text={sentence} />;
  return (
    <>
      {span[0] > 0 && <French text={sentence.slice(0, span[0])} context={sentence} />}
      <mark className={s.wordMark}>
        <French text={sentence.slice(span[0], span[1])} context={sentence} />
      </mark>
      <French text={sentence.slice(span[1])} context={sentence} />
    </>
  );
}

/** A text with every one of the given words softly tinted where it appears. */
export function WordsInText({ text, words }: { text: string; words: string[] }) {
  const spans = words
    .map((word) => findWord(text, word))
    .filter((span): span is [number, number] => !!span)
    .sort((a, b) => a[0] - b[0])
    .filter((span, index, all) => index === 0 || span[0] >= all[index - 1][1]);
  const parts: ReactNode[] = [];
  let from = 0;
  spans.forEach(([start, end]) => {
    if (start > from) parts.push(<French key={`t${start}`} text={text.slice(from, start)} context={text} />);
    parts.push(
      <mark key={`m${start}`} className={s.wordMark}>
        <French text={text.slice(start, end)} context={text} />
      </mark>,
    );
    from = end;
  });
  if (from < text.length) parts.push(<French key="end" text={text.slice(from)} context={text} />);
  return <>{parts}</>;
}

/** Beyond this, a text is read as a paragraph: from the left, a size smaller. */
const LONG_TEXT = 170;
const ARTICLE = /^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/iu;
/**
 * The bank's words as they are shown. A gap after « sa » wants « compétence » and another « un prérequis »:
 * side by side, the bare words would tell which gap they go in, so then no word shows its article (the
 * sentence does, once it is filled).
 */
export function evenWords(words: string[]) {
  const nouns = words.filter((word) => !/^(?:se\s|s[’'])|(?:er|ir|re|oir)$/iu.test(word));
  const wearing = nouns.filter((word) => ARTICLE.test(word)).length;
  if (!wearing || wearing === nouns.length) return words;
  const bare = words.map((word) => word.replace(ARTICLE, ""));
  return new Set(bare.map((word) => word.toLocaleLowerCase("fr"))).size === words.length ? bare : words;
}
/** The app writes a gap's instruction, long until 22 Dec 2026: one short question, and the bank's rule apart. */
export function gapAsk(ask: string) {
  if (/^choisissez le mot qui manque/iu.test(ask)) return { ask: "Quel mot manque ?", rule: /un mot peut revenir/iu.test(ask) ? "Un mot peut revenir, et certains ne servent pas." : undefined };
  if (/^choisissez la forme qui convient/iu.test(ask)) return { ask: "Quelle forme convient ?" };
  return { ask };
}

/** The sentence with the word picked for its gap, before it is confirmed. */
function Pending({ text, word }: { text: string; word: string }) {
  const [before, after = ""] = text.split(BLANK);
  return (
    <>
      <French text={before} />
      <mark className={`${s.filling} motion-settle`}>{word}</mark>
      <French text={after} />
    </>
  );
}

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
 * An answer is saved when it is confirmed; it is marked, with its reason, only where `reveal` is on:
 * while the learner plays, nothing tells right from wrong until the correction at the end.
 */
/** Each answer is marked at once, so it is heard at once too: right or wrong, as in the quizzes. */
export function soundAnswer(input: PlayInput, progress: AtelierProgress) {
  const marked = progress.answers[input.key];
  if (marked && !input.help) playSound(marked.right ? "right" : "wrong");
}

export default function AtelierStepView({
  step,
  progress,
  board = "cards",
  speaks = false,
  before = [],
  plainWords = false,
  continueLabel = "Continuer",
  reveal = false,
  showContinue = true,
  hero,
  onPlay,
  onContinue,
}: {
  step: PublicStep;
  progress: AtelierProgress;
  board?: GameBoard;
  /** The step's label is a person and its text what they say. */
  speaks?: boolean;
  /** The turns already done in this game, for the boards that keep what was built. */
  before?: PublicStep[];
  /** No word help while the question is about the words themselves. */
  plainWords?: boolean;
  continueLabel?: string;
  /** Show right and wrong, the reasons and what each turn built: the correction. */
  reveal?: boolean;
  showContinue?: boolean;
  /** A word of the day that leads the card, large, and is tinted in its sentence. */
  hero?: string;
  onPlay: (input: PlayInput) => Promise<void>;
  onContinue: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The pick being sent, shown at once while the answer comes back.
  const [draft, setDraft] = useState<Record<string, string>>({});
  // Opened on an answered turn: nothing moves, nothing takes the focus.
  const [opened] = useState(() => Object.keys(progress.answers).length);
  const moving = Object.keys(progress.answers).length > opened;
  const given = (index: number) => progress.answers[moveKey(step.id, index)];
  // A gap is answered first: a question about the word would show it (moveOrder).
  const order = step.order ?? step.moves.map((_, index) => index);
  const current = order.find((index) => !given(index)) ?? -1;
  const done = current < 0;
  const next = useRef<HTMLDivElement>(null);
  const [doneAtOpen] = useState(() => step.moves.every((_, index) => progress.answers[moveKey(step.id, index)]));
  const send = async (input: PlayInput) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const last = !input.help && step.moves.every((_, index) => moveKey(step.id, index) === input.key || given(index));
    try {
      await onPlay(input);
      // Unmarked, the turn moves on as soon as its last answer is saved.
      if (!reveal && last) onContinue();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // A pick is the answer: it goes at once, no « Valider » (the user, 11 Dec 2026).
  const select = (key: string, value: string) => {
    if (busy || progress.answers[key]) return;
    setDraft((all) => ({ ...all, [key]: value }));
    void send({ key, answer: value });
  };
  useEffect(() => {
    if (!moving) return;
    if (done) next.current?.querySelector("button")?.focus({ preventScroll: true });
    next.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [done, current, moving]);

  const laneBoard = board === "film" || board === "witnesses";
  const typeIndex = step.moves.findIndex((move) => move.kind === "type");
  const typeKey = typeIndex >= 0 ? moveKey(step.id, typeIndex) : "";
  const repair = reveal && board === "message" && isRepair(step);
  const shown = repair ? [] : done ? order : order.slice(0, order.indexOf(current) + 1);
  return (
    <div className={s.step} data-atelier-step={step.id}>
      {hero && (
        <div className={s.hero}>
          <span className={s.heroWord}>
            <French text={hero} />
          </span>
          <PracticeAudioButton text={hero} label="Écouter" accessibleLabel={`Écouter ${hero}`} />
        </div>
      )}
      {repair && (
        <RepairCard
          step={step}
          before={before}
          found={given(0)}
          fixed={given(1)}
          picked={[draft[moveKey(step.id, 0)], draft[moveKey(step.id, 1)]]}
          disabled={busy}
          moving={moving}
          onPick={(index, value) => select(moveKey(step.id, index), value)}
        />
      )}
      {!repair && <Scene step={step} board={board} speaks={speaks} before={reveal ? before : []} done={reveal && done} plainWords={plainWords && !done} hero={hero} pending={typeIndex >= 0 && !given(typeIndex) ? draft[typeKey] : undefined} />}
      {shown.map((index) => {
        const move = step.moves[index];
        const key = moveKey(step.id, index);
        const answer = given(index);
        const choice = answer ? undefined : draft[key];
        const { ask, rule } = move.kind === "type" ? gapAsk(move.ask) : { ask: move.ask, rule: undefined };
        return (
          <section key={key} className={`${s.move} ${moving && index ? "motion-enter" : ""}`} aria-label={`Question ${index + 1}`}>
            <h3 className={s.ask}>
              <French text={hero && /^que veut dire .+ ici\s*\?$/iu.test(move.ask.trim()) ? "Ici, ce mot veut dire…" : ask} />
            </h3>
            {rule && !answer && <p className={`${t.meta} ${s.rule}`}>{rule}</p>}
            {laneBoard && index === 0 && move.options ? (
              <Lanes move={move} before={reveal ? before : []} step={step} board={board} reveal={reveal} answer={answer?.answer} selected={choice} disabled={busy} onPick={(value) => select(key, value)} />
            ) : move.kind === "choice" ? (
              <Choices list={move.options!} correct={reveal ? (move.correct as number | undefined) : undefined} reveal={reveal} picked={answer?.answer} selected={choice} moving={moving} plainWords={plainWords} active={index === current} disabled={busy} label={move.ask} onPick={(value) => select(key, String(value))} />
            ) : move.kind === "multi" ? (
              <Several move={move} reveal={reveal} answer={answer?.answer} disabled={busy} onSend={(value) => void send({ key, answer: value })} />
            ) : move.kind === "spot" ? (
              <Spot move={move} reveal={reveal} answer={answer?.answer} selected={choice} disabled={busy} onPick={(value) => select(key, String(value))} />
            ) : (
              <WordBank move={move} answer={answer?.answer} right={reveal ? answer?.right : undefined} reveal={reveal} selected={choice} disabled={busy} onPick={(value) => select(key, value)} />
            )}
            {answer && reveal && (
              <div className={`${s.feedback} ${moving ? "motion-fade-in" : ""}`} data-right={answer.right} role="status">
                <span className={s.verdict}>
                  {answer.right ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <WrongIcon size={iconSize.md} aria-hidden="true" />}
                  {answer.right ? (answer.helped ? "Juste, avec les choix" : "Juste") : "À revoir"}
                </span>
                {move.why && (
                  <p className={t.body}>
                    <French text={move.why} />
                  </p>
                )}
                {!answer.right && move.wrong?.[Number(answer.answer)] && (
                  <p className={t.body}>
                    <strong>Votre choix :</strong> <French text={move.wrong[Number(answer.answer)]} />
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      {/* A new sentence the turn led to; a filled gap is already shown in its own. */}
      {reveal && done && step.result && step.result !== step.text && !BLANK.test(step.text) && !step.audio && board !== "message" && step.moves.every((move) => !move.options?.includes(step.result!)) && (
        board === "locks" ? (
          <div className="motion-settle">
            <Reply text={step.result} />
          </div>
        ) : (
          <div className="motion-fade-in">
            <Brief icon={HintIcon} label="À retenir" text={step.result} />
          </div>
        )
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div ref={next} className={s.next}>
        {done && showContinue && (reveal || doneAtOpen) && (
          <ControlButton variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={onContinue}>
            {continueLabel}
          </ControlButton>
        )}
      </div>
    </div>
  );
}

/** What the turn is about, drawn as the game's own board. */
function Scene({ step, board, speaks, before, done, plainWords, hero, pending }: { step: PublicStep; board: GameBoard; speaks: boolean; before: PublicStep[]; done: boolean; plainWords: boolean; hero?: string; pending?: string }) {
  const read = (text: string): ReactNode => (plainWords ? text : hero ? <WordInSentence sentence={text} word={hero} /> : <French text={text} />);
  const lines = step.text.split("\n").filter((line) => line.trim());
  const history = before.filter((item) => item.result);
  // The finished sentence is the same one only when the gap was in it.
  const fills = BLANK.test(step.text);
  const sentence = done && fills ? <Filled text={step.text} result={step.result!} /> : pending && fills ? <Pending text={step.text} word={pending} /> : read(step.text);
  if (step.audio)
    return (
      <div className={s.card} data-stage>
        <PracticeAudioButton text={step.audio} label="Écouter la phrase" large />
        <p className={s.sentence}>{sentence}</p>
      </div>
    );
  if (lines.length === 2 && board !== "message" && !step.label)
    return (
      <div className={s.twins}>
        {lines.map((line, index) => (
          <div key={index} className={s.card} data-stage>
            <span className={t.label}><French text={index ? "Deuxième phrase" : "Première phrase"} /></span>
            <p className={s.sentence}>{read(line)}</p>
          </div>
        ))}
      </div>
    );
  if (board === "message") {
    const spot = step.moves[0]?.kind === "spot";
    return history.length || done || !spot ? (
      <div className={s.card}>
        <span className={t.label}><French text="Le message réparé" /></span>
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
  // The point's name is the word a gap looks for: it waits until the gap is answered. A person's name isn't.
  if (speaks && step.label && step.text) {
    const cast = [...new Set([...before, step].flatMap((item) => (item.label ? [item.label] : [])))];
    return (
      <>
        {board === "locks" && <Thread before={history} cast={cast} icon={ConversationIcon} />}
        <Line name={step.label} cast={cast} text={step.text}>
          {sentence}
        </Line>
      </>
    );
  }
  return (
    <>
      {board === "case" && history.length > 0 && (
        <Fold icon={NoteIcon} label="Votre carnet" count={history.length} open>
          <ul className={s.found}>
            {history.map((item) => (
              <li key={item.id}>
                <French text={item.result!} />
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {(step.text || step.label) && <div className={s.card} data-stage data-long={step.text.length > LONG_TEXT || undefined}>
        {step.label && !step.moves.some((move) => move.kind === "type" && move.answer === undefined) && <span className={t.label}><French text={step.label} /></span>}
        {step.text && <p className={s.sentence}>{sentence}</p>}
      </div>}
    </>
  );
}

/** The film's lanes, or the two witnesses: each keeps what was placed in it. */
function Lanes({ move, before, step, board, reveal, answer, selected, disabled, onPick }: { move: PublicMove; before: PublicStep[]; step: PublicStep; board: GameBoard; reveal: boolean; answer?: string; selected?: string; disabled: boolean; onPick: (value: string) => void }) {
  const placed = (lane: string) =>
    [...before, ...(answer === undefined || !reveal ? [] : [step])].filter((item) => {
      const first = item.moves[0];
      return typeof first.correct === "number" && first.options?.[first.correct] === lane;
    });
  return (
    <div className={s.lanes} role="group" aria-label={move.ask}>
      {move.options!.map((lane, index) => {
        const state = answer === undefined || !reveal ? "idle" : index === move.correct ? "right" : String(index) === answer ? "wrong" : "idle";
        return (
          <SurfaceButton key={lane} className={s.lane} data-state={state} aria-pressed={String(index) === (answer ?? selected)} disabled={disabled || answer !== undefined} onClick={() => onPick(String(index))}>
            <span className={s.laneName}>
              {board === "witnesses" && <Face name={lane} cast={move.options!} />}
              {lane}
            </span>
            {placed(lane).map((item) => (
              <span key={item.id} className={`${s.plan} ${item.id === step.id ? "motion-settle" : ""}`}>
                <French text={board === "film" && item.result ? item.result : item.text.replace(BLANK, "…")} inRow />
              </span>
            ))}
          </SurfaceButton>
        );
      })}
    </div>
  );
}

function Choices({ list, correct, reveal, picked, selected, moving, plainWords, active, disabled, label, onPick }: { list: string[]; correct?: number; reveal: boolean; picked?: string; selected?: string; moving: boolean; plainWords: boolean; active: boolean; disabled: boolean; label: string; onPick: (index: number) => void }) {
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
        const mine = String(index) === (answered ? picked : selected);
        return (
          <AnswerRow
            key={index}
            plain
            dim={reveal && answered && index !== correct && !mine}
            note={reveal && answered && mine ? "Votre réponse" : undefined}
            number={index + 1}
            state={!answered || !reveal ? (mine ? "picked" : "idle") : index === correct ? "right" : mine ? "wrong" : "idle"}
            settle={reveal && answered && mine && index === correct}
            checked={mine}
            moving={moving}
            // Locked rather than disabled once answered, so its words can still be looked up.
            disabled={disabled && !answered}
            aria-disabled={answered || undefined}
            onClick={(event) => {
              if (answered) return;
              // A word's popup is drawn elsewhere on the page, but its clicks still reach here.
              if (event.currentTarget.contains(event.target as Node)) onPick(index);
            }}
          >
            {plainWords && !answered ? option : <French text={option} inRow={!answered} />}
          </AnswerRow>
        );
      })}
    </div>
  );
}

function Several({ move, reveal, answer, disabled, onSend }: { move: PublicMove; reveal: boolean; answer?: string; disabled: boolean; onSend: (value: string) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  // The answer goes as soon as the number asked for is chosen.
  const toggle = (index: number) => {
    const next = picked.includes(index) ? picked.filter((item) => item !== index) : [...picked, index];
    setPicked(next);
    if (move.count && next.length === move.count) onSend([...next].sort().join(","));
  };
  const chosen = answer === undefined ? picked : answer.split(",").map(Number);
  const right = (move.correct as number[] | undefined) || [];
  return (
    <>
      <div className={s.words} role="group" aria-label={move.ask}>
        {move.options!.map((option, index) => {
          const on = chosen.includes(index);
          const state = answer === undefined || !reveal ? "idle" : right.includes(index) ? "right" : on ? "wrong" : "idle";
          return (
            <SurfaceButton
              key={option}
              className={s.word}
              aria-pressed={on}
              data-state={state}
              disabled={disabled || answer !== undefined}
              onClick={(event) => {
                // A word's popup is drawn elsewhere on the page, but its clicks still reach here.
                if (event.currentTarget.contains(event.target as Node)) toggle(index);
              }}
            >
              {state === "right" && <CorrectIcon size={iconSize.sm} aria-label="À garder" />}
              {state === "wrong" && <WrongIcon size={iconSize.sm} aria-label="À écarter" />}
              <French text={option} inRow />
              {state === "right" && !on && <span className={t.meta}>oublié</span>}
            </SurfaceButton>
          );
        })}
      </div>
      {answer === undefined &&
        (move.count ? (
          <span className={t.meta}>
            Choisissez-en {move.count}. · {picked.length} sur {move.count}
          </span>
        ) : (
          <div className={s.actions}>
            <ControlButton variant="primary" size="row" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={disabled || !picked.length} onClick={() => onSend([...picked].sort().join(","))}>
              Valider
            </ControlButton>
            <span className={t.meta}>Plusieurs réponses sont possibles.</span>
          </div>
        ))}
    </>
  );
}

function Spot({ move, reveal, answer, selected, disabled, onPick }: { move: PublicMove; reveal: boolean; answer?: string; selected?: string; disabled: boolean; onPick: (index: number) => void }) {
  return (
    <div className={s.spot} role="group" aria-label={move.ask}>
      {move.parts!.map((part, index) => (
        <SurfaceButton
          key={index}
          className={s.part}
          data-state={answer === undefined || !reveal ? "idle" : index === move.correct ? "found" : String(index) === answer ? "wrong" : "idle"}
          aria-pressed={String(index) === (answer ?? selected)}
          disabled={disabled || answer !== undefined}
          onClick={() => onPick(index)}
        >
          {part.trim()}
        </SurfaceButton>
      ))}
    </div>
  );
}

/** A gap filled from its word bank: nothing is typed. Picking puts the word in the sentence above. */
function WordBank({ move, answer, right, reveal, selected, disabled, onPick }: { move: PublicMove; answer?: string; right?: boolean; reveal: boolean; selected?: string; disabled: boolean; onPick: (value: string) => void }) {
  const all = move.choices || [];
  const shown = evenWords(all);
  // Marked, only what there is to compare stays: the learner's word and the right one.
  const choices = answer === undefined || !reveal ? all : all.filter((choice) => choice === answer || choice === move.answer);
  return (
    <div className={s.bank} data-marked={choices.length < all.length || undefined} role="radiogroup" aria-label="Les mots possibles">
      {choices.map((choice) => {
        const mine = choice === (answer ?? selected);
        const state = answer === undefined || !reveal ? (mine ? "picked" : "idle") : choice === move.answer ? "right" : mine && !right ? "wrong" : "idle";
        return (
          <SurfaceButton key={choice} className={s.bankWord} role="radio" aria-checked={mine} data-state={state} disabled={disabled || answer !== undefined} onClick={() => onPick(choice)}>
            {state === "right" && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}
            {state === "wrong" && <WrongIcon size={iconSize.sm} aria-hidden="true" />}
            {shown[all.indexOf(choice)]}
          </SurfaceButton>
        );
      })}
    </div>
  );
}
