// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";
import { Confetti } from "@/components/game/GameBits";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import { RestartIcon, iconSize } from "@/components/ui/icons";
import type { GameOverview } from "@/lib/server/game-progress";
import { announceStreakCheck } from "@/lib/streak/announce";
import BadgeArea from "./BadgeArea";
import SerieDefi from "./SerieDefi";
import SerieFlame from "./SerieFlame";
import SerieWeek from "./SerieWeek";
import Stamps from "./Stamps";
import s from "./MaSerie.module.css";

/**
 * Ma série (redesigned 22 Dec 2026), opened from the streak: the flame beside the trail of days and the
 * Boucliers that mend it, today's challenge beside the week's fire, the badges, then the small victories.
 */
export default function MaSerie() {
  const [data, setData] = useState<GameOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/streak/game", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setData((await response.json()) as GameOverview);
    } catch {
      setError("Impossible de charger votre série.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={s.page}>
      <PageWash style={{ opacity: 0.6 }} />
      {data ? (
        <>
          <SerieFlame
            data={data}
            onStreak={(streak, celebrate) => {
              setData({ ...data, streak });
              if (celebrate) setBurst(Date.now());
              // The other screens follow, and a mended streak may win something (WonWatcher shows it).
              announceStreakCheck();
              void load();
            }}
          />
          <Confetti trigger={burst} />
          <div className={s.pair}>
            <SerieDefi overview={data} onScored={(next) => {
                setData(next);
                announceStreakCheck();
              }} />
            <SerieWeek week={data.week} onChange={setData} />
          </div>
          <BadgeArea data={data} />
          <Stamps stamps={data.stamps} />
        </>
      ) : (
        <section className={`${s.card} ${s.waiting}`} aria-label="Ma série" aria-busy={!error}>
          <h1>Ma série</h1>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <ControlButton variant="primary" size="row" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void load()}>
                Réessayer
              </ControlButton>
            </>
          ) : (
            <p>Votre flamme arrive…</p>
          )}
        </section>
      )}
    </div>
  );
}
