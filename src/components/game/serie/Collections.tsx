// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { BADGE_FAMILIES } from "@/lib/badges/catalogue";
import { Picture, earned, type Won } from "./badge-parts";
import s from "./MaSerie.module.css";

/** The five collections, each as a small cover in its own colour: three of its drawings fanned out, won ones first, its name, what is won. */
export default function Collections({ badges, value, onPick }: { badges: Won[]; value: string | null; onPick: (id: string) => void }) {
  return (
    <div className={s.collections} role="group" aria-label="Collections">
      {BADGE_FAMILIES.map((family, order) => {
        const own = badges.filter((badge) => badge.family === family.id);
        const won = earned(own).length;
        const fan = [...own].sort((a, b) => b.tier - a.tier).slice(0, 3);
        return (
          <SurfaceButton key={family.id} className={s.collection} data-family={family.id} aria-pressed={value === family.id} aria-label={`${family.name}, ${won} sur ${own.length}`} style={{ "--motion-order": order } as CSSProperties} onClick={() => onPick(family.id)}>
            <span className={s.fan}>
              {fan.map((badge) => (
                <Picture key={badge.id} badge={badge} size="4.25rem" />
              ))}
            </span>
            <b>{family.name}</b>
            <small>
              {won} sur {own.length}
            </small>
          </SurfaceButton>
        );
      })}
    </div>
  );
}
