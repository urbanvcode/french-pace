// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ListeningStageContext, type ListeningLive } from "./listening-stage";
import s from "./ListeningDesk.module.css";

/**
 * A listening activity as one card (22 Dec 2026): the recording on top in the listening colour, the
 * question under it on white, and the conversation beside the question once it is asked for. On the
 * results the parts stand apart, as the results bring their own cards.
 */
export default function ListeningDesk({ results = false, player, questions }: { results?: boolean; player: ReactNode; questions?: ReactNode }) {
  const [live, publish] = useState<ListeningLive | null>(null);
  const [proof, setProof] = useState<number | null>(null);
  const stage = useMemo(() => ({ live, publish, proof, setProof }), [live, proof]);
  return (
    <ListeningStageContext.Provider value={stage}>
      {/* Listening's wash behind an open activity comes from the Activités screen (RevisionStudio). */}
      <div className={`${s.desk} motion-fade-in`} data-listening-desk data-results={results || undefined}>
        {player}
        {questions && <div className={s.questions}>{questions}</div>}
      </div>
    </ListeningStageContext.Provider>
  );
}
