// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import AnswerRow from "@/components/ui/AnswerRow";
import { useQuizLook } from "./quiz-look";
import { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { speakerGender } from "@/components/flashcards/DialogueText";
import FormatStem, { FormatFeedback, MarkIcon } from "./FormatStem";
import { gapMark, type GapTextAnswer, type GapTextGrade, type GapTextQuestionData } from "./formats";
import { SoundButton, SoundError, useSound } from "./quiz-sound";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<GapTextQuestionData, GapTextAnswer, GapTextGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

const MARKER = /(\{\{[a-zA-Z0-9_-]+\}\})/g;
const HAS_MARKER = /\{\{[a-zA-Z0-9_-]+\}\}/;
const markerId = (part: string) => part.match(/^\{\{([a-zA-Z0-9_-]+)\}\}$/)?.[1];

/**
 * Fill the gaps of a conversation, a message or a text. The gaps sit in the text as buttons; the
 * one being worked on shows its choices underneath, as numbered rows. Click and choose only.
 * Digits 1 to 4 choose inside those rows, so the shell's number keys need no answer-key function.
 */
export default function GapTextQuestion({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const { gaps, turns } = question;
  const layout = question.layout ?? "conversation";
  const picks = answer ?? {};
  const [editing, setEditing] = useState<string | null>(null);
  const [english, setEnglish] = useState(englishAtStart);
  const sound = useSound();
  const stage = useQuizLook() === "stage";
  const deckLook = useQuizLook() !== "framed";
  const baseId = useId();
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const refocus = useRef(false);
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;

  const firstOpen = gaps.find((gap) => picks[gap.id] === undefined);
  const active = locked ? undefined : gaps.find((gap) => gap.id === editing) ?? firstOpen ?? gaps[gaps.length - 1];
  const activeIndex = active ? gaps.indexOf(active) : -1;
  const done = gaps.filter((gap) => picks[gap.id] !== undefined).length;
  const names = question.speakerNames;

  // After a choice moves the panel to the next gap, the keyboard goes with it.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    rows.current[0]?.focus();
  }, [active?.id]);

  const choose = (index: number) => {
    if (locked || !active || index < 0 || index >= active.options.length) return;
    const next = { ...picks, [active.id]: index };
    const following = gaps.find((gap) => next[gap.id] === undefined);
    refocus.current = !!following && following.id !== active.id;
    setEditing(following?.id ?? active.id);
    setAnswer(next);
  };

  const onPanelKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !active) return;
    if (/^[1-4]$/.test(event.key)) {
      if (Number(event.key) > active.options.length) return;
      event.preventDefault();
      choose(Number(event.key) - 1);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const from = rows.current.findIndex((row) => row === event.target);
    if (from < 0) return;
    event.preventDefault();
    const to = (from + (event.key === "ArrowDown" ? 1 : -1) + active.options.length) % active.options.length;
    rows.current[to]?.focus();
  };

  const gapButton = (id: string) => {
    const gap = gaps.find((item) => item.id === id);
    if (!gap) return null;
    const position = gaps.indexOf(gap) + 1;
    const index = picks[id];
    const mark = revealed ? gapMark(id, answer, grade?.correct) : "none";
    return (
      <SurfaceButton
        key={id}
        className={`${s.gap} ${mark === "wrong" && moving ? "motion-sway" : ""}`}
        data-gap={position}
        data-state={mark === "none" ? (active?.id === id ? "active" : index !== undefined ? "picked" : "idle") : mark}
        aria-label={`Lacune ${position}${index !== undefined ? ` : ${gap.options[index]}` : ""}`}
        aria-current={active?.id === id ? "step" : undefined}
        aria-disabled={locked || undefined}
        onClick={() => !locked && setEditing(id)}
      >
        {mark !== "none" && <MarkIcon mark={mark} size={13} />}
        <span>{index !== undefined ? gap.options[index] : position}</span>
      </SurfaceButton>
    );
  };

  /** One line of French, with a button where each gap is. */
  const line = (text: string, id: string) =>
    text.split(MARKER).map((part, index) => {
      const gapId = markerId(part);
      if (gapId) return <Fragment key={index}>{gapButton(gapId)}</Fragment>;
      return part ? (
        <GrammarInteractiveText key={`${id}-${index}`} text={part} contextText={text.replace(MARKER, "…")} wordTabStops={false} />
      ) : null;
    });
  /** The English line, with a plain number where each gap is, as the gap's own button shows it. */
  const englishLine = (text: string) =>
    text.replace(MARKER, (marker) => {
      const gapId = markerId(marker);
      const position = gaps.findIndex((gap) => gap.id === gapId) + 1;
      return position ? `(${position})` : "…";
    });
  const hearable = (text: string) => (HAS_MARKER.test(text) ? "" : text);

  const turnsView =
    layout === "conversation" ? (
      <div className={s.turns}>
        {turns.map((turn, index) => {
          const name = names?.[turn.speaker] || `Interlocuteur ${turn.speaker}`;
          const spoken = hearable(turn.french);
          return (
            <div key={index} className={`${s.turn} ${turn.speaker === "B" ? s.turnRight : ""}`} data-turn={index + 1}>
              {stage ? (
                <ListeningAvatar seed={name} gender={speakerGender(name, turn.speaker === "B" ? 1 : 0)} small />
              ) : (
                <span className={s.avatar} aria-hidden="true">
                  {names ? name.charAt(0).toLocaleUpperCase("fr") : turn.speaker}
                </span>
              )}
              <div className={s.bubble}>
                <span className={s.speakerName}>{name}</span>
                <p lang="fr" className={s.turnText}>
                  {line(turn.french, `t${index}`)}
                </p>
                {english && assist && (
                  <p lang="en" className={`${s.turnEnglish} motion-fade-in`}>
                    {englishLine(turn.english)}
                  </p>
                )}
              </div>
              {assist && spoken && (
                <ControlGroup bare aria-label={`Aides pour la réplique ${index + 1}`} className={`${s.tools} ${s.turnTools}`}>
                  <SoundButton sound={sound} id={`turn-${index}`} text={spoken} name={`la réplique ${index + 1}`} />
                </ControlGroup>
              )}
            </div>
          );
        })}
      </div>
    ) : (
      <article className={`${s.document} ${layout === "message" ? s.message : ""}`} aria-label={layout === "message" ? "Le message" : question.title || "Le texte"}>
        {layout === "message" && names ? (
          <header className={s.documentHeader}>
            <span>
              <small>De</small> {names.A}
            </span>
            <span>
              <small>À</small> {names.B}
            </span>
          </header>
        ) : question.title ? (
          <h3 className={s.documentTitle}>{question.title}</h3>
        ) : null}
        {turns.map((turn, index) => (
          <div key={index} className={s.paragraph}>
            <p lang="fr" className={s.turnText}>
              {line(turn.french, `p${index}`)}
            </p>
            {english && assist && (
              <p lang="en" className={`${s.turnEnglish} motion-fade-in`}>
                {englishLine(turn.english)}
              </p>
            )}
          </div>
        ))}
      </article>
    );

  return (
    <div className={s.question} data-format="gapText">
      <FormatStem
        prompt={question.prompt}
        assist={assist}
        english={english}
        onEnglishChange={setEnglish}
        translatable
        splitSentence={false}
      />
      <div className={s.progressNote} aria-live="polite">
        {done} sur {gaps.length} lacunes complétées
      </div>
      {turnsView}
      {active ? (
        <div className={s.choices} data-gap-panel>
          <div id={`${baseId}-label`} className={s.choicesLabel}>
            Lacune {activeIndex + 1} sur {gaps.length}
          </div>
          <div role="radiogroup" aria-labelledby={`${baseId}-label`} className={s.choiceRows} onKeyDown={onPanelKey}>
            {active.options.map((option, index) => (
              <Fragment key={`${active.id}-${index}`}>
              <AnswerRow
                letter={stage ? "ABCDEFGH"[index] : undefined}
                ref={(element) => {
                  rows.current[index] = element;
                }}
                number={index + 1}
                plain={deckLook}
                state={picks[active.id] === index ? "picked" : "idle"}
                checked={picks[active.id] === index}
                tabIndex={index === (picks[active.id] ?? 0) ? 0 : -1}
                onClick={() => choose(index)}
              >
                <span lang="fr">{option}</span>
              </AnswerRow>
              {stage && assist && <SoundButton sound={sound} id={`option-${active.id}-${index}`} text={option} name={`la réponse ${"ABCDEFGH"[index]}`} />}
              </Fragment>
            ))}
          </div>
          {!firstOpen && <p className={s.choicesNote}>Toutes les lacunes sont remplies. Vous pouvez en modifier une avant de corriger.</p>}
        </div>
      ) : (
        revealed &&
        grade?.correct && (
          <ul className={s.corrections} aria-label="Les lacunes" data-gap-corrections>
            {gaps.map((gap, index) => {
              const mark = gapMark(gap.id, answer, grade.correct);
              const chosen = picks[gap.id];
              const right = grade.correct?.[gap.id];
              return (
                <li key={gap.id} data-state={mark === "none" ? "idle" : mark} className={s.correction}>
                  <span className={s.correctionNumber}>{index + 1}</span>
                  <span lang="fr" className={s.correctionText}>
                    {chosen !== undefined ? gap.options[chosen] : "Sans réponse"}
                  </span>
                  <MarkIcon mark={chosen === undefined ? "wrong" : mark} />
                  {mark !== "right" && right !== undefined && (
                    <span lang="fr" className={s.note}>
                      Bonne réponse : {gap.options[right]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

export function GapTextFeedback({ grade, answer, assist = true }: { grade: GapTextGrade; answer: GapTextAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={!!answer && Object.keys(answer).length > 0} assist={assist} />;
}
