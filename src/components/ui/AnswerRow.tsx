// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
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
  checked,
  moving = true,
  note,
  plain = false,
  letter,
  dim = false,
  className = "",
  children,
  ref,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  number: number;
  state?: AnswerState;
  settle?: boolean;
  /** Whether this is the learner's answer. Leave it out to read it from `state` and `settle`. */
  checked?: boolean;
  /** Play the wrong and right movements. Off when rereading an answer that was marked earlier. */
  moving?: boolean;
  /** Shown at the end of the row once checked, for example "Votre réponse". */
  note?: ReactNode;
  /** The card look (11 Dec 2026): no box, a tinted number and the text; picked rows take a soft tint. */
  plain?: boolean;
  /** The wide card look (23 Dec 2026): a white tile, with this letter in place of the number. */
  letter?: string;
  /** In a correction, an option that was neither picked nor right steps back. */
  dim?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const motion = !moving
    ? ""
    : state === "wrong"
      ? "motion-sway"
      : state === "right" && settle
        ? "motion-settle"
        : "";
  return (
    <button
      {...props}
      ref={ref}
      type="button"
      role="radio"
      aria-checked={checked ?? (state === "picked" || state === "wrong" || settle)}
      data-state={state}
      data-dim={dim || undefined}
      className={`${s.row} ${letter ? s.lettered : plain ? s.plain : ""} ${motion} ${className}`}
    >
      <span className={s.key}>
        {state === "right" ? (
          <CorrectIcon size={14} className={moving ? "motion-mark" : undefined} />
        ) : state === "wrong" ? (
          <WrongIcon size={14} className={moving ? "motion-mark" : undefined} />
        ) : (
          letter ?? number
        )}
      </span>
      <span className={s.text}>{children}</span>
      {note && <span className={`${s.note} motion-fade-in`}>{note}</span>}
    </button>
  );
}
