// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import AnswerRow from "@/components/ui/AnswerRow";
import Surface from "@/components/ui/Surface";
import { recallLabels, turnedOver, type FlashcardQuizQuestion } from "./revision-quiz";
import s from "./RevisionQuiz.module.css";

/**
 * One card: the word, then, once turned over, its meaning and four ratings. The rating is the only
 * answer a card has, and it grades at once. The main button of the quiz does the turning over.
 */
export default function FlashcardQuestion({
  question,
  answer,
  setAnswer,
  locked,
  revealed,
}: {
  question: FlashcardQuizQuestion;
  answer: unknown;
  setAnswer: (answer: number) => void;
  locked: boolean;
  revealed: boolean;
}) {
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const rating = typeof answer === "number" ? answer : null;
  const open = revealed || answer === turnedOver || rating !== null;
  const onRowsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const from = rows.current.findIndex((row) => row === event.target);
    if (from < 0) return;
    event.preventDefault();
    rows.current[(from + (event.key === "ArrowDown" ? 1 : -1) + recallLabels.length) % recallLabels.length]?.focus();
  };
  const onRowClick = (event: MouseEvent<HTMLButtonElement>, index: number) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (!locked) setAnswer(index);
  };
  return (
    <div className={s.flashcard} data-flashcard={open ? "open" : "closed"}>
      <div className={s.section}>{question.section}</div>
      <Surface material="sunken" padding="roomy" className={s.card}>
        <p lang="fr" className={s.front} data-flashcard-front>
          {question.front}
        </p>
        {open && (
          <div className={`${s.back} motion-enter`}>
            <p className={s.meaning} data-flashcard-back>
              {question.back ?? "Le sens de cette carte n’a pas été enregistré."}
            </p>
            {question.contextSentence && (
              <p lang="fr" className={s.context} data-flashcard-context>
                <French text={question.contextSentence} />
              </p>
            )}
            {question.notes && <p className={s.notes}>{question.notes}</p>}
          </div>
        )}
      </Surface>
      {open && (
        <div
          role="radiogroup"
          aria-label="Votre rappel"
          className={`${s.ratings} motion-enter`}
          onKeyDown={onRowsKey}
          data-flashcard-ratings
        >
          {recallLabels.map((label, index) => (
            <AnswerRow
              key={label}
              ref={(row) => {
                rows.current[index] = row;
              }}
              number={index + 1}
              state={rating === index ? "picked" : "idle"}
              tabIndex={index === (rating ?? 0) ? 0 : -1}
              aria-disabled={locked || undefined}
              onClick={(event) => onRowClick(event, index)}
            >
              {label}
            </AnswerRow>
          ))}
        </div>
      )}
    </div>
  );
}
