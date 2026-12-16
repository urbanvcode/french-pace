// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useRef } from "react";
import Chip from "@/components/ui/Chip";
import FormatStem, { French, FormatFeedback, MarkIcon } from "./FormatStem";
import { classifyMark, type ClassifyAnswer, type ClassifyGrade, type ClassifyQuestionData } from "./formats";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<ClassifyQuestionData, ClassifyAnswer, ClassifyGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

/**
 * Put each statement in a group. Every statement has its own row of group names to choose from,
 * so the whole row is a set of buttons: click and choose, with Tab and Enter, no dragging.
 */
export default function ClassifyQuestion({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const headingId = useId();
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;
  const labelOf = (id: string | undefined) => question.categories.find((category) => category.id === id)?.label;
  const placed = question.items.filter((item) => answer?.[item.id]).length;

  return (
    <div className={s.question} data-format="classify">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} splitSentence={false} />
      <div className={s.progressNote} aria-live="polite">
        {placed} sur {question.items.length} classés
      </div>
      <ul className={s.statements} aria-labelledby={headingId}>
        {question.items.map((item, index) => {
          const mark = revealed ? classifyMark(item.id, answer, grade?.correctCategories) : "none";
          const expected = mark === "wrong" ? labelOf(grade?.correctCategories?.[item.id]) : undefined;
          const itemId = `${headingId}-item-${index}`;
          return (
            <li
              key={item.id}
              className={`${s.statement} ${mark === "wrong" && moving ? "motion-sway" : ""}`}
              data-state={mark === "none" ? (answer?.[item.id] ? "picked" : "idle") : mark}
              data-statement={item.id}
            >
              <p id={itemId} lang="fr" className={s.statementText}>
                {mark !== "none" && (
                  <span className={s.statementMark}>
                    <MarkIcon mark={mark} />
                  </span>
                )}
                <French text={item.text} context={question.prompt.text} />
              </p>
              <div role="group" aria-labelledby={itemId} className={s.pills}>
                {question.categories.map((category) => (
                  <Chip
                    key={category.id}
                    selected={answer?.[item.id] === category.id}
                    aria-disabled={locked || undefined}
                    onClick={() => setAnswer({ ...answer, [item.id]: category.id })}
                  >
                    {category.label}
                  </Chip>
                ))}
              </div>
              {expected && (
                <span className={`${s.note} motion-fade-in`} data-statement-expected>
                  Bonne catégorie : {expected}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ClassifyFeedback({ grade, answer, assist = true }: { grade: ClassifyGrade; answer: ClassifyAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={!!answer && Object.keys(answer).length > 0} assist={assist} />;
}
