// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import type { GameOverview } from "@/lib/server/game-progress";
import { earned, wonBadges } from "./serie/badge-parts";
import BadgeView from "./serie/BadgeView";
import { StampView, stampsOf } from "./serie/Stamps";

/** What was just won, in full: the same view as in Ma série, over any page, among what was won before. */
export default function WonView({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<GameOverview | null>(null);
  const [at, setAt] = useState(id);
  useEffect(() => {
    let live = true;
    void fetch("/api/streak/game", { cache: "no-store" }).then((answer) => (answer.ok ? answer.json() : Promise.reject())).then((next) => live && setData(next)).catch(() => live && onClose());
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once, when it opens
  }, []);
  if (!data) return null;
  const all = wonBadges(data);
  if (all.some((badge) => badge.id === at)) {
    const mine = earned(all);
    return <BadgeView list={mine.some((badge) => badge.id === at) ? mine : all} id={at} onPick={setAt} onClose={onClose} />;
  }
  const stamps = stampsOf(data.stamps);
  return <StampView shown={stamps} at={Math.max(0, stamps.findIndex((stamp) => stamp.id === at))} onPick={(next) => setAt(stamps[next].id)} onClose={onClose} />;
}
