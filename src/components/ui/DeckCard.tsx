// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useEffect, type HTMLAttributes, type ReactNode } from "react";
import s from "./DeckCard.module.css";

/**
 * A question as a card on a small deck (11 Dec 2026, the activities redesign): the card leads, two
 * paler cards behind it say there is more to come. Tinted by the screen's `--screen-tint`.
 */
export default function DeckCard({
  head,
  children,
  className = "",
  wide = false,
  deal,
  ...props
}: HTMLAttributes<HTMLElement> & {
  head?: ReactNode;
  wide?: boolean;
  /**
   * How the card arrives, when it replaces another (give it a new `key`): "forward" rises from the
   * deck behind, "back" is laid back on top. Left out, it simply appears.
   */
  deal?: "forward" | "back";
}) {
  // A new card dealt onto the deck (each card is its own instance, so this is once per card).
  useEffect(() => {
    if (deal) playSound("card-deal");
  }, [deal]);
  return (
    <div className={`${s.deck} ${wide ? s.wide : ""} ${className}`} data-deal={deal}>
      <article {...props} className={`${s.card} ${deal === "forward" ? "motion-deal-forward" : deal === "back" ? "motion-deal-back" : "motion-enter"}`}>
        {head && <div className={s.head}>{head}</div>}
        {children}
      </article>
    </div>
  );
}

/** Where the learner is in a round: one dot per question, the current one long. */
export function StepDots({ done, total, label }: { done: number; total: number; label?: string }) {
  return (
    <span className={s.dots} role="img" aria-label={label ?? `Question ${Math.min(done + 1, total)} sur ${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={s.dot} data-state={index < done ? "done" : index === done ? "now" : "later"} />
      ))}
    </span>
  );
}
