"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CorrectIcon, WrongIcon } from "./icons";
import s from "./AnswerRow.module.css";

export type AnswerState = "idle" | "picked" | "right" | "wrong";

/**
 * One answer in a choice question: a full-width row with a number, its text and, once checked, its
 * state. Soft green appears here only for a right answer. A right answer the learner picked settles
 * (`settle`); a wrong one sways once.
 */
export default function AnswerRow({
  number,
  state = "idle",
  settle = false,
  note,
  className = "",
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  number: number;
  state?: AnswerState;
  settle?: boolean;
  /** Shown at the end of the row once checked, for example "Votre réponse". */
  note?: ReactNode;
}) {
  const motion =
    state === "wrong" ? "motion-sway" : state === "right" && settle ? "motion-settle" : "";
  return (
    <button
      {...props}
      type="button"
      role="radio"
      aria-checked={state === "picked" || state === "wrong" || settle}
      data-state={state}
      className={`${s.row} ${motion} ${className}`}
    >
      <span className={s.key}>
        {state === "right" ? (
          <CorrectIcon size={14} className="motion-mark" />
        ) : state === "wrong" ? (
          <WrongIcon size={14} className="motion-mark" />
        ) : (
          number
        )}
      </span>
      <span className={s.text}>{children}</span>
      {note && <span className={`${s.note} motion-fade-in`}>{note}</span>}
    </button>
  );
}
