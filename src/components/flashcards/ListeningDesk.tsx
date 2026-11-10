"use client";

import type { ReactNode } from "react";
import PageWash from "@/components/ui/PageWash";
import type { ListeningLayout } from "./ActivityListeningPlayer";
import s from "./ListeningDesk.module.css";

/**
 * A listening activity's player and its questions, held together as one screen (12.3, the user's
 * pick: the docked bar). The folded player stays at the top while the questions scroll under it. The
 * questions take the listening colour where they used charcoal (the chosen answer, « Suivant »), and
 * their answers the listening look (a tinted key, a soft lift, a tinted chosen card).
 */
export default function ListeningDesk({
  layout = "dock",
  pinned = true,
  player,
  questions,
}: {
  /** The folded bar stays at the top while answering; on the results and corrections it doesn't, so
   * its glass never sits over text being read. */
  pinned?: boolean;
  layout?: ListeningLayout;
  player: ReactNode;
  questions?: ReactNode;
}) {
  return (
    <div className={s.desk} data-listening-desk data-layout={layout} data-pinned={pinned || undefined}>
      {/* An open listening activity is one competence's screen: listening's wash, not the flags of the
          Activités list (as the speaking activity does since 12.6). */}
      <PageWash skill="listening" />
      <div className={s.player}>{player}</div>
      {questions && <div className={s.questions}>{questions}</div>}
    </div>
  );
}
