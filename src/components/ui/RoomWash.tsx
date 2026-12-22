// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import PageWash from "./PageWash";
import s from "./RoomWash.module.css";

/** The page takes the colour of the activity in front; the colour being left stays under until the new one is in. */
export default function RoomWash({ tone }: { tone?: SkillId }) {
  // One layer for each colour, by its own number, so the one leaving keeps drifting from where it is.
  const [layers, setLayers] = useState<{ id: number; tone?: SkillId }[]>([{ id: 0, tone }]);
  const now = layers[layers.length - 1];
  if (now.tone !== tone) setLayers([now, { id: now.id + 1, tone }]);
  return (
    <div className={s.room} aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.id} className={layer === now ? s.roomIn : undefined} onAnimationEnd={(event) => event.target === event.currentTarget && setLayers((all) => all.slice(-1))}>
          <PageWash skill={layer.tone} />
        </div>
      ))}
    </div>
  );
}
