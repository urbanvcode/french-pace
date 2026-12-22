// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import { readDeckMove } from "@/lib/deck-move";
import { copyCard, fadeCard, moveDeck, type LeftCard } from "./deck-motion";
import s from "./DeckCard.module.css";

// The card taken off the deck in this very update, for the one that takes its place.
let left: (LeftCard & { by: object }) | null = null;

/** For a screen without a deck that takes a card's place: the card fades out over it. The host is positioned. */
export function useAfterCard(host: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (host.current && left) fadeCard(host.current, left, s.leaving);
    left = null;
  }, [host]);
}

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
   * Which way the deck moves when this card replaces another (give it a new `key`): "forward" takes
   * the last one off and brings this one up from under it, "back" lays this one on top again. The
   * learner chooses the movement in Réglages (lib/deck-move). Left out, the card simply appears.
   */
  deal?: "forward" | "back";
}) {
  // A new card dealt onto the deck (each card is its own instance, so this is once per card).
  useEffect(() => {
    if (deal && readDeckMove() !== "still") playSound("card-deal");
  }, [deal]);
  const deck = useRef<HTMLDivElement>(null), card = useRef<HTMLElement>(null);
  const me = useRef({});
  const way = useRef(deal);
  useLayoutEffect(() => {
    const own = me.current, onDeck = deck.current, onTop = card.current;
    // Development mounts twice: the second time finds this card's own copy, and lets the move run on.
    if (way.current && onDeck && onTop && left?.by !== own) moveDeck(onDeck, onTop, left, way.current, readDeckMove(), s.leaving);
    // A card inside a screen that takes the place of another leaves it to that screen (useAfterCard).
    if (way.current || left?.by === own) left = null;
    return () => {
      if (!onDeck || !onTop) return;
      left = { ...copyCard(onDeck, onTop), by: own };
      // The next card is set down in the same update, or there is none.
      queueMicrotask(() => {
        if (left?.by === own) left = null;
      });
    };
  }, []);
  return (
    <div className={`${s.deck} ${wide ? s.wide : ""} ${className}`} data-deal={deal} ref={deck}>
      <article {...props} ref={card} className={`${s.card} ${deal ? "" : "motion-enter"}`}>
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
