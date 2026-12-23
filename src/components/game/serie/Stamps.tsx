// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ALL_STAMPS, stampPicture, type StampDef } from "@/lib/badges/stamps";
import type { GameOverview } from "@/lib/server/game-progress";
import { Back, Drawing } from "./badge-parts";
import { say } from "./dates";
import Viewer, { Told } from "./Viewer";
import s from "./MaSerie.module.css";

type Shown = StampDef & { date: string | null; hidden: boolean };

/** A stamp's face, or its back until it is won. */
const Face = ({ stamp, size }: { stamp: Shown; size: string }) =>
  stamp.date ? <Drawing src={stampPicture(stamp.id)} size={size} /> : <Back size={size} of="stamp" />;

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
      {open !== null && (
        <Viewer items={shown.map((stamp) => ({ key: stamp.id, family: "stamp", name: stamp.name, face: <Face stamp={stamp} size="100%" /> }))} at={open} kind="timbre" onPick={setOpen} onClose={() => setOpen(null)}>
          <Told kicker={shown[open].date ? "Une petite victoire" : "À gagner"} name={shown[open].name}>
            {shown[open].hidden ? "Un timbre à découvrir en étudiant." : `${shown[open].about}.`} {shown[open].date && <b>Gagné le {say(shown[open].date, { day: "numeric", month: "long", year: "numeric" })}.</b>}
          </Told>
        </Viewer>
      )}
    </section>
  );
}
