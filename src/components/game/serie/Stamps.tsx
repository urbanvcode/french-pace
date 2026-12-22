// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { ALL_STAMPS, stampPicture, type StampDef } from "@/lib/badges/stamps";
import type { GameOverview } from "@/lib/server/game-progress";
import { Back, Drawing } from "./badge-parts";
import { say } from "./dates";
import s from "./MaSerie.module.css";

type Shown = StampDef & { date: string | null; hidden: boolean };

/** A stamp's face, or its back until it is won. */
const Face = ({ stamp, size }: { stamp: Shown; size: string }) =>
  stamp.date ? <Drawing src={stampPicture(stamp.id)} size={size} /> : <Back size={size} of="stamp" />;

/** A stamp, full size, as the badges open; the arrows, on screen or on the keyboard, go from one to the next. */
function StampView({ stamps, at, onPick, onClose }: { stamps: Shown[]; at: number; onPick: (at: number) => void; onClose: () => void }) {
  const stamp = stamps[at];
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (by) onPick((at + by + stamps.length) % stamps.length);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [at, stamps.length, onPick]);
  const go = (by: number) => onPick((at + by + stamps.length) % stamps.length);
  return (
    <Dialog open closeButton label={stamp.name} title={stamp.name} size="large" className={s.view} onClose={onClose}>
      <div className={s.viewIn}>
        <div className={s.viewStage}>
          <ControlButton variant="icon" size="row" tooltip="Timbre précédent" onClick={() => go(-1)}>
            <PreviousIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          <span key={stamp.id} className={`${s.viewPicture} ${s.viewStamp}`}>
            <Face stamp={stamp} size="min(27rem, 74vw, 55dvh)" />
          </span>
          <ControlButton variant="icon" size="row" tooltip="Timbre suivant" onClick={() => go(1)}>
            <NextIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
        </div>
        <div className={s.viewSay} aria-live="polite">
          <h2>{stamp.name}</h2>
          <p>
            {stamp.hidden ? "Un timbre à découvrir en étudiant." : `${stamp.about}.`} {stamp.date && <b>Gagné le {say(stamp.date, { day: "numeric", month: "long", year: "numeric" })}.</b>}
          </p>
        </div>
      </div>
    </Dialog>
  );
}

/** « Les petites victoires »: small things, each won once, each a stamp. The others are face down; a secret one keeps its name too. */
export default function Stamps({ stamps }: { stamps: GameOverview["stamps"] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dates = new Map(stamps.map((stamp) => [stamp.id, stamp.date]));
  const shown = ALL_STAMPS.map((stamp): Shown => {
    const date = dates.get(stamp.id) ?? null;
    const hidden = !!stamp.secret && !date;
    return { ...stamp, date, hidden, name: hidden ? "Surprise" : stamp.name };
  });
  return (
    <section className={`${s.card} ${s.stamps} motion-enter`} aria-label="Les petites victoires" style={{ "--motion-order": 4 } as CSSProperties}>
      <h2>
        Les petites victoires <small>{`${shown.filter((stamp) => stamp.date).length} sur ${shown.length}`}</small>
      </h2>
      <ul>
        {shown.map((stamp, index) => (
          <li key={stamp.id}>
            <SurfaceButton className={s.stamp} data-won={stamp.date ? "" : undefined} aria-label={`${stamp.name}, ${stamp.date ? "gagné" : "pas encore gagné"}. Voir en grand`} onClick={() => setOpen(index)}>
              <Face stamp={stamp} size="100%" />
              <small>{stamp.name}</small>
            </SurfaceButton>
          </li>
        ))}
      </ul>
      {open !== null && <StampView stamps={shown} at={open} onPick={setOpen} onClose={() => setOpen(null)} />}
    </section>
  );
}
