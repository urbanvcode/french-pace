// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { playSound } from "@/lib/sound-effects";
import { MILESTONES } from "@/lib/streak/engine";
import FlameMascot, { TIER_NAMES, flameTier } from "./FlameMascot";
import { Confetti } from "./GameBits";
import StreakCount from "./StreakCount";
import s from "./StreakSecured.module.css";

/** How long the moment stays. */
const STAY_MS = 3000;

/**
 * The moment today becomes counted (30 Nov 2026), whatever did it: in the middle of the screen, with
 * no box, the mascot cheers over a big streak number that turns from yesterday's to today's, « Série
 * assurée ! » under it, and confetti. It never blocks a click and leaves by itself.
 * Change `trigger` to play it.
 */
export default function StreakSecured({ trigger, days }: { trigger: number; days: number }) {
  const [shown, setShown] = useState(0);
  const [count, setCount] = useState(Math.max(0, days - 1));
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!trigger) return;
    playSound("streak");
    setShown(trigger);
    setLeaving(false);
    setCount(Math.max(0, days - 1));
    const turn = setTimeout(() => setCount(days), 450);
    const fade = setTimeout(() => setLeaving(true), STAY_MS - 400);
    const leave = setTimeout(() => setShown(0), STAY_MS);
    return () => {
      clearTimeout(turn);
      clearTimeout(fade);
      clearTimeout(leave);
    };
  }, [trigger, days]);
  if (!shown) return null;
  const milestone = MILESTONES.includes(days);
  const tier = flameTier(days);
  return (
    <div className={s.layer} role="status" aria-live="polite" data-part="streak-secured" data-tier={tier} data-leaving={leaving || undefined}>
      <span className={s.glow} aria-hidden="true" />
      <Confetti trigger={shown} reach={milestone ? 320 : 220} />
      <div className={`${s.stage} motion-enter`} style={{ "--motion-order": 0 } as CSSProperties}>
        <FlameMascot days={days} mood="cheer" size={132} play={shown} />
        <strong className={s.number}>
          <StreakCount value={count} />
        </strong>
        <span className={s.unit}>{days > 1 ? "jours d’affilée" : "premier jour"}</span>
        <span className={s.title}>
          Série assurée !{milestone && days > 1 ? ` · ${TIER_NAMES[tier]}` : ""}
        </span>
      </div>
    </div>
  );
}
