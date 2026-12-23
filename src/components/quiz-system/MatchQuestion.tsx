// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { useGlide } from "@/lib/use-glide";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { UnlinkIcon } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { matchingPromptLabel } from "@/lib/practice-presentation";
import FormatStem, { French, FormatFeedback, MarkIcon } from "./FormatStem";
import { matchMark, type MatchAnswer, type MatchGrade, type MatchQuestionData } from "./formats";
import { SoundButton, SoundError, useSound } from "./quiz-sound";
import type { QuizQuestionContext } from "./QuizShell";
import { useQuizLook } from "./quiz-look";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<MatchQuestionData, MatchAnswer, MatchGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

const letter = (index: number) => String.fromCharCode(65 + index);

/**
 * Put each clue with its word. Choose a clue, then choose its word; the pair is shown on both
 * cards by number and letter, so colour never carries it. Click and choose only: no dragging.
 */
export default function MatchQuestion(props: Props) {
  const look = useQuizLook();
  if (look === "stage" && !props.revealed) return <MatchCouples {...props} />;
  return look !== "framed" ? <MatchSlots {...props} /> : <MatchCards {...props} />;
}

/**
 * The deck look (the user, 11 Dec 2026: "i want the option to move where i associate"): each clue
 * has a slot beside it; touching a word moves it into the open slot, touching a placed word takes
 * it back to the bank below.
 */
function MatchSlots({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const { lefts, rights } = question;
  const pairs = answer ?? {};
  const [chosen, setChosen] = useState<string | null>(null);
  const sound = useSound();
  const headingId = useId();
  const free = lefts.find((left) => pairs[left] === undefined);
  const open = locked ? undefined : chosen && lefts.includes(chosen) && pairs[chosen] === undefined ? chosen : free;
  const placed = new Set(Object.values(pairs));
  const paired = lefts.filter((left) => pairs[left] !== undefined).length;
  const clue = (left: string) => (question.leftLanguage === "fr" ? matchingPromptLabel(left) : left);
  const place = (right: string) => {
    if (locked || !open) return;
    setAnswer({ ...pairs, [open]: right });
    playSound("word-place");
    setChosen(null);
  };
  const take = (left: string) => {
    if (locked) return;
    const next = { ...pairs };
    delete next[left];
    setAnswer(next);
    setChosen(left);
  };
  const word = (text: string, language: string | undefined) =>
    language === "fr" ? <French text={text} context={question.prompt.text} clickToOpen={false} /> : text;
  return (
    <div className={s.question} data-format="match">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} splitSentence={false} />
      <div className={s.progressNote} aria-live="polite">
        {locked ? "Vos associations" : "Touchez un mot : il se place à côté de l’indice ouvert. Touchez-le à nouveau pour le reprendre."} · {paired} sur {lefts.length}
      </div>
      <div className={s.pairs} role="group" aria-label="Les associations">
        {lefts.map((left, index) => {
          const right = pairs[left];
          const mark = revealed ? matchMark(left, answer, grade?.pairs) : "none";
          const expected = mark === "wrong" ? grade?.pairs?.find((pair) => pair.left === left)?.right : undefined;
          return (
            <div key={left} className={s.pairRow} data-open={open === left || undefined} data-clue={index + 1}>
              <span className={s.pairClue}>
                <SurfaceButton
                  className={s.pairWord}
                  aria-pressed={open === left}
                  aria-disabled={locked || undefined}
                  onClick={() => (right === undefined ? !locked && setChosen(left) : take(left))}
                >
                  <span lang={question.leftLanguage}>{word(clue(left), question.leftLanguage)}</span>
                </SurfaceButton>
                {question.leftLanguage === "fr" && assist && <SoundButton sound={sound} id={`left-${index}`} text={clue(left)} name={`l’indice ${index + 1}`} />}
              </span>
              {right === undefined ? (
                <span className={s.slot}>{open === left ? "Son mot…" : ""}</span>
              ) : (
                <SurfaceButton
                  className={`${s.placed} motion-settle`}
                  data-state={mark}
                  aria-disabled={locked || undefined}
                  aria-label={locked ? `${clue(left)} : ${right}` : `Retirer ${right}`}
                  onClick={() => take(left)}
                >
                  {mark !== "none" && <MarkIcon mark={mark} />}
                  <span lang={question.rightLanguage}>{word(right, question.rightLanguage)}</span>
                </SurfaceButton>
              )}
              {expected && (
                <span className={`${s.note} ${s.pairNote} motion-fade-in`} data-clue-expected>
                  Bonne association : {expected}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!locked && placed.size < rights.length && (
        <div className={s.pairBank} role="group" aria-label="Les mots à placer">
          {rights.map((right) =>
            placed.has(right) ? null : (
              <SurfaceButton
                key={right}
                className={`${s.bankChip} motion-fade-in`}
                aria-disabled={!open || undefined}
                onClick={(event) => event.currentTarget.contains(event.target as Node) && place(right)}
              >
                <span lang={question.rightLanguage}>{word(right, question.rightLanguage)}</span>
              </SurfaceButton>
            ),
          )}
        </div>
      )}
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

/** The wide card: two lists, a clue and its word taking the same number and colour once they are together. */
function MatchCouples({ question, answer, setAnswer, locked, assist = true, englishAtStart = false }: Props) {
  const { lefts, rights } = question;
  const pairs = answer ?? {};
  const [chosen, setChosen] = useState<string | null>(null);
  const sound = useSound();
  const headingId = useId();
  const clue = (left: string) => (question.leftLanguage === "fr" ? matchingPromptLabel(left) : left);
  const open = locked ? undefined : chosen && lefts.includes(chosen) ? chosen : lefts.find((left) => pairs[left] === undefined);
  const paired = lefts.filter((left) => pairs[left] !== undefined).length;
  const word = (text: string, language: string | undefined) =>
    language === "fr" ? <French text={text} context={question.prompt.text} clickToOpen={false} /> : text;
  const press = (right: string) => {
    if (locked) return;
    const mine = lefts.find((left) => pairs[left] === right);
    const target = chosen ?? open;
    const next: MatchAnswer = {};
    for (const left of lefts) if (pairs[left] !== undefined && pairs[left] !== right) next[left] = pairs[left];
    // A word already placed comes back when its own clue is the one open, or when nothing else is.
    if (mine && (!target || target === mine)) {
      setAnswer(next);
      setChosen(mine);
      return;
    }
    if (!target) return;
    next[target] = right;
    setAnswer(next);
    setChosen(null);
  };
  return (
    <div className={s.question} data-format="match">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} splitSentence={false} />
      <p className="sr-only" aria-live="polite">{paired} sur {lefts.length}</p>
      <div className={s.couples}>
        <ul aria-label="Les indices">
          {lefts.map((left, index) => (
            <li key={left} data-pair={pairs[left] === undefined ? undefined : index % 6} data-clue={index + 1}>
              <SurfaceButton aria-pressed={open === left} aria-disabled={locked || undefined} aria-label={`Indice ${index + 1} : ${clue(left)}${pairs[left] === undefined ? "" : `, avec ${pairs[left]}`}`} onClick={() => !locked && setChosen(left)}>
                <i aria-hidden="true">{index + 1}</i>
                <b lang={question.leftLanguage}>{word(clue(left), question.leftLanguage)}</b>
              </SurfaceButton>
              {question.leftLanguage === "fr" && assist && <SoundButton sound={sound} id={`left-${index}`} text={clue(left)} name={`l’indice ${index + 1}`} />}
            </li>
          ))}
        </ul>
        <ul aria-label="Les mots à placer">
          {rights.map((right, index) => {
            const mine = lefts.findIndex((left) => pairs[left] === right);
            return (
              <li key={right} data-pair={mine < 0 ? undefined : mine % 6} data-word={letter(index)}>
                <SurfaceButton aria-disabled={locked || (!open && mine < 0) || undefined} aria-label={`Mot ${letter(index)} : ${right}${mine < 0 ? "" : `, avec l’indice ${mine + 1}`}`} onClick={() => press(right)}>
                  <i aria-hidden="true">{mine < 0 ? "" : mine + 1}</i>
                  <span lang={question.rightLanguage}>{word(right, question.rightLanguage)}</span>
                </SurfaceButton>
                {question.rightLanguage === "fr" && assist && <SoundButton sound={sound} id={`right-${index}`} text={right} name={`le mot ${letter(index)}`} />}
              </li>
            );
          })}
        </ul>
      </div>
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

function MatchCards({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const { lefts, rights } = question;
  const pairs = answer ?? {};
  const [chosen, setChosen] = useState<string | null>(null);
  const sound = useSound();
  const headingId = useId();
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;
  const firstFree = lefts.find((left) => pairs[left] === undefined);
  // The clue being worked on: the one chosen, or the first without a word yet.
  const active = locked ? undefined : chosen && lefts.includes(chosen) ? chosen : firstFree;
  const paired = lefts.filter((left) => pairs[left] !== undefined).length;
  const leftOf = (right: string) => lefts.find((left) => pairs[left] === right);

  const connect = (right: string) => {
    if (locked || !active) return;
    const next: MatchAnswer = {};
    for (const left of lefts) if (pairs[left] !== undefined && pairs[left] !== right) next[left] = pairs[left];
    next[active] = right;
    setAnswer(next);
    setChosen(null);
  };
  const unlink = (left: string) => {
    if (locked) return;
    const next = { ...pairs };
    delete next[left];
    setAnswer(next);
    setChosen(left);
  };
  const clue = (left: string) => (question.leftLanguage === "fr" ? matchingPromptLabel(left) : left);
  // Each matched word sits on its clue's row, so a pair reads across one line (the user, 1 Dec);
  // the words still free fill the other rows in their own order. Letters keep the original order.
  const free = rights.filter((right) => leftOf(right) === undefined);
  const placed = lefts.map((left) => pairs[left] ?? free.shift());
  const shown = [...placed.filter((right): right is string => right !== undefined), ...free];
  const words = useRef<HTMLDivElement>(null);
  useGlide(words, "[data-word]", shown.join("|"));
  // How many rows the two columns share (the stylesheet lays them out); set here, not inline,
  // since renderers carry no inline style.
  const columns = useRef<HTMLDivElement>(null);
  const rows = Math.max(lefts.length, rights.length);
  useLayoutEffect(() => {
    columns.current?.style.setProperty("--match-rows", String(rows));
  }, [rows]);

  return (
    <div className={s.question} data-format="match">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} splitSentence={false} />
      <div className={s.progressNote} aria-live="polite">
        {locked ? "Vos associations" : "Choisissez un indice, puis son mot."} · {paired} sur {lefts.length}
      </div>
      <div className={s.matchColumns} ref={columns}>
        <div role="group" aria-label="Les indices" className={s.matchColumn}>
          <div className={s.columnHeading}>Les indices</div>
          {lefts.map((left, index) => {
            const right = pairs[left];
            const mark = revealed ? matchMark(left, answer, grade?.pairs) : "none";
            const expected = mark === "wrong" ? grade?.pairs?.find((pair) => pair.left === left)?.right : undefined;
            const french = question.leftLanguage === "fr";
            return (
              <div key={left} className={s.cardRow} data-clue={index + 1}>
                <SurfaceButton
                  className={`${s.matchCard} ${mark === "wrong" && moving ? "motion-sway" : ""}`}
                  data-state={mark === "none" ? (active === left ? "active" : right !== undefined ? "picked" : "idle") : mark}
                  aria-pressed={active === left}
                  aria-disabled={locked || undefined}
                  aria-label={`Indice ${index + 1} : ${clue(left)}${right !== undefined ? `, avec ${right}` : ""}`}
                  onClick={() => !locked && setChosen(left)}
                >
                  <span className={s.cardKey} aria-hidden="true">
                    {mark === "none" ? index + 1 : <MarkIcon mark={mark} />}
                  </span>
                  <span className={s.cardText} lang={question.leftLanguage}>
                    {french ? <French text={clue(left)} context={question.prompt.text} clickToOpen={false} /> : clue(left)}
                  </span>
                  {right !== undefined && (
                    <span className={s.pairTag} aria-hidden="true">
                      {letter(rights.indexOf(right))}
                    </span>
                  )}
                </SurfaceButton>
                {((french && assist) || (right !== undefined && !locked)) && (
                  <ControlGroup bare aria-label={`Aides pour l’indice ${index + 1}`} className={`${s.tools} ${s.cardTools}`}>
                    {french && assist && <SoundButton sound={sound} id={`left-${index}`} text={clue(left)} name={`l’indice ${index + 1}`} />}
                    {right !== undefined && !locked && (
                      <ControlButton variant="icon" tooltip={`Dissocier l’indice ${index + 1}`} onClick={() => unlink(left)}>
                        <UnlinkIcon size={16} />
                      </ControlButton>
                    )}
                  </ControlGroup>
                )}
                {expected && (
                  <span className={`${s.note} ${s.cardNote} motion-fade-in`} data-clue-expected>
                    Bonne association : {expected}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div role="group" aria-label="Les mots" className={s.matchColumn} ref={words}>
          <div className={s.columnHeading}>Les mots</div>
          {shown.map((right) => {
            const index = rights.indexOf(right);
            const left = leftOf(right);
            const french = question.rightLanguage === "fr";
            return (
              <div key={right} id={`${headingId}-word-${index}`} className={s.cardRow} data-word={letter(index)}>
                <SurfaceButton
                  className={s.matchCard}
                  data-state={left !== undefined && !locked ? "picked" : "idle"}
                  aria-disabled={locked || !active || undefined}
                  aria-label={`Mot ${letter(index)} : ${right}${left !== undefined ? `, avec l’indice ${lefts.indexOf(left) + 1}` : ""}`}
                  onClick={() => connect(right)}
                >
                  <span className={s.cardKey} aria-hidden="true">
                    {letter(index)}
                  </span>
                  <span className={s.cardText} lang={question.rightLanguage}>
                    {french ? <French text={right} context={question.prompt.text} clickToOpen={false} /> : right}
                  </span>
                  {left !== undefined && (
                    <span className={s.pairTag} aria-hidden="true">
                      {lefts.indexOf(left) + 1}
                    </span>
                  )}
                </SurfaceButton>
                {french && assist && (
                  <ControlGroup bare aria-label={`Aides pour le mot ${letter(index)}`} className={`${s.tools} ${s.cardTools}`}>
                    <SoundButton sound={sound} id={`right-${index}`} text={right} name={`le mot ${letter(index)}`} />
                  </ControlGroup>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

export function MatchFeedback({ grade, answer, assist = true }: { grade: MatchGrade; answer: MatchAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={!!answer && Object.keys(answer).length > 0} assist={assist} />;
}
