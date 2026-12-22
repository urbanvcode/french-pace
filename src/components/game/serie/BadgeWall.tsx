// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { GameOverview } from "@/lib/server/game-progress";
import BadgeView from "./BadgeView";
import Collections from "./Collections";
import { Picture, Stages, leftFor, nearest, wonBadges } from "./badge-parts";
import s from "./MaSerie.module.css";

/**
 * The whole collection on one wall: the drawings won, the others face down; the line above says what you point at. A family lights up its own; a click opens one.
 */
export default function BadgeWall({ data }: { data: GameOverview }) {
  const all = wonBadges(data);
  const near = nearest(all);
  const lead = near.find((badge) => badge.tier > 0) ?? near[0] ?? all[0];
  const [family, setFamily] = useState<string | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const lit = family ? all.filter((badge) => badge.family === family) : all;
  const badge = all.find((item) => item.id === seen) ?? lead;
  return (
    <>
      <header className={s.wallHead}>
        <div>
          <h2>{badge.name}</h2>
          <p>
            {badge.by}. <b>{leftFor(badge)}.</b>
          </p>
          <Stages badge={badge} />
        </div>
      </header>
      {/* A second click on the same collection shows them all again. */}
      <Collections badges={all} value={family} onPick={(id) => setFamily(family === id ? null : id)} />
      <ul className={s.wall} onPointerLeave={() => setSeen(null)}>
        {all.map((item) => (
          <li key={item.id} data-dim={family && item.family !== family ? true : undefined}>
            <SurfaceButton className={s.brick} aria-label={`${item.name}. ${leftFor(item)}. Voir en grand`} onPointerEnter={() => setSeen(item.id)} onFocus={() => setSeen(item.id)} onClick={() => setOpen(item.id)}>
              <Picture badge={item} size="100%" />
            </SurfaceButton>
          </li>
        ))}
      </ul>
      {open && <BadgeView list={lit.some((item) => item.id === open) ? lit : all} id={open} onPick={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
