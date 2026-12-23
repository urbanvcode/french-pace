// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { BADGE_FAMILIES } from "@/lib/badges/catalogue";
import { Stage, amount, lineFor, type Won } from "./badge-parts";
import Viewer, { Told } from "./Viewer";
import s from "./Viewer.module.css";

/**
 * A badge, to look at: its picture very large among the others of its list, and its five stages at the
 * foot. A stage shows its own drawing; the arrows, on screen or on the keyboard, go from badge to badge.
 */
export default function BadgeView({ list, id, onPick, onClose }: { list: Won[]; id: string; onPick: (id: string) => void; onClose: () => void }) {
  const place = Math.max(0, list.findIndex((badge) => badge.id === id));
  const badge = list[place];
  // The stage chosen belongs to its badge: the next badge opens on its own.
  const [chosen, setChosen] = useState<{ id: string; stage: number } | null>(null);
  const stageOf = (one: Won) => (chosen?.id === one.id ? chosen.stage : Math.max(1, one.tier));
  const stage = stageOf(badge);
  const family = BADGE_FAMILIES.find((one) => one.id === badge.family)?.name ?? "";
  return (
    <Viewer
      items={list.map((one) => ({ key: one.id, family: one.family, name: one.name, face: <Stage key={one.single ? 0 : stageOf(one)} badge={one} stage={one.single ? Math.max(1, one.tier) : stageOf(one)} size="100%" large /> }))}
      at={place}
      kind="badge"
      onPick={(at) => onPick(list[at].id)}
      onClose={onClose}
    >
      <Told
        kicker={`${family} · ${badge.tier ? `étape ${badge.tier} sur 5` : "à gagner"}`}
        name={badge.name}
        more={
          <ol className={s.film} aria-label="Les cinq étapes">
            {badge.steps.map((step, index) => (
              <li key={step}>
                <SurfaceButton aria-pressed={stage === index + 1} aria-label={`Étape ${index + 1}, ${amount(step, badge.unit)}${index < badge.tier ? ", gagnée" : ""}`} onClick={() => setChosen({ id: badge.id, stage: index + 1 })}>
                  {!badge.single && <Stage badge={badge} stage={index + 1} size="100%" />}
                  {amount(step, badge.unit)}
                </SurfaceButton>
              </li>
            ))}
          </ol>
        }
      >
        {badge.by}. <b>{lineFor(badge, stage)}</b>
      </Told>
    </Viewer>
  );
}
