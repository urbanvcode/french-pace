// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import StreakCount, { MILESTONES } from "./StreakCount";
import Link from "next/link";
import RingMeter from "@/components/ui/RingMeter";
import { ShieldIcon, iconSize } from "@/components/ui/icons";
import FlameMascot from "./FlameMascot";
import { Confetti, WeekFlames, type WeekDay } from "./GameBits";
import s from "./StreakBadge.module.css";

/**
 * The streak where the learner works (the Planifier's row, the home): the mascot, the count and the
 * week as small flames. When today becomes counted the mascot wakes and cheers, the count turns, and
 * a milestone throws confetti.
 */
export default function StreakBadge({
  days,
  todayCounted,
  week,
  jokers = 0,
  href,
  weekShare,
}: {
  days: number;
  todayCounted: boolean;
  week: WeekDay[];
  /** Boucliers held (earned and free): shown as a small shield when there are any. */
  jokers?: number;
  /** Ma série: the pill opens it when given. */
  href?: string;
  /** This week's share of the weekly goal: a small ring when given. */
  weekShare?: number;
}) {
  const [play, setPlay] = useState(0);
  const [party, setParty] = useState(0);
  const was = useRef(todayCounted);
  useEffect(() => {
    if (todayCounted && !was.current) {
      setPlay((n) => n + 1);
      if (MILESTONES.includes(days)) setParty((n) => n + 1);
    }
    was.current = todayCounted;
  }, [todayCounted, days]);
  const content = (
    <>
      <Confetti trigger={party} reach={160} />
      {/* The flame sits centred in a round mark, as the row's other marks do. */}
      <span className={s.mark}>
        <FlameMascot days={Math.max(1, days)} mood={todayCounted ? (play ? "cheer" : "happy") : "asleep"} size={24} play={play} />
      </span>
      <span className={s.text}>
        <strong className={s.count}>
          <StreakCount value={days} />
        </strong>
        <span className={s.label}>{days > 1 ? "jours d’affilée" : "jour"}</span>
      </span>
      {week.length > 0 && (
        <span className={s.week} data-part="streak-week">
          <span className={s.divider} aria-hidden="true" />
          <WeekFlames days={week} streak={Math.max(1, days)} compact />
        </span>
      )}
      {weekShare !== undefined && (
        <span className={s.ring} title={`Objectif de la semaine : ${Math.round(weekShare * 100)} %`}>
          <RingMeter share={weekShare} tone="flag-3" size="sm" />
          <span className={s.visuallyHidden}>Objectif de la semaine : {Math.round(weekShare * 100)} %</span>
        </span>
      )}
      {jokers > 0 && (
        <span className={s.jokers} title={`${jokers} Bouclier${jokers > 1 ? "s" : ""}`}>
          <ShieldIcon size={iconSize.sm} aria-hidden="true" />
          <span className={s.visuallyHidden}>{jokers} Bouclier{jokers > 1 ? "s" : ""} : </span>
          {jokers}
        </span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={`${s.badge} ${s.link}`} data-counted={todayCounted || undefined} data-part="streak-badge" aria-label={`Ma série : ${days} ${days > 1 ? "jours d’affilée" : "jour"}`}>
      {content}
    </Link>
  ) : (
    <span className={s.badge} data-counted={todayCounted || undefined} data-part="streak-badge">
      {content}
    </span>
  );
}
