// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { RestartIcon } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import FormatStem, { French, FormatFeedback, MarkIcon } from "./FormatStem";
import { readableSentence, toStoredBuild, type BuildAnswer, type BuildGrade, type BuildQuestionData } from "./formats";
import { ListenPill, SoundButton, SoundError, useSound } from "./quiz-sound";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<BuildQuestionData, BuildAnswer, BuildGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

/**
 * Build a sentence from its words. Choose a word to place it, choose a placed word to take it
 * back. The keyboard follows the work: after a word is placed it goes to the next free word, and
 * Backspace takes back the last one. Click and choose only.
 */
export default function BuildQuestion({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const { tokens } = question;
  const placed = answer ?? [];
  const sound = useSound();
  const headingId = useId();
  const root = useRef<HTMLDivElement>(null);
  const next = useRef<{ zone: "pool" | "sentence"; index: number } | null>(null);
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;
  const text = toStoredBuild(question, placed);
  const wrong = revealed && grade?.verdict !== "correct";

  useLayoutEffect(() => {
    const target = next.current;
    if (!target) return;
    next.current = null;
    if (target.zone === "pool") {
      // The next word after the one placed that is still free, or the last free one before it.
      const free = tokens.map((_, index) => index).filter((index) => !placed.includes(index));
      const after = free.find((index) => index > target.index) ?? free[free.length - 1];
      if (after !== undefined) root.current?.querySelector<HTMLElement>(`[data-pool-index="${after}"]`)?.focus();
    } else {
      root.current?.querySelector<HTMLElement>(`[data-sentence-position="${Math.min(target.index, placed.length - 1)}"]`)?.focus();
    }
  });

  const place = (index: number) => {
    if (locked || placed.includes(index)) return;
    next.current = { zone: "pool", index };
    playSound("word-place");
    setAnswer([...placed, index]);
  };
  const takeBack = (position: number) => {
    if (locked) return;
    next.current = { zone: "sentence", index: position };
    setAnswer(placed.filter((_, at) => at !== position));
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Backspace" || locked || !placed.length) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    takeBack(placed.length - 1);
  };

  return (
    <div ref={root} className={s.question} data-format="build" onKeyDown={onKey}>
      <FormatStem
        prompt={question.prompt}
        assist={assist}
        englishAtStart={englishAtStart}
        headingId={headingId}
        // A sentence to hear is the answer: old questions also wrote it out after the instruction.
        hideSentence={Boolean(question.audioText)}
      />
      {question.audioText && (
        <div>
          <ListenPill sound={sound} id="listening" text={question.audioText} />
        </div>
      )}
      <div className={s.buildHeading}>
        <span>Votre phrase</span>
        <span aria-live="polite">
          {placed.length} sur {tokens.length}
        </span>
      </div>
      <div
        role="group"
        aria-label="Votre phrase"
        className={`${s.sentenceZone} ${wrong && moving ? "motion-sway" : ""}`}
        data-state={revealed ? (grade?.verdict === "correct" ? "right" : "wrong") : placed.length ? "picked" : "idle"}
        data-build-sentence
      >
        {revealed && wrong && answer?.length ? (
          <>
            <MarkIcon mark="wrong" />
            <span lang="fr" className={s.builtText}>
              {readableSentence(text)}
            </span>
          </>
        ) : placed.length ? (
          placed.map((index, position) => (
            <SurfaceButton
              key={`${index}-${position}`}
              data-sentence-position={position}
              className={s.tile}
              data-state="placed"
              aria-disabled={locked || undefined}
              aria-label={`${tokens[index]}, mot ${position + 1}. Retirer`}
              onClick={() => takeBack(position)}
            >
              {tokens[index]}
            </SurfaceButton>
          ))
        ) : (
          <span className={s.placeholder}>{locked ? "Sans réponse" : "Choisissez les mots dans l’ordre…"}</span>
        )}
      </div>
      {revealed && wrong && grade?.answer && (
        <div className={s.expectedBox} data-state="right" data-format-expected>
          <span className={s.expectedLabel}>Phrase attendue</span>
          <p lang="fr" className={s.expectedSentence}>
            <MarkIcon mark="right" /> <French text={grade.answer} context={grade.answer} />
          </p>
        </div>
      )}
      {!locked && (
        <>
          <div className={s.buildHeading}>
            <span>Mots disponibles</span>
          </div>
          <div role="group" aria-label="Mots disponibles" className={s.tiles} data-build-pool>
            {tokens.map((token, index) => (
              <SurfaceButton
                key={index}
                data-pool-index={index}
                className={s.tile}
                data-state={placed.includes(index) ? "used" : "idle"}
                aria-disabled={placed.includes(index) || undefined}
                onClick={() => place(index)}
              >
                {token}
              </SurfaceButton>
            ))}
          </div>
          <div className={s.buildTools}>
            <ControlButton size="comfortable" icon={<RestartIcon size={16} />} onClick={() => placed.length && setAnswer([])}>
              Recommencer la phrase
            </ControlButton>
            {assist && placed.length > 0 && <SoundButton sound={sound} id="built" text={text} name="votre phrase" />}
          </div>
        </>
      )}
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

export function BuildFeedback({ grade, answer, assist = true }: { grade: BuildGrade; answer: BuildAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={!!answer && answer.length > 0} assist={assist} />;
}
