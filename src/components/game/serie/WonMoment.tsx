// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { CorrectIcon, NextIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import { Confetti } from "@/components/game/GameBits";
import { ALL_BADGES, badgePicture } from "@/lib/badges/catalogue";
import { ALL_STAMPS, stampPicture } from "@/lib/badges/stamps";
import type { News } from "@/lib/server/game-progress";
import { playSound } from "@/lib/sound-effects";
import { Drawing } from "./badge-parts";
import { many } from "./dates";
import s from "./MaSerie.module.css";

type Item = { key: string; stamp: boolean; first?: boolean; name: string; line: string; src: string; before?: string };

/** More than this at once, and they are shown together. */
const ONE_BY_ONE = 4;

/** The badges first, then the stamps. */
function itemsOf(news: News[]): Item[] {
  return [
    ...news.flatMap(({ id, tier }) => {
      const badge = ALL_BADGES.find((item) => item.id === id);
      if (!badge || !tier) return [];
      return [{ key: id, stamp: false, first: tier === 1, name: badge.name, line: `Étape ${tier} · ${badge.by.charAt(0).toLocaleLowerCase("fr")}${badge.by.slice(1)}`, src: badgePicture(badge, tier, true), before: tier > 1 && !badge.single ? badgePicture(badge, tier - 1, true) : undefined }];
    }),
    ...news.flatMap(({ id, tier }) => {
      const stamp = tier ? undefined : ALL_STAMPS.find((item) => item.id === id);
      return stamp ? [{ key: id, stamp: true, name: stamp.name, line: stamp.about, src: stampPicture(id) }] : [];
    }),
  ];
}

/**
 * The moment something is won: the new drawing lands, large, over the stage it grew from; one after
 * the other, or all together when there are many. Shown once.
 */
export default function WonMoment({ news, onClose }: { news: News[] | null; onClose: () => void }) {
  const items = useMemo(() => (news ? itemsOf(news) : []), [news]);
  const router = useRouter();
  const pathname = usePathname();
  const [at, setAt] = useState(0);
  const [burst, setBurst] = useState(0);
  const go = useRef<HTMLButtonElement>(null);
  const item = items[at];
  const together = items.length > ONE_BY_ONE;
  useEffect(() => setAt(0), [news]);
  useEffect(() => {
    if (!items.length) return;
    playSound("badge");
    const timer = setTimeout(() => setBurst(Date.now()), 500);
    return () => clearTimeout(timer);
  }, [items, at]);
  if (!item) return null;
  const last = together || at === items.length - 1;
  const badges = items.filter((one) => !one.stamp).length;
  const title = together ? [badges && many(badges, "badge"), items.length - badges && many(items.length - badges, "timbre")].filter(Boolean).join(" et ") : item.name;
  return (
    <Dialog open label={`Gagné : ${title}`} title={title} size="regular" closeButton initialFocus={go} className={s.won} onClose={onClose}>
      <div className={s.wonIn} aria-live="polite">
        <Confetti trigger={burst} reach={300} />
        <small>{together ? "Vous avez gagné" : item.stamp ? "Une petite victoire" : item.first ? "Un nouveau badge" : "Votre badge grandit"}</small>
        {together ? (
          <ul className={s.wonAll}>
            {items.map((one, order) => (
              <li key={one.key} style={{ "--motion-order": order } as CSSProperties}>
                <Drawing src={one.src} size="5.5rem" />
                <small>{one.name}</small>
              </li>
            ))}
          </ul>
        ) : (
          <span key={item.key} className={s.wonPicture} data-grows={item.before ? "" : undefined}>
            {item.before && <Drawing src={item.before} size="min(19rem, 70vw)" />}
            <Drawing src={item.src} size="min(19rem, 70vw)" />
          </span>
        )}
        <h2>{title}</h2>
        {!together && <p>{item.line}</p>}
        <ControlButton ref={go} variant="primary" size="comfortable" icon={last ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <NextIcon size={iconSize.md} aria-hidden="true" />} onClick={() => (last ? onClose() : setAt(at + 1))}>
          {last ? "Super" : `Suivant · ${at + 1} sur ${items.length}`}
        </ControlButton>
        {last && pathname !== "/serie" && (
          <ControlButton
            size="row"
            icon={<StreakIcon size={iconSize.md} aria-hidden="true" />}
            onClick={() => {
              onClose();
              router.push("/serie");
            }}
          >
            Voir dans Ma série
          </ControlButton>
        )}
      </div>
    </Dialog>
  );
}
