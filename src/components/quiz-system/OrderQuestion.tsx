// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useLayoutEffect, useRef } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { ConfirmIcon, MoveDownIcon, MoveUpIcon } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import FormatStem, { French, FormatFeedback, MarkIcon } from "./FormatStem";
import { initialOrder, orderMarks, type OrderAnswer, type OrderGrade, type OrderQuestionData } from "./formats";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<OrderQuestionData, OrderAnswer, OrderGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

/**
 * Put the steps in order. Each step has two round buttons to move it up or down, so the work is
 * click and choose, by mouse or keyboard, with no dragging. The order shown at first is only a
 * starting point: it counts as the answer once a step moves or the learner confirms it.
 */
export default function OrderQuestion({ question, answer, setAnswer, locked, revealed, grade, assist = true, englishAtStart = false }: Props) {
  const order = answer ?? initialOrder(question);
  const text = new Map(question.items.map((item) => [item.id, item.text]));
  const list = useRef<HTMLOListElement>(null);
  const focus = useRef<{ id: string; direction: "up" | "down" } | null>(null);
  const headingId = useId();
  const marks = revealed ? orderMarks(answer, grade?.correctOrder) : [];
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;

  // The moved step keeps the keyboard's place, on the same button or, at an end, on the other one.
  useLayoutEffect(() => {
    const target = focus.current;
    if (!target) return;
    focus.current = null;
    const row = list.current?.querySelector<HTMLElement>(`[data-step="${CSS.escape(target.id)}"]`);
    const buttons = [...(row?.querySelectorAll<HTMLButtonElement>("button[data-move]") ?? [])];
    const wanted = buttons.find((button) => button.dataset.move === target.direction && button.getAttribute("aria-disabled") !== "true");
    (wanted ?? buttons.find((button) => button.getAttribute("aria-disabled") !== "true"))?.focus();
  });

  const move = (index: number, by: -1 | 1) => {
    if (locked) return;
    const next = [...order];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    focus.current = { id: order[index], direction: by < 0 ? "up" : "down" };
    setAnswer(next);
  };

  const wrongOnes = marks.includes("wrong");
  return (
    <div className={s.question} data-format="order">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} splitSentence={false} />
      <ol ref={list} className={s.steps} aria-labelledby={headingId}>
        {order.map((id, index) => {
          const mark = marks[index] ?? "none";
          return (
            <li
              key={id}
              data-step={id}
              data-state={mark === "none" ? (answer ? "picked" : "idle") : mark}
              className={`${s.step} ${mark === "wrong" && moving ? "motion-sway" : ""}`}
            >
              <span className={s.position} aria-hidden="true">
                {mark === "none" ? index + 1 : <MarkIcon mark={mark} />}
              </span>
              <span lang="fr" className={s.stepText}>
                <span className={s.srOnly}>{`Position ${index + 1}. `}</span>
                <French text={text.get(id) ?? ""} context={question.prompt.text} />
              </span>
              {revealed ? (
                mark !== "none" && <span className={s.note}>{mark === "right" ? "Bonne place" : "Mauvaise place"}</span>
              ) : (
                <ControlGroup aria-label={`Déplacer l’étape ${index + 1}`} className={s.stepTools}>
                  <ControlButton
                    variant="icon"
                    tooltip={`Monter l’étape ${index + 1}`}
                    data-move="up"
                    aria-disabled={locked || index === 0 || undefined}
                    onClick={() => index > 0 && move(index, -1)}
                  >
                    <MoveUpIcon size={16} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip={`Descendre l’étape ${index + 1}`}
                    data-move="down"
                    aria-disabled={locked || index === order.length - 1 || undefined}
                    onClick={() => index < order.length - 1 && move(index, 1)}
                  >
                    <MoveDownIcon size={16} />
                  </ControlButton>
                </ControlGroup>
              )}
            </li>
          );
        })}
      </ol>
      {!locked && !answer && (
        <div>
          <ControlButton size="comfortable" icon={<ConfirmIcon size={16} />} onClick={() => setAnswer(order)} data-order-confirm>
            Garder cet ordre
          </ControlButton>
        </div>
      )}
      {revealed && wrongOnes && grade?.correctOrder && (
        <Surface material="sunken" padding="compact" className={s.expected} data-format-expected>
          <span className={s.expectedLabel}>Ordre attendu</span>
          <ol className={s.expectedList}>
            {grade.correctOrder.map((id) => (
              <li key={id} lang="fr">
                <French text={text.get(id) ?? ""} context={question.prompt.text} />
              </li>
            ))}
          </ol>
        </Surface>
      )}
    </div>
  );
}

export function OrderFeedback({ grade, answer, assist = true }: { grade: OrderGrade; answer: OrderAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={answer !== undefined} assist={assist} />;
}
