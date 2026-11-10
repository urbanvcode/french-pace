"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { ListeningLayout } from "./ActivityListeningPlayer";
import s from "./ListeningDesk.module.css";

const layouts: ListeningLayout[] = ["classic", "side", "dock", "lean"];

/** The take chosen in the address (`&listen=side`), so the three can be compared live (12.3). */
export function useListeningLayout(): ListeningLayout {
  const asked = useSearchParams().get("listen");
  return layouts.includes(asked as ListeningLayout) ? (asked as ListeningLayout) : "side";
}

/**
 * A listening activity's player and its questions, held together as one screen (12.3). The layout
 * places them: side by side, the player docked above, or one lean column. In every layout the
 * questions take the listening colour where they used charcoal (the chosen answer, « Suivant »).
 */
export default function ListeningDesk({
  layout,
  player,
  questions,
}: {
  layout: ListeningLayout;
  player: ReactNode;
  questions?: ReactNode;
}) {
  return (
    <div className={s.desk} data-layout={layout}>
      <div className={s.player}>{player}</div>
      {questions && <div className={s.questions}>{questions}</div>}
    </div>
  );
}
